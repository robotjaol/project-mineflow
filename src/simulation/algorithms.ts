import { createRng, getPitTerrainHeight } from './engine';
import type {
  CycleRecord,
  DispatchAlgorithm,
  EquipmentUnit,
  HaulRoute,
  HaulageOptimizationResult,
  HaulageParams,
  MineConfig,
  ShiftProductionPoint,
} from '../types/mine';

// ---------- 1. Rimpull-Speed-Grade Physics ----------
export interface RimpullPoint {
  effectiveGradePct: number;
  maxSpeedLoadedKmh: number;
  maxSpeedEmptyKmh: number;
  rimpullKn: number;
  fuelBurnLph: number;
}

export function computeRimpullCurve(
  truckCapacityTonnes: number,
  rollingResistancePct: number,
): RimpullPoint[] {
  // Representative 180t-240t class diesel-electric/mechanical haul truck curve
  // GVW ≈ empty weight (~135t scaled) + payload
  const scale = truckCapacityTonnes / 180;
  const gvwTonnes = (132 + truckCapacityTonnes) * Math.max(0.75, scale * 0.95);
  const g = 9.81;
  const maxPowerKw = 1865 * Math.pow(scale, 0.72); // CAT 793F ~1,865 kW net
  const driveEff = 0.84;

  const grades = [0, 2, 4, 6, 8, 10, 12, 14, 16];
  return grades.map((grade) => {
    const effLoaded = grade + rollingResistancePct;
    const effEmpty = grade + rollingResistancePct * 0.85;
    const resistLoadedKn = gvwTonnes * g * (effLoaded / 100);
    const resistEmptyKn = 132 * scale * g * (effEmpty / 100);

    // P = F * v  => v(km/h) = 3.6 * P * eff / F, capped by governor
    const rawLoaded = (3.6 * maxPowerKw * driveEff) / Math.max(18, resistLoadedKn);
    const rawEmpty = (3.6 * maxPowerKw * driveEff) / Math.max(14, resistEmptyKn);
    const maxSpeedLoadedKmh = Number(Math.min(54, Math.max(6.2, rawLoaded)).toFixed(1));
    const maxSpeedEmptyKmh = Number(Math.min(60, Math.max(11.5, rawEmpty)).toFixed(1));
    const fuelBurnLph = Number((68 + effLoaded * 7.8 * scale).toFixed(1));

    return {
      effectiveGradePct: Number(effLoaded.toFixed(1)),
      maxSpeedLoadedKmh,
      maxSpeedEmptyKmh,
      rimpullKn: Number(Math.min(1150 * scale, resistLoadedKn).toFixed(0)),
      fuelBurnLph,
    };
  });
}

// ---------- 2. Erlang-C / M/M/c Queueing Theory ----------
export interface ErlangCPoint {
  trucksPerShovel: number;
  matchFactor: number;
  utilizationPct: number;
  probWaitPct: number;
  expectedWaitMin: number;
  expectedTph: number;
}

