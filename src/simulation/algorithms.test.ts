import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_HAULAGE_PARAMS,
  DEFAULT_MINE_CONFIG,
  buildZonesAndRoutes,
  generateCycleRecords,
  generateFleet,
  generateShiftProduction,
  runHaulageOptimization,
} from './engine';
import {
  compareDispatchAlgorithms,
  computeCorrelationMatrix,
  computeErlangCCurve,
  computeHaulProfile,
  computeMarkovTransitions,
  computeRimpullCurve,
  computeWeibullCurve,
  detectTelemetryAnomalies,
  runKMeans,
  runMonteCarloThroughput,
  runMultipleLinearRegression,
} from './algorithms';

const { zones, routes } = buildZonesAndRoutes();
const opt = runHaulageOptimization(DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones);
const fleet = generateFleet(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, routes, zones);
const cycles = generateCycleRecords(fleet, routes, DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG);
const shift = generateShiftProduction(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, opt);

test('rimpull speed decreases monotonically as effective grade increases', () => {
  const curve = computeRimpullCurve(180, 3.0);
  assert.ok(curve.length >= 6);
  for (let i = 1; i < curve.length; i++) {
    assert.ok(curve[i].maxSpeedLoadedKmh <= curve[i - 1].maxSpeedLoadedKmh);
  }
});

test('Erlang-C queueing produces bounded valid probabilities and rising wait times', () => {
  const pts = computeErlangCCurve(DEFAULT_HAULAGE_PARAMS);
  assert.equal(pts.length, 9);
  pts.forEach((p) => {
    assert.ok(p.probWaitPct >= 0 && p.probWaitPct <= 100);
    assert.ok(p.expectedWaitMin > 0);
  });
  assert.ok(pts[pts.length - 1].expectedWaitMin >= pts[0].expectedWaitMin);
});

test('multiple linear regression solves OLS coefficients with valid R^2', () => {
  const res = runMultipleLinearRegression(cycles, routes);
  assert.equal(res.coefficients.length, 4);
  assert.ok(res.rSquared >= 0.4 && res.rSquared <= 1.0);
  assert.ok(res.rmse >= 0);
  assert.equal(res.points.length, cycles.length);
});

test('k-means clustering assigns every cycle to one of k regimes', () => {
  const km = runKMeans(cycles, 3);
  assert.equal(km.centroids.length, 3);
  const sumCounts = km.centroids.reduce((s, c) => s + c.count, 0);
  assert.equal(sumCounts, cycles.length);
  assert.ok(km.centroids[0].cycleMin <= km.centroids[2].cycleMin);
});

test('monte carlo simulation yields ordered P10 <= P50 <= P90', () => {
  const mc = runMonteCarloThroughput(opt, DEFAULT_HAULAGE_PARAMS.targetTonnesPerHour, 12, 40219, 300);
  assert.equal(mc.trials, 300);
  assert.ok(mc.p10 <= mc.p50 && mc.p50 <= mc.p90);
  assert.ok(mc.probHitTargetPct >= 0 && mc.probHitTargetPct <= 100);
});

test('multivariate anomaly detection flags high vibration/temp units', () => {
  const anomalies = detectTelemetryAnomalies(fleet);
  assert.equal(anomalies.length, fleet.length);
  assert.ok(anomalies.some((a) => a.flagged));
  assert.ok(anomalies[0].anomalyScore >= anomalies[anomalies.length - 1].anomalyScore);
});

test('markov rows sum to 1.0 and weibull reliability decreases monotonically', () => {
  const mk = computeMarkovTransitions(false);
  mk.matrix.forEach((row) => {
    const sum = row.reduce((s, v) => s + v, 0);
    assert.ok(Math.abs(sum - 1) < 1e-6);
  });
  const wb = computeWeibullCurve(2.4, 12500);
  for (let i = 1; i < wb.length; i++) {
    assert.ok(wb[i].reliabilityPct <= wb[i - 1].reliabilityPct);
  }
});

test('correlation matrix diagonal is 1.0 and dispatch benchmark ranks dynamic MF highest', () => {
  const corr = computeCorrelationMatrix(cycles);
  for (let i = 0; i < corr.labels.length; i++) {
    assert.equal(corr.matrix[i][i], 1);
  }
  const bench = compareDispatchAlgorithms(opt);
  assert.equal(bench.length, 4);
  const dyn = bench.find((b) => b.algorithm === 'dynamic_mf')!;
  const greedy = bench.find((b) => b.algorithm === 'greedy')!;
  assert.ok(dyn.tph >= greedy.tph);
  assert.ok(shift.length === 24);
});

test('haul profile scales distances to route km and clamps grades to realistic ramp bounds', () => {
  const profile = computeHaulProfile(routes[0], DEFAULT_MINE_CONFIG.benchCount);
  assert.equal(profile.length, routes[0].waypoints.length);
  assert.ok(Math.abs(profile[profile.length - 1].distKm - routes[0].distanceKm) <= 0.05);
  profile.forEach((pt) => {
    assert.ok(pt.gradePct >= -12.5 && pt.gradePct <= 12.5);
  });
});
