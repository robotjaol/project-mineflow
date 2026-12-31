import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, RotateCcw, Route, SlidersHorizontal } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import {
  formatCostPerMass,
  formatFuelPerMass,
  formatMassRate,
  METRIC_UNITS,
} from '../../domain/units';
import {
  computeDispatchMoves,
  computeFleetSensitivityCurve,
  findRecommendedTruckCount,
  type OptimizationObjective,
} from '../../simulation/dispatch';
import { computeRoadSegmentRoi } from '../../simulation/fieldOps';
import { DEFAULT_HAULAGE_PARAMS, MATERIAL_LABELS } from '../../simulation/engine';
import type { DispatchAlgorithm } from '../../types/mine';
import { Button, Card, DisclosureSection, KpiCard, PageHeader, SectionHeader, SegmentedControl, SliderField, StatusText } from '../ui/Primitives';

export function HaulageOptimizationModule() {
  const {
    haulageParams,
    updateHaulageParams,
    resetHaulageParams,
    optimization,
    appliedOptimized,
    applyOptimizationToTwin,
    revertToBaseline,
    setActiveModule,
    config,
    routes,
    zones,
    dispatchAlgorithm,
    setDispatchAlgorithm,
  } = useMine();
  const { activeProject } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;

  const [objective, setObjective] = useState<OptimizationObjective>('throughput');

  const sensitivityCurve = useMemo(
    () => computeFleetSensitivityCurve(haulageParams, config, routes, zones, 10, 26),
    [haulageParams, config, routes, zones],
  );
  const recommendedTrucks = useMemo(
    () => findRecommendedTruckCount(sensitivityCurve, objective),
    [sensitivityCurve, objective],
  );
  const dispatchMoves = useMemo(
    () => computeDispatchMoves(optimization.allocations),
    [optimization.allocations],
  );
  const roadRoiRows = useMemo(
    () => computeRoadSegmentRoi(routes, haulageParams.fuelCostPerLiter, haulageParams.roadRollingResistancePct),
    [routes, haulageParams.fuelCostPerLiter, haulageParams.roadRollingResistancePct],
  );

  const chartData = optimization.allocations.map((a) => ({
    shovel: a.excavatorId,
    baselineTph: a.estimatedTphBaseline,
    optimizedTph: a.estimatedTphOptimized,
  }));

  const truckChartData = optimization.allocations.map((a) => ({
    shovel: a.excavatorId,
    baseline: a.baselineTrucks,
    optimized: a.optimizedTrucks,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Match-Factor Heuristic Allocator · Deterministic Model"
        title="Haulage Optimization"
        subtitle="Configure fleet capacity, haul geometry, and speed constraints to compare static round-robin assignment against marginal-throughput truck allocation."
        actions={
          <>
            <Button variant="secondary" onClick={resetHaulageParams}>
              <RotateCcw className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Reset inputs</span>
            </Button>
            {appliedOptimized ? (
              <Button variant="secondary" onClick={revertToBaseline}>
                <span>Revert to baseline</span>
              </Button>
            ) : (
              <Button variant="primary" onClick={applyOptimizationToTwin}>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Apply to 3D Twin</span>
              </Button>
            )}
          </>
        }
      />

      {/* Comparison KPI Delta Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Optimized output"
          value={formatMassRate(optimization.optimized.productionTph, units).split(' ')[0]}
          unit={units.massUnit === 't' ? 't/h' : 'st/h'}
          delta={`${optimization.deltaProductionPct >= 0 ? '+' : ''}${optimization.deltaProductionPct.toFixed(1)}%`}
          deltaTone={optimization.deltaProductionPct >= 0 ? 'positive' : 'negative'}
          context={`Baseline ${formatMassRate(optimization.baseline.productionTph, units)}`}
        />
        <KpiCard
          label="Cycle time"
          value={optimization.optimized.avgCycleTimeMin.toFixed(2)}
          unit="min"
          delta={`${optimization.deltaCycleTimePct.toFixed(1)}%`}
          deltaTone={optimization.deltaCycleTimePct <= 0 ? 'positive' : 'negative'}
          context={`Baseline ${optimization.baseline.avgCycleTimeMin.toFixed(2)} min`}
        />
        <KpiCard
          label="Truck wait time"
          value={optimization.optimized.avgWaitTimeMin.toFixed(2)}
          unit="min"
          delta={`${optimization.deltaWaitTimePct.toFixed(1)}%`}
          deltaTone={optimization.deltaWaitTimePct <= 0 ? 'positive' : 'negative'}
          context={`Baseline ${optimization.baseline.avgWaitTimeMin.toFixed(2)} min`}
        />
        <KpiCard
          label="Fuel intensity"
          value={formatFuelPerMass(optimization.optimized.fuelPerTonne, units, 3).split(' ')[0]}
          unit={`${units.fuelUnit}/${units.massUnit}`}
          delta={`${optimization.deltaFuelPerTonnePct.toFixed(1)}%`}
          deltaTone={optimization.deltaFuelPerTonnePct <= 0 ? 'positive' : 'negative'}
          context={`Match factor ${optimization.optimized.matchFactor.toFixed(2)}`}
        />
        <KpiCard
          label={`Est. cost / ${units.massUnit}`}
          value={formatCostPerMass(optimization.optimized.costPerTonneUsd, units)}
          delta={`${optimization.deltaCostPerTonnePct.toFixed(1)}%`}
          deltaTone={optimization.deltaCostPerTonnePct <= 0 ? 'positive' : 'negative'}
          context={`Baseline ${formatCostPerMass(optimization.baseline.costPerTonneUsd, units)}`}
        />
      </div>

      {/* Main Split: Parameter Sliders + Comparison Visuals */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <Card className="xl:col-span-4 space-y-4">
          <SectionHeader
            title="Optimization parameters"
            description="Changes recompute baseline and optimal allocation immediately."
          />
          <div className="space-y-2 pb-2 border-b border-[#F2F2F7]">
            <div className="text-[11.5px] font-medium text-[#6E6E73]">Dispatch algorithm</div>
            <select
              aria-label="Dispatch algorithm"
              value={dispatchAlgorithm}
              onChange={(e) => setDispatchAlgorithm(e.target.value as DispatchAlgorithm)}
              className="w-full h-8 px-2.5 rounded-[7px] bg-[#FAFAFC] border border-[#E5E5EA] text-[12px] text-[#1D1D1F] cursor-pointer focus:outline-none focus:border-[#0071E3]"
            >
              <option value="dynamic_mf">Dynamic Match-Factor (DISPATCH® Heuristic)</option>
              <option value="lp_flow">LP Flow Matching (Capacity-Constrained)</option>
              <option value="mtw">Minimum Truck Wait (Queue-Aware)</option>
              <option value="greedy">Greedy Nearest Shovel (Baseline)</option>
            </select>
            <div className="pt-1 flex items-center justify-between gap-2">
              <SegmentedControl<OptimizationObjective>
                value={objective}
                onChange={setObjective}
                options={[
                  { value: 'throughput', label: 'Max TPH' },
                  { value: 'cost', label: 'Min Cost/t' },
                ]}
              />
              {recommendedTrucks !== haulageParams.truckCount && (
                <button
                  type="button"
                  onClick={() => updateHaulageParams({ truckCount: recommendedTrucks })}
                  className="text-[11px] font-mono text-[#0071E3] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Use {recommendedTrucks}
                </button>
              )}
            </div>
          </div>
          <SliderField
            id="opt-trucks"
            label="Active haul trucks"
            value={haulageParams.truckCount}
            min={8}
            max={28}
            step={1}
            unit=""
            baselineValue={DEFAULT_HAULAGE_PARAMS.truckCount}
            onChange={(v) => updateHaulageParams({ truckCount: v })}
          />
          <SliderField
            id="opt-dist"
            label="Mean haul distance"
            value={haulageParams.haulDistanceKm}
            min={1.6}
            max={6.0}
            step={0.1}
            unit=" km"
            baselineValue={DEFAULT_HAULAGE_PARAMS.haulDistanceKm}
            onChange={(v) => updateHaulageParams({ haulDistanceKm: v })}
          />
          <SliderField
            id="opt-target"
            label="Production target"
            value={haulageParams.targetTonnesPerHour}
            min={4000}
            max={12000}
            step={200}
            unit=" t/h"
            baselineValue={DEFAULT_HAULAGE_PARAMS.targetTonnesPerHour}
            onChange={(v) => updateHaulageParams({ targetTonnesPerHour: v })}
          />
          <DisclosureSection
            icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
            title="Advanced haul parameters"
            description={`${haulageParams.truckCapacityTonnes}t · ${haulageParams.travelSpeedLoadedKmh} km/h · RR ${haulageParams.roadRollingResistancePct.toFixed(1)}%`}
            defaultOpen={false}
          >
            <div className="space-y-4">
              <SliderField
                id="opt-cap"
                label="Truck capacity"
                value={haulageParams.truckCapacityTonnes}
                min={100}
                max={240}
                step={10}
                unit=" t"
                baselineValue={DEFAULT_HAULAGE_PARAMS.truckCapacityTonnes}
                onChange={(v) => updateHaulageParams({ truckCapacityTonnes: v })}
              />
              <SliderField
                id="opt-load"
                label="Loading time"
                value={haulageParams.loadingTimeMin}
                min={2.0}
                max={6.0}
                step={0.1}
                unit=" min"
                baselineValue={DEFAULT_HAULAGE_PARAMS.loadingTimeMin}
                onChange={(v) => updateHaulageParams({ loadingTimeMin: v })}
              />
              <SliderField
                id="opt-speed"
                label="Loaded travel speed"
                value={haulageParams.travelSpeedLoadedKmh}
                min={14}
                max={38}
                step={1}
                unit=" km/h"
                baselineValue={DEFAULT_HAULAGE_PARAMS.travelSpeedLoadedKmh}
                onChange={(v) => updateHaulageParams({ travelSpeedLoadedKmh: v })}
              />
              <SliderField
                id="opt-rr"
                label="Rolling resistance"
                value={haulageParams.roadRollingResistancePct}
                min={1.5}
                max={8.0}
                step={0.2}
                unit="%"
                baselineValue={DEFAULT_HAULAGE_PARAMS.roadRollingResistancePct}
                onChange={(v) => updateHaulageParams({ roadRollingResistancePct: v })}
              />
              <SliderField
                id="opt-fuel"
                label="Fuel price"
                value={haulageParams.fuelCostPerLiter}
                min={0.7}
                max={2.0}
                step={0.02}
                unit=" $/L"
                baselineValue={DEFAULT_HAULAGE_PARAMS.fuelCostPerLiter}
                onChange={(v) => updateHaulageParams({ fuelCostPerLiter: v })}
              />
            </div>
          </DisclosureSection>
        </Card>

        <div className="xl:col-span-8 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <SectionHeader title="Throughput by excavator" description="Baseline vs optimized tonnes/hr." />
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#F2F2F7" vertical={false} />
                    <XAxis dataKey="shovel" tick={{ fill: '#6E6E73', fontSize: 12 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                    <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                    <Bar dataKey="baselineTph" name="Baseline t/h" fill="#D2D2D7" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="optimizedTph" name="Optimized t/h" fill="#0071E3" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <SectionHeader title="Truck allocation balance" description="Assigned trucks per loading face." />
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={truckChartData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#F2F2F7" vertical={false} />
                    <XAxis dataKey="shovel" tick={{ fill: '#6E6E73', fontSize: 12 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                    <Bar dataKey="baseline" name="Baseline trucks" fill="#D2D2D7" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="optimized" name="Optimized trucks" fill="#1D1D1F" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Allocation Matrix Table */}
          <Card padding="p-0" className="overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E5E5EA]">
              <div>
                <h2 className="text-[15px] font-semibold text-[#1D1D1F]">Allocation matrix &amp; route assignments</h2>
                <p className="text-[12px] text-[#6E6E73]">
                  {appliedOptimized ? 'Optimized allocation currently active on Digital Twin.' : 'Click "Apply to 3D Twin" to push assignments to live routes.'}
                </p>
              </div>
              <Button size="xs" variant="secondary" onClick={() => setActiveModule('twin')}>
                Inspect in 3D
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
                  <tr>
                    <th className="px-4 h-9">Shovel</th>
                    <th className="px-4 h-9">Material</th>
                    <th className="px-4 h-9">Dump target</th>
                    <th className="px-4 h-9 text-right">Dist (km)</th>
                    <th className="px-4 h-9 text-right">Trucks (Base → Opt)</th>
                    <th className="px-4 h-9 text-right">Match Factor</th>
                    <th className="px-4 h-9 text-right">Wait (min)</th>
                    <th className="px-4 h-9 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] text-[12.5px]">
                  {optimization.allocations.map((a) => (
                    <tr key={a.excavatorId} className="h-10 hover:bg-[#F5F5F7]">
                      <td className="px-4 font-mono font-semibold text-[#1D1D1F]">{a.excavatorId}</td>
                      <td className="px-4 text-[#6E6E73]">{MATERIAL_LABELS[a.material]}</td>
                      <td className="px-4 text-[#1D1D1F]">{a.dumpName}</td>
                      <td className="px-4 text-right font-mono tabular-nums">{a.distanceKm.toFixed(2)}</td>
                      <td className="px-4 text-right font-mono tabular-nums">
                        <span className="text-[#86868B]">{a.baselineTrucks}</span>
                        <span className="mx-1 text-[#D2D2D7]">→</span>
                        <span className="font-semibold text-[#0071E3]">{a.optimizedTrucks}</span>
                      </td>
                      <td className="px-4 text-right font-mono tabular-nums">{a.matchFactorOptimized.toFixed(2)}</td>
                      <td className="px-4 text-right font-mono tabular-nums">{a.waitTimeMinOptimized.toFixed(2)}</td>
                      <td className="px-4 text-right">
                        <StatusText
                          label={a.waitTimeMinOptimized > 1.5 ? 'Watch' : 'Balanced'}
                          tone={a.waitTimeMinOptimized > 1.5 ? 'warning' : 'ok'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7">
              <SectionHeader
                title="Fleet-size sensitivity sweep"
                description={`Optimal knee for ${objective === 'cost' ? 'lowest $/tonne' : 'max viable TPH'}: ${recommendedTrucks} haul trucks.`}
              />
              <div className="h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={sensitivityCurve} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#F2F2F7" vertical={false} />
                    <XAxis dataKey="truckCount" tick={{ fill: '#6E6E73', fontSize: 11 }} />
                    <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis yAxisId="right" orientation="right" domain={['auto', 'auto']} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar yAxisId="left" dataKey="optimizedTph" name="Opt. t/h" fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={24} />
                    <Line yAxisId="right" type="monotone" dataKey="costPerTonneUsd" name="Cost ($/t)" stroke="#D97706" strokeWidth={2} dot={{ r: 2.5 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="lg:col-span-5">
              <SectionHeader
                title="Recommended dispatch moves"
                description="Concrete truck transfers from baseline to optimal."
              />
              {dispatchMoves.length === 0 ? (
                <p className="text-[12px] text-[#6E6E73] pt-2">
                  Current uniform baseline already matches the optimal shovel allocation for this fleet size.
                </p>
              ) : (
                <div className="space-y-2.5 mt-1">
                  {dispatchMoves.map((mv) => (
                    <div key={mv.id} className="p-2.5 rounded-[8px] bg-[#FAFAFC] border border-[#E5E5EA]">
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#1D1D1F]">
                          {mv.fromExcavatorId}
                          <ArrowRight className="w-3.5 h-3.5 text-[#0071E3]" />
                          {mv.toExcavatorId}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[#0071E3]">
                          +{mv.trucksMoved} {mv.trucksMoved === 1 ? 'truck' : 'trucks'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6E6E73] mt-1 leading-snug">{mv.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <DisclosureSection
            icon={<Route className="w-4 h-4" />}
            title="Haul road segment ROI prioritizer"
            description="Ranks road segments by fuel savings and productivity payback: Hold vs Repair & Compact vs Scoria Resurface."
            summary={`${roadRoiRows.filter((r) => r.recommendedStrategy !== 'Hold').length} segments flagged · Top ${roadRoiRows[0]?.segmentId ?? '-'}`}
            defaultOpen={false}
          >
            <div className="overflow-x-auto -mx-5">
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead className="bg-[#FAFAFC] border-y border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
                  <tr>
                    <th className="px-5 py-2">Segment</th>
                    <th className="px-3 py-2 text-right">RR %</th>
                    <th className="px-3 py-2 text-right">IRI</th>
                    <th className="px-3 py-2">Strategy</th>
                    <th className="px-3 py-2 text-right">Fuel Saved</th>
                    <th className="px-5 py-2 text-right">Payback</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] text-[12px]">
                  {roadRoiRows.slice(0, 8).map((row) => (
                    <tr key={row.segmentId} className="hover:bg-[#FAFAFC]">
                      <td className="px-5 py-2 font-medium text-[#1D1D1F]">{row.label}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{row.currentRrPct.toFixed(1)}%</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#6E6E73]">{row.roughnessIri.toFixed(1)}</td>
                      <td className="px-3 py-2">
                        <StatusText
                          label={row.recommendedStrategy}
                          tone={
                            row.recommendedStrategy === 'Scoria Resurface'
                              ? 'critical'
                              : row.recommendedStrategy === 'Repair & Compact'
                                ? 'warning'
                                : 'ok'
                          }
                        />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#15803D]">
                        ${row.annualFuelSavedUsdK.toFixed(1)}k/yr
                      </td>
                      <td className="px-5 py-2 text-right font-mono tabular-nums text-[#6E6E73]">
                        {row.paybackMonths > 0 ? `${row.paybackMonths.toFixed(1)} mo` : 'Hold'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DisclosureSection>

          <DisclosureSection
            title="Model methodology & assumptions"
            description="Heuristic equations and simplifying bounds used in dispatch optimization."
            summary={`${optimization.assumptions.length} assumptions`}
            defaultOpen={false}
          >
            <div className="space-y-3">
              <ul className="space-y-1.5 text-[12px] text-[#6E6E73] list-disc pl-4">
                {optimization.assumptions.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => setActiveModule('datascience')}
                className="text-[12px] text-[#0071E3] hover:underline cursor-pointer"
              >
                Open 24-chart Lab →
              </button>
            </div>
          </DisclosureSection>
        </div>
      </div>
    </div>
  );
}
