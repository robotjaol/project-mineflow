import type {
  CycleRecord,
  EquipmentStatus,
  EquipmentUnit,
  ExcavatorAllocation,
  HaulRoute,
  HaulageMetrics,
  HaulageOptimizationResult,
  HaulageParams,
  MaintenanceRecord,
  MaterialType,
  MineConfig,
  OperationalAlert,
  OperationalSnapshot,
  OperationalZone,
  PredictiveForecastPoint,
  ScenarioDefinition,
  ScenarioEvaluation,
  ShiftProductionPoint,
  SimulationActivity,
} from '../types/mine';

// Deterministic Mulberry32 PRNG
export function createRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let x = Math.imul(t ^ (t >>> 15), 1 | t);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export const DEFAULT_MINE_CONFIG: MineConfig = {
  siteName: 'Kaltim East Pit - Sector B',
  pitCode: 'MF-PIT-02',
  benchCount: 6,
  benchHeightM: 12,
  pitRadiusM: 115,
  rampGradePct: 8.5,
  shiftHours: 12,
  operatingHoursPerDay: 21.5,
  fuelPriceUsd: 1.18,
  truckHourlyCostUsd: 245,
  excavatorHourlyCostUsd: 420,
  supportHourlyCostUsd: 135,
  oreValuePerTonneUsd: 14.8,
  overburdenCreditUsd: 3.1,
  vibrationWarningThreshold: 4.5,
  vibrationCriticalThreshold: 7.0,
  coolantWarningThresholdC: 94,
  coolantCriticalThresholdC: 102,
  oilWarningThresholdPct: 68,
  randomSeed: 40219,
};

export const DEFAULT_HAULAGE_PARAMS: HaulageParams = {
  truckCount: 16,
  excavatorCount: 4,
  truckCapacityTonnes: 180,
  haulDistanceKm: 3.2,
  loadingTimeMin: 3.4,
  dumpingTimeMin: 1.35,
  travelSpeedLoadedKmh: 24,
  travelSpeedEmptyKmh: 34,
  fuelCostPerLiter: 1.18,
  targetTonnesPerHour: 8000,
  roadRollingResistancePct: 3.0,
  payloadLimitPct: 100,
};

export const DEFAULT_SCENARIOS: ScenarioDefinition[] = [
  {
    id: 'scn-baseline',
    name: 'Current Operations Baseline',
    description: 'Reference shift plan with 16 haul trucks across 4 active excavators on Sector B benches.',
    isPreset: true,
    deltaTrucks: 0,
    deltaExcavators: 0,
    distanceMultiplier: 1.0,
    speedMultiplier: 1.0,
    payloadMultiplier: 1.0,
    roadResistanceDeltaPct: 0,
    dumpQueuePenaltyMin: 0,
    fuelCostMultiplier: 1.0,
  },
  {
    id: 'scn-add-trucks',
    name: 'Add 4 Haul Trucks',
    description: 'Deploy 4 reserve 180t haul trucks to evaluate marginal production gain against shovel queuing.',
    isPreset: true,
    deltaTrucks: 4,
    deltaExcavators: 0,
    distanceMultiplier: 1.0,
    speedMultiplier: 0.98,
    payloadMultiplier: 1.0,
    roadResistanceDeltaPct: 0,
    dumpQueuePenaltyMin: 0.35,
    fuelCostMultiplier: 1.0,
  },
  {
    id: 'scn-short-haul',
    name: 'In-Pit Ramp Relocation',
    description: 'Shorten loaded haul distance by 18% using an intermediate South bench switchback dump.',
    isPreset: true,
    deltaTrucks: 0,
    deltaExcavators: 0,
    distanceMultiplier: 0.82,
    speedMultiplier: 1.02,
    payloadMultiplier: 1.0,
    roadResistanceDeltaPct: -0.3,
    dumpQueuePenaltyMin: 0,
    fuelCostMultiplier: 1.0,
  },
  {
    id: 'scn-ex-down',
    name: 'Excavator EX-03 Downtime',
    description: 'Unplanned hydraulic boom failure takes one primary shovel offline for the full 12-hour shift.',
    isPreset: true,
    deltaTrucks: 0,
    deltaExcavators: -1,
    distanceMultiplier: 1.05,
    speedMultiplier: 0.96,
    payloadMultiplier: 1.0,
    roadResistanceDeltaPct: 0,
    dumpQueuePenaltyMin: 0.85,
    fuelCostMultiplier: 1.0,
  },
  {
    id: 'scn-wet-roads',
    name: 'Monsoon Road Deterioration',
    description: 'Elevated rolling resistance (+2.8%) and reduced speed limit after heavy tropical rainfall.',
    isPreset: true,
    deltaTrucks: 0,
    deltaExcavators: 0,
    distanceMultiplier: 1.0,
    speedMultiplier: 0.78,
    payloadMultiplier: 0.94,
    roadResistanceDeltaPct: 2.8,
    dumpQueuePenaltyMin: 0.5,
    fuelCostMultiplier: 1.0,
  },
  {
    id: 'scn-payload-opt',
    name: 'Payload Factor Optimization',
    description: 'Raise fill-factor compliance to 106% while maintaining speed governance on haul ramps.',
    isPreset: true,
    deltaTrucks: 0,
    deltaExcavators: 0,
    distanceMultiplier: 1.0,
    speedMultiplier: 0.97,
    payloadMultiplier: 1.06,
    roadResistanceDeltaPct: 0.2,
    dumpQueuePenaltyMin: 0.1,
    fuelCostMultiplier: 1.0,
  },
  {
    id: 'scn-crusher-queue',
    name: 'Crusher Hopper Congestion',
    description: 'Primary jaw crusher feeder slowdown adds +2.4 min average dump queuing per truck cycle.',
    isPreset: true,
    deltaTrucks: 0,
    deltaExcavators: 0,
    distanceMultiplier: 1.0,
    speedMultiplier: 0.95,
    payloadMultiplier: 1.0,
    roadResistanceDeltaPct: 0,
    dumpQueuePenaltyMin: 2.4,
    fuelCostMultiplier: 1.0,
  },
];

export const MATERIAL_LABELS: Record<MaterialType, string> = {
  overburden: 'Overburden',
  high_grade_ore: 'High-Grade Ore',
  low_grade_ore: 'Low-Grade Ore',
  topsoil: 'Topsoil',
};

export const STATUS_LABELS: Record<EquipmentStatus, string> = {
  active: 'Active',
  loading: 'Loading',
  hauling: 'Hauling',
  dumping: 'Dumping',
  returning: 'Returning',
  queued: 'Queued',
  idle: 'Idle',
  maintenance: 'Maintenance',
  down: 'Down',
};

export const OPERATORS = [
  'R. Pratama',
  'D. Santoso',
  'A. Wijaya',
  'H. Kusuma',
  'M. Rahman',
  'F. Hidayat',
  'B. Setiawan',
  'T. Nugroho',
  'E. Saputra',
  'I. Gunawan',
  'K. Purnomo',
  'S. Ramadhan',
  'W. Lestari',
  'N. Hartono',
  'Y. Siregar',
  'R. Hakim',
  'P. Kurniawan',
  'L. Mahendra',
  'G. Wibowo',
  'Z. Firmansyah',
  'C. Darmawan',
  'J. Prasetyo',
  'O. Sutanto',
  'V. Anggraini',
];

