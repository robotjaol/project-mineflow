import type {
  EquipmentUnit,
  HaulRoute,
  HaulageParams,
  MaterialType,
  MineConfig,
  OperationalZone,
} from '../types/mine';
import { isHaulerCategory, isLoaderCategory } from './equipmentLibrary';
import type {
  EquipmentInstance,
  MineProject,
  ProjectSimulationResult,
  SpatialNode,
} from './types';

function avg(nums: number[], fallback = 0): number {
  if (nums.length === 0) return fallback;
  const s = nums.reduce((a, b) => a + b, 0);
  return s / nums.length;
}

/**
 * Pure project-driven deterministic simulation engine.
 * Consumes ONLY the provided MineProject configuration (no hidden hardcoded fleet).
 * Handles blank projects (0 trucks, 0 loaders, 0 routes) cleanly with zero NaN values.
 */
export function simulateProject(project: MineProject): ProjectSimulationResult {
  const loaders = project.fleet.filter((u) => isLoaderCategory(u.category));
  const trucks = project.fleet.filter((u) => isHaulerCategory(u.category));
  const support = project.fleet.filter(
    (u) => !isLoaderCategory(u.category) && !isHaulerCategory(u.category) && u.category !== 'crusher',
  );
  const crushers = project.fleet.filter((u) => u.category === 'crusher');

  const activeLoaders = loaders.filter((u) => u.status === 'active');
  const activeTrucks = trucks.filter((u) => u.status === 'active');
  const activeRoutes = project.routes.filter((r) => r.active && r.distanceKm > 0);

  const avgPayload = avg(
    activeTrucks.map((t) => t.payloadTonnes * (project.production.payloadLimitPct / 100)),
    0,
  );
  const avgDistKm = activeRoutes.length
    ? avg(activeRoutes.map((r) => r.distanceKm), project.production.defaultHaulDistanceKm)
    : project.production.defaultHaulDistanceKm;
  const avgRr = activeRoutes.length
    ? avg(activeRoutes.map((r) => r.rollingResistancePct), project.production.roadRollingResistancePct)
    : project.production.roadRollingResistancePct;

  const rrSpeedFactor = Math.max(0.65, 1 - (avgRr - 2.5) * 0.045);
  const avgLoadedSpeed = activeTrucks.length
    ? avg(activeTrucks.map((t) => t.speedLoadedKmh), project.production.loadedSpeedKmh) * rrSpeedFactor
    : project.production.loadedSpeedKmh * rrSpeedFactor;
  const avgEmptySpeed = activeTrucks.length
    ? avg(activeTrucks.map((t) => t.speedEmptyKmh), project.production.emptySpeedKmh) * Math.max(0.75, 1 - (avgRr - 2.5) * 0.025)
    : project.production.emptySpeedKmh;

  const spotting = activeTrucks.length
    ? avg(activeTrucks.map((t) => t.spottingTimeMin || project.production.spottingTimeMin), project.production.spottingTimeMin)
    : project.production.spottingTimeMin;
  const loading = activeLoaders.length
    ? avg(activeLoaders.map((l) => l.loadingTimeMin || project.production.loadingTimeMin), project.production.loadingTimeMin)
    : project.production.loadingTimeMin;
  const dumping = activeTrucks.length
    ? avg(activeTrucks.map((t) => t.dumpingTimeMin || project.production.dumpingTimeMin), project.production.dumpingTimeMin)
    : project.production.dumpingTimeMin;

  const hasMinInputs = activeTrucks.length > 0 && activeLoaders.length > 0 && avgDistKm > 0 && avgPayload > 0;

  if (!hasMinInputs) {
    const totalFuel = project.fleet.filter((u) => u.status === 'active').reduce((s, u) => s + u.fuelConsumptionLph, 0);
    const totalCost = project.fleet.filter((u) => u.status === 'active').reduce((s, u) => s + u.operatingCostPerHrUsd, 0);
    return {
      hasMinimumSimulationInputs: false,
      provenanceNotes: {
        fleetCounts: 'measured',
        cycleParameters: 'assumed',
        throughput: 'calculated',
      },
      truckCount: trucks.length,
      activeTruckCount: activeTrucks.length,
      loaderCount: loaders.length,
      activeLoaderCount: activeLoaders.length,
      supportCount: support.length,
      crusherCount: crushers.length,
      avgTruckPayloadT: Number(avgPayload.toFixed(1)),
      avgHaulDistanceKm: Number(avgDistKm.toFixed(2)),
      avgLoadedSpeedKmh: Number(avgLoadedSpeed.toFixed(1)),
      avgEmptySpeedKmh: Number(avgEmptySpeed.toFixed(1)),
      cycleBreakdownMin: {
        spotting: 0,
        loading: 0,
        loadedHaul: 0,
        dumping: 0,
        emptyReturn: 0,
        queueWait: 0,
        total: 0,
      },
      matchFactor: 0,
      truckProductivityTph: 0,
      loaderCapacityTph: 0,
      systemThroughputTph: 0,
      shiftTonnes: 0,
      shiftBcm: 0,
      dailyTonnes: 0,
      annualizedTonnes: 0,
      targetAchievementPct: 0,
      fleetUtilizationPct: 0,
      fleetAvailabilityPct: 0,
      totalFuelLph: Number(totalFuel.toFixed(1)),
      fuelPerTonneL: 0,
      fuelPerBcmL: 0,
      co2KgPerBcm: 0,
      hourlyOperatingCostUsd: Number(totalCost.toFixed(2)),
      costPerTonneUsd: 0,
      revenuePerTonneUsd: 0,
      carbonCostPerBcmUsd: 0,
      netMarginPerTonneUsd: 0,
      bottleneck: project.fleet.length === 0 ? 'No Fleet' : activeRoutes.length === 0 ? 'Route Missing' : activeTrucks.length === 0 ? 'Truck Limited' : 'Loader Limited',
    };
  }

  const loadedHaul = (avgDistKm / Math.max(4, avgLoadedSpeed)) * 60;
  const emptyReturn = (avgDistKm / Math.max(6, avgEmptySpeed)) * 60;

  // Preliminary cycle without queue
  const baseCycle = spotting + loading + loadedHaul + dumping + emptyReturn;
  const rawMatchFactor =
    (activeTrucks.length * (spotting + loading)) / Math.max(0.1, activeLoaders.length * baseCycle);

  // Smooth deterministic queueing approximation around MF > 0.85
  const queueWait =
    project.production.queueAllowanceMin +
    (rawMatchFactor > 0.85 ? Math.pow(rawMatchFactor - 0.85, 1.45) * 4.2 : 0.08 * rawMatchFactor);

  const totalCycle = baseCycle + queueWait;
  const fleetAvail = avg(
    [...activeTrucks, ...activeLoaders].map((u) => u.availabilityPct),
    project.production.availabilityPct,
  );
  const fleetUtil = avg(
    [...activeTrucks, ...activeLoaders].map((u) => u.utilizationPct),
    project.production.utilizationPct,
  );
  const euFactor = (fleetAvail / 100) * (fleetUtil / 100);
  const carrybackFactor = Math.max(0.85, 1 - project.production.carrybackPct / 100);

  const truckCyclesPerHr = 60 / Math.max(1, totalCycle);
  const truckProductivityTph = activeTrucks.reduce((sum, t) => {
    const pay = t.payloadTonnes * (project.production.payloadLimitPct / 100) * carrybackFactor;
    return sum + pay * truckCyclesPerHr * (t.availabilityPct / 100) * (t.utilizationPct / 100);
  }, 0);

  const loaderCapacityTph = activeLoaders.reduce((sum, l) => {
    const effLoadMin = Math.max(0.8, (l.loadingTimeMin || project.production.loadingTimeMin) + (l.spottingTimeMin || project.production.spottingTimeMin));
    const loadsPerHr = 60 / effLoadMin;
    return sum + loadsPerHr * avgPayload * carrybackFactor * (l.availabilityPct / 100) * (l.utilizationPct / 100);
  }, 0);

  const systemThroughputTph = Math.min(truckProductivityTph, loaderCapacityTph);
  const shiftHours = Math.max(0.5, project.shifts.shiftDurationHours);
  const effectiveShiftHours = shiftHours * (project.shifts.operatingHoursPerDay / Math.max(1, project.shifts.shiftsPerDay * shiftHours));
  const shiftTonnes = systemThroughputTph * Math.min(shiftHours, effectiveShiftHours);
  const blendedDensity = Math.max(
    0.8,
    (project.geology.oreDensityTPerBcm * project.production.oreSharePct +
      project.geology.wasteDensityTPerBcm * project.production.wasteSharePct) /
      Math.max(1, project.production.oreSharePct + project.production.wasteSharePct),
  );
  const shiftBcm = shiftTonnes / blendedDensity;
  const dailyTonnes = systemThroughputTph * project.shifts.operatingHoursPerDay;
  const annualizedTonnes = dailyTonnes * project.shifts.workingDaysPerYear;
  const targetAchievementPct =
    project.production.targetTonnesPerHour > 0
      ? (systemThroughputTph / project.production.targetTonnesPerHour) * 100
      : 0;

  // Fuel, carbon & operating economics
  const totalFuelLph = project.fleet
    .filter((u) => u.status === 'active')
    .reduce((sum, u) => sum + u.fuelConsumptionLph * (u.utilizationPct / 100), 0);
  const fuelPerTonneL = systemThroughputTph > 0 ? totalFuelLph / systemThroughputTph : 0;
  const fuelPerBcmL = fuelPerTonneL * blendedDensity;
  const co2KgPerBcm = fuelPerBcmL * project.costs.emissionFactorKgCo2PerLiter;
  const carbonCostPerBcmUsd = (co2KgPerBcm / 1000) * project.costs.carbonPricePerTonneCo2;

  const baseFleetHourlyCost = project.fleet
    .filter((u) => u.status === 'active')
    .reduce((sum, u) => sum + u.operatingCostPerHrUsd, 0);
  const fuelHourlyCost = totalFuelLph * project.costs.fuelPricePerLiter;
  const laborHourlyCost = project.shifts.operatorsPerShift * project.costs.laborCostPerHour;
  const hourlyOperatingCostUsd =
    (baseFleetHourlyCost + fuelHourlyCost + laborHourlyCost) *
    (1 + project.costs.maintenanceReservePct / 100);
  const costPerTonneUsd = systemThroughputTph > 0 ? hourlyOperatingCostUsd / systemThroughputTph : 0;

  const oreFrac = project.production.oreSharePct / Math.max(1, project.production.oreSharePct + project.production.wasteSharePct);
  const revenuePerTonneUsd =
    oreFrac * project.costs.oreRevenuePerTonne + (1 - oreFrac) * project.costs.wasteHandlingCreditPerTonne;
  const netMarginPerTonneUsd = revenuePerTonneUsd - costPerTonneUsd;

  let bottleneck: ProjectSimulationResult['bottleneck'] = 'None';
  if (activeRoutes.length === 0) bottleneck = 'Route Missing';
  else if (rawMatchFactor < 0.9) bottleneck = 'Truck Limited';
  else if (rawMatchFactor > 1.1) bottleneck = 'Loader Limited';

  void euFactor;

  return {
    hasMinimumSimulationInputs: true,
    provenanceNotes: {
      fleetSpecs: project.metadata.dataProvenance === 'illustrative_template' ? 'assumed' : 'measured',
      haulDistances: activeRoutes.length > 0 ? 'measured' : 'assumed',
      cycleTime: 'calculated',
      queueEstimate: 'simulated',
      throughput: 'simulated',
      emissions: 'calculated',
      costPerTonne: 'calculated',
    },
    truckCount: trucks.length,
    activeTruckCount: activeTrucks.length,
    loaderCount: loaders.length,
    activeLoaderCount: activeLoaders.length,
    supportCount: support.length,
    crusherCount: crushers.length,
    avgTruckPayloadT: Number(avgPayload.toFixed(1)),
    avgHaulDistanceKm: Number(avgDistKm.toFixed(2)),
    avgLoadedSpeedKmh: Number(avgLoadedSpeed.toFixed(1)),
    avgEmptySpeedKmh: Number(avgEmptySpeed.toFixed(1)),
    cycleBreakdownMin: {
      spotting: Number(spotting.toFixed(2)),
      loading: Number(loading.toFixed(2)),
      loadedHaul: Number(loadedHaul.toFixed(2)),
      dumping: Number(dumping.toFixed(2)),
      emptyReturn: Number(emptyReturn.toFixed(2)),
      queueWait: Number(queueWait.toFixed(2)),
      total: Number(totalCycle.toFixed(2)),
    },
    matchFactor: Number(rawMatchFactor.toFixed(2)),
    truckProductivityTph: Math.round(truckProductivityTph),
    loaderCapacityTph: Math.round(loaderCapacityTph),
    systemThroughputTph: Math.round(systemThroughputTph),
    shiftTonnes: Math.round(shiftTonnes),
    shiftBcm: Math.round(shiftBcm),
    dailyTonnes: Math.round(dailyTonnes),
    annualizedTonnes: Math.round(annualizedTonnes),
    targetAchievementPct: Number(targetAchievementPct.toFixed(1)),
    fleetUtilizationPct: Number(fleetUtil.toFixed(1)),
    fleetAvailabilityPct: Number(fleetAvail.toFixed(1)),
    totalFuelLph: Number(totalFuelLph.toFixed(1)),
    fuelPerTonneL: Number(fuelPerTonneL.toFixed(3)),
    fuelPerBcmL: Number(fuelPerBcmL.toFixed(3)),
    co2KgPerBcm: Number(co2KgPerBcm.toFixed(2)),
    hourlyOperatingCostUsd: Number(hourlyOperatingCostUsd.toFixed(2)),
    costPerTonneUsd: Number(costPerTonneUsd.toFixed(2)),
    revenuePerTonneUsd: Number(revenuePerTonneUsd.toFixed(2)),
    carbonCostPerBcmUsd: Number(carbonCostPerBcmUsd.toFixed(3)),
    netMarginPerTonneUsd: Number(netMarginPerTonneUsd.toFixed(2)),
    bottleneck,
  };
}