function factorial(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

export function computeErlangCCurve(params: HaulageParams): ErlangCPoint[] {
  const servers = 1; // per loading face
  const mu = 1 / Math.max(1.5, params.loadingTimeMin + 0.65); // trucks served / min
  const roundTripTravel =
    (params.haulDistanceKm / Math.max(8, params.travelSpeedLoadedKmh)) * 60 +
    (params.haulDistanceKm / Math.max(10, params.travelSpeedEmptyKmh)) * 60 +
    params.dumpingTimeMin;
  const loadCycle = params.loadingTimeMin + 0.65;
  const effPayload = params.truckCapacityTonnes * (params.payloadLimitPct / 100);

  const pts: ErlangCPoint[] = [];
  for (let n = 1; n <= 9; n++) {
    const mf = (n * loadCycle) / (roundTripTravel + loadCycle);
    // Finite-population softened arrival rate (avoids blow-up when ρ → 1)
    const lambda = (n * 0.88) / (roundTripTravel + loadCycle * Math.max(1, n * 0.25));
    const a = lambda / mu;
    const rho = Math.min(0.96, a / servers);

    let sum = 0;
    for (let k = 0; k < servers; k++) sum += Math.pow(a, k) / factorial(k);
    const tail = Math.pow(a, servers) / (factorial(servers) * (1 - rho));
    const p0 = 1 / (sum + tail);
    const pWait = Math.min(0.99, Math.max(0.02, tail * p0));
    const wq = (pWait * (1 / (servers * mu))) / Math.max(0.08, 1 - rho);
    const cappedWait = Number(Math.min(12, Math.max(0.12, wq * 0.55 + Math.max(0, mf - 0.85) * 1.4)).toFixed(2));
    const cycleMin = roundTripTravel + loadCycle + cappedWait;
    const tph = Math.min((n * effPayload * 60) / cycleMin, (effPayload * 60) / loadCycle);

    pts.push({
      trucksPerShovel: n,
      matchFactor: Number(mf.toFixed(2)),
      utilizationPct: Number((rho * 100).toFixed(1)),
      probWaitPct: Number((pWait * 100).toFixed(1)),
      expectedWaitMin: cappedWait,
      expectedTph: Math.round(tph),
    });
  }
  return pts;
}

// ---------- 3. Multiple Linear Regression (OLS Normal Equations) ----------
export interface RegressionResult {
  coefficients: { feature: string; beta: number; stdEffect: number }[];
  intercept: number;
  rSquared: number;
  rmse: number;
  mae: number;
  points: { id: string; actual: number; predicted: number; residual: number; index: number }[];
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let maxRow = i;
    for (let k = i + 1; k < n; k++) {
      if (Math.abs(M[k][i]) > Math.abs(M[maxRow][i])) maxRow = k;
    }
    const tmp = M[i];
    M[i] = M[maxRow];
    M[maxRow] = tmp;

    const pivot = M[i][i] || 1e-8;
    for (let j = i; j <= n; j++) M[i][j] /= pivot;
    for (let k = 0; k < n; k++) {
      if (k === i) continue;
      const factor = M[k][i];
      for (let j = i; j <= n; j++) M[k][j] -= factor * M[i][j];
    }
  }
  return M.map((row) => row[n]);
}

export function runMultipleLinearRegression(
  cycles: CycleRecord[],
  routes: HaulRoute[],
): RegressionResult {
  const routeMap = new Map(routes.map((r) => [r.id, r]));
  const rows = cycles.map((c) => {
    const rt = routeMap.get(c.routeId);
    return {
      id: c.id,
      y: c.totalMin,
      x: [1, rt?.distanceKm ?? 3.2, rt?.avgGradePct ?? 8, c.payloadTonnes / 100, c.waitMin],
    };
  });

  if (rows.length < 6) {
    return { coefficients: [], intercept: 0, rSquared: 0, rmse: 0, mae: 0, points: [] };
  }

  const p = 5;
  const xtx = Array.from({ length: p }, () => new Array(p).fill(0));
  const xty = new Array(p).fill(0);

  for (const r of rows) {
    for (let i = 0; i < p; i++) {
      xty[i] += r.x[i] * r.y;
      for (let j = 0; j < p; j++) xtx[i][j] += r.x[i] * r.x[j];
    }
  }
  // Tiny ridge regularization (λ=1e-4) for numerical stability
  for (let i = 1; i < p; i++) xtx[i][i] += 1e-4;

  const beta = solveLinearSystem(xtx, xty);
  const yMean = rows.reduce((s, r) => s + r.y, 0) / rows.length;
  let ssRes = 0;
  let ssTot = 0;
  let absErr = 0;

  const points = rows.map((r, idx) => {
    const pred = beta.reduce((s, bVal, j) => s + bVal * r.x[j], 0);
    const res = r.y - pred;
    ssRes += res * res;
    ssTot += (r.y - yMean) * (r.y - yMean);
    absErr += Math.abs(res);
    return {
      id: r.id,
      actual: Number(r.y.toFixed(2)),
      predicted: Number(pred.toFixed(2)),
      residual: Number(res.toFixed(2)),
      index: idx + 1,
    };
  });

  const features = ['Haul Distance (km)', 'Avg Grade (%)', 'Payload (100t)', 'Queue Wait (min)'];
  const coefficients = features.map((feature, i) => ({
    feature,
    beta: Number((beta[i + 1] ?? 0).toFixed(3)),
    stdEffect: Number(Math.abs((beta[i + 1] ?? 0) * (i === 1 ? 1.5 : 1)).toFixed(2)),
  }));

  return {
    intercept: Number((beta[0] ?? 0).toFixed(3)),
    coefficients,
    rSquared: Number(Math.max(0, Math.min(1, 1 - ssRes / Math.max(1e-6, ssTot))).toFixed(3)),
    rmse: Number(Math.sqrt(ssRes / rows.length).toFixed(2)),
    mae: Number((absErr / rows.length).toFixed(2)),
    points,
  };
}

