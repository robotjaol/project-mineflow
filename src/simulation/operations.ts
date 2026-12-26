import type {
  ComponentRulItem,
  EquipmentUnit,
  RoadHazardKind,
  ScenarioEvaluation,
  SegmentHazard,
  WeatherMode,
} from '../types/mine';

export interface WeatherEffect {
  mode: WeatherMode;
  label: string;
  speedMultiplier: number;
  rrDeltaPct: number;
  fogMultiplier: number;
  dustMultiplier: number;
  roadWetness: number; // 0 dry -> 1 soaked/glossy
  rainOpacity: number;
  description: string;
}

export const WEATHER_EFFECTS: Record<WeatherMode, WeatherEffect> = {
  clear: {
    mode: 'clear',
    label: 'Clear',
    speedMultiplier: 1.0,
    rrDeltaPct: 0,
    fogMultiplier: 1.0,
    dustMultiplier: 1.0,
    roadWetness: 0,
    rainOpacity: 0,
    description: 'Dry compacted ramps, full sightlines, normal rolling resistance.',
  },
  overcast: {
    mode: 'overcast',
    label: 'Overcast',
    speedMultiplier: 0.96,
    rrDeltaPct: 0.3,
    fogMultiplier: 1.25,
    dustMultiplier: 0.65,
    roadWetness: 0.25,
    rainOpacity: 0,
    description: 'Cool ambient air with light mist and suppressed haul dust.',
  },
  rain: {
    mode: 'rain',
    label: 'Rain',
    speedMultiplier: 0.82,
    rrDeltaPct: 1.4,
    fogMultiplier: 1.7,
    dustMultiplier: 0.2,
    roadWetness: 0.78,
    rainOpacity: 0.45,
    description: 'Wet slick haul roads, reduced braking traction, and active rainfall.',
  },
  storm: {
    mode: 'storm',
    label: 'Storm',
    speedMultiplier: 0.64,
    rrDeltaPct: 2.6,
    fogMultiplier: 2.35,
    dustMultiplier: 0.08,
    roadWetness: 1.0,
    rainOpacity: 0.78,
    description: 'Heavy tropical squall with low visibility and strict ramp speed caps.',
  },
};

export interface HazardPreset {
  kind: RoadHazardKind;
  label: string;
  speedCapKmh: number;
  rrPenaltyPct: number;
  colorHex: number;
  badgeColor: string;
  description: string;
}

export const HAZARD_PRESETS: Record<RoadHazardKind, HazardPreset> = {
  wet_slip: {
    kind: 'wet_slip',
    label: 'Wet Slip',
    speedCapKmh: 22,
    rrPenaltyPct: 1.8,
    colorHex: 0x38bdf8,
    badgeColor: '#0284C7',
    description: 'Standing water / slick mud patch requiring reduced braking speed.',
  },
  rockfall: {
    kind: 'rockfall',
    label: 'Rockfall',
    speedCapKmh: 12,
    rrPenaltyPct: 2.4,
    colorHex: 0xef4444,
    badgeColor: '#DC2626',
    description: 'Loose bench rock encroaching on haul lane pending dozer cleanup.',
  },
  speed_zone: {
    kind: 'speed_zone',
    label: 'Speed Zone 20',
    speedCapKmh: 20,
    rrPenaltyPct: 0.4,
    colorHex: 0xf59e0b,
    badgeColor: '#D97706',
    description: 'Temporary 20 km/h traffic control corridor near crew or intersection.',
  },
  grading: {
    kind: 'grading',
    label: 'Road Grading',
    speedCapKmh: 18,
    rrPenaltyPct: 0.8,
    colorHex: 0xeab308,
    badgeColor: '#CA8A04',
    description: 'Active motor grader reshaping crown and drainage berms.',
  },
};

export function computeSegmentSpeedMultiplier(
  progress: number,
  segCount: number,
  routeId: string,
  segmentHazards: Record<string, SegmentHazard>,
  weatherMode: WeatherMode,
): { multiplier: number; activeHazard: SegmentHazard | null } {
  const safeProg = ((progress % 1) + 1) % 1;
  const segIndex = Math.min(segCount, Math.floor(safeProg * segCount) + 1);
  const segId = `${routeId}-S${segIndex}`;
  const hazard = segmentHazards[segId] ?? null;

  const weatherMult = WEATHER_EFFECTS[weatherMode].speedMultiplier;
  if (!hazard) {
    return { multiplier: weatherMult, activeHazard: null };
  }
  const hazardMult = Math.min(1.0, Math.max(0.28, hazard.speedCapKmh / 40));
  return {
    multiplier: Number((weatherMult * hazardMult).toFixed(3)),
    activeHazard: hazard,
  };
}

