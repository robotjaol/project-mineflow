import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EQUIPMENT_LIBRARY,
  createEquipmentInstance,
} from './equipmentLibrary';
import {
  disableModuleWithDependents,
  enableModuleWithDeps,
  isWorkspaceRouteEnabled,
} from './modules';
import { simulateProject } from './projectSimulation';
import {
  createVersionSnapshot,
  decodeProjectShareToken,
  encodeProjectShareToken,
  parseProjectJson,
  restoreVersionSnapshot,
  serializeProjectFleetCsv,
  serializeProjectJson,
} from './projectStore';
import {
  BUILT_IN_TEMPLATES,
  createBlankProject,
  duplicateProject,
  instantiateTemplate,
  saveProjectAsTemplate,
} from './templates';
import {
  computePolygonAreaHa,
  convertDistance,
  convertMass,
  convertSpeed,
  createUnitPreferences,
  formatCostPerMass,
  formatDistance,
  formatFuelPerMass,
  formatKiloMass,
  formatMass,
  formatMassRate,
  validateUnitConsistency,
} from './units';
import { assessProjectReadiness } from './validation';

test('blank project inherits zero hidden sample fleet, routes, or blocks', () => {
  const blank = createBlankProject({ name: 'My New Pit', company: 'Apex Mining', location: 'Nevada' });
  assert.equal(blank.metadata.sourceKind, 'blank');
  assert.equal(blank.fleet.length, 0);
  assert.equal(blank.routes.length, 0);
  assert.equal(blank.spatialNodes.length, 0);
  assert.equal(blank.miningBlocks.length, 0);
  assert.equal(blank.siteBoundary.vertices.length, 0);
  assert.equal(blank.production.targetTonnesPerHour, 0);

  const sim = simulateProject(blank);
  assert.equal(sim.hasMinimumSimulationInputs, false);
  assert.equal(sim.systemThroughputTph, 0);
  assert.equal(sim.bottleneck, 'No Fleet');
  assert.equal(Number.isNaN(sim.costPerTonneUsd), false);

  const readiness = assessProjectReadiness(blank);
  assert.equal(readiness.status, 'Setup Required');
  assert.ok(readiness.missingMandatory.some((m) => /no equipment/i.test(m)));
});

test('all 7 starter templates instantiate cleanly and remain immutable when customized', () => {
  assert.equal(BUILT_IN_TEMPLATES.length, 7);
  BUILT_IN_TEMPLATES.forEach((tpl) => {
    const p1 = instantiateTemplate(tpl, `${tpl.name} Copy 1`);
    const p2 = instantiateTemplate(tpl, `${tpl.name} Copy 2`);
    assert.notEqual(p1.metadata.id, p2.metadata.id);
    assert.ok(p1.fleet.length > 0);
    assert.ok(p1.routes.length > 0);
    const sim = simulateProject(p1);
    assert.equal(sim.hasMinimumSimulationInputs, true);
    assert.ok(sim.systemThroughputTph > 0);

    // Mutate p1 fleet and verify p2 & template unaffected
    const origCount = p2.fleet.length;
    p1.fleet.pop();
    assert.equal(p2.fleet.length, origCount);
  });
});

test('project duplication & save-as-template isolate all state', () => {
  const coal = instantiateTemplate(BUILT_IN_TEMPLATES[0], 'Original Coal');
  const dup = duplicateProject(coal, 'Duplicated Coal');
  assert.notEqual(coal.metadata.id, dup.metadata.id);
  dup.production.targetTonnesPerHour = 9999;
  assert.notEqual(coal.production.targetTonnesPerHour, 9999);

  const savedTpl = saveProjectAsTemplate(dup, 'Custom Coal Preset');
  assert.equal(savedTpl.isBuiltIn, false);
  const reborn = instantiateTemplate(savedTpl, 'Reborn Coal');
  assert.equal(reborn.production.targetTonnesPerHour, 9999);
});