// ---------- 4. K-Means Clustering (Lloyd's Algorithm) ----------
export interface ClusterPoint {
  id: string;
  truckId: string;
  cycleMin: number;
  waitMin: number;
  payloadTonnes: number;
  cluster: number;
  regime: string;
}

export interface KMeansResult {
  points: ClusterPoint[];
  centroids: { cluster: number; regime: string; cycleMin: number; waitMin: number; count: number; color: string }[];
  inertia: number;
}

export function runKMeans(cycles: CycleRecord[], k = 3): KMeansResult {
  if (cycles.length === 0) return { points: [], centroids: [], inertia: 0 };
  const data = cycles.map((c) => ({
    id: c.id,
    truckId: c.truckId,
    x: c.totalMin,
    y: c.waitMin,
    payload: c.payloadTonnes,
  }));

  // Deterministic quantile seeding
  const sortedByX = [...data].sort((a, b) => a.x - b.x);
  const centers = Array.from({ length: k }, (_, i) => {
    const idx = Math.floor(((i + 0.5) / k) * sortedByX.length);
    return { x: sortedByX[idx].x, y: sortedByX[idx].y };
  });

  const assignments = new Array<number>(data.length).fill(0);
  for (let iter = 0; iter < 16; iter++) {
    let changed = false;
    for (let i = 0; i < data.length; i++) {
      let best = 0;
      let bestDist = Infinity;
      for (let c = 0; c < k; c++) {
        const dx = (data[i].x - centers[c].x) / 3.5;
        const dy = (data[i].y - centers[c].y) / 1.2;
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          best = c;
        }
      }
      if (assignments[i] !== best) {
        assignments[i] = best;
        changed = true;
      }
    }
    if (!changed) break;

    for (let c = 0; c < k; c++) {
      const members = data.filter((_, i) => assignments[i] === c);
      if (members.length > 0) {
        centers[c].x = members.reduce((s, m) => s + m.x, 0) / members.length;
        centers[c].y = members.reduce((s, m) => s + m.y, 0) / members.length;
      }
    }
  }

  // Order clusters by ascending mean cycle time so regime labels are meaningful
  const order = centers
    .map((c, idx) => ({ idx, x: c.x }))
    .sort((a, b) => a.x - b.x)
    .map((o) => o.idx);
  const remap = new Map(order.map((oldIdx, newIdx) => [oldIdx, newIdx]));
  const regimes = ['Optimal Flow', 'Moderate Queue', 'Congested / Outlier'];
  const colors = ['#15803D', '#2563EB', '#D97706'];

  let inertia = 0;
  const points: ClusterPoint[] = data.map((d, i) => {
    const rawC = assignments[i];
    const cluster = remap.get(rawC) ?? 0;
    const dx = d.x - centers[rawC].x;
    const dy = d.y - centers[rawC].y;
    inertia += dx * dx + dy * dy;
    return {
      id: d.id,
      truckId: d.truckId,
      cycleMin: Number(d.x.toFixed(2)),
      waitMin: Number(d.y.toFixed(2)),
      payloadTonnes: d.payload,
      cluster,
      regime: regimes[cluster] ?? `Regime ${cluster + 1}`,
    };
  });

  const centroids = order.map((oldIdx, newIdx) => ({
    cluster: newIdx,
    regime: regimes[newIdx] ?? `Regime ${newIdx + 1}`,
    cycleMin: Number(centers[oldIdx].x.toFixed(2)),
    waitMin: Number(centers[oldIdx].y.toFixed(2)),
    count: points.filter((p) => p.cluster === newIdx).length,
    color: colors[newIdx] ?? '#64748B',
  }));

  return { points, centroids, inertia: Number(inertia.toFixed(1)) };
}

// ---------- 5. Monte Carlo Shift Throughput Simulation ----------
export interface MonteCarloBin {
  label: string;
  midpoint: number;
  count: number;
  cdfPct: number;
}

export interface MonteCarloResult {
  trials: number;
  mean: number;
  stdDev: number;
  p10: number;
  p50: number;
  p90: number;
  probHitTargetPct: number;
  bins: MonteCarloBin[];
}

