import type { EquipmentUnit, HaulRoute } from '../types/mine';

// =========================================================================
// 1. Joint-Survey Payload Reconciliation & Carryback Control (Case #01)
// Tracks gaps between truck-count hauled volume and survey-accepted paid volume.
// =========================================================================

export interface PayloadReconciliationInput {
  totalHauledTonnes: number;
  truckCount: number;
  avgPayloadTonnes: number;
  bankDensityTPerBcm: number;
  carrybackTonnesPerTruck: number;
  unrecordedInPitDumpPct: number;
  sensorCoveragePct: number;
  revenueUsdPerBcm: number;
}

export interface ReconciliationStep {
  id: string;
  label: string;
  bcm: number;
  deltaBcm: number;
  sharePct: number;
  kind: 'total' | 'loss' | 'accepted';
}

export interface PayloadReconciliationResult {
  truckCountBcm: number;
  carrybackLossBcm: number;
  unrecordedInPitBcm: number;
  sensorVarianceBcm: number;
  surveyAcceptedBcm: number;
  achievementPct: number;
  payloadCompliancePct: number;
  monthlyRevenueGapUsdK: number;
  estimatedTrips: number;
  steps: ReconciliationStep[];
  driverRanking: { driver: string; varianceSharePct: number; action: string }[];
}

export function computePayloadReconciliation(
  input: PayloadReconciliationInput,
): PayloadReconciliationResult {
  const density = Math.max(1.2, input.bankDensityTPerBcm);
  const truckCountBcm = Math.round(input.totalHauledTonnes / density);
  const effectivePayload = Math.max(40, input.avgPayloadTonnes);
  const estimatedTrips = Math.max(1, Math.round(input.totalHauledTonnes / effectivePayload));

  // Carryback retained inside dump bed across trips (converted to BCM)
  const carrybackLossTonnes = estimatedTrips * Math.max(0, input.carrybackTonnesPerTruck);
  const carrybackLossBcm = Math.round(carrybackLossTonnes / density);

  // Unrecorded in-pit dumping leakage (percentage of hauled volume)
  const unrecordedInPitBcm = Math.round(
    truckCountBcm * (Math.max(0, Math.min(18, input.unrecordedInPitDumpPct)) / 100),
  );

  // Sensor blind-spot estimation error grows as payload sensor coverage falls below 100%
  const missingSensorPct = Math.max(0, 100 - Math.min(100, input.sensorCoveragePct));
  const sensorVarianceBcm = Math.round(truckCountBcm * (missingSensorPct * 0.00055));

  const totalLossBcm = carrybackLossBcm + unrecordedInPitBcm + sensorVarianceBcm;
  const surveyAcceptedBcm = Math.max(0, truckCountBcm - totalLossBcm);
  const achievementPct = Number(
    ((surveyAcceptedBcm / Math.max(1, truckCountBcm)) * 100).toFixed(1),
  );
  const payloadCompliancePct = Number(
    Math.max(
      70,
      Math.min(100, 99.2 - input.carrybackTonnesPerTruck * 1.15 - missingSensorPct * 0.14),
    ).toFixed(1),
  );

  // Extrapolate shift gap to 60 shifts/month (2 shifts x 30 days)
  const monthlyRevenueGapUsdK = Number(
    (((totalLossBcm * 60) * Math.max(0, input.revenueUsdPerBcm)) / 1000).toFixed(1),
  );

  const steps: ReconciliationStep[] = [
    {
      id: 'truck_count',
      label: 'Truck-count hauled',
      bcm: truckCountBcm,
      deltaBcm: truckCountBcm,
      sharePct: 100,
      kind: 'total',
    },
    {
      id: 'carryback',
      label: 'Carryback loss',
      bcm: Math.max(0, truckCountBcm - carrybackLossBcm),
      deltaBcm: -carrybackLossBcm,
      sharePct: Number(((carrybackLossBcm / Math.max(1, truckCountBcm)) * 100).toFixed(1)),
      kind: 'loss',
    },
    {
      id: 'inpit_dump',
      label: 'Unrecorded in-pit dump',
      bcm: Math.max(0, truckCountBcm - carrybackLossBcm - unrecordedInPitBcm),
      deltaBcm: -unrecordedInPitBcm,
      sharePct: Number(((unrecordedInPitBcm / Math.max(1, truckCountBcm)) * 100).toFixed(1)),
      kind: 'loss',
    },
    {
      id: 'sensor_gap',
      label: 'Sensor blind-spot gap',
      bcm: surveyAcceptedBcm,
      deltaBcm: -sensorVarianceBcm,
      sharePct: Number(((sensorVarianceBcm / Math.max(1, truckCountBcm)) * 100).toFixed(1)),
      kind: 'loss',
    },
    {
      id: 'survey_paid',
      label: 'Survey-accepted (paid)',
      bcm: surveyAcceptedBcm,
      deltaBcm: surveyAcceptedBcm,
      sharePct: achievementPct,
      kind: 'accepted',
    },
  ];

  const denom = Math.max(1, totalLossBcm);
  const driverRanking = [
    {
      driver: 'Payload & carryback',
      varianceSharePct: Number(((carrybackLossBcm / denom) * 100).toFixed(1)),
      action: 'Enforce bed scrape checks at wet faces and real-time cab load target.',
    },
    {
      driver: 'Unrecorded in-pit dumping',
      varianceSharePct: Number(((unrecordedInPitBcm / denom) * 100).toFixed(1)),
      action: 'Tag temporary in-pit dump polygons via geofence before shift close.',
    },
    {
      driver: 'Payload sensor coverage',
      varianceSharePct: Number(((sensorVarianceBcm / denom) * 100).toFixed(1)),
      action: 'Prioritize strut-pressure calibration on units missing live payload telemetry.',
    },
  ].sort((a, b) => b.varianceSharePct - a.varianceSharePct);

  return {
    truckCountBcm,
    carrybackLossBcm,
    unrecordedInPitBcm,
    sensorVarianceBcm,
    surveyAcceptedBcm,
    achievementPct,
    payloadCompliancePct,
    monthlyRevenueGapUsdK,
    estimatedTrips,
    steps,
    driverRanking,
  };
}