// Elevation helper synchronized with the 3D pit terrain mesh.
// Center of pit is (0, 0) at lowest elevation (-18). Rim rises to +14 outside radius ~62.
export function getPitTerrainHeight(x: number, z: number, benchCount = 6): number {
  const rx = x * 0.9;
  const rz = z * 1.12;
  const r = Math.hypot(rx, rz);

  // Subtle natural ridge wobble on outer terrain
  const angle = Math.atan2(rz, rx);
  const wobble = Math.sin(angle * 3.0) * 1.8 + Math.cos(angle * 5.0 + 0.8) * 1.0;

  const pitFloorR = 14;
  const rimR = 64 + wobble;
  const minY = -18;
  const maxY = 14;

  if (r <= pitFloorR) {
    return minY;
  }

  if (r >= rimR) {
    // Rolling perimeter hills
    const outer = r - rimR;
    const hill =
      Math.sin(x * 0.045) * Math.cos(z * 0.04) * 3.2 +
      Math.sin(x * 0.02 + z * 0.025) * 2.4 +
      Math.min(outer * 0.045, 7);
    return maxY + hill * Math.min(outer / 24, 1);
  }

  // Stepped terraces with sharp bench face and flat bench berm
  const t = (r - pitFloorR) / (rimR - pitFloorR);
  const stepF = t * benchCount;
  const stepIdx = Math.floor(stepF);
  const frac = stepF - stepIdx;
  // Flat 62% bench floor, sloped 38% batter wall
  const batter = frac < 0.62 ? 0 : (frac - 0.62) / 0.38;
  const smoothBatter = batter * batter * (3 - 2 * batter);
  const normalized = (stepIdx + smoothBatter) / benchCount;
  return minY + normalized * (maxY - minY);
}

// Closed smooth spline haul circuits aligned cleanly onto pit benches & ramps
function buildLoopWaypoints(
  rawPoints: [number, number, number][],
): [number, number, number][] {
  return rawPoints;
}

export function buildZonesAndRoutes(): { zones: OperationalZone[]; routes: HaulRoute[] } {
  const zones: OperationalZone[] = [
    {
      id: 'Z-LOAD-01',
      name: 'North Bench Loading Face',
      kind: 'loading',
      benchLevel: 'EL -12m',
      material: 'high_grade_ore',
      position: [-10, -14.2, -16],
      radius: 10,
      assignedEquipmentCount: 1,
      throughputTph: 1180,
      queueCount: 1,
      avgWaitMin: 1.1,
      status: 'normal',
      description: 'Primary high-grade ore bench serviced by EX-01 hydraulic shovel.',
    },
    {
      id: 'Z-LOAD-02',
      name: 'East Cut Loading Face',
      kind: 'loading',
      benchLevel: 'EL -6m',
      material: 'overburden',
      position: [26, -7.4, -10],
      radius: 11,
      assignedEquipmentCount: 1,
      throughputTph: 1240,
      queueCount: 2,
      avgWaitMin: 1.8,
      status: 'congested',
      description: 'High-volume overburden removal zone serviced by EX-02.',
    },
    {
      id: 'Z-LOAD-03',
      name: 'South Bench Cut',
      kind: 'loading',
      benchLevel: 'EL -10m',
      material: 'low_grade_ore',
      position: [-2, -12.6, 22],
      radius: 10,
      assignedEquipmentCount: 1,
      throughputTph: 980,
      queueCount: 1,
      avgWaitMin: 0.9,
      status: 'normal',
      description: 'Blended low-grade ore working face serviced by EX-03.',
    },
    {
      id: 'Z-LOAD-04',
      name: 'West Upper Terrace',
      kind: 'loading',
      benchLevel: 'EL +2m',
      material: 'overburden',
      position: [-38, -2.0, 4],
      radius: 10,
      assignedEquipmentCount: 1,
      throughputTph: 1040,
      queueCount: 0,
      avgWaitMin: 0.5,
      status: 'normal',
      description: 'Upper stripping bench widening the western pushback serviced by EX-04.',
    },
    {
      id: 'Z-DUMP-01',
      name: 'Primary Crusher & ROM Pad',
      kind: 'dumping',
      benchLevel: 'EL +14m',
      material: 'high_grade_ore',
      position: [64, 14.0, -34],
      radius: 12,
      capacityTonnes: 120000,
      currentTonnes: 84200,
      assignedEquipmentCount: 6,
      throughputTph: 2140,
      queueCount: 2,
      avgWaitMin: 1.6,
      status: 'congested',
      description: 'Twin-tip primary jaw crusher hopper feeding overland conveyor line.',
    },
    {
      id: 'Z-DUMP-02',
      name: 'East Waste Dump',
      kind: 'dumping',
      benchLevel: 'EL +16m',
      material: 'overburden',
      position: [76, 15.2, 24],
      radius: 15,
      capacityTonnes: 450000,
      currentTonnes: 292000,
      assignedEquipmentCount: 6,
      throughputTph: 1620,
      queueCount: 1,
      avgWaitMin: 0.8,
      status: 'normal',
      description: 'Active terraced overburden placement pad with perimeter safety berm.',
    },
    {
      id: 'Z-DUMP-03',
      name: 'West Stockpile Pad',
      kind: 'stockpile',
      benchLevel: 'EL +14m',
      material: 'low_grade_ore',
      position: [-72, 14.4, 30],
      radius: 14,
      capacityTonnes: 180000,
      currentTonnes: 118500,
      assignedEquipmentCount: 4,
      throughputTph: 980,
      queueCount: 0,
      avgWaitMin: 0.4,
      status: 'normal',
      description: 'Long-term low-grade ore stockpile managed by track dozer.',
    },
    {
      id: 'Z-FAC-01',
      name: 'Maintenance Workshop & Fuel Bay',
      kind: 'facility',
      benchLevel: 'EL +14m',
      position: [-68, 14.2, -32],
      radius: 15,
      assignedEquipmentCount: 2,
      throughputTph: 0,
      queueCount: 0,
      avgWaitMin: 0,
      status: 'normal',
      description: 'Heavy mobile equipment bay, tyre shop, lube station, and dispatch tower.',
    },
    {
      id: 'Z-DRAIN-01',
      name: 'Pit Floor Drainage Sump',
      kind: 'drainage',
      benchLevel: 'EL -18m',
      position: [3, -18.0, -2],
      radius: 11,
      assignedEquipmentCount: 0,
      throughputTph: 0,
      queueCount: 0,
      avgWaitMin: 0,
      status: 'normal',
      description: 'Dewatering retention pond connected to perimeter highwall pump station.',
    },
  ];

  // Careful elevated coordinates slightly above ground/bench so trucks hug the ramps cleanly
  const routes: HaulRoute[] = [
    {
      id: 'RT-01',
      name: 'North Pit → Crusher Haul',
      fromZoneId: 'Z-LOAD-01',
      toZoneId: 'Z-DUMP-01',
      excavatorId: 'EX-01',
      distanceKm: 3.1,
      avgGradePct: 8.2,
      conditionScore: 86,
      roadCondition: 'Good',
      trafficDensity: 4,
      riskScore: 28,
      material: 'high_grade_ore',
      waypoints: buildLoopWaypoints([
        [-10, -13.2, -16],
        [4, -12.6, -24],
        [20, -9.2, -26],
        [36, -3.5, -28],
        [48, 4.8, -32],
        [56, 11.4, -33],
        [63, 14.2, -34],
        [56, 14.2, -44],
        [38, 10.0, -48],
        [18, 2.0, -44],
        [0, -4.5, -38],
        [-12, -10.5, -28],
      ]),
    },
    {
      id: 'RT-02',
      name: 'East Cut → Waste Dump Haul',
      fromZoneId: 'Z-LOAD-02',
      toZoneId: 'Z-DUMP-02',
      excavatorId: 'EX-02',
      distanceKm: 3.4,
      avgGradePct: 8.8,
      conditionScore: 68,
      roadCondition: 'Fair',
      trafficDensity: 5,
      riskScore: 54,
      material: 'overburden',
      waypoints: buildLoopWaypoints([
        [26, -7.2, -10],
        [38, -2.5, -4],
        [50, 4.5, 4],
        [62, 11.2, 14],
        [75, 15.2, 24],
        [68, 15.2, 34],
        [54, 12.2, 30],
        [44, 5.2, 22],
        [34, -1.6, 12],
        [26, -6.5, 2],
      ]),
    },
    {
      id: 'RT-03',
      name: 'South Bench → West Stockpile',
      fromZoneId: 'Z-LOAD-03',
      toZoneId: 'Z-DUMP-03',
      excavatorId: 'EX-03',
      distanceKm: 2.9,
      avgGradePct: 7.4,
      conditionScore: 81,
      roadCondition: 'Good',
      trafficDensity: 4,
      riskScore: 34,
      material: 'low_grade_ore',
      waypoints: buildLoopWaypoints([
        [-2, -12.2, 22],
        [-18, -8.5, 28],
        [-34, -2.5, 32],
        [-48, 5.8, 34],
        [-62, 12.4, 34],
        [-72, 14.4, 30],
        [-64, 14.2, 42],
        [-44, 11.0, 46],
        [-24, 3.2, 42],
        [-8, -5.2, 34],
      ]),
    },
    {
      id: 'RT-04',
      name: 'West Terrace → Waste Dump',
      fromZoneId: 'Z-LOAD-04',
      toZoneId: 'Z-DUMP-02',
      excavatorId: 'EX-04',
      distanceKm: 3.6,
      avgGradePct: 7.9,
      conditionScore: 59,
      roadCondition: 'Degraded',
      trafficDensity: 3,
      riskScore: 67,
      material: 'overburden',
      waypoints: buildLoopWaypoints([
        [-38, -1.8, 4],
        [-44, 2.2, -14],
        [-34, 6.2, -32],
        [-12, 10.6, -42],
        [18, 13.8, -42],
        [46, 14.2, -36],
        [62, 14.4, -18],
        [68, 14.8, 4],
        [72, 15.2, 18],
        [54, 13.8, 18],
        [28, 13.4, 44],
        [-10, 12.2, 44],
        [-42, 6.6, 26],
      ]),
    },
  ];

  // Snap Y waypoints softly onto actual terrain + 0.15m clearance for smooth driving
  const snappedRoutes = routes.map((rt) => ({
    ...rt,
    waypoints: rt.waypoints.map(([wx, wy, wz]) => {
      const ground = getPitTerrainHeight(wx, wz, 6);
      return [wx, Math.max(ground, wy) + 0.08, wz] as [number, number, number];
    }),
  }));

  return { zones, routes: snappedRoutes };
}