export function computeComponentRulSchedule(fleet: EquipmentUnit[]): ComponentRulItem[] {
  const componentDefs: {
    component: ComponentRulItem['component'];
    baseLifeH: number;
    downtimeH: number;
    wearWeight: (u: EquipmentUnit) => number;
  }[] = [
    {
      component: 'Engine',
      baseLifeH: 18000,
      downtimeH: 24,
      wearWeight: (u) => 1 + Math.max(0, u.coolantTempC - 86) * 0.032 + Math.max(0, 75 - u.oilConditionPct) * 0.008,
    },
    {
      component: 'Hydraulic Pump',
      baseLifeH: 12000,
      downtimeH: 14,
      wearWeight: (u) => 1 + Math.max(0, u.vibrationMmS - 3.0) * 0.08 + Math.max(0, u.hydraulicTempC - 74) * 0.02,
    },
    {
      component: 'Transmission',
      baseLifeH: 14500,
      downtimeH: 18,
      wearWeight: (u) => 1 + Math.max(0, 72 - u.oilConditionPct) * 0.014,
    },
    {
      component: 'Tires',
      baseLifeH: 4800,
      downtimeH: 5,
      wearWeight: (u) => (u.type === 'truck' || u.type === 'grader' || u.type === 'support' ? 1.15 : 0.4),
    },
    {
      component: 'Final Drive',
      baseLifeH: 16000,
      downtimeH: 16,
      wearWeight: (u) => 1 + Math.max(0, u.vibrationMmS - 3.5) * 0.09,
    },
  ];

  const items: ComponentRulItem[] = [];
  fleet.forEach((u) => {
    const primaryDefs =
      u.type === 'excavator'
        ? componentDefs.filter((d) => d.component !== 'Tires')
        : componentDefs;

    primaryDefs.forEach((def) => {
      const wear = def.wearWeight(u);
      const effectiveUsed = (u.engineHours % def.baseLifeH) * Math.min(1.55, Math.max(0.7, wear));
      const remainingHours = Math.max(18, Math.round(def.baseLifeH - effectiveUsed));
      const lifePct = Number(Math.max(2, Math.min(99, (remainingHours / def.baseLifeH) * 100)).toFixed(1));

      let urgency: ComponentRulItem['urgency'] = 'Nominal';
      let recommendedWindow = 'Next 30 days';
      if (remainingHours <= 220 || lifePct <= 10) {
        urgency = 'Critical';
        recommendedWindow = 'Immediate (0-24h)';
      } else if (remainingHours <= 600 || lifePct <= 20) {
        urgency = 'Urgent';
        recommendedWindow = 'This week (48-96h)';
      } else if (remainingHours <= 1400 || lifePct <= 35) {
        urgency = 'Watch';
        recommendedWindow = 'Next 14 days';
      }

      items.push({
        id: `${u.id}-${def.component.replace(/\s+/g, '-').toLowerCase()}`,
        unitId: u.id,
        model: u.model,
        component: def.component,
        remainingHours,
        lifePct,
        urgency,
        recommendedWindow,
        estimatedDowntimeH: def.downtimeH,
      });
    });
  });

  return items.sort((a, b) => a.remainingHours - b.remainingHours);
}

export interface ScenarioWinnerMap {
  bestTphId: string;
  lowestCycleId: string;
  lowestWaitId: string;
  lowestFuelId: string;
  lowestCostId: string;
  highestUtilId: string;
  highestMarginId: string;
}

export function findScenarioWinners(evals: ScenarioEvaluation[]): ScenarioWinnerMap {
  if (evals.length === 0) {
    return {
      bestTphId: '',
      lowestCycleId: '',
      lowestWaitId: '',
      lowestFuelId: '',
      lowestCostId: '',
      highestUtilId: '',
      highestMarginId: '',
    };
  }
  const maxBy = (fn: (e: ScenarioEvaluation) => number) =>
    evals.reduce((best, cur) => (fn(cur) > fn(best) ? cur : best), evals[0]).scenarioId;
  const minBy = (fn: (e: ScenarioEvaluation) => number) =>
    evals.reduce((best, cur) => (fn(cur) < fn(best) ? cur : best), evals[0]).scenarioId;

  return {
    bestTphId: maxBy((e) => e.productionTph),
    lowestCycleId: minBy((e) => e.avgCycleTimeMin),
    lowestWaitId: minBy((e) => e.avgWaitTimeMin),
    lowestFuelId: minBy((e) => e.fuelPerTonne),
    lowestCostId: minBy((e) => e.costPerTonneUsd),
    highestUtilId: maxBy((e) => e.utilizationPct),
    highestMarginId: maxBy((e) => e.netMarginPerTonneUsd),
  };
}

// =========================================================================
// Autonomous Haulage System (AHS) Simulation Profile
// =========================================================================

export interface AhsSimulationProfile {
  enabled: boolean;
  label: string;
  speedMultiplier: number;
  fatigueFactor: number; // 1.0 = normal manned fatigue drift, 0.18 = minimal AHS drift
  shiftChangeLossPct: number;
  fuelEfficiencyMultiplier: number;
  costMultiplier: number;
  safetyRiskIndex: number; // 0-100 lower is safer
  queueHeadwayScale: number; // tighter safe spacing in autonomous convoy
  utilizationBonusPct: number;
  availabilityBonusPct: number;
}

export const AHS_PROFILES: Record<'manned' | 'autonomous', AhsSimulationProfile> = {
  manned: {
    enabled: false,
    label: 'Manned Fleet',
    speedMultiplier: 1.0,
    fatigueFactor: 1.0,
    shiftChangeLossPct: 6.4,
    fuelEfficiencyMultiplier: 1.0,
    costMultiplier: 1.0,
    safetyRiskIndex: 38,
    queueHeadwayScale: 1.0,
    utilizationBonusPct: 0,
    availabilityBonusPct: 0,
  },
  autonomous: {
    enabled: true,
    label: 'Autonomous (AHS)',
    speedMultiplier: 1.11,
    fatigueFactor: 0.18,
    shiftChangeLossPct: 1.1,
    fuelEfficiencyMultiplier: 0.935,
    costMultiplier: 0.89,
    safetyRiskIndex: 14,
    queueHeadwayScale: 0.78,
    utilizationBonusPct: 5.8,
    availabilityBonusPct: 2.6,
  },
};

