import { DEFAULT_EQUIPMENT_LIBRARY, createEquipmentInstance } from './equipmentLibrary';
import { DEFAULT_MODULE_ORDER, createDefaultModuleStates } from './modules';
import {
  PROJECT_SCHEMA_VERSION,
  type EquipmentInstance,
  type EquipmentSpec,
  type HaulRouteLink,
  type MineProject,
  type ProjectTemplate,
  type SpatialNode,
} from './types';
import { computePolygonAreaHa, createUnitPreferences } from './units';

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function cloneProject<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

function findSpec(lib: EquipmentSpec[], id: string): EquipmentSpec {
  return lib.find((s) => s.id === id) ?? lib[0];
}

function rectBoundary(halfW: number, halfH: number): { x: number; y: number }[] {
  return [
    { x: -halfW, y: -halfH },
    { x: halfW, y: -halfH },
    { x: halfW, y: halfH },
    { x: -halfW, y: halfH },
  ];
}

/**
 * Creates a genuinely blank mining project with ZERO hidden sample fleet,
 * ZERO routes, ZERO blocks, and ZERO pre-populated site coordinates.
 */
export function createBlankProject(overrides: { name?: string; company?: string; location?: string } = {}): MineProject {
  const ts = nowIso();
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    metadata: {
      id: makeId('proj'),
      name: overrides.name?.trim() || 'Untitled Mining Project',
      code: `MF-${Math.floor(100 + Math.random() * 900)}`,
      company: overrides.company?.trim() || '',
      location: overrides.location?.trim() || '',
      description: '',
      mineType: 'custom',
      miningMethod: 'open_pit_truck_shovel',
      operationalPhase: 'concept',
      objectives: '',
      sourceKind: 'blank',
      dataProvenance: 'user_configured',
      createdAt: ts,
      updatedAt: ts,
      randomSeed: 10001,
    },
    units: createUnitPreferences('metric', 'USD'),
    modules: createDefaultModuleStates('blank'),
    navOrder: [...DEFAULT_MODULE_ORDER],
    siteBoundary: {
      name: '',
      crs: 'UTM Zone 50S / WGS84',
      originEasting: 0,
      originNorthing: 0,
      elevationDatumM: 0,
      areaHa: 0,
      vertices: [],
      isVerified: false,
    },
    pitGeometry: {
      benchCount: 4,
      benchHeightM: 10,
      benchWidthM: 12,
      pitRadiusM: 80,
      pitDepthM: 40,
      overallSlopeDeg: 42,
      rampGradePct: 8.0,
      rampWidthM: 22,
      terrainRoughness: 'flat',
    },
    geology: {
      primaryCommodity: '',
      oreDensityTPerBcm: 2.0,
      wasteDensityTPerBcm: 2.1,
      swellFactorPct: 25,
      averageGrade: 0,
      gradeUnit: 'N/A',
      cutoffGrade: 0,
      strippingRatio: 0,
      moisturePct: 8,
      dataSource: 'illustrative_assumption',
    },
    spatialNodes: [],
    miningBlocks: [],
    routes: [],
    equipmentLibrary: cloneProject(DEFAULT_EQUIPMENT_LIBRARY),
    fleet: [],
    production: {
      targetTonnesPerHour: 0,
      targetAnnualTonnes: 0,
      oreSharePct: 50,
      wasteSharePct: 50,
      payloadLimitPct: 100,
      defaultHaulDistanceKm: 1.5,
      spottingTimeMin: 0.7,
      loadingTimeMin: 3.0,
      loadedSpeedKmh: 24,
      emptySpeedKmh: 34,
      dumpingTimeMin: 1.2,
      queueAllowanceMin: 0.5,
      roadRollingResistancePct: 3.0,
      availabilityPct: 88,
      utilizationPct: 82,
      plannedDowntimeHrPerDay: 2.5,
      carrybackPct: 1.5,
    },
    shifts: {
      shiftsPerDay: 2,
      shiftDurationHours: 12,
      workingDaysPerYear: 330,
      operatingHoursPerDay: 20,
      shiftChangeLossMin: 25,
      blastDelayMinPerDay: 30,
      crewCount: 2,
      operatorsPerShift: 0,
    },
    costs: {
      fuelPricePerLiter: 1.15,
      laborCostPerHour: 35,
      maintenanceReservePct: 12,
      oreRevenuePerTonne: 18,
      wasteHandlingCreditPerTonne: 3,
      carbonPricePerTonneCo2: 40,
      emissionFactorKgCo2PerLiter: 2.68,
    },
    safety: {
      maxRampGradePct: 10,
      maxHaulSpeedKmh: 45,
      tkphWarningPct: 92,
      minBermHeightM: 1.8,
      vibrationWarnMmS: 4.5,
      vibrationCritMmS: 7.0,
      coolantWarnC: 94,
      coolantCritC: 102,
      oilWarnPct: 68,
    },
    environmental: {
      ambientTempC: 32,
      rainfallMmPerMonth: 120,
      dustSuppressionFrequencyPerShift: 3,
      rehabilitationTargetHaPerYear: 10,
      noiseLimitDb: 85,
      waterRecyclingPct: 60,
    },
    permissions: {
      role: 'Owner',
      canEditConfig: true,
      canEditModules: true,
      canExport: true,
    },
    versions: [],
  };
}

