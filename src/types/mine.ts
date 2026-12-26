export type ModuleId =
  | 'overview'
  | 'twin'
  | 'fleet'
  | 'haulage'
  | 'cycle'
  | 'queues'
  | 'production'
  | 'predictive'
  | 'health'
  | 'energy'
  | 'datascience'
  | 'scenarios'
  | 'economics'
  | 'explorer'
  | 'config'
  | 'docs';

export type LightingMode = 'day' | 'dusk' | 'night';

export type WeatherMode = 'clear' | 'overcast' | 'rain' | 'storm';

export type RoadHazardKind = 'wet_slip' | 'rockfall' | 'speed_zone' | 'grading';

export type DispatchAlgorithm = 'greedy' | 'mtw' | 'lp_flow' | 'dynamic_mf';

export type EquipmentType = 'excavator' | 'truck' | 'dozer' | 'grader' | 'support';

export type EquipmentStatus =
  | 'active'
  | 'loading'
  | 'hauling'
  | 'dumping'
  | 'returning'
  | 'queued'
  | 'idle'
  | 'maintenance'
  | 'down';

export type MaterialType = 'overburden' | 'high_grade_ore' | 'low_grade_ore' | 'topsoil';

export type CameraMode =
  | 'orbit'
  | 'topdown'
  | 'firstperson'
  | 'tracking'
  | 'cinematic'
  | 'rim';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type EnvironmentMode = 'Simulation' | 'Baseline' | 'Forecast';

export interface SpatialLayerState {
  routes: boolean;
  traffic: boolean;
  production: boolean;
  elevation: boolean;
  roadConditions: boolean;
  queueCongestion: boolean;
  operationalRisk: boolean;
  gisGrid: boolean;
  slopeHeatmap: boolean;
  drillBlast: boolean;
  blockModel: boolean;
  trolleyRamp: boolean;
}

export interface HaulSegmentInfo {
  id: string;
  routeId: string;
  routeName: string;
  index: number;
  lengthM: number;
  gradePct: number;
  elevationStartM: number;
  elevationEndM: number;
  rollingResistancePct: number;
  speedLimitKmh: number;
  surfaceIri: number;
  trafficCount: number;
  riskLevel: 'Low' | 'Moderate' | 'High';
  utmStart: string;
  utmEnd: string;
}

export interface DispatchRadioEvent {
  id: string;
  time: string;
  unitId: string;
  event: string;
  tone: 'info' | 'ok' | 'warn';
}

export interface SegmentHazard {
  segmentId: string;
  routeId: string;
  kind: RoadHazardKind;
  speedCapKmh: number;
  rrPenaltyPct: number;
  label: string;
  appliedAt: string;
}

export interface LiveOperationalEvent {
  id: string;
  time: string;
  category: 'Weather' | 'Hazard' | 'Breakdown' | 'Delay' | 'Dispatch' | 'Maintenance';
  severity: 'info' | 'warning' | 'critical';
  unitId?: string;
  message: string;
}

export interface ComponentRulItem {
  id: string;
  unitId: string;
  model: string;
  component: 'Engine' | 'Hydraulic Pump' | 'Transmission' | 'Tires' | 'Final Drive';
  remainingHours: number;
  lifePct: number;
  urgency: 'Nominal' | 'Watch' | 'Urgent' | 'Critical';
  recommendedWindow: string;
  estimatedDowntimeH: number;
}

export interface ScheduledPmRecord {
  id: string;
  unitId: string;
  component: string;
  window: string;
  scheduledAt: string;
}

export interface OreBlockCell {
  id: string;
  benchLevel: string;
  x: number;
  y: number;
  z: number;
  gradeGt: number;
  tonnes: number;
  rockType: 'Oxide' | 'Transition' | 'Sulfide' | 'Waste Shale';
}

export type BayDetourTarget = 'fuel' | 'workshop';

export interface MaintenanceGanttTask {
  id: string;
  unitId: string;
  component: string;
  bay: 'Bay 1 (Heavy)' | 'Bay 2 (PM Lube)' | 'Bay 3 (Tyre & Hyd)';
  startDay: number; // 0..6
  durationDays: number;
  urgency: ComponentRulItem['urgency'];
  status: 'Scheduled' | 'Recommended';
}

