import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_HAULAGE_PARAMS,
  DEFAULT_MINE_CONFIG,
  DEFAULT_SCENARIOS,
  buildZonesAndRoutes,
  evaluateScenario,
  generateFleet,
  runHaulageOptimization,
} from './engine';
import {
  WEATHER_EFFECTS,
  computeComponentRulSchedule,
  computeSegmentSpeedMultiplier,
  findScenarioWinners,
} from './operations';
import type { SegmentHazard } from '../types/mine';

const { zones, routes } = buildZonesAndRoutes();
const fleet = generateFleet(DEFAULT_MINE_CONFIG, DEFAULT_HAULAGE_PARAMS, routes, zones);
const opt = runHaulageOptimization(DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones);

test('weather speed multipliers decrease from clear to storm', () => {
  assert.ok(WEATHER_EFFECTS.clear.speedMultiplier > WEATHER_EFFECTS.overcast.speedMultiplier);
  assert.ok(WEATHER_EFFECTS.overcast.speedMultiplier > WEATHER_EFFECTS.rain.speedMultiplier);
  assert.ok(WEATHER_EFFECTS.rain.speedMultiplier > WEATHER_EFFECTS.storm.speedMultiplier);
});

test('segment speed multiplier applies active hazard penalty combined with weather', () => {
  const hazards: Record<string, SegmentHazard> = {
    'RT-01-S2': {
      segmentId: 'RT-01-S2',
      routeId: 'RT-01',
      kind: 'rockfall',
      speedCapKmh: 12,
      rrPenaltyPct: 2.4,
      label: 'Rockfall',
      appliedAt: '10:42',
    },
  };
  const clearNoHaz = computeSegmentSpeedMultiplier(0.05, 6, 'RT-01', hazards, 'clear');
  const clearHaz = computeSegmentSpeedMultiplier(0.25, 6, 'RT-01', hazards, 'clear');
  const stormHaz = computeSegmentSpeedMultiplier(0.25, 6, 'RT-01', hazards, 'storm');

  assert.equal(clearNoHaz.activeHazard, null);
  assert.equal(clearNoHaz.multiplier, 1.0);
  assert.equal(clearHaz.activeHazard?.kind, 'rockfall');
  assert.ok(clearHaz.multiplier < 0.4);
  assert.ok(stormHaz.multiplier < clearHaz.multiplier);
});

test('component RUL scheduler returns sorted valid remaining useful life items', () => {
  const rul = computeComponentRulSchedule(fleet);
  assert.ok(rul.length > fleet.length);
  for (let i = 1; i < rul.length; i++) {
    assert.ok(rul[i].remainingHours >= rul[i - 1].remainingHours);
  }
  rul.forEach((item) => {
    assert.ok(item.remainingHours >= 18);
    assert.ok(item.lifePct >= 2 && item.lifePct <= 99);
  });
  const exHasTires = rul.some((r) => r.unitId.startsWith('EX-') && r.component === 'Tires');
  assert.equal(exHasTires, false);
});

test('findScenarioWinners identifies valid winning scenario ids across all KPIs', () => {
  const evals = DEFAULT_SCENARIOS.map((s) =>
    evaluateScenario(s, DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG, routes, zones, opt.baseline),
  );
  const winners = findScenarioWinners(evals);
  const ids = new Set(evals.map((e) => e.scenarioId));
  assert.ok(ids.has(winners.bestTphId));
  assert.ok(ids.has(winners.lowestCostId));
  assert.ok(ids.has(winners.lowestFuelId));
  assert.ok(ids.has(winners.highestMarginId));
});