function buildFleetFromCounts(
  lib: EquipmentSpec[],
  counts: { specId: string; count: number; loadingNodeId?: string; dumpNodeId?: string; routeId?: string }[],
): EquipmentInstance[] {
  const fleet: EquipmentInstance[] = [];
  counts.forEach(({ specId, count, loadingNodeId, dumpNodeId, routeId }) => {
    const spec = findSpec(lib, specId);
    for (let i = 0; i < count; i++) {
      fleet.push(
        createEquipmentInstance(spec, fleet, {
          assignedLoadingNodeId: loadingNodeId ?? null,
          assignedDumpingNodeId: dumpNodeId ?? null,
          assignedRouteId: routeId ?? null,
        }),
      );
    }
  });
  return fleet;
}

function makeStandardNodes(scale: number): SpatialNode[] {
  return [
    { id: 'n-load-1', name: 'North Loading Face', kind: 'loading_point', x: -30 * scale, y: -20 * scale, elevationM: -24, radiusM: 18, benchLevel: 'RL +86', materialClass: 'high_grade_ore' },
    { id: 'n-load-2', name: 'East Cut Face', kind: 'loading_point', x: 45 * scale, y: -15 * scale, elevationM: -18, radiusM: 18, benchLevel: 'RL +92', materialClass: 'overburden' },
    { id: 'n-crush-1', name: 'Primary Crusher ROM', kind: 'processing_facility', x: 105 * scale, y: -5 * scale, elevationM: 12, radiusM: 22, capacityTonnes: 45000, materialClass: 'high_grade_ore' },
    { id: 'n-dump-1', name: 'East Waste Dump', kind: 'waste_facility', x: 85 * scale, y: 65 * scale, elevationM: 16, radiusM: 28, capacityTonnes: 1200000, materialClass: 'overburden' },
    { id: 'n-ws-1', name: 'Maintenance Workshop', kind: 'workshop', x: -18 * scale, y: -96 * scale, elevationM: 18, radiusM: 20 },
    { id: 'n-fuel-1', name: 'Fuel Farm', kind: 'fuel_station', x: 12 * scale, y: -98 * scale, elevationM: 18, radiusM: 12 },
  ];
}

function makeStandardRoutes(distScale: number, grade: number, rr: number): HaulRouteLink[] {
  return [
    {
      id: 'rt-1',
      name: 'Ore Ramp to Crusher',
      fromNodeId: 'n-load-1',
      toNodeId: 'n-crush-1',
      distanceKm: Number((2.6 * distScale).toFixed(2)),
      avgGradePct: grade,
      rollingResistancePct: rr,
      speedLimitKmh: 34,
      surfaceCondition: 'Good',
      materialClass: 'high_grade_ore',
      active: true,
      isRamp: true,
    },
    {
      id: 'rt-2',
      name: 'Overburden Haul to East Dump',
      fromNodeId: 'n-load-2',
      toNodeId: 'n-dump-1',
      distanceKm: Number((3.1 * distScale).toFixed(2)),
      avgGradePct: Number((grade * 0.9).toFixed(1)),
      rollingResistancePct: Number((rr + 0.4).toFixed(1)),
      speedLimitKmh: 30,
      surfaceCondition: 'Fair',
      materialClass: 'overburden',
      active: true,
      isRamp: false,
    },
  ];
}