export interface MaintenanceRecord {
  id: string;
  date: string;
  type: 'Preventive' | 'Corrective' | 'Inspection' | 'Component Swap';
  component: string;
  downtimeHours: number;
  technician: string;
  notes: string;
}

export interface EquipmentUnit {
  id: string;
  name: string;
  model: string;
  type: EquipmentType;
  status: EquipmentStatus;
  location: string;
  benchLevel: string;
  assignedExcavatorId: string | null;
  assignedDumpId: string | null;
  routeId: string | null;
  payloadTonnes: number;
  capacityTonnes: number;
  speedKmh: number;
  utilizationPct: number;
  availabilityPct: number;
  cycleTimeMin: number;
  fuelRateLph: number;
  fuelPerTonne: number;
  engineHours: number;
  vibrationMmS: number;
  coolantTempC: number;
  hydraulicTempC: number;
  oilConditionPct: number;
  healthScore: number;
  maintenanceStatus: 'Optimal' | 'Due Soon' | 'Monitor' | 'Critical';
  nextServiceHours: number;
  operator: string;
  material: MaterialType;
  position: [number, number, number];
  headingRad: number;
  routeProgress: number;
  shiftTonnes: number;
  utilizationHistory: { hour: string; value: number }[];
  maintenanceHistory: MaintenanceRecord[];
}

export interface OperationalZone {
  id: string;
  name: string;
  kind: 'loading' | 'dumping' | 'stockpile' | 'facility' | 'drainage' | 'excavation';
  benchLevel: string;
  material?: MaterialType;
  position: [number, number, number];
  radius: number;
  capacityTonnes?: number;
  currentTonnes?: number;
  assignedEquipmentCount: number;
  throughputTph: number;
  queueCount: number;
  avgWaitMin: number;
  status: 'normal' | 'congested' | 'restricted';
  description: string;
}

export interface HaulRoute {
  id: string;
  name: string;
  fromZoneId: string;
  toZoneId: string;
  excavatorId: string;
  distanceKm: number;
  avgGradePct: number;
  conditionScore: number; // 0-100
  roadCondition: 'Good' | 'Fair' | 'Degraded';
  trafficDensity: number; // trucks currently on route
  riskScore: number; // 0-100
  material: MaterialType;
  waypoints: [number, number, number][];
}

export interface HaulageParams {
  truckCount: number;
  excavatorCount: number;
  truckCapacityTonnes: number;
  haulDistanceKm: number;
  loadingTimeMin: number;
  dumpingTimeMin: number;
  travelSpeedLoadedKmh: number;
  travelSpeedEmptyKmh: number;
  fuelCostPerLiter: number;
  targetTonnesPerHour: number;
  roadRollingResistancePct: number;
  payloadLimitPct: number;
}

export interface ExcavatorAllocation {
  excavatorId: string;
  excavatorName: string;
  benchLevel: string;
  material: MaterialType;
  dumpId: string;
  dumpName: string;
  distanceKm: number;
  baselineTrucks: number;
  optimizedTrucks: number;
  matchFactorBaseline: number;
  matchFactorOptimized: number;
  estimatedTphBaseline: number;
  estimatedTphOptimized: number;
  waitTimeMinBaseline: number;
  waitTimeMinOptimized: number;
}

export interface HaulageMetrics {
  productionTph: number;
  shiftTonnes: number;
  avgCycleTimeMin: number;
  avgWaitTimeMin: number;
  fleetUtilizationPct: number;
  excavatorUtilizationPct: number;
  fuelLphTotal: number;
  fuelPerTonne: number;
  costPerTonneUsd: number;
  matchFactor: number;
  targetAchievementPct: number;
}

export interface HaulageOptimizationResult {
  baseline: HaulageMetrics;
  optimized: HaulageMetrics;
  allocations: ExcavatorAllocation[];
  deltaProductionPct: number;
  deltaCycleTimePct: number;
  deltaWaitTimePct: number;
  deltaFuelPerTonnePct: number;
  deltaCostPerTonnePct: number;
  assumptions: string[];
}

