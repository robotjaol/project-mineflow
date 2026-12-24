import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HAULAGE_PARAMS,
  DEFAULT_MINE_CONFIG,
  DEFAULT_SCENARIOS,
  buildZonesAndRoutes,
  computeHealthScore,
  computePercentile,
  computeSnapshot,
  evaluateScenario,
  generateCycleRecords,
  generateFleet,
  generateShiftProduction,
  getPitTerrainHeight,
  parseCsvText,
  runHaulageOptimization,
  serializeToCsv,
} from './engine';

test('pit terrain elevation rises monotonically from pit floor to rim', () => {
  const floor = getPitTerrainHeight(0, 0);
  const mid = getPitTerrainHeight(36, 0);
  const rim = getPitTerrainHeight(72, 0);
  assert.ok(floor < mid, `expected floor (${floor}) < mid (${mid})`);
  assert.ok(mid < rim, `expected mid (${mid}) < rim (${rim})`);
  assert.equal(floor, -18);
});

test('fleet generation is deterministic for the same seed and config', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const fleetA = generateFleet(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, routes, zones);
  const fleetB = generateFleet(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, routes, zones);
  assert.equal(fleetA.length, fleetB.length);
  assert.deepEqual(
    fleetA.map((u) => ({ id: u.id, health: u.healthScore, pos: u.position })),
    fleetB.map((u) => ({ id: u.id, health: u.healthScore, pos: u.position })),
  );
  // 4 excavators + 16 trucks + 4 support units
  assert.equal(fleetA.length, 24);
});

test('haulage optimization maintains total truck count and reduces wait time', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const res = runHaulageOptimization(DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones);
  const baseSum = res.allocations.reduce((s, a) => s + a.baselineTrucks, 0);
  const optSum = res.allocations.reduce((s, a) => s + a.optimizedTrucks, 0);
  assert.equal(baseSum, DEFAULT_HAULAGE_PARAMS.truckCount);
  assert.equal(optSum, DEFAULT_HAULAGE_PARAMS.truckCount);
  assert.ok(res.optimized.productionTph >= res.baseline.productionTph);
  assert.ok(res.optimized.avgWaitTimeMin <= res.baseline.avgWaitTimeMin);
  assert.ok(res.optimized.costPerTonneUsd <= res.baseline.costPerTonneUsd);
});

test('cycle records decompose accurately into total cycle duration', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const fleet = generateFleet(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, routes, zones);
  const cycles = generateCycleRecords(fleet, routes, DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG);
  assert.ok(cycles.length >= 50);
  for (const c of cycles) {
    const sum = c.spottingMin + c.loadingMin + c.loadedTravelMin + c.dumpingMin + c.emptyReturnMin + c.waitMin;
    assert.ok(Math.abs(c.totalMin - sum) < 0.02, `Mismatch for ${c.id}: ${c.totalMin} vs ${sum}`);
  }
  const p50 = computePercentile(cycles.map((c) => c.totalMin), 50);
  const p95 = computePercentile(cycles.map((c) => c.totalMin), 95);
  assert.ok(p95 >= p50);
});

test('scenario evaluations produce intuitive directional deltas', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const opt = runHaulageOptimization(DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones);
  const exDown = DEFAULT_SCENARIOS.find((s) => s.id === 'scn-ex-down')!;
  const shortHaul = DEFAULT_SCENARIOS.find((s) => s.id === 'scn-short-haul')!;
  const evalDown = evaluateScenario(exDown, DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones, opt.baseline);
  const evalShort = evaluateScenario(shortHaul, DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones, opt.baseline);
  assert.ok(evalDown.productionTph < opt.baseline.productionTph);
  assert.ok(evalShort.productionTph > opt.baseline.productionTph);
  assert.ok(evalShort.costPerTonneUsd < opt.baseline.costPerTonneUsd);
});

test('snapshot KPIs stay internally consistent with underlying shift data', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const fleet = generateFleet(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, routes, zones);
  const opt = runHaulageOptimization(DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones);
  const shifts = generateShiftProduction(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, opt);
  const snap = computeSnapshot(fleet, shifts, opt, DEFAULT_HAULAGE_PARAMS, false);
  const daySum = shifts.slice(0, 12).reduce((s, d) => s + d.actualTonnes, 0);
  assert.equal(snap.totalMaterialMoved, daySum);
  assert.equal(snap.tonnesPerHour, opt.baseline.productionTph);
  assert.equal(snap.totalTrucks, 16);
  assert.equal(snap.totalExcavators, 4);
});

test('health score responds to threshold breaches', () => {
  const healthy = computeHealthScore(2.2, 84, 92, DEFAULT_MINE_CONFIG);
  const critical = computeHealthScore(8.1, 105, 52, DEFAULT_MINE_CONFIG);
  assert.ok(healthy > 85);
  assert.ok(critical < 50);
});

test('CSV serialize and parse round-trips cleanly including commas and quotes', () => {
  const rows = [
    { id: 'HT-01', name: 'North, Pit "Alpha"', tonnes: 180 },
    { id: 'HT-02', name: 'East Bench', tonnes: 175 },
  ];
  const csv = serializeToCsv(rows);
  const parsed = parseCsvText(csv);
  assert.deepEqual(parsed.headers, ['id', 'name', 'tonnes']);
  assert.equal(parsed.rows.length, 2);
  assert.equal(parsed.rows[0].name, 'North, Pit "Alpha"');
  assert.equal(parsed.rows[1].tonnes, '175');
});