export function applyOperationalModifiersToSnapshot(
  base: import('../types/mine').OperationalSnapshot,
  ahsMode: boolean,
  scheduledPmCount: number,
  heldUnitCount: number,
  weatherMode: WeatherMode,
  trolleyAssistEnabled = false,
  tkphGovernorEnabled = false,
): import('../types/mine').OperationalSnapshot {
  const ahs = ahsMode ? AHS_PROFILES.autonomous : AHS_PROFILES.manned;
  const wEff = WEATHER_EFFECTS[weatherMode];

  const pmAvailImpact = Math.min(8, scheduledPmCount * 0.9);
  const holdAvailImpact = Math.min(18, heldUnitCount * 2.8);
  const govAvailBonus = tkphGovernorEnabled ? 1.2 : 0;
  const operationalAvailabilityPct = Number(
    Math.max(58, Math.min(98.5, base.operationalAvailabilityPct + ahs.availabilityBonusPct + govAvailBonus - pmAvailImpact - holdAvailImpact)).toFixed(1),
  );

  const trolleySpeedMult = trolleyAssistEnabled ? 1.04 : 1.0;
  const govSpeedMult = tkphGovernorEnabled ? 0.965 : 1.0;
  const effectiveSpeedMult = ahs.speedMultiplier * wEff.speedMultiplier * trolleySpeedMult * govSpeedMult;
  const activeTrucks = Math.max(2, base.activeTrucks - Math.min(base.activeTrucks - 2, heldUnitCount));
  const truckRatio = activeTrucks / Math.max(1, base.activeTrucks);
  const tphMult = effectiveSpeedMult * truckRatio * (1 - scheduledPmCount * 0.012);

  const tonnesPerHour = Math.round(base.tonnesPerHour * tphMult);
  const totalMaterialMoved = Math.round(base.totalMaterialMoved * tphMult);
  const avgCycleTimeMin = Number((base.avgCycleTimeMin / Math.max(0.55, effectiveSpeedMult)).toFixed(2));
  const avgQueueWaitMin = Number(Math.max(0.25, base.avgQueueWaitMin * (ahsMode ? 0.72 : 1.0) * (1 + (1 - wEff.speedMultiplier) * 0.65)).toFixed(2));
  const fleetUtilizationPct = Number(
    Math.max(45, Math.min(97, base.fleetUtilizationPct + ahs.utilizationBonusPct - heldUnitCount * 2.1)).toFixed(1),
  );
  const trolleyFuelMult = trolleyAssistEnabled ? 0.78 : 1.0;
  const govFuelMult = tkphGovernorEnabled ? 0.97 : 1.0;
  const fuelPerTonne = Number((base.fuelPerTonne * ahs.fuelEfficiencyMultiplier * trolleyFuelMult * govFuelMult * (1 + wEff.rrDeltaPct * 0.025)).toFixed(3));
  const fuelConsumptionLiters = Math.round(totalMaterialMoved * fuelPerTonne);
  const pmWorkshopCostFactor = 1 + scheduledPmCount * 0.018 + heldUnitCount * 0.026;
  const trolleyCostMult = trolleyAssistEnabled ? 0.94 : 1.0;
  const govCostMult = tkphGovernorEnabled ? 0.975 : 1.0;
  const costPerTonneUsd = Number((base.costPerTonneUsd * ahs.costMultiplier * trolleyCostMult * govCostMult * pmWorkshopCostFactor / Math.max(0.7, wEff.speedMultiplier)).toFixed(2));
  const productionAchievementPct = Number(((totalMaterialMoved / Math.max(1, base.plannedMaterialMoved)) * 100).toFixed(1));

  return {
    ...base,
    totalMaterialMoved,
    tonnesPerHour,
    activeTrucks,
    fleetUtilizationPct,
    avgCycleTimeMin,
    avgQueueWaitMin,
    productionAchievementPct,
    fuelConsumptionLiters,
    fuelPerTonne,
    operationalAvailabilityPct,
    costPerTonneUsd,
  };
}

// =========================================================================
// 3D Geological Ore Grade Block Model (muted earth-to-gold gradient)
// =========================================================================

export function generateOreBlockModel(benchCount: number): import('../types/mine').OreBlockCell[] {
  const blocks: import('../types/mine').OreBlockCell[] = [];
  const step = 13;
  const range = 52;
  let idNum = 1;

  for (let x = -range; x <= range; x += step) {
    for (let z = -range; z <= range; z += step) {
      const dist = Math.hypot(x / 1.12, z / 0.9);
      if (dist < 14 || dist > 58) continue;

      const benchIdx = Math.min(Math.max(1, benchCount), Math.max(1, Math.floor((dist - 12) / 9)));
      const y = -16 + (dist - 14) * 0.58;
      // Deterministic spatial ore deposit wave (high-grade lens in SE & NW quadrants)
      const lensA = Math.exp(-(((x - 22) ** 2 + (z - 18) ** 2) / 520));
      const lensB = Math.exp(-(((x + 26) ** 2 + (z + 12) ** 2) / 620));
      const noise = Math.abs(Math.sin(x * 0.17 + z * 0.13) * Math.cos(x * 0.09 - z * 0.19));
      const gradeGt = Number(Math.min(2.4, Math.max(0.08, 0.18 + lensA * 1.65 + lensB * 1.35 + noise * 0.55)).toFixed(2));
      const rockType: import('../types/mine').OreBlockCell['rockType'] =
        gradeGt >= 1.2 ? 'Sulfide' : gradeGt >= 0.75 ? 'Transition' : gradeGt >= 0.4 ? 'Oxide' : 'Waste Shale';
      const tonnes = Math.round(14500 + noise * 6500);

      blocks.push({
        id: `BLK-${String(idNum++).padStart(3, '0')}`,
        benchLevel: `B${benchIdx} (${Math.round(y)}m)`,
        x,
        y,
        z,
        gradeGt,
        tonnes,
        rockType,
      });
    }
  }
  return blocks;
}

export function classifyOreBlock(
  gradeGt: number,
  cutoffGt: number,
): { colorHex: number; cssColor: string; label: 'Waste' | 'Marginal' | 'Medium Ore' | 'High Grade'; isOre: boolean; opacity: number } {
  if (gradeGt < cutoffGt) {
    return {
      colorHex: 0x6b5d4d,
      cssColor: '#6B5D4D',
      label: 'Waste',
      isOre: false,
      opacity: 0.28,
    };
  }
  if (gradeGt < cutoffGt + 0.35) {
    return {
      colorHex: 0x8f7a58,
      cssColor: '#8F7A58',
      label: 'Marginal',
      isOre: true,
      opacity: 0.62,
    };
  }
  if (gradeGt < cutoffGt + 0.75) {
    return {
      colorHex: 0xb89352,
      cssColor: '#B89352',
      label: 'Medium Ore',
      isOre: true,
      opacity: 0.76,
    };
  }
  return {
    colorHex: 0xd4a942,
    cssColor: '#D4A942',
    label: 'High Grade',
    isOre: true,
    opacity: 0.88,
  };
}