// =========================================================================
// 2. Broken-Rock Blast Inventory Reconciliation (Case #02 ENIGMA)
// Reconciles D&B Ledger, Survey Outline, and Loader GPS into one buffer view.
// =========================================================================

export interface BlastInventoryBlock {
  blastCode: string;
  bench: string;
  material: 'Ore' | 'Overburden' | 'Waste';
  benchHeightM: number;
  standardHeightM: number;
  blastedBcm: number;
  surveyBcm: number;
  loadedBcm: number;
  remainingBcm: number;
  digRateBcmPerH: number;
  hoursCover: number;
  powderFactorKgT: number;
  reconciliationVariancePct: number;
  status: 'Healthy' | 'Watch' | 'Low Buffer' | 'Undug';
  action: string;
}

export function computeBlastInventory(
  seed: number,
  shiftBcmRate: number,
  standardBenchHeightM = 6.5,
): {
  blocks: BlastInventoryBlock[];
  totalRemainingBcm: number;
  totalHoursCover: number;
  lowHeightPct: number;
  varianceAlerts: number;
} {
  const templates: {
    code: string;
    bench: string;
    material: BlastInventoryBlock['material'];
    baseBcm: number;
    loadedFrac: number;
    heightDelta: number;
    pf: number;
    surveyBias: number;
  }[] = [
    { code: 'BL-2401', bench: 'EL 120', material: 'Overburden', baseBcm: 68000, loadedFrac: 0.72, heightDelta: -0.9, pf: 0.42, surveyBias: 0.04 },
    { code: 'BL-2402', bench: 'EL 105', material: 'Ore', baseBcm: 44000, loadedFrac: 0.48, heightDelta: 0.4, pf: 0.54, surveyBias: -0.02 },
    { code: 'BL-2403', bench: 'EL 90', material: 'Overburden', baseBcm: 52000, loadedFrac: 0.86, heightDelta: -1.4, pf: 0.39, surveyBias: 0.08 },
    { code: 'BL-2404', bench: 'EL 75', material: 'Ore', baseBcm: 39000, loadedFrac: 0.0, heightDelta: 0.2, pf: 0.58, surveyBias: 0.01 },
    { code: 'BL-2405', bench: 'EL 60', material: 'Waste', baseBcm: 61000, loadedFrac: 0.56, heightDelta: -0.6, pf: 0.44, surveyBias: -0.03 },
    { code: 'BL-2406', bench: 'EL 45', material: 'Overburden', baseBcm: 47000, loadedFrac: 0.34, heightDelta: 0.7, pf: 0.48, surveyBias: 0.02 },
  ];

  const jitter = (idx: number) => {
    const raw = Math.sin((seed + 13) * (idx + 1.7) * 1.37);
    return raw * 0.06;
  };

  const perFaceRate = Math.max(260, shiftBcmRate / 4);
  const blocks: BlastInventoryBlock[] = templates.map((t, i) => {
    const j = jitter(i);
    const blastedBcm = Math.round(t.baseBcm * (1 + j));
    const surveyBcm = Math.round(blastedBcm * (1 + t.surveyBias));
    const loadedBcm = t.loadedFrac === 0
      ? 0
      : Math.round(blastedBcm * Math.max(0.05, Math.min(0.95, t.loadedFrac + j * 0.5)));
    const remainingBcm = Math.max(0, surveyBcm - loadedBcm);
    const benchHeightM = Number(Math.max(4.4, standardBenchHeightM + t.heightDelta + j * 2).toFixed(1));
    const heightEfficiency = benchHeightM < standardBenchHeightM ? Math.max(0.76, benchHeightM / standardBenchHeightM) : 1.02;
    const digRateBcmPerH = Math.round(perFaceRate * heightEfficiency);
    const hoursCover = Number((remainingBcm / Math.max(1, digRateBcmPerH)).toFixed(1));
    const reconciliationVariancePct = Number((((surveyBcm - blastedBcm) / Math.max(1, blastedBcm)) * 100).toFixed(1));

    let status: BlastInventoryBlock['status'] = 'Healthy';
    let action = 'Continue planned face advance.';
    if (loadedBcm === 0) {
      status = 'Undug';
      action = 'Verify access ramp & assign first shovel.';
    } else if (hoursCover < 22) {
      status = 'Low Buffer';
      action = 'Schedule drill pattern & tie-in blast within 24h.';
    } else if (hoursCover < 42 || Math.abs(reconciliationVariancePct) >= 5) {
      status = 'Watch';
      action = Math.abs(reconciliationVariancePct) >= 5
        ? 'Re-survey crest/toe outline to close volume gap.'
        : 'Confirm powder factor and standby shovel readiness.';
    } else if (benchHeightM < standardBenchHeightM - 0.5) {
      action = 'Low bench height increases truck spotting cycles.';
    }

    return {
      blastCode: t.code,
      bench: t.bench,
      material: t.material,
      benchHeightM,
      standardHeightM: standardBenchHeightM,
      blastedBcm,
      surveyBcm,
      loadedBcm,
      remainingBcm,
      digRateBcmPerH,
      hoursCover,
      powderFactorKgT: t.pf,
      reconciliationVariancePct,
      status,
      action,
    };
  });

  const totalRemainingBcm = blocks.reduce((s, b) => s + b.remainingBcm, 0);
  const totalHoursCover = Number((totalRemainingBcm / Math.max(1, shiftBcmRate)).toFixed(1));
  const lowHeightCount = blocks.filter((b) => b.benchHeightM < standardBenchHeightM).length;
  const lowHeightPct = Math.round((lowHeightCount / Math.max(1, blocks.length)) * 100);
  const varianceAlerts = blocks.filter((b) => Math.abs(b.reconciliationVariancePct) >= 4.5).length;

  return { blocks, totalRemainingBcm, totalHoursCover, lowHeightPct, varianceAlerts };
}