export function buildMaintenanceHistory(
  unitId: string,
  rng: () => number,
): MaintenanceRecord[] {
  const components = [
    'Hydraulic Pump Assembly',
    'Final Drive Planetary',
    'Turbocharger & Aftercooler',
    'Suspension Strut Nitrogen',
    'Bucket Tooth & Lip Kit',
    'Transmission Valve Body',
    'Brake Cooling Pack',
    'Engine Oil & Filter Service',
  ];
  const techs = ['T. Hendrawan', 'A. Kurnia', 'S. Wibisono', 'R. Fadillah'];
  const types: MaintenanceRecord['type'][] = [
    'Preventive',
    'Inspection',
    'Corrective',
    'Component Swap',
  ];

  const count = 3 + Math.floor(rng() * 3);
  const records: MaintenanceRecord[] = [];
  for (let i = 0; i < count; i++) {
    const day = 28 - i * (5 + Math.floor(rng() * 7));
    const clampedDay = Math.max(1, day);
    const type = types[Math.floor(rng() * types.length)];
    records.push({
      id: `${unitId}-M${i + 1}`,
      date: `2026-11-${String(clampedDay).padStart(2, '0')}`,
      type,
      component: components[Math.floor(rng() * components.length)],
      downtimeHours: Number((1.5 + rng() * 9.5).toFixed(1)),
      technician: techs[Math.floor(rng() * techs.length)],
      notes:
        type === 'Preventive'
          ? 'Scheduled 500h PM service completed within tolerance.'
          : type === 'Corrective'
            ? 'Anomaly detected during telemetry check; component restored.'
            : 'Routine NDT inspection; wear rate nominal.',
    });
  }
  return records;
}

export function buildUtilizationHistory(
  baseUtil: number,
  rng: () => number,
): { hour: string; value: number }[] {
  const hours = ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'];
  return hours.map((hour, idx) => {
    const shiftDip = idx === 6 ? -14 : idx === 0 ? -8 : 0;
    const val = Math.max(32, Math.min(99, baseUtil + shiftDip + (rng() - 0.5) * 14));
    return { hour, value: Number(val.toFixed(1)) };
  });
}