/**
 * Adapter: converts modular MineProject into legacy MineConfig consumed by existing analytics views.
 */
export function projectToMineConfig(project: MineProject): MineConfig {
  return {
    siteName: project.metadata.name || 'Untitled Project',
    pitCode: project.metadata.code || 'MF-00',
    benchCount: Math.max(2, Math.min(12, project.pitGeometry.benchCount)),
    benchHeightM: project.pitGeometry.benchHeightM,
    pitRadiusM: project.pitGeometry.pitRadiusM,
    rampGradePct: project.pitGeometry.rampGradePct,
    shiftHours: project.shifts.shiftDurationHours,
    operatingHoursPerDay: project.shifts.operatingHoursPerDay,
    fuelPriceUsd: project.costs.fuelPricePerLiter,
    truckHourlyCostUsd: avg(
      project.fleet.filter((u) => isHaulerCategory(u.category)).map((u) => u.operatingCostPerHrUsd),
      220,
    ),
    excavatorHourlyCostUsd: avg(
      project.fleet.filter((u) => isLoaderCategory(u.category)).map((u) => u.operatingCostPerHrUsd),
      380,
    ),
    supportHourlyCostUsd: avg(
      project.fleet.filter((u) => !isHaulerCategory(u.category) && !isLoaderCategory(u.category)).map((u) => u.operatingCostPerHrUsd),
      135,
    ),
    oreValuePerTonneUsd: project.costs.oreRevenuePerTonne,
    overburdenCreditUsd: project.costs.wasteHandlingCreditPerTonne,
    vibrationWarningThreshold: project.safety.vibrationWarnMmS,
    vibrationCriticalThreshold: project.safety.vibrationCritMmS,
    coolantWarningThresholdC: project.safety.coolantWarnC,
    coolantCriticalThresholdC: project.safety.coolantCritC,
    oilWarningThresholdPct: project.safety.oilWarnPct,
    randomSeed: project.metadata.randomSeed,
  };
}