export function computeBlockModelSummary(
  blocks: import('../types/mine').OreBlockCell[],
  cutoffGt: number,
): {
  oreBlocks: number;
  wasteBlocks: number;
  oreTonnes: number;
  wasteTonnes: number;
  stripRatio: number;
  avgOreGradeGt: number;
} {
  let oreBlocks = 0;
  let wasteBlocks = 0;
  let oreTonnes = 0;
  let wasteTonnes = 0;
  let weightedGradeSum = 0;

  blocks.forEach((b) => {
    if (b.gradeGt >= cutoffGt) {
      oreBlocks++;
      oreTonnes += b.tonnes;
      weightedGradeSum += b.gradeGt * b.tonnes;
    } else {
      wasteBlocks++;
      wasteTonnes += b.tonnes;
    }
  });

  return {
    oreBlocks,
    wasteBlocks,
    oreTonnes,
    wasteTonnes,
    stripRatio: oreTonnes > 0 ? Number((wasteTonnes / oreTonnes).toFixed(2)) : 0,
    avgOreGradeGt: oreTonnes > 0 ? Number((weightedGradeSum / oreTonnes).toFixed(2)) : 0,
  };
}

// =========================================================================
// Maintenance Bay Gantt Schedule (7-day rolling timeline)
// =========================================================================

export function computeMaintenanceGantt(
  scheduledPms: import('../types/mine').ScheduledPmRecord[],
  rulItems: ComponentRulItem[],
): import('../types/mine').MaintenanceGanttTask[] {
  const bays: import('../types/mine').MaintenanceGanttTask['bay'][] = [
    'Bay 1 (Heavy)',
    'Bay 2 (PM Lube)',
    'Bay 3 (Tyre & Hyd)',
  ];
  const tasks: import('../types/mine').MaintenanceGanttTask[] = [];
  const bayCursor = [0, 0, 0];

  scheduledPms.forEach((pm, idx) => {
    const bayIdx = pm.component === 'Tires' || pm.component === 'Hydraulic Pump' ? 2 : pm.component === 'Engine' || pm.component === 'Transmission' ? 0 : idx % 3;
    const dur = pm.component === 'Tires' ? 1 : pm.component === 'Engine' ? 2 : 1;
    const startDay = Math.min(6, bayCursor[bayIdx]);
    bayCursor[bayIdx] = Math.min(6, startDay + dur);
    tasks.push({
      id: pm.id,
      unitId: pm.unitId,
      component: pm.component,
      bay: bays[bayIdx],
      startDay,
      durationDays: Math.min(dur, 7 - startDay),
      urgency: 'Urgent',
      status: 'Scheduled',
    });
  });

  const bayRecCount = [0, 0, 0];
  rulItems
    .filter((r) => !scheduledPms.some((p) => p.unitId === r.unitId && p.component === r.component))
    .forEach((r) => {
      const bayIdx =
        r.component === 'Tires' || r.component === 'Hydraulic Pump'
          ? 2
          : r.component === 'Engine' || r.component === 'Transmission'
            ? 0
            : 1;
      if (bayRecCount[bayIdx] >= 3) return;
      bayRecCount[bayIdx]++;
      const startDay = Math.min(6, bayCursor[bayIdx]);
      const dur = r.estimatedDowntimeH >= 18 ? 2 : 1;
      bayCursor[bayIdx] = Math.min(6, startDay + dur);
      tasks.push({
        id: `rec-${r.id}`,
        unitId: r.unitId,
        component: r.component,
        bay: bays[bayIdx],
        startDay,
        durationDays: Math.min(dur, 7 - startDay),
        urgency: r.urgency,
        status: 'Recommended',
      });
    });

  return tasks;
}

// =========================================================================
// Rule-Based Dispatch Mitigation Recommendations
// =========================================================================

export interface DispatchMitigationRule {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  actionLabel: string;
  actionType: 'clear_hazards' | 'enable_ahs' | 'release_holds' | 'apply_opt' | 'clear_weather' | 'enable_tkph_guard';
}

export function buildDispatchMitigationRules(input: {
  weatherMode: WeatherMode;
  hazardCount: number;
  heldCount: number;
  ahsMode: boolean;
  appliedOptimized: boolean;
  avgWaitMin: number;
  overLimitTkphCount?: number;
  tkphGovernorEnabled?: boolean;
}): DispatchMitigationRule[] {
  const rules: DispatchMitigationRule[] = [];
  if ((input.overLimitTkphCount ?? 0) > 0 && !input.tkphGovernorEnabled) {
    const n = input.overLimitTkphCount ?? 0;
    rules.push({
      id: 'rule-tkph',
      severity: 'critical',
      title: `${n} haul truck${n > 1 ? 's' : ''} exceeding tire TKPH thermal limit`,
      detail: 'High rolling resistance, ambient heat, or AHS speed risks OTR sidewall blowout and unplanned downtime.',
      actionLabel: 'Enable TKPH guard',
      actionType: 'enable_tkph_guard',
    });
  }
  if (input.hazardCount > 0) {
    rules.push({
      id: 'rule-hazards',
      severity: 'critical',
      title: `${input.hazardCount} active haul road hazard${input.hazardCount > 1 ? 's' : ''}`,
      detail: 'Speed caps and rolling resistance penalties are throttling ramp cycle times.',
      actionLabel: 'Clear hazards',
      actionType: 'clear_hazards',
    });
  }
  if (input.heldCount > 0) {
    rules.push({
      id: 'rule-holds',
      severity: 'warning',
      title: `${input.heldCount} equipment unit${input.heldCount > 1 ? 's' : ''} held off circuit`,
      detail: 'Unplanned holds reduce fleet availability and raise unit cost per tonne.',
      actionLabel: 'Release holds',
      actionType: 'release_holds',
    });
  }
  if (input.weatherMode === 'rain' || input.weatherMode === 'storm') {
    rules.push({
      id: 'rule-weather',
      severity: 'warning',
      title: `${WEATHER_EFFECTS[input.weatherMode].label} slowing haul corridors`,
      detail: 'Wet road conditions lower ramp speed limits and increase fuel burn per tonne.',
      actionLabel: 'Restore clear sky',
      actionType: 'clear_weather',
    });
  }
  if (!input.appliedOptimized && input.avgWaitMin >= 0.8) {
    rules.push({
      id: 'rule-opt',
      severity: 'info',
      title: 'Sub-optimal truck-to-shovel match factor',
      detail: 'Applying the optimization model balances shovel queues and trims waiting time.',
      actionLabel: 'Apply optimization',
      actionType: 'apply_opt',
    });
  }
  if (!input.ahsMode) {
    rules.push({
      id: 'rule-ahs',
      severity: 'info',
      title: 'Autonomous Haulage (AHS) available',
      detail: 'Switching to AHS reduces operator fatigue drift and improves ramp consistency.',
      actionLabel: 'Enable AHS',
      actionType: 'enable_ahs',
    });
  }
  return rules;
}

