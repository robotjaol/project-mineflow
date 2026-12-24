import { runHaulageOptimization } from './engine';
import type {
  ExcavatorAllocation,
  HaulRoute,
  HaulageParams,
  MineConfig,
  OperationalZone,
} from '../types/mine';

export type OptimizationObjective = 'throughput' | 'cost';

export interface DispatchMove {
  id: string;
  fromExcavatorId: string;
  toExcavatorId: string;
  trucksMoved: number;
  reason: string;
}

export interface SensitivityPoint {
  truckCount: number;
  baselineTph: number;
  optimizedTph: number;
  costPerTonneUsd: number;
  matchFactor: number;
  waitTimeMin: number;
  optimalZone: boolean;
}

/**
 * Generates deterministic truck reassignment recommendations
 * converting uniform baseline allocation into the optimized allocation.
 */
export function computeDispatchMoves(allocations: ExcavatorAllocation[]): DispatchMove[] {
  const surplus: { id: string; count: number; wait: number }[] = [];
  const deficit: { id: string; count: number; dist: number }[] = [];

  for (const a of allocations) {
    const diff = a.optimizedTrucks - a.baselineTrucks;
    if (diff < 0) {
      surplus.push({ id: a.excavatorId, count: Math.abs(diff), wait: a.waitTimeMinBaseline });
    } else if (diff > 0) {
      deficit.push({ id: a.excavatorId, count: diff, dist: a.distanceKm });
    }
  }

  const moves: DispatchMove[] = [];
  let sIdx = 0;
  let dIdx = 0;
  let seq = 1;

  while (sIdx < surplus.length && dIdx < deficit.length) {
    const s = surplus[sIdx];
    const d = deficit[dIdx];
    const moved = Math.min(s.count, d.count);
    moves.push({
      id: `MV-${seq++}`,
      fromExcavatorId: s.id,
      toExcavatorId: d.id,
      trucksMoved: moved,
      reason: `Relieve ${s.id} queue (${s.wait.toFixed(2)}m wait) & balance ${d.dist.toFixed(1)}km haul on ${d.id}.`,
    });
    s.count -= moved;
    d.count -= moved;
    if (s.count === 0) sIdx++;
    if (d.count === 0) dIdx++;
  }

  return moves;
}

/**
 * Evaluates throughput, cost/tonne, match factor, and queue delay across a range
 * of fleet sizes so engineers can identify the optimal fleet-size knee.
 */
export function computeFleetSensitivityCurve(
  baseParams: HaulageParams,
  config: MineConfig,
  routes: HaulRoute[],
  zones: OperationalZone[],
  minTrucks = 10,
  maxTrucks = 26,
): SensitivityPoint[] {
  const points: SensitivityPoint[] = [];
  for (let n = minTrucks; n <= maxTrucks; n += 2) {
    const res = runHaulageOptimization({ ...baseParams, truckCount: n }, config, routes, zones);
    points.push({
      truckCount: n,
      baselineTph: res.baseline.productionTph,
      optimizedTph: res.optimized.productionTph,
      costPerTonneUsd: res.optimized.costPerTonneUsd,
      matchFactor: res.optimized.matchFactor,
      waitTimeMin: res.optimized.avgWaitTimeMin,
      optimalZone: res.optimized.matchFactor >= 0.85 && res.optimized.matchFactor <= 1.12,
    });
  }
  return points;
}

/**
 * Finds the best fleet size within [minTrucks, maxTrucks] for the selected objective.
 */
export function findRecommendedTruckCount(
  curve: SensitivityPoint[],
  objective: OptimizationObjective,
): number {
  if (curve.length === 0) return 16;
  if (objective === 'cost') {
    return curve.reduce((best, p) => (p.costPerTonneUsd < best.costPerTonneUsd ? p : best), curve[0]).truckCount;
  }
  // Max throughput without runaway waiting (> 2.4 min)
  const viable = curve.filter((p) => p.waitTimeMin <= 2.4);
  const pool = viable.length > 0 ? viable : curve;
  return pool.reduce((best, p) => (p.optimizedTph > best.optimizedTph ? p : best), pool[0]).truckCount;
}

export interface RouteTruckState {
  id: string;
  progress: number; // 0..1 along closed spline
  speedFactor: number;
  pausedState: 'driving' | 'loading' | 'dumping' | 'queued';
}

/**
 * Pure circular-spline spacing and loading/dumping physics step for haul trucks on one route.
 * Trucks pause physically at the loading face (0.00..0.04) and crusher dump (0.50..0.54)
 * and queue behind preceding trucks instead of clipping through them.
 */
export function stepTruckSpacing(
  trucks: RouteTruckState[],
  simDt: number,
  baseRate = 0.0155,
  minGap = 0.072,
): RouteTruckState[] {
  if (trucks.length === 0 || simDt <= 0) {
    return trucks;
  }

  // Sort by descending progress so we inspect the leader ahead of each truck
  const sorted = [...trucks].map((t) => ({ ...t }));
  const n = sorted.length;
  const results = new Map<string, RouteTruckState>();

  for (let i = 0; i < n; i++) {
    const cur = sorted[i];
    // Find minimum forward circular distance to any other truck on the same route
    let nearestAhead = 1;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const other = sorted[j];
      let gap = other.progress - cur.progress;
      if (gap < 0) gap += 1;
      if (gap > 0 && gap < nearestAhead) {
        nearestAhead = gap;
      }
    }

    const inLoadZone = cur.progress >= 0.002 && cur.progress <= 0.042;
    const inDumpZone = cur.progress >= 0.502 && cur.progress <= 0.542;

    if (nearestAhead < minGap) {
      // Hold back smoothly so trucks queue physically in line
      results.set(cur.id, {
        ...cur,
        pausedState: 'queued',
      });
    } else {
      // Slower crawl through loading & dumping bays so dwell looks natural
      const zoneScale = inLoadZone ? 0.34 : inDumpZone ? 0.38 : 1.0;
      const nextProgress = (cur.progress + simDt * baseRate * cur.speedFactor * zoneScale) % 1;
      results.set(cur.id, {
        ...cur,
        progress: nextProgress,
        pausedState: inLoadZone ? 'loading' : inDumpZone ? 'dumping' : 'driving',
      });
    }
  }

  return trucks.map((t) => results.get(t.id) ?? t);
}