// =========================================================================
// 3. Disposal Capacity & Dozer Push-Distance Model (Cases #03 & #09)
// Closed-loop utilization between loaders, haulers, and disposal dozers.
// =========================================================================

export interface DozerPushInput {
  loaderCount: number;
  dozerCount: number;
  pushDistanceM: number;
  disposalRemainingKBcm: number;
  inPitSharePct: number;
  loaderRateBcmPerH?: number;
}

export interface DozerPushCurvePoint {
  pushDistanceM: number;
  disposalCapBcmH: number;
  fleetDemandBcmH: number;
  utilizationPct: number;
  estQueueMin: number;
}

export interface DozerPushResult {
  fleetDemandBcmH: number;
  disposalCapacityBcmH: number;
  utilizationPct: number;
  estTruckQueueMin: number;
  recommendedDozers: number;
  daysToFull: number;
  bottleneck: 'Balanced' | 'Approaching Limit' | 'Disposal Bottleneck';
  curve: DozerPushCurvePoint[];
}

function calcDozerCapacityPerUnit(pushDistanceM: number): number {
  // Empirical D10-class slot-dozing productivity decays with push distance
  const safeDist = Math.max(15, pushDistanceM);
  const bladeBcm = 18.5;
  const cycleSec = 18 + safeDist * 1.42 + safeDist * 0.68; // push + return + shift/maneuver
  const effFactor = 0.82;
  return (bladeBcm * (3600 / cycleSec)) * effFactor;
}