function baseTemplateProject(opts: {
  templateId: string;
  templateName: string;
  projectName: string;
  code: string;
  company: string;
  location: string;
  description: string;
  mineType: MineProject['metadata']['mineType'];
  miningMethod: MineProject['metadata']['miningMethod'];
  commodity: string;
  oreDensity: number;
  wasteDensity: number;
  strippingRatio: number;
  grade: number;
  gradeUnit: MineProject['geology']['gradeUnit'];
  benchCount: number;
  benchHeightM: number;
  pitRadiusM: number;
  rampGradePct: number;
  halfW: number;
  halfH: number;
  targetTph: number;
  rr: number;
  orePrice: number;
  fleetCounts: { specId: string; count: number }[];
  ambientTempC: number;
  rainfallMm: number;
  seed: number;
}): MineProject {
  const p = createBlankProject({ name: opts.projectName, company: opts.company, location: opts.location });
  const verts = rectBoundary(opts.halfW, opts.halfH);
  const nodes = makeStandardNodes(opts.pitRadiusM / 110);
  const routes = makeStandardRoutes(opts.pitRadiusM / 110, opts.rampGradePct, opts.rr);
  const fleet = buildFleetFromCounts(
    p.equipmentLibrary,
    opts.fleetCounts.map((c, idx) => ({
      ...c,
      loadingNodeId: idx % 2 === 0 ? 'n-load-1' : 'n-load-2',
      dumpNodeId: idx % 2 === 0 ? 'n-crush-1' : 'n-dump-1',
      routeId: idx % 2 === 0 ? 'rt-1' : 'rt-2',
    })),
  );

  p.metadata = {
    ...p.metadata,
    code: opts.code,
    description: opts.description,
    mineType: opts.mineType,
    miningMethod: opts.miningMethod,
    operationalPhase: 'production',
    objectives: `Achieve ${opts.targetTph.toLocaleString()} t/h safely with balanced truck-shovel match factor.`,
    sourceKind: 'template',
    templateId: opts.templateId,
    templateName: opts.templateName,
    dataProvenance: 'illustrative_template',
    randomSeed: opts.seed,
  };
  p.modules = createDefaultModuleStates('template');
  p.siteBoundary = {
    name: `${opts.projectName} Lease`,
    crs: 'UTM Zone 50S / WGS84',
    originEasting: 542000,
    originNorthing: 9912000,
    elevationDatumM: 120,
    areaHa: Number(computePolygonAreaHa(verts).toFixed(1)),
    vertices: verts,
    isVerified: false,
  };
  p.pitGeometry = {
    benchCount: opts.benchCount,
    benchHeightM: opts.benchHeightM,
    benchWidthM: 14,
    pitRadiusM: opts.pitRadiusM,
    pitDepthM: opts.benchCount * opts.benchHeightM,
    overallSlopeDeg: 44,
    rampGradePct: opts.rampGradePct,
    rampWidthM: 26,
    terrainRoughness: 'rolling',
  };
  p.geology = {
    primaryCommodity: opts.commodity,
    oreDensityTPerBcm: opts.oreDensity,
    wasteDensityTPerBcm: opts.wasteDensity,
    swellFactorPct: 26,
    averageGrade: opts.grade,
    gradeUnit: opts.gradeUnit,
    cutoffGrade: Number((opts.grade * 0.45).toFixed(2)),
    strippingRatio: opts.strippingRatio,
    moisturePct: 9,
    dataSource: 'illustrative_assumption',
  };
  p.spatialNodes = nodes;
  p.miningBlocks = [
    { id: 'blk-1', name: 'Block N-01', benchLevel: `RL +${100 - opts.benchHeightM}`, materialClass: 'high_grade_ore', elevationM: 100 - opts.benchHeightM, volumeBcm: 62000, densityTPerBcm: opts.oreDensity, gradePct: opts.grade, strippingRatio: opts.strippingRatio, status: 'blasted' },
    { id: 'blk-2', name: 'Block E-02', benchLevel: 'RL +100', materialClass: 'overburden', elevationM: 100, volumeBcm: 88000, densityTPerBcm: opts.wasteDensity, status: 'active' },
    { id: 'blk-3', name: 'Block S-03', benchLevel: `RL +${100 - opts.benchHeightM * 2}`, materialClass: 'low_grade_ore', elevationM: 100 - opts.benchHeightM * 2, volumeBcm: 44000, densityTPerBcm: opts.oreDensity, gradePct: Number((opts.grade * 0.65).toFixed(2)), status: 'drilled' },
  ];
  p.routes = routes;
  p.fleet = fleet;
  p.production = {
    ...p.production,
    targetTonnesPerHour: opts.targetTph,
    targetAnnualTonnes: Math.round(opts.targetTph * 20.5 * 330),
    defaultHaulDistanceKm: routes[0].distanceKm,
    roadRollingResistancePct: opts.rr,
    oreSharePct: Math.round((1 / (1 + opts.strippingRatio)) * 100),
    wasteSharePct: Math.round((opts.strippingRatio / (1 + opts.strippingRatio)) * 100),
  };
  p.costs = {
    ...p.costs,
    oreRevenuePerTonne: opts.orePrice,
  };
  p.environmental = {
    ...p.environmental,
    ambientTempC: opts.ambientTempC,
    rainfallMmPerMonth: opts.rainfallMm,
  };
  return p;
}