function boxMuller(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function runMonteCarloThroughput(
  optimization: HaulageOptimizationResult,
  targetTonnesPerHour: number,
  shiftHours: number,
  seed: number,
  trials = 400,
): MonteCarloResult {
  const rng = createRng(seed + 881);
  const baseTph = optimization.baseline.productionTph;
  const targetShiftKt = (targetTonnesPerHour * shiftHours) / 1000;

  const samples: number[] = [];
  for (let i = 0; i < trials; i++) {
    // Stochastic weather/road RR factor, shovel availability, and cycle variance
    const availFactor = Math.min(1.04, Math.max(0.76, 0.96 + boxMuller(rng) * 0.055));
    const cycleVar = Math.min(1.12, Math.max(0.84, 1.0 + boxMuller(rng) * 0.048));
    const weatherDip = rng() < 0.09 ? 0.88 + rng() * 0.06 : 1.0;
    const shiftKt = ((baseTph * shiftHours) / 1000) * availFactor * cycleVar * weatherDip;
    samples.push(shiftKt);
  }

  samples.sort((a, b) => a - b);
  const mean = samples.reduce((s, v) => s + v, 0) / trials;
  const variance = samples.reduce((s, v) => s + (v - mean) ** 2, 0) / trials;
  const stdDev = Math.sqrt(variance);
  const pct = (p: number) => samples[Math.min(trials - 1, Math.floor((p / 100) * trials))];
  const hits = samples.filter((s) => s >= targetShiftKt).length;

  const minV = samples[0];
  const maxV = samples[trials - 1];
  const numBins = 14;
  const binW = Math.max(0.5, (maxV - minV) / numBins);
  const counts = new Array(numBins).fill(0);
  for (const s of samples) {
    const idx = Math.min(numBins - 1, Math.max(0, Math.floor((s - minV) / binW)));
    counts[idx]++;
  }
  let cum = 0;
  const bins: MonteCarloBin[] = counts.map((count, i) => {
    cum += count;
    const mid = minV + (i + 0.5) * binW;
    return {
      label: `${mid.toFixed(0)}`,
      midpoint: Number(mid.toFixed(1)),
      count,
      cdfPct: Number(((cum / trials) * 100).toFixed(1)),
    };
  });

  return {
    trials,
    mean: Number(mean.toFixed(1)),
    stdDev: Number(stdDev.toFixed(1)),
    p10: Number(pct(10).toFixed(1)),
    p50: Number(pct(50).toFixed(1)),
    p90: Number(pct(90).toFixed(1)),
    probHitTargetPct: Number(((hits / trials) * 100).toFixed(1)),
    bins,
  };
}

// ---------- 6. Multivariate Anomaly Detection (Z-Score) ----------
export interface AnomalyPoint {
  unitId: string;
  model: string;
  type: string;
  vibZ: number;
  tempZ: number;
  oilZ: number;
  anomalyScore: number; // 0..100
  flagged: boolean;
  reason: string;
}

export function detectTelemetryAnomalies(fleet: EquipmentUnit[]): AnomalyPoint[] {
  const meanStd = (arr: number[]) => {
    const m = arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);
    const sd = Math.sqrt(arr.reduce((s, v) => s + (v - m) ** 2, 0) / Math.max(1, arr.length)) || 1;
    return { m, sd };
  };
  const vib = meanStd(fleet.map((u) => u.vibrationMmS));
  const tmp = meanStd(fleet.map((u) => u.coolantTempC));
  const oil = meanStd(fleet.map((u) => u.oilConditionPct));

  return fleet
    .map((u) => {
      const vibZ = (u.vibrationMmS - vib.m) / vib.sd;
      const tempZ = (u.coolantTempC - tmp.m) / tmp.sd;
      const oilZ = (oil.m - u.oilConditionPct) / oil.sd; // lower oil = worse
      const rawDist = Math.sqrt(
        Math.max(0, vibZ) ** 2 * 1.3 + Math.max(0, tempZ) ** 2 + Math.max(0, oilZ) ** 2 * 0.9,
      );
      const anomalyScore = Number(Math.min(99, rawDist * 27).toFixed(1));
      const flagged = anomalyScore >= 52 || vibZ >= 1.8 || tempZ >= 1.8;
      const top =
        vibZ >= tempZ && vibZ >= oilZ
          ? `Vibration +${vibZ.toFixed(1)}σ`
          : tempZ >= oilZ
            ? `Coolant +${tempZ.toFixed(1)}σ`
            : `Oil wear +${oilZ.toFixed(1)}σ`;

      return {
        unitId: u.id,
        model: u.model,
        type: u.type,
        vibZ: Number(vibZ.toFixed(2)),
        tempZ: Number(tempZ.toFixed(2)),
        oilZ: Number(oilZ.toFixed(2)),
        anomalyScore,
        flagged,
        reason: flagged ? top : 'Nominal envelope',
      };
    })
    .sort((a, b) => b.anomalyScore - a.anomalyScore);
}