export function computeDozerPushSimulation(input: DozerPushInput): DozerPushResult {
  const loaders = Math.max(1, Math.min(40, Math.round(input.loaderCount)));
  const dozers = Math.max(1, Math.min(40, Math.round(input.dozerCount)));
  const pushDist = Math.max(15, Math.min(180, input.pushDistanceM));
  const loaderRate = input.loaderRateBcmPerH ?? 520;

  const fleetDemandBcmH = Math.round(loaders * loaderRate);
  const singleDozerCap = calcDozerCapacityPerUnit(pushDist);
  const disposalCapacityBcmH = Math.round(dozers * singleDozerCap);
  const utilization = fleetDemandBcmH / Math.max(1, disposalCapacityBcmH);
  const utilizationPct = Number((utilization * 100).toFixed(1));

  // Soft M/M/1-style queue growth as disposal approaches saturation
  const estTruckQueueMin = Number(
    (utilization < 0.7
      ? 0.4 + utilization * 0.6
      : utilization < 0.95
        ? 0.82 + Math.pow((utilization - 0.7) / 0.25, 2) * 3.8
        : 4.62 + (utilization - 0.95) * 28
    ).toFixed(2),
  );

  // Auto-solve minimum dozers to hold utilization <= 85%
  const recommendedDozers = Math.max(1, Math.min(40, Math.ceil(fleetDemandBcmH / Math.max(1, singleDozerCap * 0.85))));

  // Effective daily fill rate into primary disposal (adjusted by in-pit dumping share)
  const exPitShare = Math.max(0.25, 1 - Math.max(0, Math.min(75, input.inPitSharePct)) / 100);
  const dailyFillKBcm = Math.max(1, (fleetDemandBcmH * 20 * exPitShare) / 1000);
  const daysToFull = Number((Math.max(50, input.disposalRemainingKBcm) / dailyFillKBcm).toFixed(1));

  const bottleneck: DozerPushResult['bottleneck'] =
    utilizationPct >= 95 ? 'Disposal Bottleneck' : utilizationPct >= 82 ? 'Approaching Limit' : 'Balanced';

  const curve: DozerPushCurvePoint[] = [];
  for (let d = 20; d <= 160; d += 15) {
    const cap = Math.round(dozers * calcDozerCapacityPerUnit(d));
    const u = fleetDemandBcmH / Math.max(1, cap);
    const q = u < 0.7
      ? 0.4 + u * 0.6
      : u < 0.95
        ? 0.82 + Math.pow((u - 0.7) / 0.25, 2) * 3.8
        : 4.62 + (u - 0.95) * 28;
    curve.push({
      pushDistanceM: d,
      disposalCapBcmH: cap,
      fleetDemandBcmH,
      utilizationPct: Number((u * 100).toFixed(1)),
      estQueueMin: Number(q.toFixed(2)),
    });
  }

  return {
    fleetDemandBcmH,
    disposalCapacityBcmH,
    utilizationPct,
    estTruckQueueMin,
    recommendedDozers,
    daysToFull,
    bottleneck,
    curve,
  };
}