// =========================================================================
// Shareable Scenario URL Encoding / Decoding
// =========================================================================

export function encodeScenarioShareParam(scenarioIds: string[], ahsMode: boolean, cutoffGt: number): string {
  const payload = JSON.stringify({ ids: scenarioIds.slice(0, 4), ahs: ahsMode ? 1 : 0, cut: Number(cutoffGt.toFixed(2)) });
  return encodeURIComponent(payload);
}

export function decodeScenarioShareParam(raw: string | null): { ids: string[]; ahs: boolean; cut: number } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw));
    if (!parsed || !Array.isArray(parsed.ids)) return null;
    return {
      ids: parsed.ids.filter((id: unknown): id is string => typeof id === 'string').slice(0, 4),
      ahs: Boolean(parsed.ahs),
      cut: typeof parsed.cut === 'number' ? Math.max(0.2, Math.min(1.8, parsed.cut)) : 0.75,
    };
  } catch {
    return null;
  }
}

// =========================================================================
// TKPH Tire Thermal Guard & Decarbonization Abatement Optimizer
// Industry basis: Haulage = 50-60% of open-pit OpEx; OTR tires = 10-20%
// of haulage cost; diesel combustion = 2.68 kg CO2e / L (IPCC Scope 1).
// =========================================================================

export const DIESEL_CO2E_KG_PER_L = 2.68;

export interface TruckTkphRecord {
  unitId: string;
  model: string;
  routeId: string;
  meanTireLoadTonnes: number;
  avgCycleSpeedKmh: number;
  governedSpeedKmh: number;
  rawSiteTkph: number;
  effectiveTkph: number;
  ratedTkph: number;
  adjustedLimitTkph: number;
  thermalUtilizationPct: number;
  riskLevel: 'Safe' | 'Watch' | 'Over-Limit';
  recommendedSpeedCapKmh: number;
  estTireLifeLossPct: number;
  isGoverned: boolean;
}

export interface TkphAnalysisInput {
  fleet: EquipmentUnit[];
  routes: import('../types/mine').HaulRoute[];
  ambientTempC: number;
  rollingResistancePct: number;
  ahsMode: boolean;
  weatherMode: WeatherMode;
  tkphGovernorEnabled?: boolean;
}

function getTruckTireSpec(model: string, capacityTonnes: number): { emptyWeightT: number; ratedTkph: number } {
  const m = model.toLowerCase();
  if (m.includes('830e')) return { emptyWeightT: 165, ratedTkph: 1010 };
  if (m.includes('t 264') || m.includes('t264')) return { emptyWeightT: 168, ratedTkph: 1045 };
  if (m.includes('793')) return { emptyWeightT: 159, ratedTkph: 980 };
  if (m.includes('789')) return { emptyWeightT: 134, ratedTkph: 890 };
  return {
    emptyWeightT: Math.round(capacityTonnes * 0.72),
    ratedTkph: Math.round(740 + capacityTonnes * 1.1),
  };
}

