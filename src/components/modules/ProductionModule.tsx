import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Layers, Scale } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { formatKiloMass, formatMass, formatMassRate, METRIC_UNITS } from '../../domain/units';
import { MATERIAL_LABELS } from '../../simulation/engine';
import {
  computeBlastInventory,
  computeOperatorRankings,
  computePayloadReconciliation,
} from '../../simulation/fieldOps';
import {
  Card,
  DisclosureSection,
  KpiCard,
  PageHeader,
  SectionHeader,
  SegmentedControl,
  SliderField,
  StatusText,
} from '../ui/Primitives';

type ProductionTab = 'mix' | 'reconciliation' | 'blast';

export function ProductionModule() {
  const { shiftProduction, fleet, optimization, config } = useMine();
  const { activeProject } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;
  const [shiftView, setShiftView] = useState<'all' | 'Day' | 'Night'>('all');
  const [tab, setTab] = useState<ProductionTab>('mix');

  // Interactive Joint-Survey Payload Reconciliation controls
  const [carrybackT, setCarrybackT] = useState(2.2);
  const [unrecordedDumpPct, setUnrecordedDumpPct] = useState(1.8);
  const [sensorCoveragePct, setSensorCoveragePct] = useState(91);

  const data = useMemo(
    () => shiftProduction.filter((p) => shiftView === 'all' || p.shift === shiftView),
    [shiftProduction, shiftView],
  );

  const totals = useMemo(() => {
    const actual = data.reduce((s, d) => s + d.actualTonnes, 0);
    const planned = data.reduce((s, d) => s + d.plannedTonnes, 0);
    const ob = data.reduce((s, d) => s + d.overburden, 0);
    const hg = data.reduce((s, d) => s + d.highGradeOre, 0);
    const lg = data.reduce((s, d) => s + d.lowGradeOre, 0);
    const ts = data.reduce((s, d) => s + d.topsoil, 0);
    return { actual, planned, ob, hg, lg, ts, tph: Math.round(actual / Math.max(1, data.length)) };
  }, [data]);

  const trucks = useMemo(() => fleet.filter((u) => u.type === 'truck'), [fleet]);
  const avgPayloadT = useMemo(
    () => trucks.reduce((s, u) => s + Math.max(160, u.payloadTonnes), 0) / Math.max(1, trucks.length),
    [trucks],
  );

  const reconciliation = useMemo(
    () =>
      computePayloadReconciliation({
        totalHauledTonnes: totals.actual,
        truckCount: trucks.length,
        avgPayloadTonnes: avgPayloadT,
        bankDensityTPerBcm: 2.05,
        carrybackTonnesPerTruck: carrybackT,
        unrecordedInPitDumpPct: unrecordedDumpPct,
        sensorCoveragePct,
        revenueUsdPerBcm: 2.65,
      }),
    [totals.actual, trucks.length, avgPayloadT, carrybackT, unrecordedDumpPct, sensorCoveragePct],
  );

  const blastInv = useMemo(
    () => computeBlastInventory(config.randomSeed, Math.max(800, totals.tph / 2.05), 6.5),
    [config.randomSeed, totals.tph],
  );

  const operatorRanks = useMemo(
    () => computeOperatorRankings(fleet, config.randomSeed),
    [fleet, config.randomSeed],
  );

  const materialMix = [
    { name: MATERIAL_LABELS.overburden, tonnes: totals.ob },
    { name: MATERIAL_LABELS.high_grade_ore, tonnes: totals.hg },
    { name: MATERIAL_LABELS.low_grade_ore, tonnes: totals.lg },
    { name: MATERIAL_LABELS.topsoil, tonnes: totals.ts },
  ];

  const excavatorData = fleet
    .filter((u) => u.type === 'excavator')
    .map((u) => ({ id: u.id, shiftTonnes: u.shiftTonnes, util: u.utilizationPct }));

  const dumpData = optimization.allocations.map((a) => ({
    dump: a.dumpName.replace(' & ROM Pad', ''),
    tph: a.estimatedTphBaseline,
    material: MATERIAL_LABELS[a.material],
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Production Ledger · Reconciliation · Blast Inventory"
        title="Production Intelligence"
        subtitle="Material movement across shifts, truck-count vs survey-paid reconciliation, broken-rock blast inventory, and operator efficiency."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<ProductionTab>
              value={tab}
              onChange={setTab}
              options={[
                { value: 'mix', label: 'Material Mix' },
                { value: 'reconciliation', label: 'Payload Gap' },
                { value: 'blast', label: 'Blast Inventory' },
              ]}
            />
            {tab !== 'blast' && (
              <SegmentedControl
                value={shiftView}
                onChange={setShiftView}
                options={[
                  { value: 'all', label: '24h' },
                  { value: 'Day', label: 'Day' },
                  { value: 'Night', label: 'Night' },
                ]}
              />
            )}
          </div>
        }
      />

      {tab === 'mix' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Total moved"
              value={formatKiloMass(totals.actual, units, 1).split(' ')[0]}
              unit={units.massUnit === 't' ? 'kt' : 'kst'}
              delta={`${((totals.actual / Math.max(1, totals.planned)) * 100).toFixed(1)}%`}
              deltaTone="positive"
              context={`Plan ${formatKiloMass(totals.planned, units, 1)}`}
            />
            <KpiCard
              label="Mean rate"
              value={formatMassRate(totals.tph, units).split(' ')[0]}
              unit={units.massUnit === 't' ? 't/h' : 'st/h'}
              context="Operating hour average"
            />
            <KpiCard
              label="Overburden"
              value={formatKiloMass(totals.ob, units, 1).split(' ')[0]}
              unit={units.massUnit === 't' ? 'kt' : 'kst'}
              context={`${((totals.ob / Math.max(1, totals.actual)) * 100).toFixed(0)}% of volume`}
            />
            <KpiCard label="Survey achievement" value={`${reconciliation.achievementPct.toFixed(1)}%`} deltaTone={reconciliation.achievementPct >= 96 ? 'positive' : 'warning'} context={`${reconciliation.surveyAcceptedBcm.toLocaleString()} BCM paid`} />
          </div>

          <Card>
            <SectionHeader title="Hourly actual vs planned material mix" description="Stacked material classes (tonnes) overlaid with planned hourly target." />
            <div className="h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="hour" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                  <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                  <Bar dataKey="overburden" stackId="m" name="Overburden" fill="#AEAEB2" />
                  <Bar dataKey="highGradeOre" stackId="m" name="High-Grade Ore" fill="#0071E3" />
                  <Bar dataKey="lowGradeOre" stackId="m" name="Low-Grade Ore" fill="#5AC8FA" />
                  <Bar dataKey="topsoil" stackId="m" name="Topsoil" fill="#D2D2D7" radius={[2, 2, 0, 0]} />
                  <Line type="monotone" dataKey="plannedTonnes" name="Planned (t)" stroke="#1D1D1F" strokeWidth={1.75} strokeDasharray="4 4" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <SectionHeader title="By excavator" description="Shift tonnage (t)." />
              <div className="h-[210px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={excavatorData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                    <CartesianGrid stroke="#F2F2F7" vertical={false} />
                    <XAxis dataKey="id" tick={{ fill: '#6E6E73', fontSize: 12 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                    <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                    <Bar dataKey="shiftTonnes" name="Tonnes" fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <SectionHeader title="Material classification" description="Total tonnes in selected window." />
              <div className="divide-y divide-[#F2F2F7] mt-2">
                {materialMix.map((m) => (
                  <div key={m.name} className="flex items-center justify-between py-2.5 text-[12.5px]">
                    <span className="text-[#1D1D1F] font-medium">{m.name}</span>
                    <span className="font-mono tabular-nums text-[#6E6E73]">
                      {formatMass(m.tonnes, units, 0)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <SectionHeader title="Dumping destinations" description="Assigned hourly throughput." />
              <div className="divide-y divide-[#F2F2F7] mt-2">
                {dumpData.map((d, idx) => (
                  <div key={`${d.dump}-${idx}`} className="flex items-center justify-between py-2.5 text-[12.5px]">
                    <div className="min-w-0 pr-2">
                      <div className="text-[#1D1D1F] font-medium truncate">{d.dump}</div>
                      <div className="text-[11px] text-[#86868B]">{d.material}</div>
                    </div>
                    <span className="font-mono tabular-nums text-[#1D1D1F] shrink-0">
                      {formatMassRate(d.tph, units)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <DisclosureSection
            icon={<Award className="w-4 h-4" />}
            title="Operator Efficiency Ranking"
            description="Ranked by payload achievement, spotting/loading time, and overspeed compliance."
            summary={`${operatorRanks.length} haul operators · Top #1 ${operatorRanks[0]?.unitId ?? '-'}`}
            defaultOpen={false}
          >
            <div className="overflow-x-auto -mx-5">
              <table className="w-full text-left border-collapse min-w-[620px]">
                <thead className="bg-[#FAFAFC] border-y border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
                  <tr>
                    <th className="px-5 py-2">Rank</th>
                    <th className="px-3 py-2">Unit</th>
                    <th className="px-3 py-2">Operator</th>
                    <th className="px-3 py-2 text-right">Payload %</th>
                    <th className="px-3 py-2 text-right">Spot + Load</th>
                    <th className="px-3 py-2 text-right">Overspeed</th>
                    <th className="px-5 py-2 text-right">Efficiency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] text-[12px]">
                  {operatorRanks.slice(0, 10).map((op) => (
                    <tr key={op.unitId} className="hover:bg-[#FAFAFC]">
                      <td className="px-5 py-2 font-mono text-[#6E6E73]">#{op.rank}</td>
                      <td className="px-3 py-2 font-mono font-semibold text-[#1D1D1F]">{op.unitId}</td>
                      <td className="px-3 py-2 text-[#1D1D1F]">{op.operatorName}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{op.avgPayloadPct.toFixed(1)}%</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums">{op.spotLoadMin.toFixed(2)} m</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#6E6E73]">{op.overspeedEvents}</td>
                      <td className="px-5 py-2 text-right font-mono tabular-nums font-semibold text-[#0071E3]">{op.efficiencyIndex.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </DisclosureSection>
        </>
      )}

      {tab === 'reconciliation' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Truck-count hauled"
              value={reconciliation.truckCountBcm.toLocaleString()}
              unit="BCM"
              context={`${reconciliation.estimatedTrips.toLocaleString()} estimated trips`}
            />
            <KpiCard
              label="Survey-accepted"
              value={reconciliation.surveyAcceptedBcm.toLocaleString()}
              unit="BCM"
              delta={`${reconciliation.achievementPct.toFixed(1)}%`}
              deltaTone={reconciliation.achievementPct >= 97 ? 'positive' : reconciliation.achievementPct >= 93 ? 'warning' : 'negative'}
              context="Paid customer volume"
            />
            <KpiCard
              label="Payload compliance"
              value={reconciliation.payloadCompliancePct.toFixed(1)}
              unit="%"
              context={`Carryback ${carrybackT.toFixed(1)} t/truck`}
            />
            <KpiCard
              label="Est. monthly gap"
              value={`$${reconciliation.monthlyRevenueGapUsdK.toLocaleString()}k`}
              unit="/mo"
              deltaTone={reconciliation.monthlyRevenueGapUsdK > 120 ? 'negative' : 'warning'}
              context="Unbilled hauled volume"
            />
          </div>

          <DisclosureSection
            icon={<Scale className="w-4 h-4" />}
            title="Reconciliation Control Parameters"
            description="Test how reducing bed carryback, unrecorded in-pit dumps, and sensor gaps lifts paid survey volume."
            summary={`Carryback ${carrybackT.toFixed(1)}t · In-pit ${unrecordedDumpPct.toFixed(1)}% · Sensors ${sensorCoveragePct}%`}
            defaultOpen
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <SliderField
                id="rec-carryback"
                label="Carryback per truck"
                value={carrybackT}
                min={0}
                max={6.5}
                step={0.1}
                unit=" t"
                onChange={setCarrybackT}
              />
              <SliderField
                id="rec-inpit"
                label="Unrecorded in-pit dump"
                value={unrecordedDumpPct}
                min={0}
                max={8.0}
                step={0.2}
                unit="%"
                onChange={setUnrecordedDumpPct}
              />
              <SliderField
                id="rec-sensor"
                label="Payload sensor coverage"
                value={sensorCoveragePct}
                min={50}
                max={100}
                step={1}
                unit="%"
                onChange={setSensorCoveragePct}
              />
            </div>
          </DisclosureSection>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className="xl:col-span-7">
              <SectionHeader
                title="Hauled-to-paid volume waterfall (BCM)"
                description="Step-down from truck-count production to joint-survey accepted volume."
              />
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={reconciliation.steps} margin={{ top: 10, right: 12, left: -4, bottom: 8 }}>
                    <CartesianGrid stroke="#F2F2F7" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#6E6E73', fontSize: 10.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                    <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                    <Bar dataKey="bcm" name="Remaining volume (BCM)" radius={[4, 4, 0, 0]} maxBarSize={48}>
                      {reconciliation.steps.map((s) => (
                        <Cell
                          key={s.id}
                          fill={s.kind === 'total' ? '#1D1D1F' : s.kind === 'accepted' ? '#0071E3' : '#FF9F0A'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="xl:col-span-5">
              <SectionHeader
                title="Ranked variance drivers"
                description="Prioritized field actions to recover paid volume."
              />
              <div className="divide-y divide-[#F2F2F7] mt-1">
                {reconciliation.driverRanking.map((d) => (
                  <div key={d.driver} className="py-3 first:pt-1 last:pb-0">
                    <div className="flex items-center justify-between text-[12.5px]">
                      <span className="font-medium text-[#1D1D1F]">{d.driver}</span>
                      <span className="font-mono tabular-nums text-[#C2410C] font-semibold">
                        {d.varianceSharePct.toFixed(1)}%
                      </span>
                    </div>
                    <p className="text-[11.5px] text-[#6E6E73] mt-1 leading-snug">{d.action}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}

      {tab === 'blast' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Broken-rock stock"
              value={(blastInv.totalRemainingBcm / 1000).toFixed(1)}
              unit="k BCM"
              context="Reconciled D&B vs survey"
            />
            <KpiCard
              label="Digging buffer cover"
              value={blastInv.totalHoursCover.toFixed(1)}
              unit="h"
              deltaTone={blastInv.totalHoursCover < 36 ? 'warning' : 'positive'}
              context="At current pit digging rate"
            />
            <KpiCard
              label="Sub-6.5m benches"
              value={`${blastInv.lowHeightPct}%`}
              deltaTone={blastInv.lowHeightPct > 40 ? 'warning' : 'positive'}
              context="Below standard bench height"
            />
            <KpiCard
              label="Survey variances"
              value={blastInv.varianceAlerts}
              deltaTone={blastInv.varianceAlerts > 0 ? 'warning' : 'positive'}
              context="Blocks > 4.5% volume gap"
            />
          </div>

          <Card padding="p-0" className="overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E5EA] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-[14.5px] font-semibold text-[#1D1D1F] inline-flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0071E3]" />
                  <span>Unified Blast Inventory Ledger</span>
                </h2>
                <p className="text-[12px] text-[#6E6E73] mt-0.5">
                  Reconciles drill &amp; blast ledger, survey crest outlines, and loader progress into daily actions.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[820px]">
                <thead className="bg-[#FAFAFC] border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
                  <tr>
                    <th className="px-5 py-2.5">Blast Code</th>
                    <th className="px-3 py-2.5">Bench</th>
                    <th className="px-3 py-2.5 text-right">Height (m)</th>
                    <th className="px-3 py-2.5 text-right">Remaining BCM</th>
                    <th className="px-3 py-2.5 text-right">Cover (h)</th>
                    <th className="px-3 py-2.5 text-right">Survey Gap</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-5 py-2.5">Recommended Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F2F7] text-[12px]">
                  {blastInv.blocks.map((blk) => (
                    <tr key={blk.blastCode} className="hover:bg-[#FAFAFC]">
                      <td className="px-5 py-2.5 font-mono font-semibold text-[#1D1D1F]">
                        {blk.blastCode}
                        <span className="ml-2 font-sans font-normal text-[11px] text-[#86868B]">{blk.material}</span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[#6E6E73]">{blk.bench}</td>
                      <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${blk.benchHeightM < blk.standardHeightM ? 'text-[#B45309] font-medium' : 'text-[#1D1D1F]'}`}>
                        {blk.benchHeightM.toFixed(1)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">{blk.remainingBcm.toLocaleString()}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium">{blk.hoursCover.toFixed(1)}h</td>
                      <td className={`px-3 py-2.5 text-right font-mono tabular-nums ${Math.abs(blk.reconciliationVariancePct) >= 5 ? 'text-[#DC2626]' : 'text-[#6E6E73]'}`}>
                        {blk.reconciliationVariancePct > 0 ? '+' : ''}{blk.reconciliationVariancePct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusText
                          label={blk.status}
                          tone={blk.status === 'Low Buffer' ? 'critical' : blk.status === 'Watch' ? 'warning' : blk.status === 'Undug' ? 'info' : 'ok'}
                        />
                      </td>
                      <td className="px-5 py-2.5 text-[#6E6E73]">{blk.action}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
