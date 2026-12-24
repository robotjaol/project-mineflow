import { useMemo } from 'react';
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
import { useMine } from '../../context/MineContext';
import type { EquipmentUnit } from '../../types/mine';
import { DataTable } from '../ui/DataTable';
import { Card, KpiCard, PageHeader, SectionHeader, SliderField, StatusText } from '../ui/Primitives';

export function EquipmentHealthModule() {
  const { fleet, config, updateConfig } = useMine();

  const criticalUnits = fleet.filter((u) => u.healthScore < 55).length;
  const watchUnits = fleet.filter((u) => u.healthScore >= 55 && u.healthScore < 75).length;
  const avgVib = fleet.reduce((s, u) => s + u.vibrationMmS, 0) / Math.max(1, fleet.length);
  const avgTemp = fleet.reduce((s, u) => s + u.coolantTempC, 0) / Math.max(1, fleet.length);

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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard label="Critical condition" value={criticalUnits} deltaTone={criticalUnits > 0 ? 'negative' : 'positive'} context="Immediate inspection" />
        <KpiCard label="Monitor / due soon" value={watchUnits} deltaTone={watchUnits > 0 ? 'warning' : 'neutral'} context="Scheduled check" />
        <KpiCard label="Mean vibration" value={avgVib.toFixed(2)} unit="mm/s" context={`Warn ≥ ${config.vibrationWarningThreshold}`} />
        <KpiCard label="Mean coolant temp" value={avgTemp.toFixed(1)} unit="°C" context={`Warn ≥ ${config.coolantWarningThresholdC}°C`} />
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
