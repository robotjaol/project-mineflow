import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMine } from '../../context/MineContext';
import { Button, Card, KpiCard, PageHeader, SectionHeader, StatusText } from '../ui/Primitives';

export function QueueBottleneckModule() {
  const { zones, fleet, setSelectedZoneId, setActiveModule, snapshot } = useMine();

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

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Queueing Theory · Bottleneck Intelligence"
        title="Queue & Bottleneck Intelligence"
        subtitle="Real-time simulation visibility into truck bunching at hydraulic shovels, primary crusher hopper, and dump pads."
        actions={
          <Button variant="primary" onClick={() => setActiveModule('haulage')}>
            Rebalance fleet allocation
          </Button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Avg queue wait" value={snapshot.avgQueueWaitMin.toFixed(2)} unit="min" context="Per truck cycle" />
        <KpiCard label="Queued trucks" value={totalQueuedTrucks} context="Currently idling in line" />
        <KpiCard label="Active hotspots" value={congested.length} deltaTone={congested.length > 0 ? 'warning' : 'positive'} context="Exceeding wait threshold" />
        <KpiCard label="Est. throughput loss" value={estHourlyLoss.toLocaleString()} unit="t/h" context="Recoverable capacity" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7">
          <SectionHeader title="Mean waiting time by zone" description="Minutes of idle queue delay per arrival across loading & dumping nodes." />
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waitChart} layout="vertical" margin={{ top: 6, right: 20, left: 20, bottom: 0 }}>
                <CartesianGrid stroke="#EEF2F6" horizontal={false} />
                <XAxis type="number" tick={{ fill: '#647181', fontSize: 11 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} unit="m" />
                <YAxis type="category" dataKey="name" width={130} tick={{ fill: '#17212B', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
                <Bar dataKey="waitMin" name="Avg wait (min)" radius={[0, 3, 3, 0]} barSize={18}>
                  {waitChart.map((entry) => (
                    <Cell key={entry.name} fill={entry.status === 'congested' ? '#D97706' : '#2563EB'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-5" padding="p-0">
          <div className="px-5 py-4 border-b border-[#E4E9EF]">
            <h2 className="text-[15px] font-semibold text-[#17212B]">Zone congestion ledger</h2>
            <p className="text-[12px] text-[#647181]">Click a zone to focus it inside the 3D Digital Twin.</p>
          </div>
          <div className="divide-y divide-[#EEF2F6]">
            {serviceZones.map((z) => (
              <button
                key={z.id}
                type="button"
                onClick={() => {
                  setSelectedZoneId(z.id);
                  setActiveModule('twin');
                }}
                className="w-full text-left px-5 py-3 hover:bg-[#F5F7FA] transition-colors cursor-pointer flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-[#17212B] truncate">{z.name}</span>
                  </div>
                  <div className="text-[11.5px] font-mono text-[#8B96A3] mt-0.5">
                    {z.benchLevel} · {z.assignedEquipmentCount} units · {z.throughputTph.toLocaleString()} t/h
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono text-[13px] font-semibold tabular-nums text-[#17212B]">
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
    </div>
  );
}