export function computeTruckTkphAnalysis(input: TkphAnalysisInput): {
  trucks: TruckTkphRecord[];
  peakTkphPct: number;
  meanTkphPct: number;
  overLimitCount: number;
  watchCount: number;
  tempDeratingFactor: number;
} {
  const { fleet, routes, ambientTempC, rollingResistancePct, ahsMode, weatherMode, tkphGovernorEnabled } = input;
  const ahsSpeedMult = ahsMode ? AHS_PROFILES.autonomous.speedMultiplier : 1.0;
  const weatherSpeedMult = WEATHER_EFFECTS[weatherMode].speedMultiplier;
  // Standard ambient temperature derating relative to 38C OTR tire rating baseline
  const tempDeratingFactor = Number(
    (ambientTempC > 38
      ? Math.max(0.72, 1 - (ambientTempC - 38) * 0.017)
      : Math.min(1.08, 1 + (38 - ambientTempC) * 0.005)
    ).toFixed(3),
  );
  // Rolling resistance sidewall flex heating factor above 2.0% firm road baseline
  const rrHeatFactor = 1 + Math.max(0, rollingResistancePct - 2.0) * 0.055;
  const rrSpeedLoss = Math.max(0.76, 1 - Math.max(0, rollingResistancePct - 2.0) * 0.032);

  const routeMap = new Map(routes.map((r) => [r.id, r]));
  const haulTrucks = fleet.filter((u) => u.type === 'truck');

  const trucks: TruckTkphRecord[] = haulTrucks.map((u) => {
    const spec = getTruckTireSpec(u.model, u.capacityTonnes);
    const route = u.routeId ? routeMap.get(u.routeId) : undefined;
    const distanceKm = route ? route.distanceKm : 2.6;
    const avgGradePct = route ? route.avgGradePct : 6.5;

    // Average load per tire across 6 mining OTR tires: Q_m = (GVW_loaded + GVW_empty) / 2 / 6
    const effectivePayload = Math.max(u.capacityTonnes * 0.78, u.payloadTonnes);
    const loadedGvwT = spec.emptyWeightT + effectivePayload;
    const meanTireLoadTonnes = Number((((loadedGvwT + spec.emptyWeightT) / 2) / 6).toFixed(2));

    // Average cycle speed (round-trip km / cycle hours), incorporating AHS, weather, grade & RR
    const gradeFactor = 1 + Math.max(0, avgGradePct - 5.0) * 0.018;
    const baseAvgSpeed = (2 * distanceKm) / Math.max(0.18, u.cycleTimeMin / 60);
    const clampedBase = Math.max(12.5, Math.min(31.0, baseAvgSpeed));
    const unitNum = parseInt(u.id.replace(/\D/g, ''), 10) || 1;
    const cycleSpread = 0.86 + ((unitNum * 37) % 17) * 0.021; // realistic duty-cycle variation across faces
    const avgCycleSpeedKmh = Number((clampedBase * ahsSpeedMult * weatherSpeedMult * rrSpeedLoss * cycleSpread).toFixed(1));

    const adjustedLimitTkph = Math.round(spec.ratedTkph * tempDeratingFactor);
    const rawSiteTkph = Number((meanTireLoadTonnes * avgCycleSpeedKmh).toFixed(0));
    const rawEffectiveTkph = Number((rawSiteTkph * rrHeatFactor * gradeFactor).toFixed(0));

    // Maximum safe cycle speed keeping thermal utilization <= 95%
    const maxSafeSpeed = (adjustedLimitTkph * 0.95) / Math.max(1, meanTireLoadTonnes * rrHeatFactor * gradeFactor);
    const recommendedSpeedCapKmh = Number(Math.max(10.0, Math.min(avgCycleSpeedKmh, maxSafeSpeed)).toFixed(1));

    const isGoverned = Boolean(tkphGovernorEnabled && rawEffectiveTkph > adjustedLimitTkph * 0.95);
    const governedSpeedKmh = isGoverned ? recommendedSpeedCapKmh : avgCycleSpeedKmh;
    const effectiveTkph = Number((meanTireLoadTonnes * governedSpeedKmh * rrHeatFactor * gradeFactor).toFixed(0));
    const thermalUtilizationPct = Number(((effectiveTkph / Math.max(1, adjustedLimitTkph)) * 100).toFixed(1));

    const riskLevel: TruckTkphRecord['riskLevel'] =
      thermalUtilizationPct > 100 ? 'Over-Limit' : thermalUtilizationPct >= 88 ? 'Watch' : 'Safe';
    const estTireLifeLossPct = Number(
      Math.max(0, thermalUtilizationPct > 88 ? (thermalUtilizationPct - 88) * 1.85 : 0).toFixed(1),
    );

    return {
      unitId: u.id,
      model: u.model,
      routeId: u.routeId ?? 'RT-01',
      meanTireLoadTonnes,
      avgCycleSpeedKmh,
      governedSpeedKmh,
      rawSiteTkph,
      effectiveTkph,
      ratedTkph: spec.ratedTkph,
      adjustedLimitTkph,
      thermalUtilizationPct,
      riskLevel,
      recommendedSpeedCapKmh,
      estTireLifeLossPct,
      isGoverned,
    };
  });

  trucks.sort((a, b) => b.thermalUtilizationPct - a.thermalUtilizationPct);
  const peakTkphPct = trucks.length > 0 ? trucks[0].thermalUtilizationPct : 0;
  const meanTkphPct =
    trucks.length > 0
      ? Number((trucks.reduce((s, t) => s + t.thermalUtilizationPct, 0) / trucks.length).toFixed(1))
      : 0;
  const overLimitCount = trucks.filter((t) => t.riskLevel === 'Over-Limit').length;
  const watchCount = trucks.filter((t) => t.riskLevel === 'Watch').length;

  return {
    trucks,
    peakTkphPct,
    meanTkphPct,
    overLimitCount,
    watchCount,
    tempDeratingFactor,
  };
}

export interface DecarbPathway {
  id: 'baseline' | 'road_stabilization' | 'tkph_speed_cap' | 'trolley_assist' | 'battery_electric';
  label: string;
  shortLabel: string;
  annualFuelKL: number;
  annualCo2eTonnes: number;
  co2ReductionPct: number;
  annualCarbonCostUsdK: number;
  annualFuelCostUsdK: number;
  tireLifeDeltaPct: number;
  tkphDemandDeltaPct: number;
  netAnnualSavingUsdK: number;
  paybackMonths: number;
  tradeoffNote: string;
}

