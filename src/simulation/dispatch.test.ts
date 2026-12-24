import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_HAULAGE_PARAMS,
  DEFAULT_MINE_CONFIG,
  buildZonesAndRoutes,
  runHaulageOptimization,
} from './engine';
import {
  computeDispatchMoves,
  computeFleetSensitivityCurve,
  findRecommendedTruckCount,
  stepTruckSpacing,
} from './dispatch';

test('computeDispatchMoves balances total moved trucks across surplus and deficit shovels', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const opt = runHaulageOptimization(
    { ...DEFAULT_HAULAGE_PARAMS, truckCount: 22 },
    DEFAULT_MINE_CONFIG,
    routes,
    zones,
  );
  const moves = computeDispatchMoves(opt.allocations);
  // Sum of net shifts equals total positive deficit
  const positiveDiff = opt.allocations.reduce(
    (s, a) => s + Math.max(0, a.optimizedTrucks - a.baselineTrucks),
    0,
  );
  const movedSum = moves.reduce((s, m) => s + m.trucksMoved, 0);
  assert.equal(movedSum, positiveDiff);
});

test('computeFleetSensitivityCurve sweeps monotonically across truck counts and detects objective picks', () => {
  const { zones, routes } = buildZonesAndRoutes();
  const curve = computeFleetSensitivityCurve(DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones, 10, 26);
  assert.equal(curve.length, 9);
  assert.ok(curve[curve.length - 1].optimizedTph >= curve[0].optimizedTph);
  const costBest = findRecommendedTruckCount(curve, 'cost');
  const tphBest = findRecommendedTruckCount(curve, 'throughput');
  assert.ok(costBest >= 10 && costBest <= 26);
  assert.ok(tphBest >= 10 && tphBest <= 26);
});

test('stepTruckSpacing holds trailing truck in queue when gap falls below minGap', () => {
  const state = [
    { id: 'HT-01', progress: 0.20, speedFactor: 1, pausedState: 'driving' as const },
    { id: 'HT-02', progress: 0.16, speedFactor: 1, pausedState: 'driving' as const }, // gap = 0.04 < 0.072
  ];
  const next = stepTruckSpacing(state, 1.0, 0.02, 0.072);
  const leader = next.find((t) => t.id === 'HT-01')!;
  const follower = next.find((t) => t.id === 'HT-02')!;
  assert.ok(leader.progress > 0.20, 'leader should advance');
  assert.equal(follower.pausedState, 'queued', 'follower should queue');
  assert.equal(follower.progress, 0.16, 'follower should hold position');
});

test('stepTruckSpacing slows trucks inside loading and dumping bays', () => {
  const state = [
    { id: 'HT-01', progress: 0.02, speedFactor: 1, pausedState: 'driving' as const },
    { id: 'HT-02', progress: 0.30, speedFactor: 1, pausedState: 'driving' as const },
  ];
  const next = stepTruckSpacing(state, 1.0, 0.02, 0.072);
  const loading = next.find((t) => t.id === 'HT-01')!;
  const cruising = next.find((t) => t.id === 'HT-02')!;
  assert.equal(loading.pausedState, 'loading');
  assert.equal(cruising.pausedState, 'driving');
  assert.ok(loading.progress - 0.02 < cruising.progress - 0.30, 'loading crawl should be slower than haul cruise');
});
