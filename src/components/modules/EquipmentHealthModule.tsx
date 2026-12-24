import { useMemo, useState } from 'react';
import type { TableColumn } from '../ui/DataTable';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { CalendarCheck2, Wrench, X } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { computeComponentRulSchedule } from '../../simulation/operations';
import type { EquipmentUnit } from '../../types/mine';
import { DataTable } from '../ui/DataTable';
import { Card, KpiCard, PageHeader, SectionHeader, SliderField, StatusText } from '../ui/Primitives';

type RulFilter = 'all' | 'urgent' | 'watch';

export function EquipmentHealthModule() {
  const { fleet, config, updateConfig, scheduledPms, scheduleUnitPm, unscheduleUnitPm } = useMine();
  const [rulFilter, setRulFilter] = useState<RulFilter>('all');

  const rulSchedule = useMemo(() => computeComponentRulSchedule(fleet), [fleet]);
  const urgentRulCount = useMemo(
    () => rulSchedule.filter((r) => r.urgency === 'Critical' || r.urgency === 'Urgent').length,
    [rulSchedule],
  );
  const filteredRul = useMemo(() => {
    if (rulFilter === 'urgent') {
      return rulSchedule.filter((r) => r.urgency === 'Critical' || r.urgency === 'Urgent').slice(0, 14);
    }
    if (rulFilter === 'watch') {
      return rulSchedule.filter((r) => r.urgency === 'Watch' || r.urgency === 'Critical' || r.urgency === 'Urgent').slice(0, 14);
    }
    return rulSchedule.slice(0, 14);
  }, [rulSchedule, rulFilter]);

  const criticalUnits = fleet.filter((u) => u.healthScore < 55).length;
  const watchUnits = fleet.filter((u) => u.healthScore >= 55 && u.healthScore < 75).length;
  const avgVib = fleet.reduce((s, u) => s + u.vibrationMmS, 0) / Math.max(1, fleet.length);

  const vibChart = [...fleet]
    .sort((a, b) => b.vibrationMmS - a.vibrationMmS)
    .slice(0, 12)
    .map((u) => ({ id: u.id, vib: u.vibrationMmS }));

  const columns = useMemo<TableColumn<EquipmentUnit>[]>(
    () => [
      { accessorKey: 'id', header: 'Unit ID', cell: ({ row }) => <span className="font-mono font-semibold">{row.original.id}</span> },
      { accessorKey: 'model', header: 'Model' },
      { accessorKey: 'engineHours', header: 'Engine hrs', meta: { align: 'right' }, cell: ({ row }) => row.original.engineHours.toLocaleString() },
      {
        accessorKey: 'vibrationMmS',
        header: 'Vibration (mm/s)',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const v = row.original.vibrationMmS;
          const cls = v >= config.vibrationCriticalThreshold ? 'text-[#B91C1C] font-semibold' : v >= config.vibrationWarningThreshold ? 'text-[#B45309] font-medium' : '';
          return <span className={cls}>{v.toFixed(1)}</span>;
        },
      },
      {
        accessorKey: 'coolantTempC',
        header: 'Coolant (°C)',
        meta: { align: 'right' },
        cell: ({ row }) => {
          const t = row.original.coolantTempC;
          const cls = t >= config.coolantCriticalThresholdC ? 'text-[#B91C1C] font-semibold' : t >= config.coolantWarningThresholdC ? 'text-[#B45309] font-medium' : '';
          return <span className={cls}>{t}</span>;
        },
      },
      { accessorKey: 'hydraulicTempC', header: 'Hydraulic (°C)', meta: { align: 'right' } },
      {
        accessorKey: 'oilConditionPct',
        header: 'Oil life (%)',
        meta: { align: 'right' },
        cell: ({ row }) => `${row.original.oilConditionPct}%`,
      },
      {
        accessorKey: 'healthScore',
        header: 'Health score',
        meta: { align: 'right' },
        cell: ({ row }) => <span className="font-semibold">{row.original.healthScore}</span>,
      },
      {
        accessorKey: 'maintenanceStatus',
        header: 'Condition',
        cell: ({ row }) => (
          <StatusText
            label={row.original.maintenanceStatus}
            tone={
              row.original.maintenanceStatus === 'Critical'
                ? 'critical'
                : row.original.maintenanceStatus === 'Due Soon' || row.original.maintenanceStatus === 'Monitor'
                  ? 'warning'
                  : 'ok'
            }
          />
        ),
      },
    ],
    [config.vibrationCriticalThreshold, config.vibrationWarningThreshold, config.coolantCriticalThresholdC, config.coolantWarningThresholdC],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Condition Monitoring · Synthetic Telemetry"
        title="Equipment Health"
        subtitle="Synthetic vibration, coolant/hydraulic temperature, oil condition, and configurable anomaly thresholds linked directly to fleet alerts."
      />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard label="Critical condition" value={criticalUnits} deltaTone={criticalUnits > 0 ? 'negative' : 'positive'} context="Immediate inspection" />
        <KpiCard label="Monitor / due soon" value={watchUnits} deltaTone={watchUnits > 0 ? 'warning' : 'neutral'} context="Scheduled check" />
        <KpiCard label="Urgent / critical RUL" value={urgentRulCount} deltaTone={urgentRulCount > 0 ? 'warning' : 'positive'} context="Component replacements" />
        <KpiCard label="Scheduled PMs" value={scheduledPms.length} deltaTone={scheduledPms.length > 0 ? 'positive' : 'neutral'} context="Active bay queue" />
        <div className="col-span-2 lg:col-span-1">
          <KpiCard label="Mean vibration" value={avgVib.toFixed(2)} unit="mm/s" context={`Warn >= ${config.vibrationWarningThreshold}`} />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <Card className="xl:col-span-8">
          <SectionHeader title="Highest vibration signatures" description="Top 12 units compared against configurable warning and critical limits." />
          <div className="h-[250px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={vibChart} margin={{ top: 10, right: 14, left: -14, bottom: 0 }}>
                <CartesianGrid stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="id" tick={{ fill: '#647181', fontSize: 11 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
                <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E4E9EF', fontSize: '12px' }} />
                <ReferenceLine y={config.vibrationWarningThreshold} stroke="#D97706" strokeDasharray="4 4" />
                <ReferenceLine y={config.vibrationCriticalThreshold} stroke="#DC2626" strokeDasharray="4 4" />
                <Bar dataKey="vib" name="Vibration (mm/s)" radius={[3, 3, 0, 0]} maxBarSize={28}>
                  {vibChart.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.vib >= config.vibrationCriticalThreshold
                          ? '#DC2626'
                          : entry.vib >= config.vibrationWarningThreshold
                            ? '#D97706'
                            : '#2563EB'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-4 space-y-4">
          <SectionHeader title="Anomaly thresholds" description="Adjusting thresholds immediately recalculates health scores and alerts." />
          <SliderField
            id="th-vib-warn"
            label="Vibration warning"
            value={config.vibrationWarningThreshold}
            min={2.5}
            max={6.5}
            step={0.1}
            unit=" mm/s"
            onChange={(v) => updateConfig({ vibrationWarningThreshold: v })}
          />
          <SliderField
            id="th-vib-crit"
            label="Vibration critical"
            value={config.vibrationCriticalThreshold}
            min={5.0}
            max={10.0}
            step={0.1}
            unit=" mm/s"
            onChange={(v) => updateConfig({ vibrationCriticalThreshold: v })}
          />
          <SliderField
            id="th-temp-warn"
            label="Coolant warning"
            value={config.coolantWarningThresholdC}
            min={85}
            max={100}
            step={1}
            unit=" °C"
            onChange={(v) => updateConfig({ coolantWarningThresholdC: v })}
          />
          <SliderField
            id="th-oil-warn"
            label="Oil life warning"
            value={config.oilWarningThresholdPct}
            min={40}
            max={85}
            step={1}
            unit="%"
            onChange={(v) => updateConfig({ oilWarningThresholdPct: v })}
          />
        </Card>
      </div>

      {/* Predictive Component Remaining-Life (RUL) Maintenance Scheduler */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        <Card className={scheduledPms.length > 0 ? 'xl:col-span-8' : 'xl:col-span-12'}>
          <SectionHeader
            title="Predictive Component RUL Scheduler"
            description="Remaining useful life ranked across engines, hydraulic pumps, transmissions, tires, and final drives."
            action={
              <div className="inline-flex items-center rounded-[7px] border border-[#E4E9EF] bg-[#F8FAFC] p-0.5 text-[11.5px]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'urgent', label: 'Critical & Urgent' },
                    { id: 'watch', label: 'Watch' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setRulFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-[5px] font-medium cursor-pointer transition-colors ${
                      rulFilter === tab.id
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#647181] hover:text-[#17212B]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            }
          />
          <div className="overflow-x-auto -mx-5 px-5">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead className="border-b border-[#E4E9EF] text-[11.5px] font-medium text-[#647181]">
                <tr>
                  <th className="py-2 pr-3">Unit</th>
                  <th className="py-2 px-3">Component</th>
                  <th className="py-2 px-3 text-right">Remaining</th>
                  <th className="py-2 px-3 w-[150px]">Life Remaining</th>
                  <th className="py-2 px-3">Urgency</th>
                  <th className="py-2 px-3">Recommended Window</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F6] text-[12.5px]">
                {filteredRul.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#8B96A3]">
                      No components match this urgency filter.
                    </td>
                  </tr>
                ) : (
                  filteredRul.map((item) => {
                    const booked = scheduledPms.find(
                      (pm) => pm.unitId === item.unitId && pm.component === item.component,
                    );
                    const barColor =
                      item.urgency === 'Critical'
                        ? '#DC2626'
                        : item.urgency === 'Urgent'
                          ? '#D97706'
                          : item.urgency === 'Watch'
                            ? '#2563EB'
                            : '#16A34A';
                    return (
                      <tr key={item.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono font-semibold text-[#17212B]">{item.unitId}</div>
                          <div className="text-[11px] text-[#8B96A3]">{item.model}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#17212B]">{item.component}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#17212B]">
                          {item.remainingHours.toLocaleString()} h
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-[#EEF2F6] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${item.lifePct}%`, backgroundColor: barColor }}
                              />
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-[#647181] w-10 text-right">
                              {item.lifePct.toFixed(0)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <StatusText
                            label={item.urgency}
                            tone={
                              item.urgency === 'Critical'
                                ? 'critical'
                                : item.urgency === 'Urgent' || item.urgency === 'Watch'
                                  ? 'warning'
                                  : 'ok'
                            }
                          />
                        </td>
                        <td className="py-2.5 px-3 text-[12px] text-[#647181]">
                          {item.recommendedWindow} ({item.estimatedDowntimeH}h)
                        </td>
                        <td className="py-2.5 pl-3 text-right">
                          {booked ? (
                            <button
                              type="button"
                              onClick={() => unscheduleUnitPm(booked.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] text-[11.5px] font-medium hover:bg-[#DCFCE7] cursor-pointer whitespace-nowrap"
                            >
                              <CalendarCheck2 className="w-3 h-3" />
                              <span>Scheduled (Cancel)</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                scheduleUnitPm(item.unitId, item.component, item.recommendedWindow)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#E4E9EF] bg-white text-[#17212B] text-[11.5px] font-medium hover:bg-[#F5F7FA] hover:border-[#CBD5E1] cursor-pointer whitespace-nowrap"
                            >
                              <Wrench className="w-3 h-3 text-[#647181]" />
                              <span>Schedule PM</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>

        {scheduledPms.length > 0 && (
          <Card className="xl:col-span-4">
            <SectionHeader
              title={`Scheduled PM Queue (${scheduledPms.length})`}
              description="Booked workshop maintenance tasks persisted locally."
            />
            <div className="divide-y divide-[#EEF2F6]">
              {scheduledPms.map((pm) => (
                <div key={pm.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12.5px]">
                      <span className="font-mono font-semibold text-[#17212B]">{pm.unitId}</span>
                      <span className="text-[#8B96A3]">·</span>
                      <span className="font-medium text-[#17212B] truncate">{pm.component}</span>
                    </div>
                    <div className="text-[11.5px] text-[#647181] mt-0.5">{pm.window}</div>
                    <div className="text-[10.5px] font-mono text-[#8B96A3] mt-0.5">Booked {pm.scheduledAt}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => unscheduleUnitPm(pm.id)}
                    aria-label={`Cancel PM for ${pm.unitId} ${pm.component}`}
                    className="p-1 rounded text-[#8B96A3] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      <DataTable
        data={fleet}
        columns={columns}
        dense
        searchPlaceholder="Search unit or model..."
        initialSorting={[{ id: 'healthScore', desc: false }]}
      />
    </div>
  );
}
