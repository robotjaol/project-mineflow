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
import { useMine } from '../../context/MineContext';
import { MATERIAL_LABELS } from '../../simulation/engine';
import { Card, KpiCard, PageHeader, SectionHeader, SegmentedControl } from '../ui/Primitives';

export function ProductionModule() {
  const { shiftProduction, fleet, optimization } = useMine();
  const [shiftView, setShiftView] = useState<'all' | 'Day' | 'Night'>('all');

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
        meta="Production Ledger · Material Classification"
        title="Production Intelligence"
        subtitle="Material movement across shifts, excavators, dumping destinations, and geological classifications."
        actions={
          <SegmentedControl
            value={shiftView}
            onChange={setShiftView}
            options={[
              { value: 'all', label: '24h combined' },
              { value: 'Day', label: 'Day shift' },
              { value: 'Night', label: 'Night shift' },
            ]}
          />
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Total moved" value={(totals.actual / 1000).toFixed(1)} unit="kt" delta={`${((totals.actual / Math.max(1, totals.planned)) * 100).toFixed(1)}%`} deltaTone="positive" context={`Plan ${(totals.planned / 1000).toFixed(1)} kt`} />
        <KpiCard label="Mean rate" value={totals.tph.toLocaleString()} unit="t/h" context="Operating hour average" />
        <KpiCard label="Overburden" value={(totals.ob / 1000).toFixed(1)} unit="kt" context={`${((totals.ob / Math.max(1, totals.actual)) * 100).toFixed(0)}% of volume`} />
        <KpiCard label="High-grade ore" value={(totals.hg / 1000).toFixed(1)} unit="kt" context={`${((totals.hg / Math.max(1, totals.actual)) * 100).toFixed(0)}% of volume`} />
      </div>

      <Card>
        <SectionHeader title="Hourly actual vs planned material mix" description="Stacked material classes (tonnes) overlaid with planned hourly target." />
        <div className="h-[290px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
              <CartesianGrid stroke="#EEF2F6" vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: '#647181', fontSize: 11 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
              <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
              <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
              <Legend wrapperStyle={{ fontSize: '11.5px' }} />
              <Bar dataKey="overburden" stackId="m" name="Overburden" fill="#94A3B8" />
              <Bar dataKey="highGradeOre" stackId="m" name="High-Grade Ore" fill="#2563EB" />
              <Bar dataKey="lowGradeOre" stackId="m" name="Low-Grade Ore" fill="#60A5FA" />
              <Bar dataKey="topsoil" stackId="m" name="Topsoil" fill="#CBD5E1" radius={[2, 2, 0, 0]} />
              <Line type="monotone" dataKey="plannedTonnes" name="Planned (t)" stroke="#17212B" strokeWidth={1.75} strokeDasharray="4 4" dot={false} />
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
                <CartesianGrid stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="id" tick={{ fill: '#647181', fontSize: 12 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
                <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
                <Bar dataKey="shiftTonnes" name="Tonnes" fill="#2563EB" radius={[3, 3, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <SectionHeader title="Material classification" description="Total tonnes in selected window." />
          <div className="divide-y divide-[#EEF2F6] mt-2">
            {materialMix.map((m) => (
              <div key={m.name} className="flex items-center justify-between py-2.5 text-[12.5px]">
                <span className="text-[#17212B] font-medium">{m.name}</span>
                <span className="font-mono tabular-nums text-[#647181]">
                  {m.tonnes.toLocaleString()} t
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionHeader title="Dumping destinations" description="Assigned hourly throughput." />
          <div className="divide-y divide-[#EEF2F6] mt-2">
            {dumpData.map((d, idx) => (
              <div key={`${d.dump}-${idx}`} className="flex items-center justify-between py-2.5 text-[12.5px]">
                <div className="min-w-0 pr-2">
                  <div className="text-[#17212B] font-medium truncate">{d.dump}</div>
                  <div className="text-[11px] text-[#8B96A3]">{d.material}</div>
                </div>
                <span className="font-mono tabular-nums text-[#17212B] shrink-0">
                  {d.tph.toLocaleString()} t/h
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
