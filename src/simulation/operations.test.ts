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
  AHS_PROFILES,
  DIESEL_CO2E_KG_PER_L,
  WEATHER_EFFECTS,
  applyOperationalModifiersToSnapshot,
  buildDispatchMitigationRules,
  classifyOreBlock,
  computeBlockModelSummary,
  computeComponentRulSchedule,
  computeDecarbonizationSummary,
  computeMaintenanceGantt,
  computeMineToMillOptimization,
  computeSegmentSpeedMultiplier,
  computeTruckTkphAnalysis,
  decodeScenarioShareParam,
  encodeScenarioShareParam,
  findScenarioWinners,
  generateOreBlockModel,
} from './operations';
import type { OperationalSnapshot, SegmentHazard } from '../types/mine';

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

test('AHS mode improves throughput, cost, and fatigue factor while PMs and holds reduce availability', () => {
  const baseSnap: OperationalSnapshot = {
    totalMaterialMoved: 90000,
    plannedMaterialMoved: 92000,
    tonnesPerHour: 7500,
    targetTonnesPerHour: 7800,
    activeExcavators: 4,
    totalExcavators: 4,
    activeTrucks: 15,
    totalTrucks: 16,
    fleetUtilizationPct: 82,
    avgCycleTimeMin: 18.0,
    productionAchievementPct: 97.8,
    fuelConsumptionLiters: 42000,
    fuelPerTonne: 0.467,
    operationalAvailabilityPct: 89.5,
    avgQueueWaitMin: 1.2,
    costPerTonneUsd: 2.35,
  };
  const manned = applyOperationalModifiersToSnapshot(baseSnap, false, 0, 0, 'clear');
  const ahs = applyOperationalModifiersToSnapshot(baseSnap, true, 0, 0, 'clear');
  const withDown = applyOperationalModifiersToSnapshot(baseSnap, false, 2, 2, 'clear');

  assert.ok(AHS_PROFILES.autonomous.fatigueFactor < AHS_PROFILES.manned.fatigueFactor);
  assert.ok(ahs.tonnesPerHour > manned.tonnesPerHour);
  assert.ok(ahs.costPerTonneUsd < manned.costPerTonneUsd);
  assert.ok(withDown.operationalAvailabilityPct < manned.operationalAvailabilityPct);
  assert.ok(withDown.costPerTonneUsd > manned.costPerTonneUsd);
});

test('ore block model classifies waste vs ore relative to cutoff grade', () => {
  const blocks = generateOreBlockModel(5);
  assert.ok(blocks.length > 40);
  const lowCut = computeBlockModelSummary(blocks, 0.35);
  const highCut = computeBlockModelSummary(blocks, 1.25);
  assert.ok(lowCut.oreBlocks >= highCut.oreBlocks);
  assert.ok(highCut.wasteTonnes >= lowCut.wasteTonnes);
  assert.equal(classifyOreBlock(0.2, 0.75).isOre, false);
  assert.equal(classifyOreBlock(1.8, 0.75).label, 'High Grade');
});

test('maintenance Gantt, dispatch rules, and share URL encode/decode work cleanly', () => {
  const rul = computeComponentRulSchedule(fleet);
  const gantt = computeMaintenanceGantt(
    [{ id: 'HT-01-tires', unitId: 'HT-01', component: 'Tires', window: '0-24h', scheduledAt: '10:42' }],
    rul,
  );
  assert.ok(gantt.length >= 1);
  assert.equal(gantt[0].status, 'Scheduled');

  const rules = buildDispatchMitigationRules({
    weatherMode: 'rain',
    hazardCount: 1,
    heldCount: 1,
    ahsMode: false,
    appliedOptimized: false,
    avgWaitMin: 1.4,
  });
  assert.ok(rules.length >= 4);

  const encoded = encodeScenarioShareParam(['scn-baseline', 'scn-opt'], true, 0.95);
  const decoded = decodeScenarioShareParam(encoded);
  assert.deepEqual(decoded?.ids, ['scn-baseline', 'scn-opt']);
  assert.equal(decoded?.ahs, true);
  assert.equal(decoded?.cut, 0.95);
});