export function computeDecarbonizationSummary(input: {
  baseHourlyFuelLph: number;
  shiftHours: number;
  shiftsPerDay?: number;
  operatingDaysPerYear?: number;
  fuelPriceUsd: number;
  carbonPriceUsdPerTonne: number;
  rollingResistancePct: number;
  annualTonnesMt: number;
  tkphOverLimitCount: number;
  truckCount: number;
}): {
  annualFuelKL: number;
  annualCo2eTonnes: number;
  shiftCo2eTonnes: number;
  kgCo2ePerTonne: number;
  annualCarbonLiabilityUsdK: number;
  avoidableRrWasteUsdK: number;
  avoidableRrCo2eTonnes: number;
  pathways: DecarbPathway[];
} {
  const shiftsPerDay = input.shiftsPerDay ?? 2;
  const operatingDays = input.operatingDaysPerYear ?? 340;
  const annualHours = input.shiftHours * shiftsPerDay * operatingDays;
  const idealRrPct = 1.8;
  // Rolling resistance above 1.8% firm stabilized haul road increases diesel burn ~6.5% per +1% RR
  const rrFuelMultiplier = 1 + Math.max(0, input.rollingResistancePct - idealRrPct) * 0.065;

  const adjustedHourlyLph = input.baseHourlyFuelLph * rrFuelMultiplier;
  const shiftFuelL = adjustedHourlyLph * input.shiftHours;
  const shiftCo2eTonnes = Number(((shiftFuelL * DIESEL_CO2E_KG_PER_L) / 1000).toFixed(1));
  const annualFuelKL = Math.round((adjustedHourlyLph * annualHours) / 1000);
  const annualCo2eTonnes = Math.round(annualFuelKL * DIESEL_CO2E_KG_PER_L); // kL * kg/L = tonnes
  const kgCo2ePerTonne = Number(((annualCo2eTonnes * 1000) / Math.max(1, input.annualTonnesMt * 1_000_000)).toFixed(2));
  const annualFuelCostUsdK = Math.round(annualFuelKL * input.fuelPriceUsd);
  const annualCarbonLiabilityUsdK = Math.round((annualCo2eTonnes * input.carbonPriceUsdPerTonne) / 1000);

  const idealAnnualFuelKL = Math.round((input.baseHourlyFuelLph * annualHours) / 1000);
  const avoidableFuelKL = Math.max(0, annualFuelKL - idealAnnualFuelKL);
  const avoidableRrCo2eTonnes = Math.round(avoidableFuelKL * DIESEL_CO2E_KG_PER_L);
  const avoidableRrWasteUsdK = Math.round(
    avoidableFuelKL * input.fuelPriceUsd + (avoidableRrCo2eTonnes * input.carbonPriceUsdPerTonne) / 1000,
  );

  // OTR tire budget baseline (~$145k/truck/year typical 240t class mining truck)
  const annualTireBudgetUsdK = Math.max(1, input.truckCount) * 145;

  const makePathway = (
    id: DecarbPathway['id'],
    label: string,
    shortLabel: string,
    fuelRatio: number,
    co2Ratio: number,
    tireLifeDeltaPct: number,
    tkphDemandDeltaPct: number,
    capexUsdK: number,
    replacementElecCostRatio: number,
    tradeoffNote: string,
  ): DecarbPathway => {
    const pFuelKL = Math.round(annualFuelKL * fuelRatio);
    const pCo2 = Math.round(annualCo2eTonnes * co2Ratio);
    const pFuelCostK = Math.round(pFuelKL * input.fuelPriceUsd);
    const pCarbonCostK = Math.round((pCo2 * input.carbonPriceUsdPerTonne) / 1000);
    const displacedFuelCostK = Math.max(0, annualFuelCostUsdK - pFuelCostK);
    const replacementPowerCostK = Math.round(displacedFuelCostK * replacementElecCostRatio);
    const tireSavingsK = Math.round(annualTireBudgetUsdK * (tireLifeDeltaPct / 100));
    const netSavingK =
      annualFuelCostUsdK + annualCarbonLiabilityUsdK - (pFuelCostK + pCarbonCostK + replacementPowerCostK) + tireSavingsK;
    const paybackMonths = capexUsdK <= 0 || netSavingK <= 0 ? 0 : Math.min(120, Math.round((capexUsdK / netSavingK) * 12));
    return {
      id,
      label,
      shortLabel,
      annualFuelKL: pFuelKL,
      annualCo2eTonnes: pCo2,
      co2ReductionPct: Number((((annualCo2eTonnes - pCo2) / Math.max(1, annualCo2eTonnes)) * 100).toFixed(1)),
      annualCarbonCostUsdK: pCarbonCostK,
      annualFuelCostUsdK: pFuelCostK,
      tireLifeDeltaPct,
      tkphDemandDeltaPct,
      netAnnualSavingUsdK: Math.round(netSavingK),
      paybackMonths,
      tradeoffNote,
    };
  };

  const rrImprovementRatio = idealAnnualFuelKL / Math.max(1, annualFuelKL);
  const tireCoolingGainPct = Number(Math.min(18, Math.max(2, (input.rollingResistancePct - idealRrPct) * 4.5)).toFixed(1));
  const govTireGainPct = Number(Math.min(22, 6 + input.tkphOverLimitCount * 2.4).toFixed(1));

  const pathways: DecarbPathway[] = [
    makePathway(
      'baseline',
      'Current Diesel Baseline',
      'Baseline',
      1.0,
      1.0,
      0,
      0,
      0,
      0,
      `Active RR ${input.rollingResistancePct.toFixed(1)}% with diesel haulage`,
    ),
    makePathway(
      'road_stabilization',
      'Haul Road Stabilization (RR -> 1.8%)',
      'Road RR Opt',
      rrImprovementRatio,
      rrImprovementRatio,
      tireCoolingGainPct,
      -Number(Math.min(14, Math.max(2, (input.rollingResistancePct - idealRrPct) * 3.8)).toFixed(1)),
      480,
      0,
      'Fastest ROI: cuts fuel, CO2e, and tire flex heat simultaneously',
    ),
    makePathway(
      'tkph_speed_cap',
      'Dynamic TKPH Speed Governor',
      'TKPH Guard',
      0.96,
      0.96,
      govTireGainPct,
      -9.5,
      180,
      0,
      'Minor ramp speed cap avoids catastrophic OTR sidewall blowouts',
    ),
    makePathway(
      'trolley_assist',
      'Overhead Trolley-Assist Ramp',
      'Trolley-Assist',
      0.62,
      0.62,
      4.5,
      -2.0,
      14500,
      0.42,
      'Slashes uphill diesel ~38% net of grid power; zero battery mass',
    ),
    makePathway(
      'battery_electric',
      'Battery-Electric Haulage (BET)',
      'Battery EV',
      0.14,
      0.18,
      -6.5,
      11.0,
      42000,
      0.38,
      'Regen recovers ~18% downhill; +11% battery mass raises TKPH',
    ),
  ];

  return {
    annualFuelKL,
    annualCo2eTonnes,
    shiftCo2eTonnes,
    kgCo2ePerTonne,
    annualCarbonLiabilityUsdK,
    avoidableRrWasteUsdK,
    avoidableRrCo2eTonnes,
    pathways,
  };
}

