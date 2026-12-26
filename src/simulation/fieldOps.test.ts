import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBlastInventory,
  computeCarbonPerBcm,
  computeDozerPushSimulation,
  computeOperatorRankings,
  computePayloadReconciliation,
  computeRoadSegmentRoi,
  runTelemetryCleanPipeline,
} from './fieldOps';
import type { EquipmentUnit, HaulRoute } from '../types/mine';

test('computePayloadReconciliation tracks truck-count to survey-accepted gap', () => {
  const res = computePayloadReconciliation({
    totalHauledTonnes: 100000,
    truckCount: 10,
    avgPayloadTonnes: 200,
    bankDensityTPerBcm: 2.0,
    carrybackTonnesPerTruck: 3.0,
    unrecordedInPitDumpPct: 2.5,
    sensorCoveragePct: 85,
    revenueUsdPerBcm: 2.6,
  });

  assert.equal(res.truckCountBcm, 50000);
  assert.equal(res.estimatedTrips, 500);
  assert.equal(res.carrybackLossBcm, 750);
  assert.equal(res.unrecordedInPitBcm, 1250);
  assert.ok(res.surveyAcceptedBcm < res.truckCountBcm);
  assert.ok(res.achievementPct > 85 && res.achievementPct < 100);
  assert.equal(res.steps.length, 5);
  assert.equal(res.driverRanking.length, 3);
  assert.ok(res.monthlyRevenueGapUsdK > 0);
});

test('computeBlastInventory returns deterministic buffer and bench-height flags', () => {
  const a = computeBlastInventory(42, 4800, 6.5);
  const b = computeBlastInventory(42, 4800, 6.5);
  assert.deepEqual(a, b);
  assert.equal(a.blocks.length, 6);
  assert.ok(a.totalRemainingBcm > 0);
  assert.ok(a.totalHoursCover > 0);
  assert.ok(a.blocks.some((blk) => blk.status === 'Undug'));
});

test('computeDozerPushSimulation raises utilization and queue as push distance grows', () => {
  const shortPush = computeDozerPushSimulation({
    loaderCount: 4,
    dozerCount: 2,
    pushDistanceM: 35,
    disposalRemainingKBcm: 420,
    inPitSharePct: 18,
  });
  const longPush = computeDozerPushSimulation({
    loaderCount: 4,
    dozerCount: 2,
    pushDistanceM: 130,
    disposalRemainingKBcm: 420,
    inPitSharePct: 18,
  });

  assert.ok(longPush.utilizationPct > shortPush.utilizationPct);
  assert.ok(longPush.estTruckQueueMin >= shortPush.estTruckQueueMin);
  assert.ok(longPush.recommendedDozers >= shortPush.recommendedDozers);
  assert.ok(longPush.curve.length >= 8);
});

test('computeRoadSegmentRoi ranks degraded ramp ahead of good corridor', () => {
  const routes: HaulRoute[] = [
    {
      id: 'RT-01',
      name: 'Pit A to Crusher',
      fromZoneId: 'Z-01',
      toZoneId: 'Z-02',
      excavatorId: 'EX-01',
      distanceKm: 2.5,
      avgGradePct: 8.2,
      conditionScore: 42,
      roadCondition: 'Degraded',
      trafficDensity: 6,
      riskScore: 76,
      material: 'high_grade_ore',
      waypoints: [],
    },
    {
      id: 'RT-02',
      name: 'Bench Flat Return',
      fromZoneId: 'Z-03',
      toZoneId: 'Z-04',
      excavatorId: 'EX-02',
      distanceKm: 1.8,
      avgGradePct: 2.1,
      conditionScore: 95,
      roadCondition: 'Good',
      trafficDensity: 3,
      riskScore: 15,
      material: 'overburden',
      waypoints: [],
    },
  ];
  const rows = computeRoadSegmentRoi(routes, 1.15, 2.2);
  assert.equal(rows.length, 6);
  assert.equal(rows[0].routeId, 'RT-01');
  assert.equal(rows[0].recommendedStrategy, 'Scoria Resurface');
});

test('runTelemetryCleanPipeline repairs whitespace, duplicates, nulls, negatives, and IDs', () => {
  const dirty = [
    { unit_id: ' ht 01 ', payload_t: '220', speed_kmh: '32' },
    { unit_id: ' ht 01 ', payload_t: '220', speed_kmh: '32' },
    { unit_id: '', payload_t: '', speed_kmh: '' },
    { unit_id: 'ht 02', payload_t: '', speed_kmh: -12 },
    { unit_id: 'ht 03', payload_t: '1,240', speed_kmh: 28 },
  ];
  const res = runTelemetryCleanPipeline(dirty);
  assert.equal(res.rowsRemoved, 2);
  assert.equal(res.cleanedRows.length, 3);
  assert.equal(res.cleanedRows[0].unit_id, 'HT-01');
  assert.equal(res.cleanedRows[1].speed_kmh, 0);
  assert.ok(res.totalFixes >= 5);
  assert.equal(res.steps.length, 9);
  assert.ok(res.qualityScoreAfter >= res.qualityScoreBefore);
});

test('computeOperatorRankings and computeCarbonPerBcm return valid sorted outputs', () => {
  const makeTruck = (id: string, payload: number, cycle: number): EquipmentUnit => ({
    id,
    name: id,
    model: 'CAT 793F',
    type: 'truck',
    status: 'hauling',
    location: 'RT-01',
    benchLevel: 'EL 90',
    assignedExcavatorId: 'EX-01',
    assignedDumpId: 'CR-01',
    routeId: 'RT-01',
    payloadTonnes: payload,
    capacityTonnes: 227,
    speedKmh: 28,
    utilizationPct: 84,
    availabilityPct: 92,
    cycleTimeMin: cycle,
    fuelRateLph: 140,
    fuelPerTonne: 0.08,
    engineHours: 4200,
    vibrationMmS: 2.1,
    coolantTempC: 85,
    hydraulicTempC: 68,
    oilConditionPct: 88,
    healthScore: 92,
    maintenanceStatus: 'Optimal',
    nextServiceHours: 180,
    operator: 'Crew A',
    material: 'overburden',
    position: [0, 0, 0],
    headingRad: 0,
    routeProgress: 0.4,
    shiftTonnes: 4200,
    utilizationHistory: [],
    maintenanceHistory: [],
  });
  const ranked = computeOperatorRankings([makeTruck('HT-01', 218, 18), makeTruck('HT-02', 190, 21)], 7);
  assert.equal(ranked.length, 2);
  assert.equal(ranked[0].rank, 1);
  assert.ok(ranked[0].efficiencyIndex >= ranked[1].efficiencyIndex);

  const carbon = computeCarbonPerBcm({
    kgCo2ePerTonne: 1.85,
    bankDensityTPerBcm: 2.1,
    carbonPriceUsdPerTonne: 25,
  });
  assert.equal(carbon.kgCo2ePerBcm, 3.89);
  assert.ok(carbon.carbonCostUsdPerBcm > 0);
});
