/**
 * Core typed domain schema for modular MineFlow Intelligence projects.
 * Schema v2 separates project metadata, explicit units, spatial geometry,
 * equipment library/instances, production/shift plans, cost/safety/env configs,
 * independent module toggles, version history, and provenance tracking.
 */

export const PROJECT_SCHEMA_VERSION = 2;

export type DomainModuleId =
  | 'project_config'
  | 'mine_geometry'
  | 'geological_model'
  | 'equipment_fleet'
  | 'fleet_dispatch'
  | 'haul_road_network'
  | 'production_planning'
  | 'material_movement'
  | 'maintenance'
  | 'fuel_energy'
  | 'workforce_shifts'
  | 'cost_management'
  | 'safety_risk'
  | 'environmental'
  | 'digital_twin'
  | 'simulation_engine'
  | 'optimization_engine'
  | 'analytics'
  | 'reporting';

export type ModuleTier = 'required' | 'recommended' | 'optional';

export interface DomainModuleDescriptor {
  id: DomainModuleId;
  name: string;
  shortName: string;
  description: string;
  tier: ModuleTier;
  dependencies: DomainModuleId[];
  defaultEnabled: boolean;
  workspaceGroup: 'Operations' | 'Analytics' | 'Planning' | 'System';
}

export interface ModuleActivationState {
  enabled: boolean;
  configured: boolean;
  notes?: string;
}

export type UnitSystem = 'metric' | 'imperial';

export interface UnitPreferences {
  system: UnitSystem;
  massUnit: 't' | 'st';
  volumeUnit: 'BCM' | 'yd3';
  distanceUnit: 'km' | 'mi';
  shortLengthUnit: 'm' | 'ft';
  speedUnit: 'km/h' | 'mph';
  fuelUnit: 'L' | 'gal';
  powerUnit: 'kW' | 'hp';
  areaUnit: 'ha' | 'ac';
  currency: 'USD' | 'AUD' | 'IDR' | 'EUR' | 'CAD';
}

export type MineType =
  | 'coal'
  | 'nickel'
  | 'copper'
  | 'gold'
  | 'iron_ore'
  | 'aggregate_quarry'
  | 'limestone'
  | 'bauxite'
  | 'custom';

export type MiningMethod =
  | 'open_pit_truck_shovel'
  | 'strip_mining'
  | 'contour_mining'
  | 'terrace_quarry'
  | 'selective_mining'
  | 'custom';

export type OperationalPhase =
  | 'concept'
  | 'feasibility'
  | 'pre_production'
  | 'production'
  | 'expansion'
  | 'rehabilitation';

export type EquipmentCategory =
  | 'excavator'
  | 'hydraulic_shovel'
  | 'haul_truck'
  | 'dozer'
  | 'grader'
  | 'drill'
  | 'wheel_loader'
  | 'support_vehicle'
  | 'crusher';

export interface GeoPoint2D {
  x: number; // local Easting (m)
  y: number; // local Northing (m)
  elevationM?: number;
}

export interface SiteBoundary {
  name: string;
  crs: string;
  originEasting: number;
  originNorthing: number;
  elevationDatumM: number;
  areaHa: number;
  vertices: GeoPoint2D[];
  isVerified: boolean;
}

export type SpatialNodeKind =
  | 'pit'
  | 'loading_point'
  | 'dumping_area'
  | 'waste_facility'
  | 'stockpile'
  | 'processing_facility'
  | 'workshop'
  | 'fuel_station'
  | 'maintenance_zone'
  | 'drainage';

export interface SpatialNode {
  id: string;
  name: string;
  kind: SpatialNodeKind;
  x: number; // meters relative to project origin
  y: number; // meters relative to project origin
  elevationM: number;
  radiusM: number;
  benchLevel?: string;
  capacityTonnes?: number;
  materialClass?: 'overburden' | 'high_grade_ore' | 'low_grade_ore' | 'topsoil' | 'aggregate';
  notes?: string;
}

export interface MiningBlock {
  id: string;
  name: string;
  benchLevel: string;
  materialClass: 'overburden' | 'high_grade_ore' | 'low_grade_ore' | 'topsoil' | 'aggregate';
  elevationM: number;
  volumeBcm: number;
  densityTPerBcm: number;
  gradePct?: number;
  strippingRatio?: number;
  status: 'planned' | 'drilled' | 'blasted' | 'active' | 'mined';
}

