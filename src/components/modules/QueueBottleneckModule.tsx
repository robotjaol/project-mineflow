import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { formatMassRate, METRIC_UNITS } from '../../domain/units';
import { computeDozerPushSimulation } from '../../simulation/fieldOps';
import {
  Button,
  Card,
  DisclosureSection,
  KpiCard,
  PageHeader,
  SectionHeader,
  SegmentedControl,
  SliderField,
  StatusText,
} from '../ui/Primitives';

type QueueTab = 'zones' | 'disposal';

export function QueueBottleneckModule() {
  const { zones, fleet, setSelectedZoneId, setActiveModule, snapshot, haulageParams, pushToast } = useMine();
  const { activeProject } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;
  const [tab, setTab] = useState<QueueTab>('zones');

  // Disposal Capacity & Dozer Push-Distance Simulator state
  const [pushDistanceM, setPushDistanceM] = useState(72);
  const [dozerCount, setDozerCount] = useState(3);
  const [loaderCount, setLoaderCount] = useState(haulageParams.excavatorCount);
  const [inPitSharePct, setInPitSharePct] = useState(22);

  const serviceZones = zones.filter((z) => z.kind === 'loading' || z.kind === 'dumping' || z.kind === 'stockpile');
  const congested = serviceZones.filter((z) => z.status === 'congested');
  const totalQueuedTrucks = fleet.filter((u) => u.status === 'queued').length;
  const estHourlyLoss = Math.round(
    serviceZones.reduce((s, z) => s + z.avgWaitMin * z.assignedEquipmentCount * 18, 0),
  );

  const waitChart = serviceZones.map((z) => ({
    name: z.name.replace(' Loading Face', '').replace(' & ROM Pad', ''),
    waitMin: z.avgWaitMin,
    status: z.status,
  }));

  const dozerSim = useMemo(
    () =>
      computeDozerPushSimulation({
        loaderCount,
        dozerCount,
        pushDistanceM,
        disposalRemainingKBcm: 1450,
        inPitSharePct,
      }),
    [loaderCount, dozerCount, pushDistanceM, inPitSharePct],
  );

  const handleAutoSolve = () => {
    setDozerCount(dozerSim.recommendedDozers);
    pushToast(
      'success',
      `Auto-solved: ${dozerSim.recommendedDozers} dozers`,
      `Maintains disposal utilization below 85% at ${pushDistanceM}m push distance.`,
    );
  };

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Queueing Theory · Disposal Mass Balance"
        title="Queue & Bottleneck Intelligence"
        subtitle="Monitor shovel queue bunching and simulate closed-loop disposal push-distance limits before trucks stall."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<QueueTab>
              value={tab}
              onChange={setTab}
              options={[
                { value: 'zones', label: 'Zone Queues' },
                { value: 'disposal', label: 'Disposal & Dozers' },
              ]}
            />
            {tab === 'zones' ? (
              <Button variant="primary" onClick={() => setActiveModule('haulage')}>
                Rebalance fleet
              </Button>
            ) : (
              <Button variant="primary" onClick={handleAutoSolve}>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Auto-solve ({dozerSim.recommendedDozers})</span>
              </Button>
            )}
          </div>
        }
      />

      {tab === 'zones' ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard label="Avg queue wait" value={snapshot.avgQueueWaitMin.toFixed(2)} unit="min" context="Per truck cycle" />
            <KpiCard label="Queued trucks" value={totalQueuedTrucks} context="Currently idling in line" />
            <KpiCard label="Active hotspots" value={congested.length} deltaTone={congested.length > 0 ? 'warning' : 'positive'} context="Exceeding wait threshold" />
            <KpiCard
              label="Est. throughput loss"
              value={formatMassRate(estHourlyLoss, units).split(' ')[0]}
              unit={units.massUnit === 't' ? 't/h' : 'st/h'}
              context="Recoverable capacity"
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className="xl:col-span-7">
              <SectionHeader title="Mean waiting time by zone" description="Minutes of idle queue delay per arrival across loading & dumping nodes." />
              <div className="h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waitChart} layout="vertical" margin={{ top: 6, right: 20, left: 20, bottom: 0 }}>
                    <CartesianGrid stroke="#F2F2F7" horizontal={false} />
                    <XAxis type="number" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} unit="m" />
                    <YAxis type="category" dataKey="name" width={130} tick={{ fill: '#1D1D1F', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                    <Bar dataKey="waitMin" name="Avg wait (min)" radius={[0, 4, 4, 0]} barSize={18}>
                      {waitChart.map((entry) => (
                        <Cell key={entry.name} fill={entry.status === 'congested' ? '#FF9F0A' : '#0071E3'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="xl:col-span-5" padding="p-0">
              <div className="px-5 py-4 border-b border-[#E5E5EA]">
                <h2 className="text-[15px] font-semibold text-[#1D1D1F]">Zone congestion ledger</h2>
                <p className="text-[12px] text-[#6E6E73]">Click a zone to focus it inside the 3D Digital Twin.</p>
              </div>
              <div className="divide-y divide-[#F2F2F7]">
                {serviceZones.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    onClick={() => {
                      setSelectedZoneId(z.id);
                      setActiveModule('twin');
                    }}
                    className="w-full text-left px-5 py-3 hover:bg-[#FAFAFC] transition-colors cursor-pointer flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-[13px] font-medium text-[#1D1D1F] truncate">{z.name}</div>
                      <div className="text-[11.5px] font-mono text-[#86868B] mt-0.5">
                        {z.benchLevel} · {z.assignedEquipmentCount} units · {formatMassRate(z.throughputTph, units)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-mono text-[13px] font-semibold tabular-nums text-[#1D1D1F]">
                        {z.avgWaitMin.toFixed(1)} min
                      </div>
                      <StatusText
                        label={z.status === 'congested' ? 'Congested' : 'Clear'}
                        tone={z.status === 'congested' ? 'warning' : 'ok'}
                      />
                    </div>
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Disposal utilization"
              value={`${dozerSim.utilizationPct.toFixed(1)}%`}
              delta={dozerSim.bottleneck}
              deltaTone={dozerSim.bottleneck === 'Disposal Bottleneck' ? 'negative' : dozerSim.bottleneck === 'Approaching Limit' ? 'warning' : 'positive'}
              context={`${dozerSim.fleetDemandBcmH.toLocaleString()} / ${dozerSim.disposalCapacityBcmH.toLocaleString()} BCM/h`}
            />
            <KpiCard
              label="Est. dump queue"
              value={dozerSim.estTruckQueueMin.toFixed(2)}
              unit="min"
              context="Driven by dozer push cycle"
            />
            <KpiCard
              label="Recommended dozers"
              value={dozerSim.recommendedDozers}
              unit="units"
              context="Holds utilization below 85%"
            />
            <KpiCard
              label="Days to fill"
              value={dozerSim.daysToFull.toFixed(1)}
              unit="days"
              deltaTone={dozerSim.daysToFull < 28 ? 'warning' : 'neutral'}
              context="Primary ex-pit disposal life"
            />
          </div>

          <DisclosureSection
            icon={<SlidersHorizontal className="w-4 h-4" />}
            title="Disposal & Push-Distance Parameters"
            description="Closed-loop capacity balancing loaders, haulers, and slot-dozing distance."
            summary={`${loaderCount} loaders · ${dozerCount} dozers · ${pushDistanceM}m push · ${inPitSharePct}% in-pit`}
            defaultOpen
          >
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <SliderField
                id="dp-dist"
                label="Dozer push distance"
                value={pushDistanceM}
                min={20}
                max={160}
                step={2}
                unit=" m"
                onChange={setPushDistanceM}
              />
              <SliderField
                id="dp-dozers"
                label="Active dozers"
                value={dozerCount}
                min={1}
                max={16}
                step={1}
                unit=" units"
                onChange={setDozerCount}
              />
              <SliderField
                id="dp-loaders"
                label="Active loaders"
                value={loaderCount}
                min={1}
                max={12}
                step={1}
                unit=" units"
                onChange={setLoaderCount}
              />
              <SliderField
                id="dp-inpit"
                label="In-pit dump share"
                value={inPitSharePct}
                min={0}
                max={60}
                step={2}
                unit="%"
                onChange={setInPitSharePct}
              />
            </div>
          </DisclosureSection>

          <Card>
            <SectionHeader
              title="Dozer push distance vs disposal queue & capacity"
              description="As push distance grows past the capacity line (dashed), trucks queue at the dump crest and loaders starve."
            />
            <div className="h-[290px]">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={dozerSim.curve} margin={{ top: 10, right: 16, left: -6, bottom: 0 }}>
                  <CartesianGrid stroke="#F2F2F7" vertical={false} />
                  <XAxis dataKey="pushDistanceM" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} unit="m" />
                  <YAxis yAxisId="left" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis yAxisId="right" orientation="right" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} unit="m" />
                  <Tooltip contentStyle={{ borderRadius: '10px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                  <ReferenceLine yAxisId="left" y={dozerSim.fleetDemandBcmH} stroke="#DC2626" strokeDasharray="4 4" label={{ value: 'Fleet demand', position: 'insideTopRight', fill: '#DC2626', fontSize: 10 }} />
                  <Bar yAxisId="left" dataKey="disposalCapBcmH" name="Disposal Cap (BCM/h)" fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={32} />
                  <Line yAxisId="right" type="monotone" dataKey="estQueueMin" name="Est. Queue (min)" stroke="#FF9F0A" strokeWidth={2.2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