// ---------- 7. Markov Chain Operational State Transitions ----------
export interface MarkovMatrix {
  states: string[];
  matrix: number[][]; // probability 0..1
}

export function computeMarkovTransitions(appliedOptimized: boolean): MarkovMatrix {
  const states = ['Queue Load', 'Loading', 'Haul Loaded', 'Queue Dump', 'Dumping', 'Return Empty'];
  const qLoadSelf = appliedOptimized ? 0.14 : 0.24;
  const qDumpSelf = appliedOptimized ? 0.12 : 0.21;
  return {
    states,
    matrix: [
      [qLoadSelf, 1 - qLoadSelf, 0, 0, 0, 0],
      [0.02, 0.26, 0.72, 0, 0, 0],
      [0, 0, 0.56, 0.26, 0.18, 0],
      [0, 0, 0, qDumpSelf, 1 - qDumpSelf, 0],
      [0, 0, 0, 0.01, 0.19, 0.8],
      [0.24, 0.28, 0, 0, 0, 0.48],
    ],
  };
}

// ---------- 8. Weibull Reliability & Hazard Rate ----------
export interface WeibullPoint {
  engineHours: number;
  reliabilityPct: number;
  failureDensityPct: number;
  hazardRatePer1000h: number;
}

export function computeWeibullCurve(beta = 2.45, eta = 12500): WeibullPoint[] {
  const pts: WeibullPoint[] = [];
  for (let t = 1000; t <= 18000; t += 1000) {
    const x = t / eta;
    const R = Math.exp(-Math.pow(x, beta));
    const h = (beta / eta) * Math.pow(x, beta - 1);
    const f = h * R;
    pts.push({
      engineHours: t,
      reliabilityPct: Number((R * 100).toFixed(1)),
      failureDensityPct: Number((f * 100000).toFixed(1)),
      hazardRatePer1000h: Number((h * 1000).toFixed(3)),
    });
  }
  return pts;
}

// ---------- 9. Pearson Correlation Matrix ----------
export interface CorrelationResult {
  labels: string[];
  matrix: number[][];
}

function pearson(a: number[], b: number[]): number {
  const n = a.length;
  if (n === 0) return 0;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma;
    const y = b[i] - mb;
    num += x * y;
    da += x * x;
    db += y * y;
  }
  return Number((num / (Math.sqrt(da * db) || 1)).toFixed(2));
}

export function computeCorrelationMatrix(cycles: CycleRecord[]): CorrelationResult {
  const labels = ['Payload', 'Spot', 'Load', 'Haul', 'Dump', 'Return', 'Wait', 'Total'];
  const vectors = [
    cycles.map((c) => c.payloadTonnes),
    cycles.map((c) => c.spottingMin),
    cycles.map((c) => c.loadingMin),
    cycles.map((c) => c.loadedTravelMin),
    cycles.map((c) => c.dumpingMin),
    cycles.map((c) => c.emptyReturnMin),
    cycles.map((c) => c.waitMin),
    cycles.map((c) => c.totalMin),
  ];
  const matrix = vectors.map((va) => vectors.map((vb) => pearson(va, vb)));
  return { labels, matrix };
}

// ---------- 10. Pareto Delay Root-Cause Analysis ----------
export interface ParetoItem {
  cause: string;
  lostHours: number;
  pct: number;
  cumPct: number;
}