test('heterogeneous fleet mix & input propagation change simulation outputs', () => {
  const p = createBlankProject({ name: 'Mixed Fleet Pit' });
  p.spatialNodes = [
    { id: 'L1', name: 'Bench 1', kind: 'loading_point', x: 0, y: 0, elevationM: -10, radiusM: 15 },
    { id: 'D1', name: 'Crusher', kind: 'processing_facility', x: 200, y: 0, elevationM: 10, radiusM: 20 },
  ];
  p.routes = [
    {
      id: 'R1',
      name: 'Main Haul',
      fromNodeId: 'L1',
      toNodeId: 'D1',
      distanceKm: 2.0,
      avgGradePct: 7,
      rollingResistancePct: 3,
      speedLimitKmh: 35,
      surfaceCondition: 'Good',
      materialClass: 'high_grade_ore',
      active: true,
    },
  ];
  const shovel = DEFAULT_EQUIPMENT_LIBRARY.find((s) => s.id === 'spec-kom-pc2000')!;
  const bigTruck = DEFAULT_EQUIPMENT_LIBRARY.find((s) => s.id === 'spec-cat-793f')!;
  const smallTruck = DEFAULT_EQUIPMENT_LIBRARY.find((s) => s.id === 'spec-kom-hd785')!;
  p.fleet.push(createEquipmentInstance(shovel, p.fleet));
  p.fleet.push(createEquipmentInstance(bigTruck, p.fleet));
  p.fleet.push(createEquipmentInstance(smallTruck, p.fleet));
  p.production.targetTonnesPerHour = 1200;

  const sim1 = simulateProject(p);
  assert.equal(sim1.truckCount, 2);
  assert.equal(sim1.loaderCount, 1);
  assert.ok(sim1.avgTruckPayloadT > 100 && sim1.avgTruckPayloadT < 220);

  // Increasing haul distance must increase cycle time & reduce truck productivity
  p.routes[0].distanceKm = 5.0;
  const sim2 = simulateProject(p);
  assert.ok(sim2.cycleBreakdownMin.loadedHaul > sim1.cycleBreakdownMin.loadedHaul);
  assert.ok(sim2.truckProductivityTph < sim1.truckProductivityTph);
});

test('module activation resolves dependencies and blocks disabling required modules', () => {
  const blank = createBlankProject();
  blank.modules.haul_road_network.enabled = false;
  blank.modules.mine_geometry.enabled = false;
  // Enable optimization_engine -> should auto-enable haul_road_network & mine_geometry
  const { next, autoEnabled } = enableModuleWithDeps(blank.modules, 'optimization_engine');
  assert.equal(next.optimization_engine.enabled, true);
  assert.ok(autoEnabled.includes('haul_road_network'));
  assert.ok(autoEnabled.includes('mine_geometry'));

  // Required module cannot be disabled
  const blocked = disableModuleWithDependents(next, 'equipment_fleet');
  assert.equal(blocked.blockedByRequired, true);
  assert.equal(blocked.next.equipment_fleet.enabled, true);

  // Disabling optional module removes workspace route visibility
  const off = disableModuleWithDependents(next, 'analytics');
  assert.equal(off.blockedByRequired, false);
  assert.equal(isWorkspaceRouteEnabled('datascience', off.next), false);
});

test('unit conversions, polygon area, and unit mismatch warnings are accurate', () => {
  assert.ok(Math.abs(convertMass(100, 'st') - 110.231) < 0.05);
  assert.ok(Math.abs(convertDistance(10, 'mi') - 6.2137) < 0.01);
  assert.ok(Math.abs(convertSpeed(100, 'mph') - 62.137) < 0.05);

  const squareHa = computePolygonAreaHa([
    { x: 0, y: 0 },
    { x: 200, y: 0 },
    { x: 200, y: 200 },
    { x: 0, y: 200 },
  ]);
  assert.equal(squareHa, 4);

  const badUnits = { ...createUnitPreferences('metric'), speedUnit: 'mph' as const };
  assert.ok(validateUnitConsistency(badUnits).length > 0);
});