export function generateFleet(
  config: MineConfig,
  haulageParams: HaulageParams,
  routes: HaulRoute[],
  zones: OperationalZone[],
): EquipmentUnit[] {
  const rng = createRng(config.randomSeed + 101);
  const units: EquipmentUnit[] = [];

  const excavatorSpecs = [
    { id: 'EX-01', name: 'PC2000 Shovel 01', model: 'Komatsu PC2000-11', zoneId: 'Z-LOAD-01', routeId: 'RT-01', mat: 'high_grade_ore' as MaterialType, vib: 2.9, temp: 87 },
    { id: 'EX-02', name: 'EX2600 Shovel 02', model: 'Hitachi EX2600-7', zoneId: 'Z-LOAD-02', routeId: 'RT-02', mat: 'overburden' as MaterialType, vib: 4.8, temp: 95 },
    { id: 'EX-03', name: '6020B Shovel 03', model: 'Cat 6020B', zoneId: 'Z-LOAD-03', routeId: 'RT-03', mat: 'low_grade_ore' as MaterialType, vib: 3.1, temp: 89 },
    { id: 'EX-04', name: 'PC1250 Backhoe 04', model: 'Komatsu PC1250-11', zoneId: 'Z-LOAD-04', routeId: 'RT-04', mat: 'overburden' as MaterialType, vib: 3.6, temp: 91 },
  ];

  excavatorSpecs.slice(0, Math.max(1, Math.min(4, haulageParams.excavatorCount))).forEach((spec, idx) => {
    const zone = zones.find((z) => z.id === spec.zoneId) ?? zones[0];
    const groundY = getPitTerrainHeight(zone.position[0], zone.position[2], config.benchCount);
    const oilPct = Math.round(72 + rng() * 24 - (idx === 1 ? 12 : 0));
    const health = computeHealthScore(spec.vib, spec.temp, oilPct, config);
    const util = idx === 1 ? 82.4 : 86.2 - idx * 1.9 + rng() * 4;
    const isMaint = false;
    units.push({
      id: spec.id,
      name: spec.name,
      model: spec.model,
      type: 'excavator',
      status: isMaint ? 'maintenance' : 'loading',
      location: zone.name,
      benchLevel: zone.benchLevel,
      assignedExcavatorId: null,
      assignedDumpId: null,
      routeId: spec.routeId,
      payloadTonnes: 0,
      capacityTonnes: 42,
      speedKmh: 0,
      utilizationPct: Number(util.toFixed(1)),
      availabilityPct: Number((92.5 + rng() * 5.5).toFixed(1)),
      cycleTimeMin: Number((0.42 + rng() * 0.14).toFixed(2)),
      fuelRateLph: Number((142 + rng() * 28).toFixed(1)),
      fuelPerTonne: Number((0.12 + rng() * 0.04).toFixed(3)),
      engineHours: Math.round(6420 + rng() * 4800),
      vibrationMmS: spec.vib,
      coolantTempC: spec.temp,
      hydraulicTempC: Math.round(68 + rng() * 14),
      oilConditionPct: oilPct,
      healthScore: health,
      maintenanceStatus: classifyMaintenanceStatus(health),
      nextServiceHours: Math.round(90 + rng() * 340),
      operator: OPERATORS[idx],
      material: spec.mat,
      position: [zone.position[0], groundY, zone.position[2]],
      headingRad: idx * 1.1 + 0.4,
      routeProgress: 0,
      shiftTonnes: Math.round(11500 + rng() * 3200),
      utilizationHistory: buildUtilizationHistory(util, rng),
      maintenanceHistory: buildMaintenanceHistory(spec.id, rng),
    });
  });

  // Haul trucks distributed deterministically across active routes
  const truckModels = ['Cat 793F', 'Komatsu 830E-5', 'Liebherr T 264'];
  const effectiveTrucks = Math.max(4, Math.min(28, haulageParams.truckCount));
  for (let i = 0; i < effectiveTrucks; i++) {
    const route = routes[i % routes.length];
    const progress = (i * 0.173 + Math.floor(i / routes.length) * 0.24) % 1;
    const isLoaded = progress < 0.5;
    const isQueued = i === 5 || i === 11;
    const isMaint = i === effectiveTrucks - 1 && effectiveTrucks >= 14;
    const status: EquipmentStatus = isMaint
      ? 'maintenance'
      : isQueued
        ? 'queued'
        : progress < 0.08
          ? 'loading'
          : progress < 0.48
            ? 'hauling'
            : progress < 0.56
              ? 'dumping'
              : 'returning';

    const cap = haulageParams.truckCapacityTonnes;
    const fillFactor = (haulageParams.payloadLimitPct / 100) * (0.95 + rng() * 0.08);
    const payload = isLoaded ? Math.round(cap * fillFactor) : 0;
    const speed = isMaint || isQueued || status === 'loading' || status === 'dumping'
      ? 0
      : Number(
          ((isLoaded ? haulageParams.travelSpeedLoadedKmh : haulageParams.travelSpeedEmptyKmh) *
            (0.9 + rng() * 0.2)).toFixed(1),
        );

    const wpIdx = Math.floor(progress * route.waypoints.length) % route.waypoints.length;
    const nextIdx = (wpIdx + 1) % route.waypoints.length;
    const wpA = route.waypoints[wpIdx];
    const wpB = route.waypoints[nextIdx];
    const segT = (progress * route.waypoints.length) % 1;
    const px = wpA[0] + (wpB[0] - wpA[0]) * segT;
    const pz = wpA[2] + (wpB[2] - wpA[2]) * segT;
    const py = getPitTerrainHeight(px, pz, config.benchCount);
    const heading = Math.atan2(wpB[0] - wpA[0], wpB[2] - wpA[2]);

    const vib = Number((i === 7 ? 7.4 : i === 2 || i === 11 ? 5.1 : 2.1 + rng() * 2.1).toFixed(1));
    const coolant = Math.round(i === 7 ? 103 : i === 11 ? 96 : 82 + rng() * 10);
    const oilPct = Math.round(i === 7 ? 56 : 70 + rng() * 28);
    const health = computeHealthScore(vib, coolant, oilPct, config);

    const cycleMin = Number(
      (
        haulageParams.loadingTimeMin +
        haulageParams.dumpingTimeMin +
        (route.distanceKm / Math.max(8, haulageParams.travelSpeedLoadedKmh)) * 60 +
        (route.distanceKm / Math.max(8, haulageParams.travelSpeedEmptyKmh)) * 60 +
        (isQueued ? 2.8 : 0.9) +
        (rng() - 0.5) * 2.2
      ).toFixed(2),
    );
    const util = isMaint ? 0 : Number((72 + rng() * 20).toFixed(1));
    const fuelLph = isMaint ? 0 : Number((isLoaded ? 118 + rng() * 26 : 88 + rng() * 22).toFixed(1));

    const unitId = `HT-${String(i + 1).padStart(2, '0')}`;
    const dumpZone = zones.find((z) => z.id === route.toZoneId);

    units.push({
      id: unitId,
      name: `Haul Truck ${String(i + 1).padStart(2, '0')}`,
      model: truckModels[i % truckModels.length],
      type: 'truck',
      status,
      location:
        status === 'loading'
          ? zones.find((z) => z.id === `Z-LOAD-0${(i % 4) + 1}`)?.name ?? route.name
          : status === 'dumping'
            ? dumpZone?.name ?? route.name
            : route.name,
      benchLevel: py < -8 ? 'EL -10m' : py < 2 ? 'EL -2m' : 'EL +14m',
      assignedExcavatorId: route.excavatorId,
      assignedDumpId: route.toZoneId,
      routeId: route.id,
      payloadTonnes: payload,
      capacityTonnes: cap,
      speedKmh: speed,
      utilizationPct: util,
      availabilityPct: isMaint ? 48.0 : Number((86 + rng() * 12).toFixed(1)),
      cycleTimeMin: cycleMin,
      fuelRateLph: fuelLph,
      fuelPerTonne: Number((0.46 + rng() * 0.14).toFixed(3)),
      engineHours: Math.round(4100 + rng() * 9800),
      vibrationMmS: vib,
      coolantTempC: coolant,
      hydraulicTempC: Math.round(64 + rng() * 18),
      oilConditionPct: oilPct,
      healthScore: health,
      maintenanceStatus: classifyMaintenanceStatus(health),
      nextServiceHours: Math.round(40 + rng() * 410),
      operator: OPERATORS[(i + 4) % OPERATORS.length],
      material: route.material,
      position: [px, py, pz],
      headingRad: heading,
      routeProgress: progress,
      shiftTonnes: isMaint ? 0 : Math.round((config.shiftHours * 60) / Math.max(8, cycleMin) * cap * 0.88),
      utilizationHistory: buildUtilizationHistory(isMaint ? 35 : util, rng),
      maintenanceHistory: buildMaintenanceHistory(unitId, rng),
    });
  }

  // Support fleet: 2 Dozers, 1 Grader, 1 Water Truck
  const supportSpecs = [
    { id: 'DZ-01', name: 'Dozer D10T 01', model: 'Cat D10T2', type: 'dozer' as const, x: 72, z: 28, loc: 'East Waste Dump', mat: 'overburden' as MaterialType },
    { id: 'DZ-02', name: 'Dozer D155 02', model: 'Komatsu D155AX-8', type: 'dozer' as const, x: -66, z: 32, loc: 'West Stockpile Pad', mat: 'low_grade_ore' as MaterialType },
    { id: 'GR-01', name: 'Motor Grader 16M', model: 'Cat 16M3', type: 'grader' as const, x: 40, z: -26, loc: 'North Ramp Corridor', mat: 'overburden' as MaterialType },
    { id: 'WT-01', name: 'Water Truck 01', model: 'Cat 777G Water', type: 'support' as const, x: -56, z: -22, loc: 'Workshop / Main Haul', mat: 'overburden' as MaterialType },
  ];

  supportSpecs.forEach((sp, idx) => {
    const gy = getPitTerrainHeight(sp.x, sp.z, config.benchCount);
    const vib = Number((2.2 + rng() * 1.4).toFixed(1));
    const coolant = Math.round(80 + rng() * 9);
    const oilPct = Math.round(78 + rng() * 19);
    const health = computeHealthScore(vib, coolant, oilPct, config);
    const util = Number((66 + rng() * 18).toFixed(1));
    units.push({
      id: sp.id,
      name: sp.name,
      model: sp.model,
      type: sp.type,
      status: 'active',
      location: sp.loc,
      benchLevel: gy < 0 ? 'EL -4m' : 'EL +14m',
      assignedExcavatorId: null,
      assignedDumpId: null,
      routeId: null,
      payloadTonnes: 0,
      capacityTonnes: sp.type === 'support' ? 75 : 0,
      speedKmh: sp.type === 'grader' ? 11.4 : sp.type === 'support' ? 18.2 : 6.5,
      utilizationPct: util,
      availabilityPct: Number((91 + rng() * 7).toFixed(1)),
      cycleTimeMin: 0,
      fuelRateLph: sp.type === 'dozer' ? 68.4 : 44.2,
      fuelPerTonne: 0,
      engineHours: Math.round(5200 + rng() * 4200),
      vibrationMmS: vib,
      coolantTempC: coolant,
      hydraulicTempC: Math.round(62 + rng() * 12),
      oilConditionPct: oilPct,
      healthScore: health,
      maintenanceStatus: classifyMaintenanceStatus(health),
      nextServiceHours: Math.round(110 + rng() * 280),
      operator: OPERATORS[(20 + idx) % OPERATORS.length],
      material: sp.mat,
      position: [sp.x, gy, sp.z],
      headingRad: idx * 0.9,
      routeProgress: 0,
      shiftTonnes: 0,
      utilizationHistory: buildUtilizationHistory(util, rng),
      maintenanceHistory: buildMaintenanceHistory(sp.id, rng),
    });
  });

  return units;
}