export const BUILT_IN_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'tpl-coal-openpit',
    name: 'Open-Pit Coal Mining',
    subtitle: 'Multi-bench thermal coal pit with mixed overburden haulage.',
    category: 'coal',
    scaleLabel: '4 loaders · 14 trucks',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['6 benches (12m)', '8.5% ramp grade', 'SR 4.8:1'],
    build: () =>
      baseTemplateProject({
        templateId: 'tpl-coal-openpit',
        templateName: 'Open-Pit Coal Mining',
        projectName: 'Open-Pit Coal Sector B',
        code: 'COAL-01',
        company: 'Illustrative Coal Ops',
        location: 'East Kalimantan (Reference)',
        description: 'Illustrative multi-bench thermal coal operation using hydraulic shovels and rigid haul trucks.',
        mineType: 'coal',
        miningMethod: 'strip_mining',
        commodity: 'Thermal Coal',
        oreDensity: 1.32,
        wasteDensity: 2.15,
        strippingRatio: 4.8,
        grade: 5400,
        gradeUnit: 'kcal/kg',
        benchCount: 6,
        benchHeightM: 12,
        pitRadiusM: 115,
        rampGradePct: 8.5,
        halfW: 720,
        halfH: 520,
        targetTph: 7800,
        rr: 3.0,
        orePrice: 14.8,
        fleetCounts: [
          { specId: 'spec-kom-pc2000', count: 2 },
          { specId: 'spec-hit-ex2600', count: 2 },
          { specId: 'spec-cat-793f', count: 10 },
          { specId: 'spec-kom-hd785', count: 4 },
          { specId: 'spec-cat-d10', count: 2 },
          { specId: 'spec-cat-16m', count: 1 },
          { specId: 'spec-wt-777', count: 1 },
          { specId: 'spec-met-c160', count: 1 },
        ],
        ambientTempC: 35,
        rainfallMm: 210,
        seed: 40219,
      }),
  },
  {
    id: 'tpl-nickel-openpit',
    name: 'Open-Pit Nickel Mining',
    subtitle: 'Selective laterite benches with articulated trucks for wet rolling resistance.',
    category: 'nickel',
    scaleLabel: '3 loaders · 12 articulated',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['4 benches (6m)', 'High rainfall RR 4.5%', '1.7% Ni avg'],
    build: () =>
      baseTemplateProject({
        templateId: 'tpl-nickel-openpit',
        templateName: 'Open-Pit Nickel Mining',
        projectName: 'Laterite Nickel Block A',
        code: 'NI-01',
        company: 'Illustrative Nickel Ops',
        location: 'Central Sulawesi (Reference)',
        description: 'Illustrative tropical laterite nickel operation tuned for selective saprolite/limonite mining.',
        mineType: 'nickel',
        miningMethod: 'selective_mining',
        commodity: 'Nickel Laterite',
        oreDensity: 1.55,
        wasteDensity: 1.65,
        strippingRatio: 2.1,
        grade: 1.7,
        gradeUnit: '%',
        benchCount: 4,
        benchHeightM: 6,
        pitRadiusM: 92,
        rampGradePct: 9.0,
        halfW: 540,
        halfH: 420,
        targetTph: 1650,
        rr: 4.5,
        orePrice: 28.0,
        fleetCounts: [
          { specId: 'spec-lie-r9150', count: 3 },
          { specId: 'spec-volvo-a45g', count: 12 },
          { specId: 'spec-cat-d10', count: 2 },
          { specId: 'spec-cat-16m', count: 1 },
          { specId: 'spec-wt-777', count: 1 },
        ],
        ambientTempC: 33,
        rainfallMm: 290,
        seed: 55102,
      }),
  },
  {
    id: 'tpl-copper-openpit',
    name: 'Open-Pit Copper Mining',
    subtitle: 'Deep porphyry pit with ultra-class shovels and 227t haul trucks.',
    category: 'copper',
    scaleLabel: '4 shovels · 16 trucks',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['8 benches (15m)', 'Sulfide ore 0.82% Cu', 'Deep haul ramp'],
    build: () =>
      baseTemplateProject({
        templateId: 'tpl-copper-openpit',
        templateName: 'Open-Pit Copper Mining',
        projectName: 'Porphyry Copper Pit 1',
        code: 'CU-01',
        company: 'Illustrative Copper Corp',
        location: 'Eastern Indonesia (Reference)',
        description: 'Illustrative large open-pit copper operation with ultra-class loading and long ramp hauls.',
        mineType: 'copper',
        miningMethod: 'open_pit_truck_shovel',
        commodity: 'Copper Ore',
        oreDensity: 2.75,
        wasteDensity: 2.65,
        strippingRatio: 2.6,
        grade: 0.82,
        gradeUnit: '%',
        benchCount: 8,
        benchHeightM: 15,
        pitRadiusM: 138,
        rampGradePct: 9.5,
        halfW: 960,
        halfH: 760,
        targetTph: 10500,
        rr: 2.8,
        orePrice: 24.5,
        fleetCounts: [
          { specId: 'spec-cat-6060', count: 2 },
          { specId: 'spec-hit-ex2600', count: 2 },
          { specId: 'spec-cat-793f', count: 16 },
          { specId: 'spec-epi-pv271', count: 2 },
          { specId: 'spec-cat-d10', count: 2 },
          { specId: 'spec-cat-16m', count: 1 },
          { specId: 'spec-met-c160', count: 1 },
        ],
        ambientTempC: 31,
        rainfallMm: 140,
        seed: 71844,
      }),
  },
  {
    id: 'tpl-quarry-ops',
    name: 'Quarry Operations',
    subtitle: 'Compact aggregate limestone quarry feeding a primary jaw crusher.',
    category: 'aggregate_quarry',
    scaleLabel: '2 loaders · 6 trucks',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['3 benches (10m)', 'Short crusher cycle', 'Low stripping 0.4:1'],
    build: () =>
      baseTemplateProject({
        templateId: 'tpl-quarry-ops',
        templateName: 'Quarry Operations',
        projectName: 'Andesite Quarry Site',
        code: 'QRY-01',
        company: 'Illustrative Aggregates',
        location: 'West Java (Reference)',
        description: 'Illustrative aggregate quarry with wheel loader, excavator, primary crusher, and short hauls.',
        mineType: 'aggregate_quarry',
        miningMethod: 'terrace_quarry',
        commodity: 'Crushed Aggregate',
        oreDensity: 2.55,
        wasteDensity: 2.1,
        strippingRatio: 0.4,
        grade: 100,
        gradeUnit: 'N/A',
        benchCount: 3,
        benchHeightM: 10,
        pitRadiusM: 76,
        rampGradePct: 7.5,
        halfW: 360,
        halfH: 290,
        targetTph: 1450,
        rr: 2.4,
        orePrice: 11.2,
        fleetCounts: [
          { specId: 'spec-cat-992', count: 1 },
          { specId: 'spec-lie-r9150', count: 1 },
          { specId: 'spec-cat-777g', count: 6 },
          { specId: 'spec-met-c160', count: 1 },
          { specId: 'spec-cat-d10', count: 1 },
        ],
        ambientTempC: 30,
        rainfallMm: 150,
        seed: 22310,
      }),
  },
  {
    id: 'tpl-small-scale',
    name: 'Small-Scale Mining',
    subtitle: 'Lean single-bench contractor setup for rapid planning.',
    category: 'limestone',
    scaleLabel: '1 loader · 4 trucks',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['2 benches (8m)', 'Day-shift lean crew', 'Fast setup'],
    build: () => {
      const p = baseTemplateProject({
        templateId: 'tpl-small-scale',
        templateName: 'Small-Scale Mining',
        projectName: 'Small-Scale Pit Operation',
        code: 'SSM-01',
        company: 'Illustrative Contractor',
        location: 'Regional Site (Reference)',
        description: 'Lean single-excavator contractor operation ideal for small pits or pilot studies.',
        mineType: 'limestone',
        miningMethod: 'contour_mining',
        commodity: 'Industrial Limestone',
        oreDensity: 2.35,
        wasteDensity: 1.9,
        strippingRatio: 0.8,
        grade: 94,
        gradeUnit: '%',
        benchCount: 2,
        benchHeightM: 8,
        pitRadiusM: 64,
        rampGradePct: 7.0,
        halfW: 240,
        halfH: 200,
        targetTph: 620,
        rr: 3.2,
        orePrice: 12.5,
        fleetCounts: [
          { specId: 'spec-lie-r9150', count: 1 },
          { specId: 'spec-volvo-a45g', count: 4 },
          { specId: 'spec-cat-d10', count: 1 },
        ],
        ambientTempC: 29,
        rainfallMm: 110,
        seed: 10945,
      });
      p.shifts.shiftsPerDay = 1;
      p.shifts.operatingHoursPerDay = 10.5;
      p.shifts.crewCount = 1;
      return p;
    },
  },
  {
    id: 'tpl-large-scale',
    name: 'Large-Scale Mining',
    subtitle: 'High-output 24/7 ultra-class fleet ready for AHS and trolley ramp analysis.',
    category: 'iron_ore',
    scaleLabel: '6 shovels · 24 trucks',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['9 benches (15m)', '15,000 t/h target', '24/7 double shift'],
    build: () =>
      baseTemplateProject({
        templateId: 'tpl-large-scale',
        templateName: 'Large-Scale Mining',
        projectName: 'Ultra-Class Iron Ore Pit',
        code: 'LSM-01',
        company: 'Illustrative Mega Mining',
        location: 'Pilbara-Style Basin (Reference)',
        description: 'Illustrative ultra-class 24/7 iron ore pit configured for high-throughput haulage optimization.',
        mineType: 'iron_ore',
        miningMethod: 'open_pit_truck_shovel',
        commodity: 'Iron Ore',
        oreDensity: 3.1,
        wasteDensity: 2.5,
        strippingRatio: 2.4,
        grade: 61.5,
        gradeUnit: '%',
        benchCount: 9,
        benchHeightM: 15,
        pitRadiusM: 150,
        rampGradePct: 8.5,
        halfW: 1100,
        halfH: 850,
        targetTph: 15000,
        rr: 2.5,
        orePrice: 26.0,
        fleetCounts: [
          { specId: 'spec-cat-6060', count: 3 },
          { specId: 'spec-hit-ex2600', count: 3 },
          { specId: 'spec-cat-793f', count: 24 },
          { specId: 'spec-epi-pv271', count: 3 },
          { specId: 'spec-cat-d10', count: 3 },
          { specId: 'spec-cat-16m', count: 2 },
          { specId: 'spec-wt-777', count: 2 },
          { specId: 'spec-met-c160', count: 2 },
        ],
        ambientTempC: 39,
        rainfallMm: 45,
        seed: 88420,
      }),
  },
  {
    id: 'tpl-custom-fleet',
    name: 'Custom Fleet Simulation',
    subtitle: 'Minimal 1-shovel, 3-truck sandbox for testing cycle-time and mixed fleets.',
    category: 'custom',
    scaleLabel: '1 loader · 3 trucks',
    isBuiltIn: true,
    isIllustrative: true,
    highlights: ['Clean sandbox', 'Mixed fleet ready', 'Zero clutter'],
    build: () =>
      baseTemplateProject({
        templateId: 'tpl-custom-fleet',
        templateName: 'Custom Fleet Simulation',
        projectName: 'Fleet Sandbox',
        code: 'SIM-01',
        company: 'Engineering Study',
        location: 'Local Simulation Grid',
        description: 'Lightweight sandbox for rapid cycle-time, match-factor, and mixed-fleet experiments.',
        mineType: 'custom',
        miningMethod: 'open_pit_truck_shovel',
        commodity: 'Bulk Material',
        oreDensity: 2.2,
        wasteDensity: 2.1,
        strippingRatio: 1.5,
        grade: 1.0,
        gradeUnit: 'N/A',
        benchCount: 4,
        benchHeightM: 10,
        pitRadiusM: 88,
        rampGradePct: 8.0,
        halfW: 400,
        halfH: 300,
        targetTph: 1400,
        rr: 3.0,
        orePrice: 15.0,
        fleetCounts: [
          { specId: 'spec-kom-pc2000', count: 1 },
          { specId: 'spec-cat-777g', count: 2 },
          { specId: 'spec-kom-hd785', count: 1 },
        ],
        ambientTempC: 30,
        rainfallMm: 95,
        seed: 13370,
      }),
  },
];