test('validation catches invalid coordinates, undefined route endpoints, and zero payload', () => {
  const p = instantiateTemplate(BUILT_IN_TEMPLATES[0], 'Edge Case Pit');
  p.siteBoundary.vertices = [{ x: NaN, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }];
  p.routes[0].fromNodeId = 'missing-node';
  const truck = p.fleet.find((u) => u.category === 'haul_truck')!;
  truck.payloadTonnes = 0;

  const r = assessProjectReadiness(p);
  assert.ok(r.issues.some((i) => i.id === 'geo-boundary-invalid'));
  assert.ok(r.issues.some((i) => i.id.startsWith('route-from-')));
  assert.ok(r.issues.some((i) => i.id.startsWith('fleet-payload-')));
});

test('import/export JSON and version snapshot restore preserve project fidelity', () => {
  const orig = instantiateTemplate(BUILT_IN_TEMPLATES[1], 'Nickel Snapshot Test');
  const snap = createVersionSnapshot(orig, 'v1 baseline');
  orig.versions = [snap];
  orig.production.targetTonnesPerHour = 3333;

  const exported = serializeProjectJson(orig);
  const { project: imported, error } = parseProjectJson(exported);
  assert.equal(error, null);
  assert.ok(imported);
  assert.equal(imported!.production.targetTonnesPerHour, 3333);

  const restored = restoreVersionSnapshot(imported!, snap);
  assert.ok(restored);
  assert.equal(restored!.production.targetTonnesPerHour, 1650);

  const bad = parseProjectJson('{not-json');
  assert.equal(bad.project, null);
  assert.ok(bad.error);
});

test('unit formatters enforce Metric vs Imperial labels and currency symbols', () => {
  const metric = createUnitPreferences('metric', 'USD');
  const imperial = createUnitPreferences('imperial', 'EUR');

  assert.equal(formatMass(100, metric, 0), '100 t');
  assert.equal(formatMass(100, imperial, 0), '110 st');
  assert.ok(formatKiloMass(2500, metric, 1).endsWith(' kt'));
  assert.ok(formatKiloMass(2500, imperial, 1).endsWith(' kst'));
  assert.ok(formatMassRate(1000, imperial).endsWith(' st/h'));
  assert.ok(formatDistance(10, imperial, 1).endsWith(' mi'));
  assert.ok(formatFuelPerMass(1, imperial, 3).endsWith(' gal/st'));
  assert.ok(formatCostPerMass(3.5, imperial).startsWith('€'));
});

test('read-only share tokens round-trip UTF-8 project names and reject corrupt tokens', () => {
  const orig = instantiateTemplate(BUILT_IN_TEMPLATES[0], 'Pit Utara - Uji');
  orig.metadata.name = 'Pit Utara Kalimantan (Phase 2)';
  orig.production.targetTonnesPerHour = 2450;

  const token = encodeProjectShareToken(orig);
  assert.ok(token.length > 20);
  assert.ok(!token.includes('+') && !token.includes('/') && !token.includes('='));

  const decoded = decodeProjectShareToken(token);
  assert.ok(decoded.project);
  assert.equal(decoded.error, null);
  assert.equal(decoded.project!.metadata.name, 'Pit Utara Kalimantan (Phase 2)');
  assert.equal(decoded.project!.production.targetTonnesPerHour, 2450);

  const corrupt = decodeProjectShareToken('!!!not-base64!!!');
  assert.equal(corrupt.project, null);
  assert.ok(corrupt.error);
});

test('serializeProjectFleetCsv produces header and one row per unit', () => {
  const proj = instantiateTemplate(BUILT_IN_TEMPLATES[0], 'CSV Export Test');
  const csv = serializeProjectFleetCsv(proj);
  const lines = csv.trim().split('\n');
  assert.equal(lines.length, proj.fleet.length + 1);
  assert.ok(lines[0].includes('code'));
  assert.ok(lines[0].includes('payload_t'));
});

