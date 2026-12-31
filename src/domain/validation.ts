import { isHaulerCategory, isLoaderCategory } from './equipmentLibrary';
import { DOMAIN_MODULES } from './modules';
import type { MineProject, ReadinessReport, ValidationIssue } from './types';
import { computePolygonAreaHa, validateUnitConsistency } from './units';

/**
 * Pure project readiness assessment and validation engine.
 * Clearly separates mandatory setup gaps (errors), recommended improvements (warnings),
 * and optional disabled modules without blocking blank project creation.
 */
export function assessProjectReadiness(project: MineProject): ReadinessReport {
  const issues: ValidationIssue[] = [];

  // 1. Metadata & Units
  if (!project.metadata.name.trim()) {
    issues.push({
      id: 'meta-name',
      module: 'project_config',
      severity: 'error',
      field: 'metadata.name',
      message: 'Project name is required.',
      remediation: 'Enter a descriptive mining project name.',
    });
  }
  if (!project.metadata.company.trim()) {
    issues.push({
      id: 'meta-company',
      module: 'project_config',
      severity: 'warning',
      field: 'metadata.company',
      message: 'Mining company or operator organization is not specified.',
      remediation: 'Add the operating company name for reporting traceability.',
    });
  }
  if (!project.metadata.location.trim()) {
    issues.push({
      id: 'meta-location',
      module: 'project_config',
      severity: 'warning',
      field: 'metadata.location',
      message: 'Project location is blank.',
      remediation: 'Specify region, basin, or site coordinates.',
    });
  }
  validateUnitConsistency(project.units).forEach((msg, idx) => {
    issues.push({
      id: `units-mismatch-${idx}`,
      module: 'project_config',
      severity: 'warning',
      field: 'units',
      message: msg,
      remediation: 'Align unit preferences to a consistent metric or imperial set.',
    });
  });

  // 2. Module dependencies
  DOMAIN_MODULES.forEach((mod) => {
    if (project.modules[mod.id]?.enabled) {
      mod.dependencies.forEach((depId) => {
        if (!project.modules[depId]?.enabled) {
          issues.push({
            id: `mod-dep-${mod.id}-${depId}`,
            module: mod.id,
            severity: 'error',
            field: `modules.${mod.id}`,
            message: `${mod.name} requires ${depId.replace(/_/g, ' ')} to be enabled.`,
            remediation: `Enable ${depId.replace(/_/g, ' ')} or disable ${mod.name}.`,
          });
        }
      });
    }
  });

  // 3. Spatial boundary & coordinates
  if (project.modules.mine_geometry?.enabled) {
    const verts = project.siteBoundary.vertices;
    if (verts.length < 3) {
      issues.push({
        id: 'geo-boundary-missing',
        module: 'mine_geometry',
        severity: 'warning',
        field: 'siteBoundary.vertices',
        message: 'Site boundary needs at least 3 coordinates.',
        remediation: 'Draw or enter boundary corners in Site & Spatial Map.',
      });
    } else {
      const invalidVert = verts.some((v) => !Number.isFinite(v.x) || !Number.isFinite(v.y));
      if (invalidVert) {
        issues.push({
          id: 'geo-boundary-invalid',
          module: 'mine_geometry',
          severity: 'error',
          field: 'siteBoundary.vertices',
          message: 'One or more boundary coordinates are invalid.',
          remediation: 'Verify all Easting/Northing coordinates are finite numbers.',
        });
      } else {
        const area = computePolygonAreaHa(verts);
        if (area < 0.05) {
          issues.push({
            id: 'geo-boundary-area',
            module: 'mine_geometry',
            severity: 'warning',
            field: 'siteBoundary.areaHa',
            message: `Site boundary area (${area.toFixed(2)} ha) is unusually small.`,
            remediation: 'Check whether coordinates are in meters rather than kilometers.',
          });
        }
      }
    }
  }

  // 4. Equipment fleet validation
  const loaders = project.fleet.filter((u) => isLoaderCategory(u.category));
  const trucks = project.fleet.filter((u) => isHaulerCategory(u.category));

  if (project.fleet.length === 0) {
    issues.push({
      id: 'fleet-empty',
      module: 'equipment_fleet',
      severity: 'error',
      field: 'fleet',
      message: 'No equipment configured in fleet.',
      remediation: 'Add loaders and haul trucks from the Equipment Library or define custom units.',
    });
  } else {
    if (trucks.length === 0) {
      issues.push({
        id: 'fleet-no-trucks',
        module: 'equipment_fleet',
        severity: 'warning',
        field: 'fleet.haul_truck',
        message: 'Zero haul trucks configured; haulage productivity will be 0.',
        remediation: 'Add at least one haul truck unit to run haulage simulation.',
      });
    }
    if (loaders.length === 0) {
      issues.push({
        id: 'fleet-no-loaders',
        module: 'equipment_fleet',
        severity: 'warning',
        field: 'fleet.loaders',
        message: 'Zero excavators, shovels, or wheel loaders configured.',
        remediation: 'Add a loading unit to compute match factor and loading cycle.',
      });
    }

    project.fleet.forEach((u) => {
      if (isHaulerCategory(u.category) && u.payloadTonnes <= 0) {
        issues.push({
          id: `fleet-payload-${u.id}`,
          module: 'equipment_fleet',
          severity: 'error',
          field: `fleet.${u.code}.payloadTonnes`,
          message: `${u.code} has invalid payload capacity (${u.payloadTonnes} t).`,
          remediation: 'Set a positive payload capacity.',
        });
      }
      if (isHaulerCategory(u.category) && (u.speedLoadedKmh <= 0 || u.speedEmptyKmh <= 0)) {
        issues.push({
          id: `fleet-speed-${u.id}`,
          module: 'equipment_fleet',
          severity: 'error',
          field: `fleet.${u.code}.speed`,
          message: `${u.code} must have positive loaded and empty speeds.`,
          remediation: 'Configure travel speeds above 0 km/h.',
        });
      }
      if (u.availabilityPct <= 0 || u.availabilityPct > 100 || u.utilizationPct <= 0 || u.utilizationPct > 100) {
        issues.push({
          id: `fleet-avail-${u.id}`,
          module: 'equipment_fleet',
          severity: 'error',
          field: `fleet.${u.code}.availability`,
          message: `${u.code} availability/utilization must be between 1% and 100%.`,
          remediation: 'Correct unit availability or utilization percentage.',
        });
      }
    });
  }

  // 5. Routes & operational relationships
  if (project.modules.haul_road_network?.enabled) {
    const nodeIds = new Set(project.spatialNodes.map((n) => n.id));
    if (project.routes.length === 0) {
      issues.push({
        id: 'routes-empty',
        module: 'haul_road_network',
        severity: 'warning',
        field: 'routes',
        message: 'No haul routes defined between loading points and destinations.',
        remediation: 'Create at least one haul route linking a loading point to a dump or crusher.',
      });
    } else {
      project.routes.forEach((rt) => {
        if (rt.distanceKm <= 0) {
          issues.push({
            id: `route-dist-${rt.id}`,
            module: 'haul_road_network',
            severity: 'error',
            field: `routes.${rt.name}.distanceKm`,
            message: `Route "${rt.name}" has zero or negative distance.`,
            remediation: 'Enter a positive haul distance in km.',
          });
        }
        if (rt.fromNodeId && !nodeIds.has(rt.fromNodeId)) {
          issues.push({
            id: `route-from-${rt.id}`,
            module: 'haul_road_network',
            severity: 'error',
            field: `routes.${rt.name}.fromNodeId`,
            message: `Route "${rt.name}" references a missing origin node.`,
            remediation: 'Re-link origin to an existing loading point.',
          });
        }
        if (rt.toNodeId && !nodeIds.has(rt.toNodeId)) {
          issues.push({
            id: `route-to-${rt.id}`,
            module: 'haul_road_network',
            severity: 'error',
            field: `routes.${rt.name}.toNodeId`,
            message: `Route "${rt.name}" references a missing destination node.`,
            remediation: 'Re-link destination to an existing dump, stockpile, or crusher.',
          });
        }
        if (Math.abs(rt.avgGradePct) > project.safety.maxRampGradePct) {
          issues.push({
            id: `route-grade-${rt.id}`,
            module: 'safety_risk',
            severity: 'warning',
            field: `routes.${rt.name}.avgGradePct`,
            message: `Route "${rt.name}" grade (${rt.avgGradePct}%) exceeds safety limit (${project.safety.maxRampGradePct}%).`,
            remediation: 'Reduce ramp grade or review safety threshold.',
          });
        }
      });
    }
  }

  // 6. Production & geology assumptions
  if (project.production.targetTonnesPerHour <= 0) {
    issues.push({
      id: 'prod-target',
      module: 'production_planning',
      severity: 'warning',
      field: 'production.targetTonnesPerHour',
      message: 'Target production rate is 0 t/h.',
      remediation: 'Set a shift throughput target to track attainment.',
    });
  }
  if (project.geology.oreDensityTPerBcm <= 0 || project.geology.wasteDensityTPerBcm <= 0) {
    issues.push({
      id: 'geo-density',
      module: 'geological_model',
      severity: 'error',
      field: 'geology.density',
      message: 'Material density must be greater than zero.',
      remediation: 'Set ore and waste bank densities (t/BCM).',
    });
  }
  if (project.shifts.operatingHoursPerDay > 24 || project.shifts.operatingHoursPerDay <= 0) {
    issues.push({
      id: 'shift-hours',
      module: 'workforce_shifts',
      severity: 'error',
      field: 'shifts.operatingHoursPerDay',
      message: 'Operating hours per day must be between 0.5 and 24 hours.',
      remediation: 'Correct daily operating hours.',
    });
  }

  // Compute structured readiness counts
  const requiredChecks = [
    Boolean(project.metadata.name.trim()),
    project.fleet.length > 0,
    !issues.some((i) => i.severity === 'error' && i.module === 'equipment_fleet'),
    project.shifts.operatingHoursPerDay > 0 && project.shifts.operatingHoursPerDay <= 24,
    !issues.some((i) => i.severity === 'error' && i.module === 'geological_model'),
  ];
  const recommendedChecks = [
    project.siteBoundary.vertices.length >= 3,
    project.spatialNodes.length >= 2,
    project.routes.length > 0,
    project.production.targetTonnesPerHour > 0,
    Boolean(project.metadata.company.trim() && project.metadata.location.trim()),
  ];

  const requiredComplete = requiredChecks.filter(Boolean).length;
  const recommendedComplete = recommendedChecks.filter(Boolean).length;
  const optionalEnabled = DOMAIN_MODULES.filter((m) => m.tier === 'optional' && project.modules[m.id]?.enabled).length;

  const missingMandatory = issues.filter((i) => i.severity === 'error').map((i) => i.message);
  const missingRecommended = issues.filter((i) => i.severity === 'warning').map((i) => i.message);

  const weighted =
    (requiredComplete / requiredChecks.length) * 65 +
    (recommendedComplete / recommendedChecks.length) * 35;
  const readinessPct = Math.round(weighted);

  let status: ReadinessReport['status'] = 'Setup Required';
  if (missingMandatory.length === 0 && readinessPct >= 80) status = 'Ready';
  else if (missingMandatory.length === 0 && requiredComplete >= 3) status = 'Partial';

  return {
    readinessPct,
    status,
    requiredComplete,
    requiredTotal: requiredChecks.length,
    recommendedComplete,
    recommendedTotal: recommendedChecks.length,
    optionalEnabled,
    missingMandatory,
    missingRecommended,
    issues,
  };
}