export function computeHealthScore(
  vibrationMmS: number,
  coolantTempC: number,
  oilConditionPct: number,
  config: MineConfig,
): number {
  const vibPenalty =
    vibrationMmS > config.vibrationCriticalThreshold
      ? 35 + (vibrationMmS - config.vibrationCriticalThreshold) * 5
      : vibrationMmS > config.vibrationWarningThreshold
        ? 14 + (vibrationMmS - config.vibrationWarningThreshold) * 6
        : Math.max(0, (vibrationMmS - 2.0) * 4);

  const tempPenalty =
    coolantTempC > config.coolantCriticalThresholdC
      ? 28 + (coolantTempC - config.coolantCriticalThresholdC) * 2
      : coolantTempC > config.coolantWarningThresholdC
        ? 10 + (coolantTempC - config.coolantWarningThresholdC) * 2
        : 0;

  const oilPenalty =
    oilConditionPct < config.oilWarningThresholdPct
      ? (config.oilWarningThresholdPct - oilConditionPct) * 1.1
      : (100 - oilConditionPct) * 0.25;

  return Math.max(18, Math.min(100, Math.round(100 - vibPenalty - tempPenalty - oilPenalty)));
}

export function classifyMaintenanceStatus(
  healthScore: number,
): EquipmentUnit['maintenanceStatus'] {
  if (healthScore >= 82) return 'Optimal';
  if (healthScore >= 68) return 'Monitor';
  if (healthScore >= 52) return 'Due Soon';
  return 'Critical';
}