// =========================================================================
// Mine-to-Mill Kuz-Ram P80 Blast Fragmentation & Comminution Optimizer
// Industry basis: marginal D&B explosive energy is often offset 7x to 10x
// by lower mechanical crushing/grinding power draw and higher plant TPH.
// =========================================================================

export interface MineToMillCurvePoint {
  powderFactorKgT: number;
  p80Mm: number;
  millKwhT: number;
  plantTph: number;
  netValueUsdT: number;
}

export interface MineToMillResult {
  x50Mm: number;
  p80Mm: number;
  uniformityIndexN: number;
  bucketFillPct: number;
  digSpeedMult: number;
  crusherTph: number;
  millKwhT: number;
  extraBlastCostUsdT: number;
  downstreamSavingUsdT: number;
  netValueGainUsdT: number;
  roiRatio: number;
  curve: MineToMillCurvePoint[];
}

function evalKuzRamPoint(
  pf: number,
  rockFactorA: number,
  basePowderFactor: number,
  basePlantTph: number,
  powerTariffUsdKwh: number,
): MineToMillCurvePoint & { x50Mm: number; bucketFillPct: number; digSpeedMult: number; extraBlastCostUsdT: number; downstreamSavingUsdT: number } {
  // Simplified Kuz-Ram: X50 = A * (1 / pf)^0.8 * Q^0.167 * (115 / RWS)^0.633 (cm -> mm)
  const qKg = 120; // representative blasthole charge kg (bench ore shot)
  const rws = 100; // ANFO baseline
  const x50Cm = rockFactorA * Math.pow(1 / Math.max(0.15, pf), 0.8) * Math.pow(qKg, 0.167) * Math.pow(115 / rws, 0.633);
  const x50Mm = Number((x50Cm * 10).toFixed(0));
  const uniformityN = 1.65;
  // Rosin-Rammler P80 from X50: P80 = X50 * (ln(5) / ln(2))^(1/n)
  const p80Mm = Number(Math.max(45, Math.min(1100, x50Mm * Math.pow(Math.log(5) / Math.log(2), 1 / uniformityN))).toFixed(0));

  const baseX50Mm = Number((rockFactorA * Math.pow(1 / basePowderFactor, 0.8) * Math.pow(qKg, 0.167) * Math.pow(115 / rws, 0.633) * 10).toFixed(0));
  const baseP80Mm = Math.max(45, Math.min(1100, baseX50Mm * Math.pow(Math.log(5) / Math.log(2), 1 / uniformityN)));

  // Bond-style relative comminution energy scaling with P80^0.38
  const baseKwhT = 18.4;
  const millKwhT = Number((baseKwhT * Math.pow(p80Mm / baseP80Mm, 0.38)).toFixed(2));
  const plantTph = Math.round(basePlantTph * Math.pow(baseP80Mm / p80Mm, 0.24));

  const bucketFillPct = Number(Math.min(104, Math.max(72, 91 + (baseP80Mm - p80Mm) * 0.045)).toFixed(1));
  const digSpeedMult = Number(Math.min(1.18, Math.max(0.84, 1 + (baseP80Mm - p80Mm) * 0.0006)).toFixed(3));

  const explosiveCostPerKg = 1.15;
  const extraBlastCostUsdT = Number(((pf - basePowderFactor) * explosiveCostPerKg).toFixed(3));
  const energySavingUsdT = (baseKwhT - millKwhT) * powerTariffUsdKwh;
  const linerWearSavingUsdT = (baseKwhT - millKwhT) * 0.19;
  const downstreamSavingUsdT = Number((energySavingUsdT + linerWearSavingUsdT).toFixed(3));
  const netValueUsdT = Number((downstreamSavingUsdT - extraBlastCostUsdT).toFixed(3));

  return {
    powderFactorKgT: Number(pf.toFixed(2)),
    x50Mm,
    p80Mm,
    millKwhT,
    plantTph,
    netValueUsdT,
    bucketFillPct,
    digSpeedMult,
    extraBlastCostUsdT,
    downstreamSavingUsdT,
  };
}

export function computeMineToMillOptimization(input: {
  powderFactorKgT: number;
  rockFactorA: number;
  basePlantTph?: number;
  powerTariffUsdKwh?: number;
}): MineToMillResult {
  const basePf = 0.45;
  const basePlantTph = input.basePlantTph ?? 6400;
  const tariff = input.powerTariffUsdKwh ?? 0.14;

  const current = evalKuzRamPoint(input.powderFactorKgT, input.rockFactorA, basePf, basePlantTph, tariff);
  const curve: MineToMillCurvePoint[] = [];
  for (let pf = 0.25; pf <= 1.051; pf += 0.08) {
    const pt = evalKuzRamPoint(pf, input.rockFactorA, basePf, basePlantTph, tariff);
    curve.push({
      powderFactorKgT: pt.powderFactorKgT,
      p80Mm: pt.p80Mm,
      millKwhT: pt.millKwhT,
      plantTph: pt.plantTph,
      netValueUsdT: pt.netValueUsdT,
    });
  }

  const roiRatio =
    current.extraBlastCostUsdT > 0.005
      ? Number((current.downstreamSavingUsdT / current.extraBlastCostUsdT).toFixed(1))
      : 0;

  return {
    x50Mm: current.x50Mm,
    p80Mm: current.p80Mm,
    uniformityIndexN: 1.65,
    bucketFillPct: current.bucketFillPct,
    digSpeedMult: current.digSpeedMult,
    crusherTph: current.plantTph,
    millKwhT: current.millKwhT,
    extraBlastCostUsdT: current.extraBlastCostUsdT,
    downstreamSavingUsdT: current.downstreamSavingUsdT,
    netValueGainUsdT: current.netValueUsdT,
    roiRatio,
    curve,
  };
}
