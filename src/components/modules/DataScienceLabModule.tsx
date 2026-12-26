import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { Code2 } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import {
  buildDispatchRadarData,
  compareDispatchAlgorithms,
  computeCorrelationMatrix,
  computeErlangCCurve,
  computeHaulProfile,
  computeMarkovTransitions,
  computeMassFlowGraph,
  computeOeeWaterfall,
  computeParetoDelays,
  computePhaseBoxStats,
  computeRimpullCurve,
  computeSpcControlChart,
  computeWeibullCurve,
  detectTelemetryAnomalies,
  runKMeans,
  runMonteCarloThroughput,
  runMultipleLinearRegression,
} from '../../simulation/algorithms';
import { computeMineToMillOptimization } from '../../simulation/operations';
import { Card, KpiCard, PageHeader, SegmentedControl, SliderField, StatusText } from '../ui/Primitives';

type LabCategory = 'all' | 'optimization' | 'ml' | 'stats' | 'physics' | 'reliability';

interface LabCardProps {
  id: string;
  index: number;
  title: string;
  subtitle: string;
  sourceFile: string;
  equation: string;
  children: React.ReactNode;
  className?: string;
}

function LabChartCard({ id, index, title, subtitle, sourceFile, equation, children, className = '' }: LabCardProps) {
  const [showLogic, setShowLogic] = useState(false);
  return (
    <Card className={`flex flex-col ${className}`}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <div className="text-[10.5px] font-mono text-[#86868B]">
            #{String(index).padStart(2, '0')} · {id}
          </div>
          <h3 className="text-[14px] font-semibold text-[#1D1D1F] leading-snug">{title}</h3>
          <p className="text-[11.5px] text-[#6E6E73] mt-0.5">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogic((v) => !v)}
          aria-expanded={showLogic}
          className={`shrink-0 inline-flex items-center gap-1 px-2 h-6 rounded-[6px] border text-[10.5px] font-mono cursor-pointer transition-colors ${
            showLogic
              ? 'bg-[#0071E3] border-[#0071E3] text-white'
              : 'bg-[#FAFAFC] border-[#E5E5EA] text-[#6E6E73] hover:text-[#1D1D1F]'
          }`}
        >
          <Code2 className="w-3 h-3" />
          <span>Logic</span>
        </button>
      </div>
      {showLogic && (
        <div className="mb-3 px-3 py-2 rounded-[7px] bg-[#161618] text-[#EDF2F7] font-mono text-[11px] space-y-1">
          <div className="text-[#93C5FD]">source: {sourceFile}</div>
          <div className="text-[#D2D2D7] break-words">{equation}</div>
        </div>
      )}
      <div className="flex-1 min-h-[210px]">{children}</div>
    </Card>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: '#FFFFFF',
  border: '1px solid #E5E5EA',
  borderRadius: '8px',
  fontSize: '12px',
  boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
};

function heatColor(val: number): string {
  // Diverging blue/slate/amber scale for correlation [-1..1]
  if (val >= 0.75) return '#0066CC';
  if (val >= 0.45) return '#3B82F6';
  if (val >= 0.15) return '#BFDBFE';
  if (val > -0.15) return '#F1F5F9';
  if (val > -0.45) return '#FDE68A';
  return '#D97706';
}

