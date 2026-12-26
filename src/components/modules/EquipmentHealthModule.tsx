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
import { CalendarCheck2, CalendarDays, Wrench, X } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { AHS_PROFILES, computeComponentRulSchedule, computeMaintenanceGantt } from '../../simulation/operations';
import type { EquipmentUnit } from '../../types/mine';
import { DataTable } from '../ui/DataTable';
import { Card, KpiCard, PageHeader, SectionHeader, SliderField, StatusText } from '../ui/Primitives';

type RulFilter = 'all' | 'urgent' | 'watch';

export function EquipmentHealthModule() {
  const {
    fleet,
    config,
    updateConfig,
    scheduledPms,
    scheduleUnitPm,
    unscheduleUnitPm,
    ahsMode,
    heldUnitIds,
    snapshot,
  } = useMine();
  const [rulFilter, setRulFilter] = useState<RulFilter>('all');

  const ahsProfile = ahsMode ? AHS_PROFILES.autonomous : AHS_PROFILES.manned;
  const rulSchedule = useMemo(() => computeComponentRulSchedule(fleet), [fleet]);
  const ganttTasks = useMemo(
    () => computeMaintenanceGantt(scheduledPms, rulSchedule),
    [scheduledPms, rulSchedule],
  );
  const ganttBays = ['Bay 1 (Heavy)', 'Bay 2 (PM Lube)', 'Bay 3 (Tyre & Hyd)'] as const;
  const ganttDays = ['Day 1', 'Day 2', 'Day 3', 'Day 4', 'Day 5', 'Day 6', 'Day 7'];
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
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="id" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #E5E5EA', fontSize: '12px' }} />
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
                            : '#0071E3'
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
              <div className="inline-flex items-center rounded-[7px] border border-[#E5E5EA] bg-[#FAFAFC] p-0.5 text-[11.5px]">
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
                        ? 'bg-[#0071E3] text-white'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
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
              <thead className="border-b border-[#E5E5EA] text-[11.5px] font-medium text-[#6E6E73]">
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
              <tbody className="divide-y divide-[#F2F2F7] text-[12.5px]">
                {filteredRul.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-[#86868B]">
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
                            ? '#0071E3'
                            : '#16A34A';
                    return (
                      <tr key={item.id} className="hover:bg-[#FAFAFC] transition-colors">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono font-semibold text-[#1D1D1F]">{item.unitId}</div>
                          <div className="text-[11px] text-[#86868B]">{item.model}</div>
                        </td>
                        <td className="py-2.5 px-3 font-medium text-[#1D1D1F]">{item.component}</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#1D1D1F]">
                          {item.remainingHours.toLocaleString()} h
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-[#F2F2F7] rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all"
                                style={{ width: `${item.lifePct}%`, backgroundColor: barColor }}
                              />
                            </div>
                            <span className="font-mono text-[11px] tabular-nums text-[#6E6E73] w-10 text-right">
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
                        <td className="py-2.5 px-3 text-[12px] text-[#6E6E73]">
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
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] border border-[#E5E5EA] bg-white text-[#1D1D1F] text-[11.5px] font-medium hover:bg-[#F5F5F7] hover:border-[#D2D2D7] cursor-pointer whitespace-nowrap"
                            >
                              <Wrench className="w-3 h-3 text-[#6E6E73]" />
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
            <div className="divide-y divide-[#F2F2F7]">
              {scheduledPms.map((pm) => (
                <div key={pm.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[12.5px]">
                      <span className="font-mono font-semibold text-[#1D1D1F]">{pm.unitId}</span>
                      <span className="text-[#86868B]">·</span>
                      <span className="font-medium text-[#1D1D1F] truncate">{pm.component}</span>
                    </div>
                    <div className="text-[11.5px] text-[#6E6E73] mt-0.5">{pm.window}</div>
                    <div className="text-[10.5px] font-mono text-[#86868B] mt-0.5">Booked {pm.scheduledAt}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => unscheduleUnitPm(pm.id)}
                    aria-label={`Cancel PM for ${pm.unitId} ${pm.component}`}
                    className="p-1 rounded text-[#86868B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Interactive 7-Day Maintenance Bay Gantt Calendar */}
      <Card>
        <SectionHeader
          title="7-Day Maintenance Bay Gantt Calendar"
          description={`Live bay scheduling synced with fleet availability (${snapshot.operationalAvailabilityPct.toFixed(1)}%), ${ahsProfile.label} (+${ahsProfile.availabilityBonusPct.toFixed(1)}% avail), ${scheduledPms.length} booked PMs, and ${heldUnitIds.length} held units.`}
          action={
            <div className="flex items-center gap-3 text-[11px] text-[#6E6E73]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] bg-[#0071E3] inline-block" />
                Scheduled (click to cancel)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[3px] border border-dashed border-[#D97706] bg-[#FEF3C7] inline-block" />
                Recommended (click to book)
              </span>
            </div>
          }
        />
        <div className="overflow-x-auto">
          <div className="min-w-[680px]">
            <div className="grid grid-cols-[150px_repeat(7,1fr)] border-b border-[#E5E5EA] pb-2 text-[11px] font-mono text-[#6E6E73]">
              <div className="flex items-center gap-1.5 font-sans font-medium text-[#475569]">
                <CalendarDays className="w-3.5 h-3.5 text-[#6E6E73]" />
                Workshop Bay
              </div>
              {ganttDays.map((d) => (
                <div key={d} className="text-center font-medium">
                  {d}
                </div>
              ))}
            </div>
            <div className="divide-y divide-[#F2F2F7]">
              {ganttBays.map((bayName) => {
                const bayTasks = ganttTasks.filter((t) => t.bay === bayName);
                return (
                  <div
                    key={bayName}
                    className="grid grid-cols-[150px_1fr] items-center min-h-[60px] py-2"
                  >
                    <div className="pr-3">
                      <div className="text-[12.5px] font-medium text-[#1D1D1F]">{bayName}</div>
                      <div className="text-[10.5px] font-mono text-[#86868B]">
                        {bayTasks.length} {bayTasks.length === 1 ? 'task' : 'tasks'}
                      </div>
                    </div>
                    <div className="relative h-[54px] grid grid-cols-7 rounded-[6px] bg-[#FAFAFC] border border-[#F2F2F7] overflow-hidden">
                      {ganttDays.map((d, idx) => (
                        <div
                          key={d}
                          className={idx < 6 ? 'border-r border-[#F2F2F7]' : ''}
                        />
                      ))}
                      {bayTasks.map((task, idx) => {
                        const isScheduled = task.status === 'Scheduled';
                        const leftPct = (task.startDay / 7) * 100;
                        const widthPct = Math.max(100 / 7, (task.durationDays / 7) * 100);
                        const handleClick = () => {
                          if (isScheduled) {
                            unscheduleUnitPm(task.id);
                          } else {
                            scheduleUnitPm(
                              task.unitId,
                              task.component,
                              `Day ${task.startDay + 1} (${task.bay})`,
                            );
                          }
                        };
                        return (
                          <button
                            key={task.id}
                            type="button"
                            onClick={handleClick}
                            title={`${task.unitId} ${task.component} (${task.status})`}
                            style={{
                              left: `calc(${leftPct}% + 3px)`,
                              width: `calc(${widthPct}% - 6px)`,
                              top: bayTasks.length > 1 && idx % 2 === 1 ? '28px' : '5px',
                            }}
                            className={`absolute h-[20px] px-1.5 rounded-[4px] flex items-center gap-1 text-[10.5px] font-mono truncate cursor-pointer transition-opacity hover:opacity-85 ${
                              isScheduled
                                ? 'bg-[#0071E3] text-white font-medium'
                                : task.urgency === 'Critical'
                                  ? 'border border-dashed border-[#DC2626] bg-[#FEE2E2] text-[#991B1B]'
                                  : 'border border-dashed border-[#D97706] bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            <span className="truncate">
                              {task.unitId} · {task.component}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </Card>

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