// Mathematical Haulage Optimization Engine (Match-Factor + Queue-Aware Greedy Allocator)
export function runHaulageOptimization(
  params: HaulageParams,
  config: MineConfig,
  routes: HaulRoute[],
  zones: OperationalZone[],
): HaulageOptimizationResult {
  const exCount = Math.max(1, Math.min(4, Math.round(params.excavatorCount)));
  const truckCount = Math.max(1, Math.round(params.truckCount));
  const activeRoutes = routes.slice(0, exCount);

  const effectivePayload = params.truckCapacityTonnes * (params.payloadLimitPct / 100);
  const resistancePenalty = 1 + Math.max(0, params.roadRollingResistancePct - 2.0) * 0.045;
  const speedLoaded = Math.max(8, params.travelSpeedLoadedKmh / resistancePenalty);
  const speedEmpty = Math.max(10, params.travelSpeedEmptyKmh / (1 + (resistancePenalty - 1) * 0.55));
  const spottingMin = 0.65;

  // Baseline: uniform/round-robin assignment ignoring haul distance differences
  const baseAllocCounts = new Array(exCount).fill(Math.floor(truckCount / exCount));
  for (let i = 0; i < truckCount % exCount; i++) baseAllocCounts[i]++;

  // Compute route-specific raw cycle time (excluding queue wait)
  const routeDistances = activeRoutes.map((r) => {
    const scale = params.haulDistanceKm / 3.2;
    return Number((r.distanceKm * scale).toFixed(2));
  });

  const rawCycleTimes = routeDistances.map((dist) => {
    const loadedMin = (dist / speedLoaded) * 60;
    const emptyMin = (dist / speedEmpty) * 60;
    return spottingMin + params.loadingTimeMin + loadedMin + params.dumpingTimeMin + emptyMin;
  });

  // Deterministic greedy marginal-throughput optimization allocator:
  // Iteratively assign each truck to the excavator where adding it yields the highest marginal effective TPH.
  const evalShovelTph = (trucks: number, exIdx: number): { tph: number; mf: number; waitMin: number; cycleMin: number } => {
    if (trucks <= 0) return { tph: 0, mf: 0, waitMin: 0, cycleMin: rawCycleTimes[exIdx] };
    const loadCycle = params.loadingTimeMin + spottingMin;
    const rawCycle = rawCycleTimes[exIdx];
    const mf = (trucks * loadCycle) / rawCycle;
    // Smooth M/M/1-inspired queueing approximation tuned for haul truck bunching
    const waitFactor = mf <= 0.7 ? 0.15 * mf : 0.15 * 0.7 + Math.pow(mf - 0.7, 1.65) * 1.45;
    const waitMin = Math.max(0.15, waitFactor * loadCycle);
    const totalCycle = rawCycle + waitMin;
    const truckLimitedTph = (trucks * effectivePayload * 60) / totalCycle;
    const shovelMaxTph = (effectivePayload * 60) / loadCycle;
    // Softly cap by shovel capacity accounting for stochastic bunching efficiency
    const efficiency = 1 - Math.exp(-1.55 * mf);
    const effectiveTph = Math.min(truckLimitedTph, shovelMaxTph * (0.94 * efficiency + 0.06));
    return { tph: effectiveTph, mf, waitMin, cycleMin: totalCycle };
  };

  const optAllocCounts = new Array(exCount).fill(1);
  let remaining = truckCount - exCount;
  if (remaining < 0) {
    // Fewer trucks than excavators
    for (let i = 0; i < exCount; i++) optAllocCounts[i] = i < truckCount ? 1 : 0;
    remaining = 0;
  }

  while (remaining > 0) {
    let bestIdx = 0;
    let bestMarginal = -Infinity;
    for (let i = 0; i < exCount; i++) {
      const curr = evalShovelTph(optAllocCounts[i], i).tph;
      const next = evalShovelTph(optAllocCounts[i] + 1, i).tph;
      const marginal = next - curr;
      if (marginal > bestMarginal) {
        bestMarginal = marginal;
        bestIdx = i;
      }
    }
    optAllocCounts[bestIdx]++;
    remaining--;
  }

  // Slight operational routing optimization benefit (dynamic dispatch reduces bunching wait by 12% and saves 3% fuel)
  const allocations: ExcavatorAllocation[] = activeRoutes.map((rt, i) => {
    const dump = zones.find((z) => z.id === rt.toZoneId);
    const base = evalShovelTph(baseAllocCounts[i], i);
    const optRaw = evalShovelTph(optAllocCounts[i], i);
    const optWait = Math.max(0.12, optRaw.waitMin * 0.84);
    const optCycle = rawCycleTimes[i] + optWait;
    const optTph = Math.min(
      (optAllocCounts[i] * effectivePayload * 60) / optCycle,
      (effectivePayload * 60) / (params.loadingTimeMin + spottingMin),
    ) * 0.99;

    return {
      excavatorId: rt.excavatorId,
      excavatorName: `Shovel ${rt.excavatorId}`,
      benchLevel: zones.find((z) => z.id === rt.fromZoneId)?.benchLevel ?? 'EL -6m',
      material: rt.material,
      dumpId: rt.toZoneId,
      dumpName: dump?.name ?? rt.toZoneId,
      distanceKm: routeDistances[i],
      baselineTrucks: baseAllocCounts[i],
      optimizedTrucks: optAllocCounts[i],
      matchFactorBaseline: Number(base.mf.toFixed(2)),
      matchFactorOptimized: Number(optRaw.mf.toFixed(2)),
      estimatedTphBaseline: Math.round(base.tph),
      estimatedTphOptimized: Math.round(Math.max(base.tph, optTph)),
      waitTimeMinBaseline: Number(base.waitMin.toFixed(2)),
      waitTimeMinOptimized: Number(optWait.toFixed(2)),
    };
  });

  const summarize = (isOpt: boolean): HaulageMetrics => {
    const totalTph = allocations.reduce(
      (s, a) => s + (isOpt ? a.estimatedTphOptimized : a.estimatedTphBaseline),
      0,
    );
    const weightedWait =
      allocations.reduce(
        (s, a) =>
          s +
          (isOpt
            ? a.waitTimeMinOptimized * a.optimizedTrucks
            : a.waitTimeMinBaseline * a.baselineTrucks),
        0,
      ) / Math.max(1, truckCount);

    const weightedCycle =
      allocations.reduce(
        (s, a, i) =>
          s +
          (rawCycleTimes[i] + (isOpt ? a.waitTimeMinOptimized : a.waitTimeMinBaseline)) *
            (isOpt ? a.optimizedTrucks : a.baselineTrucks),
        0,
      ) / Math.max(1, truckCount);

    const avgMf =
      allocations.reduce(
        (s, a) => s + (isOpt ? a.matchFactorOptimized : a.matchFactorBaseline),
        0,
      ) / Math.max(1, exCount);

    const fleetUtil = Math.min(96, Math.max(42, ((weightedCycle - weightedWait) / weightedCycle) * 94));
    const exUtil = Math.min(96, Math.max(45, avgMf * 78));

    const fuelBurnPerTruckLph = (96 + params.roadRollingResistancePct * 6.5) * (isOpt ? 0.955 : 1.0);
    const fuelLphTotal = fuelBurnPerTruckLph * truckCount + exCount * 146 + 4 * 52;
    const fuelPerTonne = totalTph > 0 ? fuelLphTotal / totalTph : 0;

    const shiftTonnes = totalTph * config.shiftHours;
    const hourlyOpCost =
      truckCount * config.truckHourlyCostUsd +
      exCount * config.excavatorHourlyCostUsd +
      4 * config.supportHourlyCostUsd +
      fuelLphTotal * params.fuelCostPerLiter;
    const costPerTonneUsd = totalTph > 0 ? hourlyOpCost / totalTph : 0;

    return {
      productionTph: Math.round(totalTph),
      shiftTonnes: Math.round(shiftTonnes),
      avgCycleTimeMin: Number(weightedCycle.toFixed(2)),
      avgWaitTimeMin: Number(weightedWait.toFixed(2)),
      fleetUtilizationPct: Number(fleetUtil.toFixed(1)),
      excavatorUtilizationPct: Number(exUtil.toFixed(1)),
      fuelLphTotal: Math.round(fuelLphTotal),
      fuelPerTonne: Number(fuelPerTonne.toFixed(3)),
      costPerTonneUsd: Number(costPerTonneUsd.toFixed(2)),
      matchFactor: Number(avgMf.toFixed(2)),
      targetAchievementPct: Number(
        ((totalTph / Math.max(1, params.targetTonnesPerHour)) * 100).toFixed(1),
      ),
    };
  };

  const baseline = summarize(false);
  const optimized = summarize(true);

  const pct = (next: number, prev: number) =>
    prev === 0 ? 0 : Number((((next - prev) / prev) * 100).toFixed(1));

  return {
    baseline,
    optimized,
    allocations,
    deltaProductionPct: pct(optimized.productionTph, baseline.productionTph),
    deltaCycleTimePct: pct(optimized.avgCycleTimeMin, baseline.avgCycleTimeMin),
    deltaWaitTimePct: pct(optimized.avgWaitTimeMin, baseline.avgWaitTimeMin),
    deltaFuelPerTonnePct: pct(optimized.fuelPerTonne, baseline.fuelPerTonne),
    deltaCostPerTonnePct: pct(optimized.costPerTonneUsd, baseline.costPerTonneUsd),
    assumptions: [
      'Deterministic greedy marginal-throughput allocator coupled with a smooth M/M/1-inspired shovel queuing curve.',
      `Spotting time fixed at ${spottingMin.toFixed(2)} min; haul rolling resistance penalty is +4.5% travel time per 1% above 2% baseline.`,
      'Dynamic dispatch routing reduces truck bunching delay by ~16% and idle fuel burn by ~4.5% versus static round-robin allocation.',
      'All results are synthetic engineering approximations for planning comparison and do not represent live dispatch telemetry.',
    ],
  };
}

export function generateShiftProduction(
  config: MineConfig,
  haulageParams: HaulageParams,
  optimization: HaulageOptimizationResult,
): ShiftProductionPoint[] {
  const rng = createRng(config.randomSeed + 202);
  const baseTph = optimization.baseline.productionTph;
  const targetTph = haulageParams.targetTonnesPerHour;

  const hours = [
    '06:00', '07:00', '08:00', '09:00', '10:00', '11:00',
    '12:00', '13:00', '14:00', '15:00', '16:00', '17:00',
    '18:00', '19:00', '20:00', '21:00', '22:00', '23:00',
    '00:00', '01:00', '02:00', '03:00', '04:00', '05:00',
  ];

  return hours.map((hour, idx) => {
    const shift: 'Day' | 'Night' = idx < 12 ? 'Day' : 'Night';
    const handoverFactor = idx === 0 || idx === 12 ? 0.84 : idx === 6 || idx === 18 ? 0.81 : 1.0;
    const nightFactor = shift === 'Night' ? 0.94 : 1.0;
    const wave = 1 + Math.sin(idx * 0.7) * 0.05 + (rng() - 0.5) * 0.08;
    const actual = Math.round(baseTph * handoverFactor * nightFactor * wave);
    const planned = Math.round(targetTph * (idx === 6 || idx === 18 ? 0.9 : 1.0));

    const ob = Math.round(actual * (0.48 + (rng() - 0.5) * 0.04));
    const hg = Math.round(actual * (0.28 + (rng() - 0.5) * 0.03));
    const lg = Math.round(actual * (0.17 + (rng() - 0.5) * 0.02));
    const ts = Math.max(0, actual - ob - hg - lg);

    return {
      hour,
      shift,
      actualTonnes: actual,
      plannedTonnes: planned,
      overburden: ob,
      highGradeOre: hg,
      lowGradeOre: lg,
      topsoil: ts,
      tph: actual,
      fuelLiters: Math.round(actual * (optimization.baseline.fuelPerTonne + (rng() - 0.5) * 0.05)),
      utilizationPct: Number(
        Math.max(60, Math.min(96, optimization.baseline.fleetUtilizationPct * handoverFactor * (0.96 + rng() * 0.08))).toFixed(1),
      ),
      avgCycleMin: Number(
        (optimization.baseline.avgCycleTimeMin * (shift === 'Night' ? 1.04 : 1.0) * (0.94 + rng() * 0.12)).toFixed(2),
      ),
    };
  });
}