export interface PitGeometryConfig {
  benchCount: number;
  benchHeightM: number;
  benchWidthM: number;
  pitRadiusM: number;
  pitDepthM: number;
  overallSlopeDeg: number;
  rampGradePct: number;
  rampWidthM: number;
  terrainRoughness: 'flat' | 'rolling' | 'steep' | 'mountainous';
}

export interface GeologicalConfig {
  primaryCommodity: string;
  oreDensityTPerBcm: number;
  wasteDensityTPerBcm: number;
  swellFactorPct: number;
  averageGrade: number;
  gradeUnit: 'g/t' | '%' | 'kcal/kg' | 'N/A';
  cutoffGrade: number;
  strippingRatio: number;
  moisturePct: number;
  dataSource: 'illustrative_assumption' | 'preliminary_survey' | 'verified_model';
}

export interface EquipmentSpec {
  id: string;
  category: EquipmentCategory;
  manufacturer: string;
  model: string;
  payloadTonnes: number;
  bucketCapacityM3: number;
  enginePowerKw: number;
  fuelConsumptionLph: number;
  maxSpeedLoadedKmh: number;
  maxSpeedEmptyKmh: number;
  availabilityPct: number;
  utilizationPct: number;
  loadingTimeMin: number;
  spottingTimeMin: number;
  dumpingTimeMin: number;
  acquisitionCostUsd: number;
  operatingCostPerHrUsd: number;
  isCustom?: boolean;
  isIllustrative: boolean;
}

export interface EquipmentInstance {
  id: string;
  code: string;
  name: string;
  specId: string;
  category: EquipmentCategory;
  manufacturer: string;
  model: string;
  payloadTonnes: number;
  bucketCapacityM3: number;
  enginePowerKw: number;
  fuelConsumptionLph: number;
  speedLoadedKmh: number;
  speedEmptyKmh: number;
  availabilityPct: number;
  utilizationPct: number;
  loadingTimeMin: number;
  spottingTimeMin: number;
  dumpingTimeMin: number;
  operatingCostPerHrUsd: number;
  acquisitionCostUsd: number;
  maintenanceConditionPct: number;
  engineHours: number;
  assignedLoadingNodeId: string | null;
  assignedDumpingNodeId: string | null;
  assignedRouteId: string | null;
  operatorId: string | null;
  status: 'active' | 'standby' | 'maintenance' | 'down';
  notes?: string;
}

export interface HaulRouteLink {
  id: string;
  name: string;
  fromNodeId: string;
  toNodeId: string;
  distanceKm: number;
  avgGradePct: number;
  rollingResistancePct: number;
  speedLimitKmh: number;
  surfaceCondition: 'Good' | 'Fair' | 'Degraded';
  materialClass: 'overburden' | 'high_grade_ore' | 'low_grade_ore' | 'topsoil' | 'aggregate';
  active: boolean;
  isRamp?: boolean;
  waypoints?: GeoPoint2D[];
}

export interface ProductionConfig {
  targetTonnesPerHour: number;
  targetAnnualTonnes: number;
  oreSharePct: number;
  wasteSharePct: number;
  payloadLimitPct: number;
  defaultHaulDistanceKm: number;
  spottingTimeMin: number;
  loadingTimeMin: number;
  loadedSpeedKmh: number;
  emptySpeedKmh: number;
  dumpingTimeMin: number;
  queueAllowanceMin: number;
  roadRollingResistancePct: number;
  availabilityPct: number;
  utilizationPct: number;
  plannedDowntimeHrPerDay: number;
  carrybackPct: number;
}

export interface ShiftConfig {
  shiftsPerDay: number;
  shiftDurationHours: number;
  workingDaysPerYear: number;
  operatingHoursPerDay: number;
  shiftChangeLossMin: number;
  blastDelayMinPerDay: number;
  crewCount: number;
  operatorsPerShift: number;
}

export interface CostConfig {
  fuelPricePerLiter: number;
  laborCostPerHour: number;
  maintenanceReservePct: number;
  oreRevenuePerTonne: number;
  wasteHandlingCreditPerTonne: number;
  carbonPricePerTonneCo2: number;
  emissionFactorKgCo2PerLiter: number;
}

export interface SafetyConfig {
  maxRampGradePct: number;
  maxHaulSpeedKmh: number;
  tkphWarningPct: number;
  minBermHeightM: number;
  vibrationWarnMmS: number;
  vibrationCritMmS: number;
  coolantWarnC: number;
  coolantCritC: number;
  oilWarnPct: number;
}