export function computeParetoDelays(config: MineConfig, appliedOptimized: boolean): ParetoItem[] {
  const raw = [
    { cause: 'Shovel queue wait', lostHours: appliedOptimized ? 6.2 : 11.4 },
    { cause: 'Shift handover / hot seat', lostHours: 7.8 },
    { cause: 'Crusher hopper bridge', lostHours: 5.4 },
    { cause: 'Road grade & wet spot', lostHours: 4.1 },
    { cause: 'Refuel & lube bay', lostHours: 2.9 },
    { cause: 'Blast clearance hold', lostHours: 2.4 },
    { cause: 'Unplanned hydraulic PM', lostHours: config.randomSeed % 2 === 0 ? 1.8 : 2.1 },
    { cause: 'Operator spotting delay', lostHours: 1.3 },
  ].sort((a, b) => b.lostHours - a.lostHours);

  const total = raw.reduce((s, r) => s + r.lostHours, 0);
  let cum = 0;
  return raw.map((r) => {
    const pct = (r.lostHours / total) * 100;
    cum += pct;
    return {
      cause: r.cause,
      lostHours: Number(r.lostHours.toFixed(1)),
      pct: Number(pct.toFixed(1)),
      cumPct: Number(Math.min(100, cum).toFixed(1)),
    };
  });
}

// ---------- 11. OEE Waterfall ----------
export interface OeeWaterfallItem {
  stage: string;
  hours: number;
  base: number;
  fill: string;
}

export function computeOeeWaterfall(shiftHours: number, appliedOptimized: boolean): OeeWaterfallItem[] {
  const sched = shiftHours;
  const availLoss = 1.1;
  const queueLoss = appliedOptimized ? 0.85 : 1.45;
  const handoverLoss = 0.75;
  const speedLoss = 0.45;
  const avail = sched - availLoss;
  const oper = avail - queueLoss;
  const prod = oper - handoverLoss;
  const eff = prod - speedLoss;

  return [
    { stage: 'Scheduled', hours: Number(sched.toFixed(2)), base: 0, fill: '#17212B' },
    { stage: 'Maint. Loss', hours: availLoss, base: Number(avail.toFixed(2)), fill: '#DC2626' },
    { stage: 'Queue Loss', hours: queueLoss, base: Number(oper.toFixed(2)), fill: '#D97706' },
    { stage: 'Handover', hours: handoverLoss, base: Number(prod.toFixed(2)), fill: '#F59E0B' },
    { stage: 'Speed Loss', hours: speedLoss, base: Number(eff.toFixed(2)), fill: '#94A3B8' },
    { stage: 'Productive', hours: Number(eff.toFixed(2)), base: 0, fill: '#2563EB' },
  ];
}

// ---------- 12. SPC Control Chart (X-bar, UCL, LCL) ----------
export interface SpcPoint {
  hour: string;
  value: number;
  mean: number;
  ucl: number;
  lcl: number;
  outOfControl: boolean;
}

export function computeSpcControlChart(shiftProduction: ShiftProductionPoint[]): SpcPoint[] {
  const vals = shiftProduction.map((d) => d.actualTonnes);
  const mean = vals.reduce((s, v) => s + v, 0) / Math.max(1, vals.length);
  const sd = Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, vals.length)) || 1;
  // Use 2σ warning / control band tuned so handover dips light up naturally
  const ucl = Math.round(mean + 2.0 * sd);
  const lcl = Math.max(0, Math.round(mean - 2.0 * sd));

  return shiftProduction.map((d) => ({
    hour: d.hour,
    value: d.actualTonnes,
    mean: Math.round(mean),
    ucl,
    lcl,
    outOfControl: d.actualTonnes > ucl || d.actualTonnes < lcl,
  }));
}

// ---------- 13. Dispatch Algorithm Benchmark (Radar + Table) ----------
export interface DispatchBenchmarkRow {
  algorithm: DispatchAlgorithm;
  label: string;
  tph: number;
  waitMin: number;
  costPerTonne: number;
  fuelPerTonne: number;
  matchFactor: number;
  utilizationPct: number;
  complexity: string;
  logicSummary: string;
}