export function DataScienceLabModule() {
  const {
    fleet,
    routes,
    cycleRecords,
    shiftProduction,
    haulageParams,
    config,
    optimization,
    appliedOptimized,
  } = useMine();

  const [category, setCategory] = useState<LabCategory>('all');
  const [selectedRouteId, setSelectedRouteId] = useState<string>(routes[0]?.id ?? 'RT-01');
  const [powderFactor, setPowderFactor] = useState(0.58);
  const [rockFactorA, setRockFactorA] = useState(8.0);

  const rimpull = useMemo(
    () => computeRimpullCurve(haulageParams.truckCapacityTonnes, haulageParams.roadRollingResistancePct),
    [haulageParams.truckCapacityTonnes, haulageParams.roadRollingResistancePct],
  );
  const erlang = useMemo(() => computeErlangCCurve(haulageParams), [haulageParams]);
  const regression = useMemo(() => runMultipleLinearRegression(cycleRecords, routes), [cycleRecords, routes]);
  const kmeans = useMemo(() => runKMeans(cycleRecords, 3), [cycleRecords]);
  const mc = useMemo(
    () => runMonteCarloThroughput(optimization, haulageParams.targetTonnesPerHour, config.shiftHours, config.randomSeed, 400),
    [optimization, haulageParams.targetTonnesPerHour, config.shiftHours, config.randomSeed],
  );
  const anomalies = useMemo(() => detectTelemetryAnomalies(fleet), [fleet]);
  const markov = useMemo(() => computeMarkovTransitions(appliedOptimized), [appliedOptimized]);
  const weibull = useMemo(() => computeWeibullCurve(2.45, 12500), []);
  const corr = useMemo(() => computeCorrelationMatrix(cycleRecords), [cycleRecords]);
  const pareto = useMemo(() => computeParetoDelays(config, appliedOptimized), [config, appliedOptimized]);
  const oee = useMemo(() => computeOeeWaterfall(config.shiftHours, appliedOptimized), [config.shiftHours, appliedOptimized]);
  const spc = useMemo(() => computeSpcControlChart(shiftProduction), [shiftProduction]);
  const dispatchBench = useMemo(() => compareDispatchAlgorithms(optimization), [optimization]);
  const radarData = useMemo(() => buildDispatchRadarData(dispatchBench), [dispatchBench]);
  const boxStats = useMemo(() => computePhaseBoxStats(cycleRecords), [cycleRecords]);
  const massFlow = useMemo(() => computeMassFlowGraph(optimization, appliedOptimized), [optimization, appliedOptimized]);
  const activeRoute = routes.find((r) => r.id === selectedRouteId) ?? routes[0];
  const haulProfile = useMemo(
    () => computeHaulProfile(activeRoute, config.benchCount),
    [activeRoute, config.benchCount],
  );
  const m2m = useMemo(
    () => computeMineToMillOptimization({ powderFactorKgT: powderFactor, rockFactorA }),
    [powderFactor, rockFactorA],
  );

  const show = (cat: LabCategory) => category === 'all' || category === cat;
  const maxBox = Math.max(...boxStats.map((b) => b.max), 1);

  // Sankey layout math (3 columns: Shovels → Material → Destinations)
  const sankeyNodes = useMemo(() => {
    const H = 220;
    const cols: Record<number, typeof massFlow.nodes> = { 0: [], 1: [], 2: [] };
    massFlow.nodes.forEach((n) => cols[n.column].push(n));
    const xPos = [16, 220, 424];
    const positioned = new Map<string, { x: number; y: number; h: number; label: string; tph: number; color: string }>();
    [0, 1, 2].forEach((c) => {
      const list = cols[c];
      const total = list.reduce((s, n) => s + n.tph, 0) || 1;
      const availH = H - Math.max(0, list.length - 1) * 14 - 16;
      let cursor = 8;
      list.forEach((n) => {
        const h = Math.max(18, (n.tph / total) * availH);
        positioned.set(n.id, { x: xPos[c], y: cursor, h, label: n.label, tph: n.tph, color: n.color });
        cursor += h + 14;
      });
    });
    return positioned;
  }, [massFlow]);

  return (
    <div className="space-y-5">
      <PageHeader
        meta="24 Live Diagrams · Pure TypeScript Algorithms · Inspectable Logic"
        title="Data Science & Algorithms Lab"
        subtitle="Real-time mathematical models, clustering, regression, queueing theory, reliability curves, statistical process control, and mass-flow diagrams. Click Logic on any card to inspect its source formula."
      />

      {/* Executive Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="OLS model R²"
          value={regression.rSquared.toFixed(3)}
          context={`RMSE ${regression.rmse} min · MAE ${regression.mae}`}
        />
        <KpiCard
          label="Monte Carlo P50"
          value={mc.p50.toFixed(1)}
          unit="kt"
          delta={`${mc.probHitTargetPct.toFixed(0)}% hit`}
          deltaTone={mc.probHitTargetPct >= 60 ? 'positive' : 'warning'}
          context={`P10 ${mc.p10} · P90 ${mc.p90} kt`}
        />
        <KpiCard
          label="K-Means inertia"
          value={kmeans.inertia.toFixed(1)}
          context={`k=3 regimes · ${cycleRecords.length} cycles`}
        />
        <KpiCard
          label="Anomaly flags"
          value={`${anomalies.filter((a) => a.flagged).length}`}
          deltaTone={anomalies.some((a) => a.flagged) ? 'warning' : 'positive'}
          context={`Max score ${anomalies[0]?.anomalyScore ?? 0}/100`}
        />
        <div className="col-span-2 lg:col-span-1">
          <KpiCard
            label="Active charts"
            value="24"
            context="Click Logic to view math"
          />
        </div>
      </div>

      {/* Category Filter */}
      <div className="overflow-x-auto pb-1">
        <SegmentedControl<LabCategory>
          value={category}
          onChange={setCategory}
          options={[
            { value: 'all', label: 'All (24)' },
            { value: 'optimization', label: 'Optimization & Flow (4)' },
            { value: 'ml', label: 'ML & Clustering (6)' },
            { value: 'stats', label: 'Statistical & SPC (5)' },
            { value: 'physics', label: 'Physics & GIS (5)' },
            { value: 'reliability', label: 'Reliability & Risk (4)' },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. Dispatch Algorithm Radar */}
        {show('optimization') && (
          <LabChartCard
            index={1}
            id="ALG-RADAR"
            title="Dispatch Algorithm Multi-Axis Radar"
            subtitle="Normalized comparison across 4 classic mining dispatch policies."
            sourceFile="src/simulation/algorithms.ts :: compareDispatchAlgorithms"
            equation="score_i = 45 + 55 * (x_i - min) / (max - min)  [inverted for Wait, Cost, Fuel]"
          >
            <div className="h-[256px]">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData} cx="50%" cy="44%" outerRadius="66%">
                  <PolarGrid stroke="#E5E5EA" />
                  <PolarAngleAxis dataKey="metric" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend verticalAlign="bottom" height={28} wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                  <Radar name="Greedy Nearest" dataKey="greedy" stroke="#94A3B8" fill="#94A3B8" fillOpacity={0.12} />
                  <Radar name="Min Truck Wait" dataKey="mtw" stroke="#D97706" fill="#D97706" fillOpacity={0.14} />
                  <Radar name="Dynamic MF (Opt)" dataKey="dynamic_mf" stroke="#0071E3" fill="#0071E3" fillOpacity={0.22} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 2. Dispatch Benchmark Bar + Line */}
        {show('optimization') && (
          <LabChartCard
            index={2}
            id="ALG-BENCH"
            title="Algorithm Throughput vs Cost/Tonne"
            subtitle="Exact TPH gain against unit operating cost across heuristics."
            sourceFile="src/simulation/algorithms.ts :: compareDispatchAlgorithms"
            equation="O(N·M) Greedy → O(M log M) MTW → O(M³) LP Flow → O(T·M) Dynamic Match-Factor"
          >
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dispatchBench} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" domain={['auto', 'auto']} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar yAxisId="left" dataKey="tph" name="Throughput (t/h)" fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  <Line yAxisId="right" type="monotone" dataKey="costPerTonne" name="Cost ($/t)" stroke="#D97706" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 3. Mass Flow Sankey Diagram */}
        {show('optimization') && (
          <LabChartCard
            index={3}
            id="FLOW-SANKEY"
            title="Shovel → Material → Destination Flow"
            subtitle="Hourly tonnage mass balance across active haul circuits."
            sourceFile="src/simulation/algorithms.ts :: computeMassFlowGraph"
            equation="Σ TPH_excavators = Σ TPH_material_streams = Σ TPH_dump_destinations"
            className="lg:col-span-2"
          >
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 560 228" className="w-full min-w-[480px] h-[235px]">
                {massFlow.links.map((lk, idx) => {
                  const s = sankeyNodes.get(lk.source);
                  const t = sankeyNodes.get(lk.target);
                  if (!s || !t) return null;
                  const sx = s.x + 116;
                  const sy = s.y + s.h / 2;
                  const tx = t.x;
                  const ty = t.y + t.h / 2;
                  const cx = (sx + tx) / 2;
                  const strokeW = Math.max(3, Math.min(24, lk.tph / 160));
                  return (
                    <path
                      key={`${lk.source}-${lk.target}-${idx}`}
                      d={`M ${sx} ${sy} C ${cx} ${sy}, ${cx} ${ty}, ${tx} ${ty}`}
                      fill="none"
                      stroke={lk.color}
                      strokeOpacity={0.28}
                      strokeWidth={strokeW}
                    />
                  );
                })}
                {Array.from(sankeyNodes.entries()).map(([id, n]) => (
                  <g key={id} transform={`translate(${n.x}, ${n.y})`}>
                    <rect width={116} height={n.h} rx={5} fill={n.color} fillOpacity={0.92} />
                    <text x={8} y={Math.min(n.h / 2 + 3, 14)} fill="#FFFFFF" fontSize="10" fontWeight="600">
                      {n.label}
                    </text>
                    {n.h >= 28 && (
                      <text x={8} y={n.h - 6} fill="#E2E8F0" fontSize="9.5" fontFamily="Geist Mono, monospace">
                        {n.tph.toLocaleString()} t/h
                      </text>
                    )}
                  </g>
                ))}
              </svg>
            </div>
          </LabChartCard>
        )}

        {/* 4. K-Means Clustering Scatter */}
        {show('ml') && (
          <LabChartCard
            index={4}
            id="ML-KMEANS"
            title="K-Means Cycle Regime Clustering (k=3)"
            subtitle="Lloyd's algorithm separating Optimal, Queue, and Outlier cycles."
            sourceFile="src/simulation/algorithms.ts :: runKMeans"
            equation="argmin_c Σ ||(x_i - μ_c) / σ||²  (16 iterations, quantile init)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" />
                  <XAxis type="number" dataKey="cycleMin" name="Cycle (min)" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <YAxis type="number" dataKey="waitMin" name="Wait (min)" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <ZAxis range={[42, 42]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ strokeDasharray: '3 3' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {kmeans.centroids.map((c) => (
                    <Scatter
                      key={c.cluster}
                      name={`${c.regime} (${c.count})`}
                      data={kmeans.points.filter((p) => p.cluster === c.cluster)}
                      fill={c.color}
                    />
                  ))}
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 5. K-Means Cluster Size Breakdown */}
        {show('ml') && (
          <LabChartCard
            index={5}
            id="ML-CLUSTER-BAR"
            title="Cycle Regime Population & Mean Duration"
            subtitle="Cycle count assigned to each unsupervised K-Means cluster."
            sourceFile="src/simulation/algorithms.ts :: runKMeans"
            equation="μ_c = (1 / |S_c|) Σ x_i   for each cluster S_c"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={kmeans.centroids} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="regime" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar yAxisId="left" dataKey="count" name="Cycle Count" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {kmeans.centroids.map((c) => (
                      <Cell key={c.cluster} fill={c.color} />
                    ))}
                  </Bar>
                  <Line yAxisId="right" type="monotone" dataKey="cycleMin" name="Centroid Cycle (m)" stroke="#1D1D1F" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 6. Multiple Linear Regression Actual vs Predicted */}
        {show('ml') && (
          <LabChartCard
            index={6}
            id="ML-OLS-FIT"
            title="Multiple Linear Regression: Fit Quality"
            subtitle={`Actual vs OLS-predicted cycle time (R²=${regression.rSquared}, RMSE=${regression.rmse}m).`}
            sourceFile="src/simulation/algorithms.ts :: runMultipleLinearRegression"
            equation="β = (XᵀX + λI)⁻¹ Xᵀy  [features: Distance, Grade, Payload, Wait]"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" />
                  <XAxis type="number" dataKey="actual" name="Actual (min)" domain={['auto', 'auto']} tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <YAxis type="number" dataKey="predicted" name="Predicted (min)" domain={['auto', 'auto']} tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <ZAxis range={[36, 36]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Scatter name="Cycle samples" data={regression.points} fill="#0071E3" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 7. Regression Residuals */}
        {show('ml') && (
          <LabChartCard
            index={7}
            id="ML-RESID"
            title="Regression Residual Error Diagnostics"
            subtitle="Observation error (actual − predicted) verifying homoscedasticity."
            sourceFile="src/simulation/algorithms.ts :: runMultipleLinearRegression"
            equation="e_i = y_i − (β₀ + Σ β_j x_ij)   RMSE = √(Σ e_i² / n)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regression.points.slice(0, 32)} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="index" tick={{ fill: '#6E6E73', fontSize: 10 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine y={0} stroke="#1D1D1F" strokeWidth={1.2} />
                  <Bar dataKey="residual" name="Residual (min)" maxBarSize={14}>
                    {regression.points.slice(0, 32).map((p) => (
                      <Cell key={p.id} fill={Math.abs(p.residual) > 2.0 ? '#DC2626' : '#3B82F6'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 8. Regression Coefficients */}
        {show('ml') && (
          <LabChartCard
            index={8}
            id="ML-BETA"
            title="OLS Feature Coefficients (β Weights)"
            subtitle="Marginal impact of each variable on total haul cycle time."
            sourceFile="src/simulation/algorithms.ts :: runMultipleLinearRegression"
            equation={`Intercept β₀ = ${regression.intercept} min`}
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={regression.coefficients} layout="vertical" margin={{ top: 8, right: 16, left: 10, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" horizontal={false} />
                  <XAxis type="number" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="feature" width={120} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine x={0} stroke="#94A3B8" />
                  <Bar dataKey="beta" name="Slope β" fill="#1D1D1F" radius={[0, 3, 3, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 9. Anomaly Detection Scores */}
        {show('ml') && (
          <LabChartCard
            index={9}
            id="ML-ANOM-SCORE"
            title="Multivariate Telemetry Anomaly Scores"
            subtitle="Top 10 equipment units ranked by Euclidean Z-score distance."
            sourceFile="src/simulation/algorithms.ts :: detectTelemetryAnomalies"
            equation="score = min(99, 27 * √(1.3·Z_vib² + Z_temp² + 0.9·Z_oil²))"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={anomalies.slice(0, 10)} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="unitId" tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine y={52} stroke="#DC2626" strokeDasharray="3 3" />
                  <Bar dataKey="anomalyScore" name="Anomaly Score" radius={[3, 3, 0, 0]} maxBarSize={26}>
                    {anomalies.slice(0, 10).map((a) => (
                      <Cell key={a.unitId} fill={a.flagged ? '#DC2626' : '#64748B'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 10. Monte Carlo Throughput Distribution */}
        {show('stats') && (
          <LabChartCard
            index={10}
            id="STAT-MC"
            title="Monte Carlo Shift Throughput (400 Trials)"
            subtitle={`Histogram & CDF probability distribution (P10=${mc.p10}, P50=${mc.p50}, P90=${mc.p90} kt).`}
            sourceFile="src/simulation/algorithms.ts :: runMonteCarloThroughput"
            equation="T_i = TPH·H·N(0.96,0.055²)·N(1,0.048²)·W_rain  (Box-Muller PRNG)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={mc.bins} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: '#6E6E73', fontSize: 10 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar yAxisId="left" dataKey="count" name="Trial Frequency" fill="#0071E3" radius={[3, 3, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="cdfPct" name="CDF (%)" stroke="#1D1D1F" strokeWidth={2} dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 11. SPC Control Chart */}
        {show('stats') && (
          <LabChartCard
            index={11}
            id="STAT-SPC"
            title="SPC X-bar Control Chart (2σ Limits)"
            subtitle="Detects shift handover dips & anomalous hourly tonnage drift."
            sourceFile="src/simulation/algorithms.ts :: computeSpcControlChart"
            equation="UCL = μ + 2σ · LCL = max(0, μ − 2σ)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={spc} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: '#6E6E73', fontSize: 10 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Line type="monotone" dataKey="ucl" name="UCL" stroke="#DC2626" strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="mean" name="Mean" stroke="#64748B" strokeDasharray="2 2" dot={false} />
                  <Line type="monotone" dataKey="lcl" name="LCL" stroke="#DC2626" strokeDasharray="4 4" dot={false} />
                  <Line type="monotone" dataKey="value" name="Actual (t)" stroke="#0071E3" strokeWidth={2} dot={{ r: 2.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 12. Pareto 80/20 Delay Root-Cause */}
        {show('stats') && (
          <LabChartCard
            index={12}
            id="STAT-PARETO"
            title="Pareto Delay Root-Cause (80/20 Rule)"
            subtitle="Lost equipment-hours by operational bottleneck category."
            sourceFile="src/simulation/algorithms.ts :: computeParetoDelays"
            equation="cum%_k = Σ_{i=1..k} (h_i / Σ h_j) × 100"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={pareto} margin={{ top: 8, right: 8, left: -12, bottom: 20 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="cause" tick={{ fill: '#6E6E73', fontSize: 9.5 }} angle={-18} textAnchor="end" interval={0} height={46} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine yAxisId="right" y={80} stroke="#D97706" strokeDasharray="3 3" />
                  <Bar yAxisId="left" dataKey="lostHours" name="Lost Hours" fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={28} />
                  <Line yAxisId="right" type="monotone" dataKey="cumPct" name="Cum %" stroke="#1D1D1F" strokeWidth={2} dot={{ r: 2.5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 13. OEE Waterfall */}
        {show('optimization') && (
          <LabChartCard
            index={13}
            id="OPT-OEE"
            title="Shift OEE Time-Loss Waterfall"
            subtitle="Step-down from scheduled hours to true productive hauling time."
            sourceFile="src/simulation/algorithms.ts :: computeOeeWaterfall"
            equation="OEE = Availability × Utilization × Speed Efficiency"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={oee} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Bar dataKey="base" stackId="wf" fill="transparent" isAnimationActive={false} />
                  <Bar dataKey="hours" stackId="wf" name="Hours" radius={[3, 3, 0, 0]} maxBarSize={36}>
                    {oee.map((e) => (
                      <Cell key={e.stage} fill={e.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 14. Box-and-Whisker Phase Distribution (SVG) */}
        {show('stats') && (
          <LabChartCard
            index={14}
            id="STAT-BOXPLOT"
            title="Cycle Phase Box-and-Whisker Spread"
            subtitle="Min, Q1, median, Q3, and max duration (minutes) across all cycles."
            sourceFile="src/simulation/algorithms.ts :: computePhaseBoxStats"
            equation="IQR = Q₃ − Q₁   [whiskers span empirical min–max]"
          >
            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 500 220" className="w-full min-w-[420px] h-[225px]">
                {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                  const y = 185 - frac * 160;
                  return (
                    <g key={frac}>
                      <line x1={40} x2={486} y1={y} y2={y} stroke="#F2F2F7" />
                      <text x={32} y={y + 3} textAnchor="end" fill="#86868B" fontSize="9.5" fontFamily="Geist Mono, monospace">
                        {(frac * maxBox).toFixed(1)}
                      </text>
                    </g>
                  );
                })}
                {boxStats.map((b, i) => {
                  const cx = 78 + i * 74;
                  const yOf = (v: number) => 185 - (v / maxBox) * 160;
                  return (
                    <g key={b.phase}>
                      <line x1={cx} x2={cx} y1={yOf(b.min)} y2={yOf(b.max)} stroke="#6E6E73" strokeWidth={1.5} />
                      <line x1={cx - 8} x2={cx + 8} y1={yOf(b.min)} y2={yOf(b.min)} stroke="#6E6E73" strokeWidth={1.5} />
                      <line x1={cx - 8} x2={cx + 8} y1={yOf(b.max)} y2={yOf(b.max)} stroke="#6E6E73" strokeWidth={1.5} />
                      <rect
                        x={cx - 16}
                        y={yOf(b.q3)}
                        width={32}
                        height={Math.max(4, yOf(b.q1) - yOf(b.q3))}
                        rx={3}
                        fill="#0071E3"
                        fillOpacity={0.22}
                        stroke="#0071E3"
                        strokeWidth={1.5}
                      />
                      <line x1={cx - 16} x2={cx + 16} y1={yOf(b.median)} y2={yOf(b.median)} stroke="#1D1D1F" strokeWidth={2} />
                      <text x={cx} y={205} textAnchor="middle" fill="#6E6E73" fontSize="10">
                        {b.phase}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </LabChartCard>
        )}

        {/* 15. Pearson Correlation Matrix Heatmap */}
        {show('stats') && (
          <LabChartCard
            index={15}
            id="STAT-CORR"
            title="Pearson Correlation Matrix (8×8)"
            subtitle="Linear dependency across payload, cycle phases, queue wait, and total time."
            sourceFile="src/simulation/algorithms.ts :: computeCorrelationMatrix"
            equation="r(X,Y) = Σ(x−x̄)(y−ȳ) / √(Σ(x−x̄)² Σ(y−ȳ)²)"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[10px] font-mono">
                <thead>
                  <tr>
                    <th className="p-1" />
                    {corr.labels.map((l) => (
                      <th key={l} className="p-1 text-[#6E6E73] font-medium">{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {corr.matrix.map((row, r) => (
                    <tr key={corr.labels[r]}>
                      <td className="pr-1.5 py-0.5 text-[#6E6E73] font-medium">{corr.labels[r]}</td>
                      {row.map((val, c) => (
                        <td
                          key={c}
                          className="text-center p-1 border border-white/60 rounded-[2px]"
                          style={{
                            backgroundColor: heatColor(val),
                            color: val >= 0.45 || val <= -0.45 ? '#FFFFFF' : '#1D1D1F',
                          }}
                        >
                          {val.toFixed(1)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LabChartCard>
        )}

        {/* 16. Rimpull Speed-Grade Curve */}
        {show('physics') && (
          <LabChartCard
            index={16}
            id="PHY-RIMPULL"
            title="Rimpull-Speed-Grade Performance Curve"
            subtitle="Maximum sustainable speed vs total effective resistance (Grade% + RR%)."
            sourceFile="src/simulation/algorithms.ts :: computeRimpullCurve"
            equation="v = (3.6 × P_net × η) / (GVW × g × (Grade + RR) / 100)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rimpull} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="effectiveGradePct" tick={{ fill: '#6E6E73', fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} unit=" km/h" width={54} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line type="monotone" dataKey="maxSpeedLoadedKmh" name="Loaded Max Speed" stroke="#0071E3" strokeWidth={2.2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="maxSpeedEmptyKmh" name="Empty Max Speed" stroke="#15803D" strokeWidth={2} strokeDasharray="4 3" dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 17. Rimpull Force vs Fuel Burn */}
        {show('physics') && (
          <LabChartCard
            index={17}
            id="PHY-TRACTION"
            title="Required Tractive Effort vs Fuel Burn"
            subtitle="Wheel rimpull force (kN) driving instantaneous diesel consumption (L/h)."
            sourceFile="src/simulation/algorithms.ts :: computeRimpullCurve"
            equation="F_r = GVW × 9.81 × (G + RR)/100  ·  Burn = 68 + 7.8·(G+RR)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={rimpull} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="effectiveGradePct" tick={{ fill: '#6E6E73', fontSize: 11 }} tickFormatter={(v) => `${v}%`} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar yAxisId="left" dataKey="rimpullKn" name="Rimpull (kN)" fill="#1D1D1F" radius={[3, 3, 0, 0]} maxBarSize={26} />
                  <Line yAxisId="right" type="monotone" dataKey="fuelBurnLph" name="Fuel (L/h)" stroke="#D97706" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 18. Longitudinal Haul Route Profile */}
        {show('physics') && (
          <LabChartCard
            index={18}
            id="GIS-PROFILE"
            title="Longitudinal Haul Route Elevation Profile"
            subtitle="GIS bench elevation (EL m) & local grade (%) sampled along spline."
            sourceFile="src/simulation/algorithms.ts :: computeHaulProfile"
            equation="z(x,y) = getPitTerrainHeight(x, y, benchCount)"
            className="lg:col-span-2"
          >
            <div className="mb-2 flex items-center gap-2">
              {routes.map((rt) => (
                <button
                  key={rt.id}
                  type="button"
                  onClick={() => setSelectedRouteId(rt.id)}
                  className={`px-2.5 h-7 rounded-[6px] font-mono text-[11px] border cursor-pointer ${
                    selectedRouteId === rt.id
                      ? 'bg-[#0071E3] border-[#0071E3] text-white'
                      : 'bg-[#FAFAFC] border-[#E5E5EA] text-[#6E6E73]'
                  }`}
                >
                  {rt.id}
                </button>
              ))}
              <span className="text-[11.5px] text-[#6E6E73] ml-1 truncate">{activeRoute.name}</span>
            </div>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={haulProfile} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="distKm" tick={{ fill: '#6E6E73', fontSize: 11 }} tickFormatter={(v) => `${v} km`} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} unit="m" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6E6E73', fontSize: 11 }} unit="%" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area yAxisId="left" type="monotone" dataKey="elevationM" name="Elevation (m)" stroke="#0071E3" fill="#0071E3" fillOpacity={0.14} strokeWidth={2} />
                  <Bar yAxisId="right" dataKey="gradePct" name="Local Grade (%)" fill="#D97706" fillOpacity={0.65} maxBarSize={14} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 19. Erlang-C Queue Wait & Probability */}
        {show('physics') && (
          <LabChartCard
            index={19}
            id="Q-ERLANG-C"
            title="Erlang-C Queueing Theory (Wait & P(W>0))"
            subtitle="Analytical truck queue growth as trucks/shovel approaches saturation."
            sourceFile="src/simulation/algorithms.ts :: computeErlangCCurve"
            equation="C(c,a) = [a^c / (c!(1−ρ))] / [Σ a^k/k! + a^c/(c!(1−ρ))]"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={erlang} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="trucksPerShovel" tick={{ fill: '#6E6E73', fontSize: 11 }} label={{ value: 'Trucks / shovel', position: 'insideBottom', offset: -2, fontSize: 10 }} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} unit="m" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6E6E73', fontSize: 11 }} unit="%" />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar yAxisId="left" dataKey="expectedWaitMin" name="Expected Wait (min)" fill="#D97706" radius={[3, 3, 0, 0]} maxBarSize={24} />
                  <Line yAxisId="right" type="monotone" dataKey="probWaitPct" name="Prob. Waiting (%)" stroke="#0071E3" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 20. Erlang-C TPH vs Match Factor */}
        {show('physics') && (
          <LabChartCard
            index={20}
            id="Q-MF-CURVE"
            title="Shovel TPH Ceiling vs Match Factor"
            subtitle="Diminishing marginal returns beyond Match Factor ≈ 1.0."
            sourceFile="src/simulation/algorithms.ts :: computeErlangCCurve"
            equation="MF = (N_trucks × T_load) / T_cycle"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={erlang} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="matchFactor" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <YAxis yAxisId="right" orientation="right" domain={[0, 100]} tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <ReferenceLine x={1.0} yAxisId="left" stroke="#15803D" strokeDasharray="3 3" />
                  <Area yAxisId="left" type="monotone" dataKey="expectedTph" name="Shovel TPH" stroke="#0071E3" fill="#0071E3" fillOpacity={0.14} strokeWidth={2} />
                  <Line yAxisId="right" type="monotone" dataKey="utilizationPct" name="Server Util (%)" stroke="#1D1D1F" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 21. Weibull Reliability & Hazard Rate */}
        {show('reliability') && (
          <LabChartCard
            index={21}
            id="REL-WEIBULL"
            title="Weibull Reliability R(t) & Hazard Rate"
            subtitle="Heavy fleet wear-out curve (β=2.45, characteristic life η=12,500h)."
            sourceFile="src/simulation/algorithms.ts :: computeWeibullCurve"
            equation="R(t) = exp(−(t/η)^β)   ·   h(t) = (β/η)(t/η)^(β−1)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={weibull} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="engineHours" tick={{ fill: '#6E6E73', fontSize: 10 }} tickFormatter={(v) => `${v / 1000}k`} />
                  <YAxis yAxisId="left" domain={[0, 100]} tick={{ fill: '#6E6E73', fontSize: 11 }} unit="%" />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line yAxisId="left" type="monotone" dataKey="reliabilityPct" name="Survival R(t) %" stroke="#15803D" strokeWidth={2.2} dot={false} />
                  <Line yAxisId="right" type="monotone" dataKey="hazardRatePer1000h" name="Hazard (/1000h)" stroke="#DC2626" strokeWidth={2} strokeDasharray="4 3" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 22. Weibull Failure Density */}
        {show('reliability') && (
          <LabChartCard
            index={22}
            id="REL-PDF"
            title="Component Failure Density f(t)"
            subtitle="Probability density peaking near preventive overhaul window."
            sourceFile="src/simulation/algorithms.ts :: computeWeibullCurve"
            equation="f(t) = h(t) · R(t)"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={weibull} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="engineHours" tick={{ fill: '#6E6E73', fontSize: 10 }} tickFormatter={(v) => `${v / 1000}k`} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area type="monotone" dataKey="failureDensityPct" name="Failure Density f(t)" stroke="#D97706" fill="#D97706" fillOpacity={0.18} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}

        {/* 23. Markov Chain Transition Matrix Heatmap */}
        {show('reliability') && (
          <LabChartCard
            index={23}
            id="REL-MARKOV"
            title="Markov Chain State Transition Matrix"
            subtitle="Step-to-step operational state transition probabilities (rows sum to 1)."
            sourceFile="src/simulation/algorithms.ts :: computeMarkovTransitions"
            equation="P(X_{t+1} = j | X_t = i) = P_ij   with Σ_j P_ij = 1"
          >
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-[10px] font-mono">
                <thead>
                  <tr>
                    <th className="p-1 text-left text-[#86868B]">From \ To</th>
                    {markov.states.map((s) => (
                      <th key={s} className="p-1 text-[#6E6E73] font-medium">{s.split(' ')[0]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {markov.matrix.map((row, r) => (
                    <tr key={markov.states[r]}>
                      <td className="pr-1.5 py-1.5 text-[#1D1D1F] font-medium whitespace-nowrap">{markov.states[r]}</td>
                      {row.map((prob, c) => (
                        <td
                          key={c}
                          className="text-center p-1 border border-white/60"
                          style={{
                            backgroundColor: prob === 0 ? '#FAFAFC' : prob >= 0.5 ? '#0066CC' : prob >= 0.2 ? '#93C5FD' : '#DBEAFE',
                            color: prob >= 0.5 ? '#FFFFFF' : '#1D1D1F',
                          }}
                        >
                          {prob.toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </LabChartCard>
        )}

        {/* 24. Anomaly Vector Scatter (Vib Z vs Temp Z) */}
        {show('reliability') && (
          <LabChartCard
            index={24}
            id="REL-ZSCATTER"
            title="Vibration vs Coolant Z-Score Vector Map"
            subtitle="Red units exceed multivariate anomaly detection threshold."
            sourceFile="src/simulation/algorithms.ts :: detectTelemetryAnomalies"
            equation="Flag if score ≥ 52  OR  Z_vib ≥ 1.8σ  OR  Z_temp ≥ 1.8σ"
          >
            <div className="h-[235px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" />
                  <XAxis type="number" dataKey="vibZ" name="Vibration Z (σ)" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <YAxis type="number" dataKey="tempZ" name="Coolant Z (σ)" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                  <ZAxis range={[48, 48]} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <ReferenceLine x={1.8} stroke="#DC2626" strokeDasharray="3 3" />
                  <ReferenceLine y={1.8} stroke="#DC2626" strokeDasharray="3 3" />
                  <Scatter name="Nominal" data={anomalies.filter((a) => !a.flagged)} fill="#0071E3" />
                  <Scatter name="Flagged" data={anomalies.filter((a) => a.flagged)} fill="#DC2626" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </LabChartCard>
        )}
      </div>

      {/* Mine-to-Mill Kuz-Ram P80 Blast Fragmentation Optimizer */}
      <LabChartCard
        index={25}
        id="OPT-KUZRAM"
        title="Mine-to-Mill (Kuz-Ram P80) Blast Fragmentation Optimizer"
        subtitle="Balances marginal D&B explosive cost against shovel bucket fill, mill energy (kWh/t), and downstream net value per tonne."
        sourceFile="src/simulation/operations.ts :: computeMineToMillOptimization"
        equation="X50 = A * (1/PF)^0.8 * Q^0.167 * (115/RWS)^0.633  |  P80 = X50 * (ln5/ln2)^(1/n)  |  E_mill ~ P80^0.38"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4 space-y-4">
            <div className="space-y-1">
              <SliderField
                id="m2m-powder-factor"
                label="Powder Factor"
                value={powderFactor}
                min={0.25}
                max={1.05}
                step={0.01}
                unit=" kg/t"
                baselineValue={0.45}
                onChange={setPowderFactor}
              />
              <p className="text-[11px] text-[#86868B]">Baseline ANFO energy reference is 0.45 kg/t.</p>
            </div>
            <div className="space-y-1">
              <SliderField
                id="m2m-rock-factor"
                label="Rock Factor A (Blastability)"
                value={rockFactorA}
                min={4}
                max={12}
                step={0.5}
                unit=""
                baselineValue={8.0}
                onChange={setRockFactorA}
              />
              <p className="text-[11px] text-[#86868B]">Lower values reflect softer fractured rock; higher values reflect hard massive ore.</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] p-2.5">
                <div className="text-[10.5px] text-[#6E6E73]">P80 Size</div>
                <div className="text-[16px] font-semibold font-mono tabular-nums text-[#1D1D1F] mt-0.5">
                  {m2m.p80Mm} mm
                </div>
                <div className="text-[10px] font-mono text-[#86868B]">X50: {m2m.x50Mm} mm</div>
              </div>
              <div className="rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] p-2.5">
                <div className="text-[10.5px] text-[#6E6E73]">Bucket Fill</div>
                <div className="text-[16px] font-semibold font-mono tabular-nums text-[#1D1D1F] mt-0.5">
                  {m2m.bucketFillPct.toFixed(1)}%
                </div>
                <div className="text-[10px] font-mono text-[#86868B]">Dig: {m2m.digSpeedMult.toFixed(2)}x</div>
              </div>
              <div className="rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] p-2.5">
                <div className="text-[10.5px] text-[#6E6E73]">Mill Energy</div>
                <div className="text-[16px] font-semibold font-mono tabular-nums text-[#1D1D1F] mt-0.5">
                  {m2m.millKwhT.toFixed(2)}
                </div>
                <div className="text-[10px] font-mono text-[#86868B]">kWh/t · {m2m.crusherTph.toLocaleString()} t/h</div>
              </div>
              <div className={`rounded-[8px] border p-2.5 ${m2m.netValueGainUsdT >= 0 ? 'border-[#BBF7D0] bg-[#F0FDF4]' : 'border-[#FECACA] bg-[#FEF2F2]'}`}>
                <div className="text-[10.5px] text-[#6E6E73]">Net Value</div>
                <div className={`text-[16px] font-semibold font-mono tabular-nums mt-0.5 ${m2m.netValueGainUsdT >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                  {m2m.netValueGainUsdT >= 0 ? '+' : '-'}${Math.abs(m2m.netValueGainUsdT).toFixed(3)}/t
                </div>
                <div className="text-[10px] font-mono text-[#6E6E73]">
                  {m2m.roiRatio > 0 ? `ROI: ${m2m.roiRatio.toFixed(1)}x` : `ΔBlast: $${m2m.extraBlastCostUsdT.toFixed(2)}/t`}
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-8 h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={m2m.curve} margin={{ top: 10, right: 12, left: 6, bottom: 4 }}>
                <CartesianGrid stroke="#F2F2F7" strokeDasharray="3 3" />
                <XAxis
                  dataKey="powderFactorKgT"
                  tick={{ fill: '#6E6E73', fontSize: 11 }}
                  tickFormatter={(v) => `${v}`}
                  label={{ value: 'Powder Factor (kg/t)', position: 'insideBottom', offset: -2, fill: '#6E6E73', fontSize: 11 }}
                />
                <YAxis
                  yAxisId="left"
                  width={54}
                  tick={{ fill: '#6E6E73', fontSize: 11 }}
                  label={{ value: 'P80 (mm)', angle: -90, position: 'insideLeft', offset: 10, fill: '#6E6E73', fontSize: 11 }}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  width={46}
                  tick={{ fill: '#15803D', fontSize: 11 }}
                  tickFormatter={(v) => `$${v}`}
                />
                <YAxis
                  yAxisId="kwh"
                  orientation="right"
                  hide
                  width={0}
                  domain={['dataMin - 2', 'dataMax + 2']}
                />
                <Tooltip
                  contentStyle={TOOLTIP_STYLE}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value ?? 0);
                    const lbl = String(name ?? '');
                    if (lbl === 'Net Value ($/t)') return [`${num >= 0 ? '+' : '-'}$${Math.abs(num).toFixed(3)}/t`, lbl];
                    if (lbl === 'P80 (mm)') return [`${num.toFixed(0)} mm`, lbl];
                    if (lbl === 'Mill kWh/t') return [`${num.toFixed(2)} kWh/t`, lbl];
                    return [String(num), lbl];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11.5px', paddingTop: '6px' }} />
                <ReferenceLine
                  yAxisId="left"
                  x={Number((Math.round((powderFactor - 0.25) / 0.08) * 0.08 + 0.25).toFixed(2))}
                  stroke="#D97706"
                  strokeDasharray="4 4"
                />
                <Bar yAxisId="left" dataKey="p80Mm" name="P80 (mm)" fill="#93C5FD" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Line yAxisId="kwh" type="monotone" dataKey="millKwhT" name="Mill kWh/t" stroke="#0071E3" strokeWidth={2} strokeDasharray="5 3" dot={{ r: 2.5 }} />
                <Line yAxisId="right" type="monotone" dataKey="netValueUsdT" name="Net Value ($/t)" stroke="#16A34A" strokeWidth={2.2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </LabChartCard>

      {/* Benchmark Algorithm Summary Table */}
      <Card padding="p-0" className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E5E5EA]">
          <h3 className="text-[14.5px] font-semibold text-[#1D1D1F]">Algorithm Logic &amp; Complexity Reference</h3>
          <p className="text-[12px] text-[#6E6E73]">Live comparative summary of all four supported haulage dispatch strategies.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[660px] text-[12.5px]">
            <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] text-[#6E6E73]">
              <tr>
                <th className="px-4 h-9">Algorithm</th>
                <th className="px-4 h-9">Complexity</th>
                <th className="px-4 h-9 text-right">Est. TPH</th>
                <th className="px-4 h-9 text-right">Queue Wait</th>
                <th className="px-4 h-9 text-right">Cost ($/t)</th>
                <th className="px-4 h-9">Logic Summary</th>
                <th className="px-4 h-9 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2F2F7]">
              {dispatchBench.map((b) => (
                <tr key={b.algorithm} className="hover:bg-[#F5F5F7]">
                  <td className="px-4 py-2.5 font-semibold text-[#1D1D1F]">{b.label}</td>
                  <td className="px-4 py-2.5 font-mono text-[11.5px] text-[#6E6E73]">{b.complexity}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.tph.toLocaleString()}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.waitMin.toFixed(2)} m</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums">${b.costPerTonne.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-[#6E6E73] max-w-[280px]">{b.logicSummary}</td>
                  <td className="px-4 py-2.5 text-right">
                    <StatusText
                      label={b.algorithm === 'dynamic_mf' ? 'Recommended' : 'Benchmark'}
                      tone={b.algorithm === 'dynamic_mf' ? 'ok' : 'neutral'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