/**
 * Adapter: converts modular MineProject into HaulageParams for existing optimization/lab charts.
 */
export function projectToHaulageParams(project: MineProject): HaulageParams {
  const trucks = project.fleet.filter((u) => isHaulerCategory(u.category));
  const loaders = project.fleet.filter((u) => isLoaderCategory(u.category));
  const activeRoutes = project.routes.filter((r) => r.active);
  return {
    truckCount: trucks.length,
    excavatorCount: loaders.length,
    truckCapacityTonnes: Math.round(avg(trucks.map((t) => t.payloadTonnes), 100)),
    haulDistanceKm: Number(avg(activeRoutes.map((r) => r.distanceKm), project.production.defaultHaulDistanceKm).toFixed(2)),
    loadingTimeMin: Number(avg(loaders.map((l) => l.loadingTimeMin), project.production.loadingTimeMin).toFixed(2)),
    dumpingTimeMin: Number(avg(trucks.map((t) => t.dumpingTimeMin), project.production.dumpingTimeMin).toFixed(2)),
    travelSpeedLoadedKmh: Math.round(avg(trucks.map((t) => t.speedLoadedKmh), project.production.loadedSpeedKmh)),
    travelSpeedEmptyKmh: Math.round(avg(trucks.map((t) => t.speedEmptyKmh), project.production.emptySpeedKmh)),
    fuelCostPerLiter: project.costs.fuelPricePerLiter,
    targetTonnesPerHour: project.production.targetTonnesPerHour,
    roadRollingResistancePct: Number(avg(activeRoutes.map((r) => r.rollingResistancePct), project.production.roadRollingResistancePct).toFixed(1)),
    payloadLimitPct: project.production.payloadLimitPct,
  };
}