export interface CycleRecord {
  id: string;
  truckId: string;
  excavatorId: string;
  dumpId: string;
  routeId: string;
  shift: 'Day' | 'Night';
  material: MaterialType;
  timestamp: string;
  spottingMin: number;
  loadingMin: number;
  loadedTravelMin: number;
  dumpingMin: number;
  emptyReturnMin: number;
  waitMin: number;
  totalMin: number;
  payloadTonnes: number;
  abnormal: boolean;
  anomalyReason?: string;
}

export interface ShiftProductionPoint {
  hour: string;
  shift: 'Day' | 'Night';
  actualTonnes: number;
  plannedTonnes: number;
  overburden: number;
  highGradeOre: number;
  lowGradeOre: number;
  topsoil: number;
  tph: number;
  fuelLiters: number;
  utilizationPct: number;
  avgCycleMin: number;
}

export interface OperationalAlert {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  category: 'Queue' | 'Health' | 'Fuel' | 'Production' | 'Road' | 'Optimization';
  title: string;
  detail: string;
  equipmentId?: string;
  zoneId?: string;
  timestamp: string;
  acknowledged: boolean;
}

export interface SimulationActivity {
  id: string;
  timestamp: string;
  action: string;
  module: ModuleId;
  summary: string;
}

export interface MineConfig {
  siteName: string;
  pitCode: string;
  benchCount: number;
  benchHeightM: number;
  pitRadiusM: number;
  rampGradePct: number;
  shiftHours: number;
  operatingHoursPerDay: number;
  fuelPriceUsd: number;
  truckHourlyCostUsd: number;
  excavatorHourlyCostUsd: number;
  supportHourlyCostUsd: number;
  oreValuePerTonneUsd: number;
  overburdenCreditUsd: number;
  vibrationWarningThreshold: number;
  vibrationCriticalThreshold: number;
  coolantWarningThresholdC: number;
  coolantCriticalThresholdC: number;
  oilWarningThresholdPct: number;
  randomSeed: number;
}

export interface ScenarioDefinition {
  id: string;
  name: string;
  description: string;
  isPreset: boolean;
  deltaTrucks: number;
  deltaExcavators: number;
  distanceMultiplier: number;
  speedMultiplier: number;
  payloadMultiplier: number;
  roadResistanceDeltaPct: number;
  dumpQueuePenaltyMin: number;
  fuelCostMultiplier: number;
}

export interface ScenarioEvaluation {
  scenarioId: string;
  name: string;
  productionTph: number;
  shiftTonnes: number;
  avgCycleTimeMin: number;
  avgWaitTimeMin: number;
  utilizationPct: number;
  fuelPerTonne: number;
  costPerTonneUsd: number;
  shiftOperatingCostUsd: number;
  shiftValueUsd: number;
  netMarginPerTonneUsd: number;
  deltaProductionPct: number;
  deltaCostPerTonnePct: number;
  deltaFuelPerTonnePct: number;
}

export interface HealthThresholds {
  vibrationWarn: number;
  vibrationCrit: number;
  coolantWarn: number;
  coolantCrit: number;
  oilWarn: number;
}

export interface PredictiveForecastPoint {
  period: string;
  historical?: number;
  predicted: number;
  lowerBound: number;
  upperBound: number;
  congestionRiskPct: number;
}

export interface OperationalSnapshot {
  totalMaterialMoved: number;
  plannedMaterialMoved: number;
  tonnesPerHour: number;
  targetTonnesPerHour: number;
  activeExcavators: number;
  totalExcavators: number;
  activeTrucks: number;
  totalTrucks: number;
  fleetUtilizationPct: number;
  avgCycleTimeMin: number;
  productionAchievementPct: number;
  fuelConsumptionLiters: number;
  fuelPerTonne: number;
  operationalAvailabilityPct: number;
  avgQueueWaitMin: number;
  costPerTonneUsd: number;
}