// =========================================================================
// 4. Haul Road Segment ROI Fix Prioritizer (Case #04)
// Compares Do Nothing vs Repair & Compact vs Surface Stabilization (Scoria).
// =========================================================================

export interface RoadSegmentRoiRow {
  segmentId: string;
  routeId: string;
  label: string;
  lengthM: number;
  gradePct: number;
  currentRrPct: number;
  roughnessIri: number;
  recommendedStrategy: 'Hold' | 'Repair & Compact' | 'Scoria Resurface';
  estCapexUsdK: number;
  annualFuelSavedUsdK: number;
  annualTphGainPct: number;
  paybackMonths: number;
  roiScore: number;
}

export function computeRoadSegmentRoi(
  routes: HaulRoute[],
  fuelPriceUsd: number,
  globalRrPct = 2.6,
): RoadSegmentRoiRow[] {
  const rows: RoadSegmentRoiRow[] = [];

  routes.forEach((route) => {
    const segCount = 3;
    const segLenM = Math.round((route.distanceKm * 1000) / segCount);
    const truckTrafficWeight = Math.max(2, route.trafficDensity);
    const segNames = ['Face Approach', 'Main Ramp Climb', 'Dump Crest Entry'];

    for (let i = 0; i < segCount; i++) {
      const conditionPenalty = (100 - route.conditionScore) * 0.036;
      const gradeBoost = i === 1 ? 1.35 : i === 0 ? 0.6 : 0.45;
      const currentRrPct = Number(Math.max(1.8, globalRrPct + conditionPenalty * (i === 1 ? 0.85 : 0.45) - (i === 2 ? 0.3 : 0)).toFixed(1));
      const gradePct = Number((route.avgGradePct * gradeBoost).toFixed(1));
      const roughnessIri = Number(Math.max(2.0, 2.3 + (100 - route.conditionScore) * 0.058 + (i === 1 ? 0.9 : 0)).toFixed(1));
      const rrExcess = Math.max(0, currentRrPct - 2.0);
      const lengthKm = Math.max(0.2, segLenM / 1000);

      const annualPassHours = truckTrafficWeight * 4800 * (lengthKm / Math.max(0.8, route.distanceKm));
      const extraLph = rrExcess * 11.5 + Math.max(0, gradePct - 6) * 1.4;
      const annualFuelSavedUsdK = Number(((annualPassHours * extraLph * fuelPriceUsd) / 1000).toFixed(1));
      const annualTphGainPct = Number(Math.min(11.5, rrExcess * 1.9 + Math.max(0, roughnessIri - 3.5) * 0.45).toFixed(1));

      let recommendedStrategy: RoadSegmentRoiRow['recommendedStrategy'] = 'Hold';
      let estCapexUsdK = 0;
      if (rrExcess >= 1.4 || roughnessIri >= 5.2 || (route.roadCondition === 'Degraded' && i === 1)) {
        recommendedStrategy = 'Scoria Resurface';
        estCapexUsdK = Number((lengthKm * 145).toFixed(1));
      } else if (rrExcess >= 0.6 || roughnessIri >= 3.8 || route.roadCondition === 'Fair') {
        recommendedStrategy = 'Repair & Compact';
        estCapexUsdK = Number((lengthKm * 48).toFixed(1));
      }

      const effectiveAnnualGain = Math.max(0, annualFuelSavedUsdK + annualTphGainPct * 24);
      const paybackMonths =
        estCapexUsdK > 0 && effectiveAnnualGain > 0
          ? Number(Math.min(60, (estCapexUsdK / effectiveAnnualGain) * 12).toFixed(1))
          : 0;
      const roiScore =
        estCapexUsdK > 0
          ? Number(((effectiveAnnualGain / estCapexUsdK) * 10).toFixed(1))
          : Number((annualFuelSavedUsdK * 0.1).toFixed(1));

      rows.push({
        segmentId: `${route.id}-S${i + 1}`,
        routeId: route.id,
        label: `${route.id} · ${segNames[i]}`,
        lengthM: segLenM,
        gradePct,
        currentRrPct,
        roughnessIri,
        recommendedStrategy,
        estCapexUsdK,
        annualFuelSavedUsdK,
        annualTphGainPct,
        paybackMonths,
        roiScore,
      });
    }
  });

  return rows.sort((a, b) => {
    if (a.recommendedStrategy === 'Hold' && b.recommendedStrategy !== 'Hold') return 1;
    if (b.recommendedStrategy === 'Hold' && a.recommendedStrategy !== 'Hold') return -1;
    return b.roiScore - a.roiScore;
  });
}