export interface EnvironmentalConfig {
  ambientTempC: number;
  rainfallMmPerMonth: number;
  dustSuppressionFrequencyPerShift: number;
  rehabilitationTargetHaPerYear: number;
  noiseLimitDb: number;
  waterRecyclingPct: number;
}

export interface ProjectMetadata {
  id: string;
  name: string;
  code: string;
  company: string;
  location: string;
  description: string;
  mineType: MineType;
  miningMethod: MiningMethod;
  operationalPhase: OperationalPhase;
  objectives: string;
  sourceKind: 'blank' | 'template' | 'imported' | 'migrated';
  templateId?: string;
  templateName?: string;
  dataProvenance: 'illustrative_template' | 'user_configured' | 'mixed_verified';
  createdAt: string;
  updatedAt: string;
  randomSeed: number;
}

export interface ProjectVersionEntry {
  id: string;
  label: string;
  savedAt: string;
  summary: string;
  payloadJson: string;
}

export interface ProjectPermissionBoundary {
  role: 'Owner' | 'Engineer' | 'Planner' | 'Viewer';
  canEditConfig: boolean;
  canEditModules: boolean;
  canExport: boolean;
}

export interface MineProject {
  schemaVersion: number;
  metadata: ProjectMetadata;
  units: UnitPreferences;
  modules: Record<DomainModuleId, ModuleActivationState>;
  navOrder: DomainModuleId[];
  siteBoundary: SiteBoundary;
  pitGeometry: PitGeometryConfig;
  geology: GeologicalConfig;
  spatialNodes: SpatialNode[];
  miningBlocks: MiningBlock[];
  routes: HaulRouteLink[];
  equipmentLibrary: EquipmentSpec[];
  fleet: EquipmentInstance[];
  production: ProductionConfig;
  shifts: ShiftConfig;
  costs: CostConfig;
  safety: SafetyConfig;
  environmental: EnvironmentalConfig;
  permissions: ProjectPermissionBoundary;
  versions: ProjectVersionEntry[];
}

export interface ProjectTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: MineType;
  scaleLabel: string;
  isBuiltIn: boolean;
  isIllustrative: boolean;
  highlights: string[];
  build: () => MineProject;
  serialized?: MineProject; // For user-saved custom templates
}

export type ValidationSeverity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  id: string;
  module: DomainModuleId;
  severity: ValidationSeverity;
  field: string;
  message: string;
  remediation: string;
}

export interface ReadinessReport {
  readinessPct: number;
  status: 'Ready' | 'Partial' | 'Setup Required';
  requiredComplete: number;
  requiredTotal: number;
  recommendedComplete: number;
  recommendedTotal: number;
  optionalEnabled: number;
  missingMandatory: string[];
  missingRecommended: string[];
  issues: ValidationIssue[];
}

export type ProvenanceTag = 'measured' | 'assumed' | 'calculated' | 'simulated';

export interface ProjectSimulationResult {
  hasMinimumSimulationInputs: boolean;
  provenanceNotes: Record<string, ProvenanceTag>;
  truckCount: number;
  activeTruckCount: number;
  loaderCount: number;
  activeLoaderCount: number;
  supportCount: number;
  crusherCount: number;
  avgTruckPayloadT: number;
  avgHaulDistanceKm: number;
  avgLoadedSpeedKmh: number;
  avgEmptySpeedKmh: number;
  cycleBreakdownMin: {
    spotting: number;
    loading: number;
    loadedHaul: number;
    dumping: number;
    emptyReturn: number;
    queueWait: number;
    total: number;
  };
  matchFactor: number;
  truckProductivityTph: number;
  loaderCapacityTph: number;
  systemThroughputTph: number;
  shiftTonnes: number;
  shiftBcm: number;
  dailyTonnes: number;
  annualizedTonnes: number;
  targetAchievementPct: number;
  fleetUtilizationPct: number;
  fleetAvailabilityPct: number;
  totalFuelLph: number;
  fuelPerTonneL: number;
  fuelPerBcmL: number;
  co2KgPerBcm: number;
  hourlyOperatingCostUsd: number;
  costPerTonneUsd: number;
  revenuePerTonneUsd: number;
  carbonCostPerBcmUsd: number;
  netMarginPerTonneUsd: number;
  bottleneck: 'None' | 'Truck Limited' | 'Loader Limited' | 'Route Missing' | 'No Fleet';
}