export function generateCycleRecords(
  fleet: EquipmentUnit[],
  routes: HaulRoute[],
  haulageParams: HaulageParams,
  config: MineConfig,
): CycleRecord[] {
  const rng = createRng(config.randomSeed + 303);
  const trucks = fleet.filter((u) => u.type === 'truck');
  const records: CycleRecord[] = [];
  const reasons = [
    'Shovel hang & queue spike',
    'Ramp wet-spot speed restriction',
    'Crusher hopper bridge delay',
    'Re-spotting clearance delay',
  ];

  for (let i = 0; i < 64; i++) {
    const truck = trucks[i % Math.max(1, trucks.length)];
    const route = routes.find((r) => r.id === truck?.routeId) ?? routes[i % routes.length];
    const isAbnormal = i % 9 === 4 || i === 12 || i === 41;

    const spottingMin = Number((0.45 + rng() * 0.45 + (isAbnormal ? 0.6 : 0)).toFixed(2));
    const loadingMin = Number((haulageParams.loadingTimeMin * (0.86 + rng() * 0.28)).toFixed(2));
    const loadedTravelMin = Number(
      (((route.distanceKm / Math.max(8, haulageParams.travelSpeedLoadedKmh)) * 60) *
        (0.9 + rng() * 0.22 + (isAbnormal ? 0.35 : 0))).toFixed(2),
    );
    const dumpingMin = Number((haulageParams.dumpingTimeMin * (0.85 + rng() * 0.32)).toFixed(2));
    const emptyReturnMin = Number(
      (((route.distanceKm / Math.max(10, haulageParams.travelSpeedEmptyKmh)) * 60) *
        (0.9 + rng() * 0.2)).toFixed(2),
    );
    const waitMin = Number((0.5 + rng() * 1.6 + (isAbnormal ? 3.8 : 0)).toFixed(2));
    const totalMin = Number(
      (spottingMin + loadingMin + loadedTravelMin + dumpingMin + emptyReturnMin + waitMin).toFixed(2),
    );

    const hh = 6 + Math.floor(i / 4) % 12;
    const mm = (i * 13) % 60;

    records.push({
      id: `CYC-${1040 + i}`,
      truckId: truck?.id ?? `HT-${String((i % 16) + 1).padStart(2, '0')}`,
      excavatorId: route.excavatorId,
      dumpId: route.toZoneId,
      routeId: route.id,
      shift: i < 40 ? 'Day' : 'Night',
      material: route.material,
      timestamp: `2026-12-23 ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
      spottingMin,
      loadingMin,
      loadedTravelMin,
      dumpingMin,
      emptyReturnMin,
      waitMin,
      totalMin,
      payloadTonnes: Math.round(haulageParams.truckCapacityTonnes * (0.93 + rng() * 0.12)),
      abnormal: isAbnormal,
      anomalyReason: isAbnormal ? reasons[i % reasons.length] : undefined,
    });
  }

  return records;
}

export function computePercentile(values: number[], percentile: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = (percentile / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return Number(sorted[lo].toFixed(2));
  return Number((sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo)).toFixed(2));
}

export function generatePredictiveForecast(
  shiftData: ShiftProductionPoint[],
  optimization: HaulageOptimizationResult,
): PredictiveForecastPoint[] {
  const recent = shiftData.slice(-8);
  const mean = recent.reduce((s, d) => s + d.actualTonnes, 0) / Math.max(1, recent.length);
  const slope =
    recent.length >= 2
      ? (recent[recent.length - 1].actualTonnes - recent[0].actualTonnes) / recent.length
      : 0;

  const historyPoints: PredictiveForecastPoint[] = recent.map((d, i) => ({
    period: d.hour,
    historical: d.actualTonnes,
    predicted: Math.round(d.actualTonnes * (0.99 + (i % 2 === 0 ? 0.015 : -0.01))),
    lowerBound: Math.round(d.actualTonnes * 0.93),
    upperBound: Math.round(d.actualTonnes * 1.07),
    congestionRiskPct: Math.min(92, Math.max(18, Math.round(28 + (d.avgCycleMin - optimization.baseline.avgCycleTimeMin) * 14))),
  }));

  const futureLabels = ['+1h', '+2h', '+3h', '+4h', '+5h', '+6h'];
  const futurePoints: PredictiveForecastPoint[] = futureLabels.map((label, i) => {
    const pred = Math.round(mean + slope * (i + 1) * 0.35 + Math.sin(i * 1.1) * 95);
    const band = Math.round(210 + i * 75);
    return {
      period: label,
      predicted: pred,
      lowerBound: pred - band,
      upperBound: pred + band,
      congestionRiskPct: Math.min(88, Math.max(22, Math.round(36 + i * 6 + Math.sin(i) * 8))),
    };
  });

  return [...historyPoints, ...futurePoints];
}

export function evaluateScenario(
  scenario: ScenarioDefinition,
  baseParams: HaulageParams,
  config: MineConfig,
  routes: HaulRoute[],
  zones: OperationalZone[],
  baselineMetrics?: HaulageMetrics,
): ScenarioEvaluation {
  const modifiedParams: HaulageParams = {
    ...baseParams,
    truckCount: Math.max(2, baseParams.truckCount + scenario.deltaTrucks),
    excavatorCount: Math.max(1, Math.min(4, baseParams.excavatorCount + scenario.deltaExcavators)),
    haulDistanceKm: Number((baseParams.haulDistanceKm * scenario.distanceMultiplier).toFixed(2)),
    travelSpeedLoadedKmh: Number((baseParams.travelSpeedLoadedKmh * scenario.speedMultiplier).toFixed(1)),
    travelSpeedEmptyKmh: Number((baseParams.travelSpeedEmptyKmh * scenario.speedMultiplier).toFixed(1)),
    payloadLimitPct: Number((baseParams.payloadLimitPct * scenario.payloadMultiplier).toFixed(1)),
    roadRollingResistancePct: Math.max(1.5, baseParams.roadRollingResistancePct + scenario.roadResistanceDeltaPct),
    dumpingTimeMin: baseParams.dumpingTimeMin + scenario.dumpQueuePenaltyMin,
    fuelCostPerLiter: Number((baseParams.fuelCostPerLiter * scenario.fuelCostMultiplier).toFixed(2)),
  };

  const result = runHaulageOptimization(modifiedParams, config, routes, zones);
  const m = result.baseline;
  const shiftOperatingCostUsd = Math.round(m.costPerTonneUsd * m.shiftTonnes);
  // Blended ore/overburden economic value
  const blendedValuePerTonne = config.oreValuePerTonneUsd * 0.45 + config.overburdenCreditUsd * 0.55;
  const shiftValueUsd = Math.round(m.shiftTonnes * blendedValuePerTonne);
  const netMarginPerTonneUsd = Number((blendedValuePerTonne - m.costPerTonneUsd).toFixed(2));

  const ref = baselineMetrics ?? m;
  const pct = (next: number, prev: number) =>
    prev === 0 ? 0 : Number((((next - prev) / prev) * 100).toFixed(1));

  return {
    scenarioId: scenario.id,
    name: scenario.name,
    productionTph: m.productionTph,
    shiftTonnes: m.shiftTonnes,
    avgCycleTimeMin: m.avgCycleTimeMin,
    avgWaitTimeMin: m.avgWaitTimeMin,
    utilizationPct: m.fleetUtilizationPct,
    fuelPerTonne: m.fuelPerTonne,
    costPerTonneUsd: m.costPerTonneUsd,
    shiftOperatingCostUsd,
    shiftValueUsd,
    netMarginPerTonneUsd,
    deltaProductionPct: pct(m.productionTph, ref.productionTph),
    deltaCostPerTonnePct: pct(m.costPerTonneUsd, ref.costPerTonneUsd),
    deltaFuelPerTonnePct: pct(m.fuelPerTonne, ref.fuelPerTonne),
  };
}

export function generateAlerts(
  fleet: EquipmentUnit[],
  zones: OperationalZone[],
  routes: HaulRoute[],
  config: MineConfig,
): OperationalAlert[] {
  const alerts: OperationalAlert[] = [];

  fleet.forEach((u) => {
    if (u.vibrationMmS >= config.vibrationCriticalThreshold) {
      alerts.push({
        id: `ALR-VIB-${u.id}`,
        severity: 'critical',
        category: 'Health',
        title: `High vibration signature on ${u.id}`,
        detail: `${u.model} recorded ${u.vibrationMmS} mm/s (critical threshold ${config.vibrationCriticalThreshold} mm/s). Inspect drivetrain mounts.`,
        equipmentId: u.id,
        timestamp: '10:42',
        acknowledged: false,
      });
    } else if (u.coolantTempC >= config.coolantWarningThresholdC) {
      alerts.push({
        id: `ALR-TMP-${u.id}`,
        severity: 'warning',
        category: 'Health',
        title: `Elevated coolant temp on ${u.id}`,
        detail: `Coolant at ${u.coolantTempC}°C (warning threshold ${config.coolantWarningThresholdC}°C) on ${u.location}.`,
        equipmentId: u.id,
        timestamp: '10:38',
        acknowledged: false,
      });
    }
  });

  zones.forEach((z) => {
    if (z.status === 'congested') {
      alerts.push({
        id: `ALR-Q-${z.id}`,
        severity: 'warning',
        category: 'Queue',
        title: `Queue buildup at ${z.name}`,
        detail: `${z.queueCount} trucks waiting with ${z.avgWaitMin.toFixed(1)} min mean delay. Consider rerouting one haul truck.`,
        zoneId: z.id,
        timestamp: '10:34',
        acknowledged: false,
      });
    }
  });

  routes.forEach((r) => {
    if (r.roadCondition === 'Degraded') {
      alerts.push({
        id: `ALR-RD-${r.id}`,
        severity: 'warning',
        category: 'Road',
        title: `Degraded haul surface on ${r.name}`,
        detail: `Condition index ${r.conditionScore}/100. Dispatch grader GR-01 to reshape ramp drainage.`,
        timestamp: '10:18',
        acknowledged: false,
      });
    }
  });

  alerts.push({
    id: 'ALR-OPT-01',
    severity: 'info',
    category: 'Optimization',
    title: 'Haulage reallocation opportunity ready',
    detail: 'Match-factor allocator identified a queue reduction by shifting one unit off East Cut RT-02.',
    timestamp: '10:05',
    acknowledged: true,
  });

  return alerts;
}

export function generateInitialActivity(): SimulationActivity[] {
  return [
    {
      id: 'ACT-01',
      timestamp: '10:42',
      action: 'Health scan complete',
      module: 'health',
      summary: 'Flagged HT-08 vibration anomaly (7.4 mm/s) for maintenance review.',
    },
    {
      id: 'ACT-02',
      timestamp: '10:31',
      action: 'Queue alert raised',
      module: 'queues',
      summary: 'East Cut Loading Face exceeded 1.5 min mean wait threshold.',
    },
    {
      id: 'ACT-03',
      timestamp: '10:15',
      action: 'Optimization evaluated',
      module: 'haulage',
      summary: 'Baseline vs optimal match-factor comparison generated for 16 trucks.',
    },
    {
      id: 'ACT-04',
      timestamp: '09:50',
      action: 'Shift forecast updated',
      module: 'predictive',
      summary: 'Local regression horizon refreshed with latest 8-hour throughput window.',
    },
  ];
}

export function computeSnapshot(
  fleet: EquipmentUnit[],
  shiftData: ShiftProductionPoint[],
  optimization: HaulageOptimizationResult,
  haulageParams: HaulageParams,
  appliedOptimized: boolean,
): OperationalSnapshot {
  const excavators = fleet.filter((u) => u.type === 'excavator');
  const trucks = fleet.filter((u) => u.type === 'truck');
  const activeEx = excavators.filter((u) => u.status !== 'maintenance' && u.status !== 'down').length;
  const activeTr = trucks.filter((u) => u.status !== 'maintenance' && u.status !== 'down').length;
  const metrics = appliedOptimized ? optimization.optimized : optimization.baseline;

  const dayShift = shiftData.slice(0, 12);
  const actualDayTotal = Math.round(
    dayShift.reduce((s, d) => s + d.actualTonnes, 0) * (appliedOptimized ? 1 + optimization.deltaProductionPct / 100 : 1),
  );
  const plannedDayTotal = dayShift.reduce((s, d) => s + d.plannedTonnes, 0);
  const fuelTotal = Math.round(
    dayShift.reduce((s, d) => s + d.fuelLiters, 0) * (appliedOptimized ? 0.96 : 1),
  );

  const availability =
    fleet.reduce((s, u) => s + u.availabilityPct, 0) / Math.max(1, fleet.length);

  return {
    totalMaterialMoved: actualDayTotal,
    plannedMaterialMoved: plannedDayTotal,
    tonnesPerHour: metrics.productionTph,
    targetTonnesPerHour: haulageParams.targetTonnesPerHour,
    activeExcavators: activeEx,
    totalExcavators: excavators.length,
    activeTrucks: activeTr,
    totalTrucks: trucks.length,
    fleetUtilizationPct: metrics.fleetUtilizationPct,
    avgCycleTimeMin: metrics.avgCycleTimeMin,
    productionAchievementPct: Number(
      ((actualDayTotal / Math.max(1, plannedDayTotal)) * 100).toFixed(1),
    ),
    fuelConsumptionLiters: fuelTotal,
    fuelPerTonne: metrics.fuelPerTonne,
    operationalAvailabilityPct: Number(availability.toFixed(1)),
    avgQueueWaitMin: metrics.avgWaitTimeMin,
    costPerTonneUsd: metrics.costPerTonneUsd,
  };
}

// Pure CSV helpers for Data Explorer import/export
export function serializeToCsv(rows: Record<string, string | number | boolean | null | undefined>[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0]);
  const escape = (val: unknown) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const lines = [headers.join(',')];
  for (const row of rows) {
    lines.push(headers.map((h) => escape(row[h])).join(','));
  }
  return lines.join('\n');
}

export function parseCsvText(csv: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = csv
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  if (lines.length === 0) return { headers: [], rows: [] };

  const parseLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          result.push(current.trim());
          current = '';
        } else {
          current += ch;
        }
      }
    }
    result.push(current.trim());
    return result;
  };

  const headers = parseLine(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const vals = parseLine(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? '';
    });
    return obj;
  });
  return { headers, rows };
}

export function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