export function instantiateTemplate(template: ProjectTemplate, customName?: string): MineProject {
  const base = template.serialized ? cloneProject(template.serialized) : template.build();
  const ts = nowIso();
  return {
    ...base,
    metadata: {
      ...base.metadata,
      id: makeId('proj'),
      name: customName?.trim() || base.metadata.name,
      sourceKind: 'template',
      templateId: template.id,
      templateName: template.name,
      createdAt: ts,
      updatedAt: ts,
    },
    versions: [],
  };
}

export function duplicateProject(source: MineProject, newName?: string): MineProject {
  const copy = cloneProject(source);
  const ts = nowIso();
  copy.metadata = {
    ...copy.metadata,
    id: makeId('proj'),
    name: newName?.trim() || `${source.metadata.name} (Copy)`,
    createdAt: ts,
    updatedAt: ts,
  };
  return copy;
}

export function saveProjectAsTemplate(project: MineProject, name?: string, subtitle?: string): ProjectTemplate {
  const cloned = cloneProject(project);
  const templateId = makeId('tpl-user');
  const loaders = cloned.fleet.filter((u) => u.category === 'excavator' || u.category === 'hydraulic_shovel' || u.category === 'wheel_loader').length;
  const trucks = cloned.fleet.filter((u) => u.category === 'haul_truck').length;
  return {
    id: templateId,
    name: name?.trim() || `${project.metadata.name} Template`,
    subtitle: subtitle?.trim() || project.metadata.description || 'Custom saved reusable mining project template.',
    category: project.metadata.mineType,
    scaleLabel: `${loaders} loaders · ${trucks} trucks`,
    isBuiltIn: false,
    isIllustrative: project.metadata.dataProvenance === 'illustrative_template',
    highlights: [
      `${project.pitGeometry.benchCount} benches (${project.pitGeometry.benchHeightM}m)`,
      `${project.routes.length} routes`,
      `${project.units.system} units`,
    ],
    serialized: cloned,
    build: () => cloneProject(cloned),
  };
}