test('TKPH tire thermal analysis increases under heat, RR, and AHS, and governor caps over-limit trucks', () => {
  const cool = computeTruckTkphAnalysis({
    fleet,
    routes,
    ambientTempC: 28,
    rollingResistancePct: 2.0,
    ahsMode: false,
    weatherMode: 'clear',
    tkphGovernorEnabled: false,
  });
  const hotAhs = computeTruckTkphAnalysis({
    fleet,
    routes,
    ambientTempC: 46,
    rollingResistancePct: 4.5,
    ahsMode: true,
    weatherMode: 'clear',
    tkphGovernorEnabled: false,
  });
  const governed = computeTruckTkphAnalysis({
    fleet,
    routes,
    ambientTempC: 46,
    rollingResistancePct: 4.5,
    ahsMode: true,
    weatherMode: 'clear',
    tkphGovernorEnabled: true,
  });

  assert.ok(hotAhs.tempDeratingFactor < cool.tempDeratingFactor);
  assert.ok(hotAhs.peakTkphPct > cool.peakTkphPct);
  assert.ok(hotAhs.overLimitCount >= cool.overLimitCount);
  assert.ok(governed.peakTkphPct <= hotAhs.peakTkphPct);
  assert.ok(governed.overLimitCount <= hotAhs.overLimitCount);
  const rules = buildDispatchMitigationRules({
    weatherMode: 'clear',
    hazardCount: 0,
    heldCount: 0,
    ahsMode: true,
    appliedOptimized: true,
    avgWaitMin: 0.4,
    overLimitTkphCount: 3,
    tkphGovernorEnabled: false,
  });
  assert.ok(rules.some((r) => r.actionType === 'enable_tkph_guard'));
});

test('decarbonization summary obeys IPCC emission factor and models RR, trolley-assist, and BET trade-offs', () => {
  const highRr = computeDecarbonizationSummary({
    baseHourlyFuelLph: 2500,
    shiftHours: 12,
    fuelPriceUsd: 1.15,
    carbonPriceUsdPerTonne: 60,
    rollingResistancePct: 4.2,
    annualTonnesMt: 60,
    tkphOverLimitCount: 4,
    truckCount: 16,
  });
  const lowRr = computeDecarbonizationSummary({
    baseHourlyFuelLph: 2500,
    shiftHours: 12,
    fuelPriceUsd: 1.15,
    carbonPriceUsdPerTonne: 60,
    rollingResistancePct: 1.8,
    annualTonnesMt: 60,
    tkphOverLimitCount: 0,
    truckCount: 16,
  });

  assert.equal(DIESEL_CO2E_KG_PER_L, 2.68);
  assert.ok(highRr.annualCo2eTonnes > lowRr.annualCo2eTonnes);
  assert.ok(highRr.avoidableRrWasteUsdK > 0);
  const trolley = highRr.pathways.find((p) => p.id === 'trolley_assist')!;
  const bet = highRr.pathways.find((p) => p.id === 'battery_electric')!;
  assert.ok(trolley.co2ReductionPct > 30);
  assert.ok(bet.co2ReductionPct > trolley.co2ReductionPct);
  assert.ok(bet.tkphDemandDeltaPct > 0); // Honest battery mass trade-off
});

test('trolley-assist lowers fuel/cost and Kuz-Ram P80 falls as powder factor rises', () => {
  const baseSnap: OperationalSnapshot = {
    totalMaterialMoved: 90000,
    plannedMaterialMoved: 92000,
    tonnesPerHour: 7500,
    targetTonnesPerHour: 7800,
    activeExcavators: 4,
    totalExcavators: 4,
    activeTrucks: 15,
    totalTrucks: 16,
    fleetUtilizationPct: 82,
    avgCycleTimeMin: 18.0,
    productionAchievementPct: 97.8,
    fuelConsumptionLiters: 42000,
    fuelPerTonne: 0.467,
    operationalAvailabilityPct: 89.5,
    avgQueueWaitMin: 1.2,
    costPerTonneUsd: 2.35,
  };
  const diesel = applyOperationalModifiersToSnapshot(baseSnap, false, 0, 0, 'clear', false, false);
  const trolley = applyOperationalModifiersToSnapshot(baseSnap, false, 0, 0, 'clear', true, false);
  const governed = applyOperationalModifiersToSnapshot(baseSnap, false, 0, 0, 'clear', false, true);

  assert.ok(trolley.fuelPerTonne < diesel.fuelPerTonne);
  assert.ok(trolley.tonnesPerHour > diesel.tonnesPerHour);
  assert.ok(trolley.costPerTonneUsd < diesel.costPerTonneUsd);
  assert.ok(governed.operationalAvailabilityPct > diesel.operationalAvailabilityPct);

  const coarse = computeMineToMillOptimization({ powderFactorKgT: 0.35, rockFactorA: 8 });
  const fine = computeMineToMillOptimization({ powderFactorKgT: 0.78, rockFactorA: 8 });
  assert.ok(fine.p80Mm < coarse.p80Mm);
  assert.ok(fine.millKwhT < coarse.millKwhT);
  assert.ok(fine.crusherTph > coarse.crusherTph);
  assert.ok(fine.curve.length >= 8);
});