function mapNodeKind(kind: SpatialNode['kind']): OperationalZone['kind'] {
  switch (kind) {
    case 'loading_point': return 'loading';
    case 'dumping_area':
    case 'waste_facility': return 'dumping';
    case 'stockpile': return 'stockpile';
    case 'drainage': return 'drainage';
    case 'pit': return 'excavation';
    default: return 'facility';
  }
}

function mapMaterial(mat?: SpatialNode['materialClass']): MaterialType {
  if (mat === 'overburden' || mat === 'high_grade_ore' || mat === 'low_grade_ore' || mat === 'topsoil') return mat;
  return 'high_grade_ore';
}

export function projectToZonesAndRoutes(project: MineProject): { zones: OperationalZone[]; routes: HaulRoute[] } {
  const zones: OperationalZone[] = project.spatialNodes.map((n) => ({
    id: n.id,
    name: n.name,
    kind: mapNodeKind(n.kind),
    benchLevel: n.benchLevel || `EL ${n.elevationM}m`,
    material: mapMaterial(n.materialClass),
    position: [n.x, n.elevationM, n.y],
    radius: Math.max(8, n.radiusM),
    capacityTonnes: n.capacityTonnes,
    currentTonnes: n.capacityTonnes ? Math.round(n.capacityTonnes * 0.48) : undefined,
    assignedEquipmentCount: project.fleet.filter((u) => u.assignedLoadingNodeId === n.id || u.assignedDumpingNodeId === n.id).length,
    throughputTph: 0,
    queueCount: 0,
    avgWaitMin: 0,
    status: 'normal',
    description: n.notes || `${n.kind.replace(/_/g, ' ')} node configured in project spatial map.`,
  }));

  const loaders = project.fleet.filter((u) => isLoaderCategory(u.category));
  const routes: HaulRoute[] = project.routes.map((rt, idx) => {
    const from = zones.find((z) => z.id === rt.fromNodeId);
    const to = zones.find((z) => z.id === rt.toNodeId);
    const startPt: [number, number, number] = from ? from.position : [-35, -18, 0];
    const endPt: [number, number, number] = to ? to.position : [85, 12, 20];
    const midPt: [number, number, number] = [
      (startPt[0] + endPt[0]) * 0.5,
      (startPt[1] + endPt[1]) * 0.5 + 3,
      (startPt[2] + endPt[2]) * 0.5 + (idx % 2 === 0 ? -18 : 18),
    ];
    return {
      id: rt.id,
      name: rt.name,
      fromZoneId: rt.fromNodeId,
      toZoneId: rt.toNodeId,
      excavatorId: loaders[idx % Math.max(1, loaders.length)]?.code ?? `LD-0${idx + 1}`,
      distanceKm: rt.distanceKm,
      avgGradePct: rt.avgGradePct,
      conditionScore: rt.surfaceCondition === 'Good' ? 88 : rt.surfaceCondition === 'Fair' ? 68 : 42,
      roadCondition: rt.surfaceCondition,
      trafficDensity: project.fleet.filter((u) => u.assignedRouteId === rt.id).length,
      riskScore: Math.min(95, Math.round(Math.abs(rt.avgGradePct) * 5 + rt.rollingResistancePct * 4)),
      material: mapMaterial(rt.materialClass),
      waypoints: rt.waypoints && rt.waypoints.length >= 2
        ? rt.waypoints.map((w) => [w.x, w.elevationM ?? 0, w.y])
        : [startPt, midPt, endPt],
    };
  });

  return { zones, routes };
}

export function instanceToLegacyType(inst: EquipmentInstance): EquipmentUnit['type'] {
  if (isLoaderCategory(inst.category)) return 'excavator';
  if (isHaulerCategory(inst.category)) return 'truck';
  if (inst.category === 'dozer') return 'dozer';
  if (inst.category === 'grader') return 'grader';
  return 'support';
}