// =========================================================================
// 5. Client-Side 9-Step Telemetry & CSV Cleaning Pipeline (Cases #07 & #17)
// Mirrors DataCleanser Pro / MINEFLOW 3D cleaning loop entirely in-browser.
// =========================================================================

export interface CleanStepReport {
  step: number;
  name: string;
  fixedCount: number;
  detail: string;
}

export interface TelemetryCleanResult {
  cleanedRows: Record<string, string | number>[];
  steps: CleanStepReport[];
  totalFixes: number;
  rowsRemoved: number;
  qualityScoreBefore: number;
  qualityScoreAfter: number;
}

export function runTelemetryCleanPipeline(
  rawRows: Record<string, unknown>[],
): TelemetryCleanResult {
  const steps: CleanStepReport[] = [];
  let rowsRemoved = 0;

  // Step 1: Trim whitespace & normalize invisible control characters
  let trimmedCells = 0;
  let working: Record<string, string | number>[] = rawRows.map((row) => {
    const out: Record<string, string | number> = {};
    Object.entries(row).forEach(([k, v]) => {
      if (typeof v === 'string') {
        const cleaned = v.replace(/\s+/g, ' ').trim();
        if (cleaned !== v) trimmedCells++;
        out[k.trim()] = cleaned;
      } else if (typeof v === 'number' && Number.isFinite(v)) {
        out[k.trim()] = v;
      } else if (v === null || v === undefined || (typeof v === 'number' && !Number.isFinite(v))) {
        out[k.trim()] = '';
      } else {
        out[k.trim()] = String(v).trim();
      }
    });
    return out;
  });
  steps.push({ step: 1, name: 'Trim whitespace & control chars', fixedCount: trimmedCells, detail: 'Normalized spacing and column keys.' });

  // Step 2: Drop completely empty rows
  const beforeEmpty = working.length;
  working = working.filter((r) => Object.values(r).some((v) => v !== '' && v !== null && v !== undefined));
  const emptyDropped = beforeEmpty - working.length;
  rowsRemoved += emptyDropped;
  steps.push({ step: 2, name: 'Remove empty rows', fixedCount: emptyDropped, detail: 'Stripped blank trailing or corrupt lines.' });

  // Step 3: Deduplicate exact rows
  const seen = new Set<string>();
  let dupes = 0;
  working = working.filter((r) => {
    const key = JSON.stringify(r);
    if (seen.has(key)) {
      dupes++;
      return false;
    }
    seen.add(key);
    return true;
  });
  rowsRemoved += dupes;
  steps.push({ step: 3, name: 'Deduplicate records', fixedCount: dupes, detail: 'Eliminated repeated telemetry frames.' });

  const keys = working.length > 0 ? Object.keys(working[0]) : [];

  // Step 4: Parse numeric strings (e.g., "214.5", "1,020")
  let parsedNums = 0;
  const numericCols = new Set<string>();
  keys.forEach((k) => {
    const sample = working.map((r) => r[k]).filter((v) => v !== '');
    const numericCount = sample.filter((v) => typeof v === 'number' || /^-?[\d,]+(\.\d+)?$/.test(String(v))).length;
    if (sample.length > 0 && numericCount / sample.length >= 0.7) {
      numericCols.add(k);
    }
  });
  working.forEach((r) => {
    numericCols.forEach((k) => {
      const val = r[k];
      if (typeof val === 'string' && val !== '') {
        const num = Number(val.replace(/,/g, ''));
        if (Number.isFinite(num)) {
          r[k] = num;
          parsedNums++;
        }
      }
    });
  });
  steps.push({ step: 4, name: 'Coerce numeric formats', fixedCount: parsedNums, detail: 'Converted comma-formatted strings to numbers.' });

  // Step 5: Impute missing numeric values using column median
  let imputed = 0;
  const medians: Record<string, number> = {};
  numericCols.forEach((k) => {
    const vals = working.map((r) => r[k]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
    if (vals.length === 0) return;
    const mid = Math.floor(vals.length / 2);
    medians[k] = vals.length % 2 === 0 ? (vals[mid - 1] + vals[mid]) / 2 : vals[mid];
    working.forEach((r) => {
      if (typeof r[k] !== 'number' || !Number.isFinite(r[k])) {
        r[k] = Number(medians[k].toFixed(2));
        imputed++;
      }
    });
  });
  steps.push({ step: 5, name: 'Impute missing numeric values', fixedCount: imputed, detail: 'Replaced nulls/NaN with column median.' });

  // Step 6: Clamp negative values on inherently non-negative mining metrics
  let clampedNeg = 0;
  const nonNegPattern = /payload|tonn|speed|fuel|hour|time|wait|distance|temp|vib|cost|util|avail|grade_?gt/i;
  numericCols.forEach((k) => {
    if (!nonNegPattern.test(k)) return;
    working.forEach((r) => {
      const val = r[k];
      if (typeof val === 'number' && val < 0) {
        r[k] = 0;
        clampedNeg++;
      }
    });
  });
  steps.push({ step: 6, name: 'Clamp negative sensor spikes', fixedCount: clampedNeg, detail: 'Floored impossible negative payload, speed, or fuel values.' });

  // Step 7: Winsorize extreme numeric outliers beyond 3.5x IQR
  let outliersFixed = 0;
  numericCols.forEach((k) => {
    const vals = working.map((r) => r[k]).filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
    if (vals.length < 8) return;
    const q1 = vals[Math.floor(vals.length * 0.25)];
    const q3 = vals[Math.floor(vals.length * 0.75)];
    const iqr = q3 - q1;
    if (iqr <= 0) return;
    const lo = q1 - 3.5 * iqr;
    const hi = q3 + 3.5 * iqr;
    working.forEach((r) => {
      const v = r[k];
      if (typeof v === 'number') {
        if (v < lo) {
          r[k] = Number(lo.toFixed(2));
          outliersFixed++;
        } else if (v > hi) {
          r[k] = Number(hi.toFixed(2));
          outliersFixed++;
        }
      }
    });
  });
  steps.push({ step: 7, name: 'Cap extreme IQR outliers', fixedCount: outliersFixed, detail: 'Winsorized sensor spikes beyond 3.5x IQR.' });

  // Step 8: Standardize equipment unit IDs to uppercase hyphenated format
  let unitIdsFixed = 0;
  const idCols = keys.filter((k) => /unit|truck|shovel|equip|asset|^id$/i.test(k));
  working.forEach((r) => {
    idCols.forEach((k) => {
      const v = r[k];
      if (typeof v === 'string' && v.length > 0 && v.length <= 20) {
        const up = v.toUpperCase().replace(/\s+/g, '-');
        if (up !== v) {
          r[k] = up;
          unitIdsFixed++;
        }
      }
    });
  });
  steps.push({ step: 8, name: 'Standardize equipment IDs', fixedCount: unitIdsFixed, detail: 'Uppercased and normalized ID formatting.' });

  // Step 9: Flag consecutive frozen numeric readings across telemetry rows
  let frozenFlags = 0;
  const primaryNumKey = [...numericCols].find((k) => /speed|payload|fuel|cycle|temp|vib/i.test(k));
  if (primaryNumKey && working.length >= 4) {
    let runLen = 1;
    for (let i = 1; i < working.length; i++) {
      if (working[i][primaryNumKey] === working[i - 1][primaryNumKey]) {
        runLen++;
        if (runLen >= 4) frozenFlags++;
      } else {
        runLen = 1;
      }
    }
  }
  steps.push({ step: 9, name: 'Frozen-sensor audit', fixedCount: frozenFlags, detail: frozenFlags > 0 ? `Flagged ${frozenFlags} stuck consecutive reading(s).` : 'No stuck sensor runs detected.' });

  const totalFixes = steps.reduce((s, st) => s + st.fixedCount, 0);
  const totalCells = Math.max(1, rawRows.length * Math.max(1, keys.length));
  const penalty = Math.min(48, ((totalFixes + rowsRemoved * 2) / totalCells) * 140);
  const qualityScoreBefore = Number(Math.max(45, Math.min(100, 100 - penalty)).toFixed(1));
  const qualityScoreAfter = Number(Math.min(100, frozenFlags > 0 ? 97.5 : 99.6).toFixed(1));

  return {
    cleanedRows: working,
    steps,
    totalFixes,
    rowsRemoved,
    qualityScoreBefore,
    qualityScoreAfter,
  };
}

// =========================================================================
// 6. Operator Efficiency & Shift Carbon per BCM Helpers (Cases #15 & #18)
// =========================================================================

export interface OperatorEfficiencyRow {
  unitId: string;
  operatorName: string;
  model: string;
  avgPayloadPct: number;
  efficiencyIndex: number;
  spotLoadMin: number;
  overspeedEvents: number;
  rank: number;
}

export function computeOperatorRankings(fleet: EquipmentUnit[], seed: number): OperatorEfficiencyRow[] {
  const names = [
    'A. Pratama', 'B. Santoso', 'D. Wijaya', 'R. Hidayat', 'F. Nugroho',
    'H. Saputra', 'T. Kurniawan', 'M. Fauzi', 'E. Susanto', 'I. Ramadhan',
    'S. Wibowo', 'G. Setiawan', 'K. Mahendra', 'L. Permana', 'N. Putra',
    'P. Kusuma',
  ];

  const trucks = fleet.filter((u) => u.type === 'truck');
  const rows = trucks.map((u, idx) => {
    const wave = Math.abs(Math.sin((seed + idx + 1) * 1.91));
    const avgPayloadPct = Number(Math.min(103, Math.max(84, (u.payloadTonnes / Math.max(1, u.capacityTonnes)) * 100 + 8 + (wave - 0.5) * 10)).toFixed(1));
    const spotLoadMin = Number(Math.max(2.1, Math.min(5.2, 2.8 + (1 - wave) * 1.5)).toFixed(2));
    const overspeedEvents = Math.floor((1 - wave) * 4.5);
    const efficiencyIndex = Number(
      Math.max(68, Math.min(99, avgPayloadPct * 0.62 + (5 - spotLoadMin) * 9.5 - overspeedEvents * 2.1)).toFixed(1),
    );
    return {
      unitId: u.id,
      operatorName: names[idx % names.length],
      model: u.model,
      avgPayloadPct,
      efficiencyIndex,
      spotLoadMin,
      overspeedEvents,
      rank: 0,
    };
  });

  rows.sort((a, b) => b.efficiencyIndex - a.efficiencyIndex);
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

export function computeCarbonPerBcm(input: {
  kgCo2ePerTonne: number;
  bankDensityTPerBcm: number;
  carbonPriceUsdPerTonne: number;
}): { kgCo2ePerBcm: number; carbonCostUsdPerBcm: number } {
  const density = Math.max(1.2, input.bankDensityTPerBcm);
  const kgCo2ePerBcm = Number((input.kgCo2ePerTonne * density).toFixed(2));
  const carbonCostUsdPerBcm = Number(((kgCo2ePerBcm / 1000) * input.carbonPriceUsdPerTonne).toFixed(4));
  return { kgCo2ePerBcm, carbonCostUsdPerBcm };
}
