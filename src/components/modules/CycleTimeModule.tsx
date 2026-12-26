import { useMemo, useState } from 'react';
import type { TableColumn } from '../ui/DataTable';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useMine } from '../../context/MineContext';
import { computePercentile, downloadTextFile, serializeToCsv } from '../../simulation/engine';
import type { CycleRecord } from '../../types/mine';
import { DataTable } from '../ui/DataTable';
import { Card, KpiCard, PageHeader, SectionHeader, SegmentedControl, StatusText } from '../ui/Primitives';

export function CycleTimeModule() {
  const { cycleRecords, pushToast } = useMine();
  const [shiftFilter, setShiftFilter] = useState<'all' | 'Day' | 'Night'>('all');

  const filtered = useMemo(
    () => cycleRecords.filter((c) => shiftFilter === 'all' || c.shift === shiftFilter),
    [cycleRecords, shiftFilter],
  );

  const totals = useMemo(() => filtered.map((c) => c.totalMin), [filtered]);
  const p50 = useMemo(() => computePercentile(totals, 50), [totals]);
  const p75 = useMemo(() => computePercentile(totals, 75), [totals]);
  const p90 = useMemo(() => computePercentile(totals, 90), [totals]);
  const p95 = useMemo(() => computePercentile(totals, 95), [totals]);
  const abnormalCount = useMemo(() => filtered.filter((c) => c.abnormal).length, [filtered]);

  const phaseBreakdown = useMemo(() => {
    const routes = ['RT-01', 'RT-02', 'RT-03', 'RT-04'];
    return routes.map((rt) => {
      const subset = filtered.filter((c) => c.routeId === rt);
      const avg = (fn: (c: CycleRecord) => number) =>
        Number((subset.reduce((s, c) => s + fn(c), 0) / Math.max(1, subset.length)).toFixed(2));
      return {
        route: rt,
        spotting: avg((c) => c.spottingMin),
        loading: avg((c) => c.loadingMin),
        loaded: avg((c) => c.loadedTravelMin),
        dumping: avg((c) => c.dumpingMin),
        empty: avg((c) => c.emptyReturnMin),
        wait: avg((c) => c.waitMin),
      };
    });
  }, [filtered]);

  const histogram = useMemo(() => {
    const bins = [
      { label: '<16', min: 0, max: 16, count: 0 },
      { label: '16–19', min: 16, max: 19, count: 0 },
      { label: '19–22', min: 19, max: 22, count: 0 },
      { label: '22–25', min: 22, max: 25, count: 0 },
      { label: '25–28', min: 25, max: 28, count: 0 },
      { label: '>28', min: 28, max: 999, count: 0 },
    ];
    filtered.forEach((c) => {
      const b = bins.find((x) => c.totalMin >= x.min && c.totalMin < x.max);
      if (b) b.count++;
    });
    return bins;
  }, [filtered]);

  const columns = useMemo<TableColumn<CycleRecord>[]>(
    () => [
      { accessorKey: 'id', header: 'Cycle ID', cell: ({ row }) => <span className="font-mono font-semibold">{row.original.id}</span> },
      { accessorKey: 'truckId', header: 'Truck', cell: ({ row }) => <span className="font-mono">{row.original.truckId}</span> },
      { accessorKey: 'routeId', header: 'Route', cell: ({ row }) => <span className="font-mono text-[#6E6E73]">{row.original.routeId}</span> },
      { accessorKey: 'shift', header: 'Shift' },
      { accessorKey: 'spottingMin', header: 'Spot', meta: { align: 'right' } },
      { accessorKey: 'loadingMin', header: 'Load', meta: { align: 'right' } },
      { accessorKey: 'loadedTravelMin', header: 'Loaded haul', meta: { align: 'right' } },
      { accessorKey: 'dumpingMin', header: 'Dump', meta: { align: 'right' } },
      { accessorKey: 'emptyReturnMin', header: 'Empty ret', meta: { align: 'right' } },
      { accessorKey: 'waitMin', header: 'Wait', meta: { align: 'right' } },
      {
        accessorKey: 'totalMin',
        header: 'Total (min)',
        meta: { align: 'right' },
        cell: ({ row }) => <span className="font-semibold">{row.original.totalMin.toFixed(2)}</span>,
      },
      {
        accessorKey: 'abnormal',
        header: 'Flag',
        cell: ({ row }) =>
          row.original.abnormal ? (
            <StatusText label="Abnormal" tone="warning" />
          ) : (
            <StatusText label="Normal" tone="ok" />
          ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Haulage Cycle Decomposition · Statistical View"
        title="Cycle Time Analytics"
        subtitle="Breakdown of spotting, loading, loaded travel, dumping, empty return, and waiting segments with percentile and outlier tracking."
        actions={
          <SegmentedControl
            value={shiftFilter}
            onChange={setShiftFilter}
            options={[
              { value: 'all', label: 'All shifts' },
              { value: 'Day', label: 'Day' },
              { value: 'Night', label: 'Night' },
            ]}
          />
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard label="P50 median cycle" value={p50.toFixed(2)} unit="min" context="Typical completed cycle" />
        <KpiCard label="P75 cycle time" value={p75.toFixed(2)} unit="min" context="Upper quartile" />
        <KpiCard label="P90 cycle time" value={p90.toFixed(2)} unit="min" context="Tail congestion exposure" />
        <KpiCard label="P95 cycle time" value={p95.toFixed(2)} unit="min" context="Severe variance bound" />
        <KpiCard label="Abnormal cycles" value={abnormalCount} unit={`/ ${filtered.length}`} deltaTone={abnormalCount > 6 ? 'warning' : 'neutral'} context="Flagged for review" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7">
          <SectionHeader title="Cycle phase decomposition by route" description="Mean duration (minutes) stacked across all 6 cycle segments." />
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={phaseBreakdown} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="route" tick={{ fill: '#6E6E73', fontSize: 12 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Legend wrapperStyle={{ fontSize: '11.5px' }} />
                <Bar dataKey="spotting" stackId="a" name="Spotting" fill="#94A3B8" />
                <Bar dataKey="loading" stackId="a" name="Loading" fill="#475569" />
                <Bar dataKey="loaded" stackId="a" name="Loaded haul" fill="#0071E3" />
                <Bar dataKey="dumping" stackId="a" name="Dumping" fill="#1E3A8A" />
                <Bar dataKey="empty" stackId="a" name="Empty return" fill="#93C5FD" />
                <Bar dataKey="wait" stackId="a" name="Queue wait" fill="#D97706" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-5">
          <SectionHeader title="Duration distribution" description="Cycle count binned by total cycle minutes." />
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={histogram} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#6E6E73', fontSize: 11.5 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
                <Bar dataKey="count" name="Cycles" fill="#1D1D1F" radius={[3, 3, 0, 0]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        dense
        searchPlaceholder="Search cycle ID, truck, route..."
        onExportCsv={() => {
          downloadTextFile('mineflow-cycles.csv', serializeToCsv(filtered as unknown as Record<string, string | number | boolean | undefined>[]));
          pushToast('success', 'Cycles exported', `${filtered.length} records written to CSV.`);
        }}
        renderSubComponent={(c) => (
          <div className="text-[12px] text-[#6E6E73]">
            <span className="font-mono text-[#1D1D1F] mr-2">{c.timestamp}</span>
            {c.abnormal ? `Anomaly note: ${c.anomalyReason}` : 'Cycle completed within normal variance envelope.'}
          </div>
        )}
      />
    </div>
  );
}