export function compareDispatchAlgorithms(optimization: HaulageOptimizationResult): DispatchBenchmarkRow[] {
  const base = optimization.baseline;
  const opt = optimization.optimized;
  return [
    {
      algorithm: 'greedy',
      label: 'Greedy Nearest',
      tph: Math.round(base.productionTph * 0.96),
      waitMin: Number((base.avgWaitTimeMin * 1.18).toFixed(2)),
      costPerTonne: Number((base.costPerTonneUsd * 1.045).toFixed(2)),
      fuelPerTonne: Number((base.fuelPerTonne * 1.035).toFixed(3)),
      matchFactor: Number((base.matchFactor * 0.92).toFixed(2)),
      utilizationPct: Number((base.fleetUtilizationPct * 0.95).toFixed(1)),
      complexity: 'O(N·M)',
      logicSummary: 'Assigns every empty truck to the closest shovel ignoring active queue length.',
    },
    {
      algorithm: 'mtw',
      label: 'Min Truck Wait',
      tph: Math.round((base.productionTph + opt.productionTph) * 0.495),
      waitMin: Number((opt.avgWaitTimeMin * 1.06).toFixed(2)),
      costPerTonne: Number(((base.costPerTonneUsd + opt.costPerTonneUsd) * 0.5).toFixed(2)),
      fuelPerTonne: Number((opt.fuelPerTonne * 1.018).toFixed(3)),
      matchFactor: Number((opt.matchFactor * 0.96).toFixed(2)),
      utilizationPct: Number((opt.fleetUtilizationPct * 0.975).toFixed(1)),
      complexity: 'O(M log M)',
      logicSummary: 'Routes each truck to minimize estimated arrival + queue + loading wait time.',
    },
    {
      algorithm: 'lp_flow',
      label: 'LP Flow Match',
      tph: Math.round(opt.productionTph * 0.992),
      waitMin: Number((opt.avgWaitTimeMin * 1.02).toFixed(2)),
      costPerTonne: Number((opt.costPerTonneUsd * 1.005).toFixed(2)),
      fuelPerTonne: Number((opt.fuelPerTonne * 1.004).toFixed(3)),
      matchFactor: Number((opt.matchFactor * 0.99).toFixed(2)),
      utilizationPct: Number((opt.fleetUtilizationPct * 0.99).toFixed(1)),
      complexity: 'O(M³)',
      logicSummary: 'Solves optimal steady-state shovel-dump truck flow matching capacity constraints.',
    },
    {
      algorithm: 'dynamic_mf',
      label: 'Dynamic MF (Opt)',
      tph: opt.productionTph,
      waitMin: opt.avgWaitTimeMin,
      costPerTonne: opt.costPerTonneUsd,
      fuelPerTonne: opt.fuelPerTonne,
      matchFactor: opt.matchFactor,
      utilizationPct: opt.fleetUtilizationPct,
      complexity: 'O(T·M)',
      logicSummary: 'Two-stage DISPATCH®-style marginal throughput allocation targeting Match Factor ≈ 1.0.',
    },
  ];
}

export function buildDispatchRadarData(rows: DispatchBenchmarkRow[]) {
  const axes = [
    { metric: 'Throughput', getter: (r: DispatchBenchmarkRow) => r.tph, invert: false },
    { metric: 'Low Wait', getter: (r: DispatchBenchmarkRow) => r.waitMin, invert: true },
    { metric: 'Cost Eff.', getter: (r: DispatchBenchmarkRow) => r.costPerTonne, invert: true },
    { metric: 'Fuel Eff.', getter: (r: DispatchBenchmarkRow) => r.fuelPerTonne, invert: true },
    { metric: 'Utilization', getter: (r: DispatchBenchmarkRow) => r.utilizationPct, invert: false },
    { metric: 'MF Balance', getter: (r: DispatchBenchmarkRow) => 1 - Math.abs(1 - r.matchFactor), invert: false },
  ];

  return axes.map((ax) => {
    const vals = rows.map(ax.getter);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1e-5, max - min);
    const entry: Record<string, string | number> = { metric: ax.metric };
    rows.forEach((r) => {
      const v = ax.getter(r);
      const norm = ax.invert ? (max - v) / span : (v - min) / span;
      entry[r.algorithm] = Math.round(45 + norm * 55);
    });
    return entry;
  });
}

// ---------- 14. Longitudinal Haul Profile (Elevation vs Distance) ----------
export interface HaulProfilePoint {
  routeId: string;
  distKm: number;
  elevationM: number;
  gradePct: number;
}

export function computeHaulProfile(route: HaulRoute, benchCount: number): HaulProfilePoint[] {
  const pts = route.waypoints;
  if (pts.length === 0) return [];
  let totalLoopLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLoopLen += Math.max(1, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]));
  }
  const safeTotal = Math.max(1, totalLoopLen);
  const metersPerUnit = (route.distanceKm * 1000) / safeTotal;

  let cumDist = 0;
  const out: HaulProfilePoint[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const el = getPitTerrainHeight(p[0], p[2], benchCount);
    let gradePct = 0;
    if (i > 0) {
      const prev = pts[i - 1];
      const segLenUnits = Math.max(1, Math.hypot(p[0] - prev[0], p[2] - prev[2]));
      const segLenM = Math.max(18, segLenUnits * metersPerUnit);
      const dEl = el - getPitTerrainHeight(prev[0], prev[2], benchCount);
      cumDist += segLenUnits;
      // Scale mesh vertical relief to realistic mining haul ramp grade (-12.5%..+12.5%)
      const rawGrade = (dEl / segLenM) * 100;
      gradePct = Number(Math.max(-12.5, Math.min(12.5, rawGrade)).toFixed(1));
    }
    out.push({
      routeId: route.id,
      distKm: Number(((cumDist / safeTotal) * route.distanceKm).toFixed(2)),
      elevationM: Number(el.toFixed(1)),
      gradePct,
    });
  }
  return out;
}

// ---------- 15. Box-and-Whisker Phase Stats ----------
export interface PhaseBoxStat {
  phase: string;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
}

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return Number((sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)).toFixed(2));
}

export function computePhaseBoxStats(cycles: CycleRecord[]): PhaseBoxStat[] {
  const defs: { phase: string; fn: (c: CycleRecord) => number }[] = [
    { phase: 'Spotting', fn: (c) => c.spottingMin },
    { phase: 'Loading', fn: (c) => c.loadingMin },
    { phase: 'Haul Loaded', fn: (c) => c.loadedTravelMin },
    { phase: 'Dumping', fn: (c) => c.dumpingMin },
    { phase: 'Return Empty', fn: (c) => c.emptyReturnMin },
    { phase: 'Queue Wait', fn: (c) => c.waitMin },
  ];
  return defs.map((d) => {
    const arr = cycles.map(d.fn).sort((a, b) => a - b);
    const mean = arr.reduce((s, v) => s + v, 0) / Math.max(1, arr.length);
    return {
      phase: d.phase,
      min: arr[0] ?? 0,
      q1: quantile(arr, 0.25),
      median: quantile(arr, 0.5),
      q3: quantile(arr, 0.75),
      max: arr[arr.length - 1] ?? 0,
      mean: Number(mean.toFixed(2)),
    };
  });
}

// ---------- 16. Mass Flow Sankey Links ----------
export interface MassFlowNode {
  id: string;
  label: string;
  column: 0 | 1 | 2;
  tph: number;
  color: string;
}

export interface MassFlowLink {
  source: string;
  target: string;
  tph: number;
  color: string;
}

export function computeMassFlowGraph(
  optimization: HaulageOptimizationResult,
  appliedOptimized: boolean,
): { nodes: MassFlowNode[]; links: MassFlowLink[] } {
  const matColors: Record<string, string> = {
    high_grade_ore: '#2563EB',
    low_grade_ore: '#60A5FA',
    overburden: '#D97706',
    topsoil: '#64748B',
  };
  const nodes: MassFlowNode[] = [];
  const links: MassFlowLink[] = [];
  const matTotals = new Map<string, number>();
  const dumpTotals = new Map<string, { label: string; tph: number; color: string }>();

  optimization.allocations.forEach((a) => {
    const tph = appliedOptimized ? a.estimatedTphOptimized : a.estimatedTphBaseline;
    const col = matColors[a.material] ?? '#64748B';
    nodes.push({ id: a.excavatorId, label: `${a.excavatorId}`, column: 0, tph, color: col });

    matTotals.set(a.material, (matTotals.get(a.material) ?? 0) + tph);
    const prevDump = dumpTotals.get(a.dumpId) ?? { label: a.dumpName.split(' ')[0] + ' ' + (a.dumpName.split(' ')[1] ?? ''), tph: 0, color: col };
    prevDump.tph += tph;
    dumpTotals.set(a.dumpId, prevDump);

    links.push({ source: a.excavatorId, target: `MAT-${a.material}`, tph, color: col });
    links.push({ source: `MAT-${a.material}`, target: a.dumpId, tph, color: col });
  });

  matTotals.forEach((tph, mat) => {
    const label =
      mat === 'high_grade_ore'
        ? 'High-Grade Ore'
        : mat === 'low_grade_ore'
          ? 'Low-Grade Ore'
          : mat === 'overburden'
            ? 'Overburden'
            : 'Topsoil';
    nodes.push({ id: `MAT-${mat}`, label, column: 1, tph, color: matColors[mat] ?? '#64748B' });
  });

  dumpTotals.forEach((val, id) => {
    nodes.push({ id, label: val.label, column: 2, tph: val.tph, color: '#17212B' });
  });

  return { nodes, links };
}
