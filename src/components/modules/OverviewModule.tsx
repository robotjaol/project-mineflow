import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Box, FileText, RotateCcw } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { STATUS_LABELS } from '../../simulation/engine';
import { MineScene3D } from '../twin/MineScene3D';
import { Button, Card, KpiCard, PageHeader, SectionHeader, StatusText } from '../ui/Primitives';

export function OverviewModule() {
  const {
    snapshot,
    shiftProduction,
    fleet,
    routes,
    zones,
    config,
    alerts,
    activities,
    appliedOptimized,
    optimization,
    setActiveModule,
    setSelectedEquipmentId,
    setSelectedZoneId,
    acknowledgeAlert,
    resetSimulation,
    isPlaying,
    simSpeed,
    graphicsQuality,
    lightingMode,
    weatherMode,
    segmentHazards,
    setReportOpen,
  } = useMine();
  const activeHazardCount = Object.keys(segmentHazards).length;

  const dayProduction = useMemo(() => shiftProduction.slice(0, 12), [shiftProduction]);

  const statusDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    fleet.forEach((u) => {
      counts.set(u.status, (counts.get(u.status) ?? 0) + 1);
    });
    const order = ['hauling', 'returning', 'loading', 'dumping', 'active', 'queued', 'maintenance', 'idle', 'down'];
    return order
      .filter((k) => counts.has(k))
      .map((k) => ({
        status: STATUS_LABELS[k as keyof typeof STATUS_LABELS] ?? k,
        count: counts.get(k) ?? 0,
        color:
          k === 'maintenance' || k === 'down'
            ? '#DC2626'
            : k === 'queued'
              ? '#D97706'
              : k === 'loading' || k === 'hauling'
                ? '#2563EB'
                : '#64748B',
      }));
  }, [fleet]);

  const utilizationBreakdown = useMemo(() => {
    const types: { key: string; label: string }[] = [
      { key: 'excavator', label: 'Excavators' },
      { key: 'truck', label: 'Haul Trucks' },
      { key: 'dozer', label: 'Dozers' },
      { key: 'grader', label: 'Graders' },
      { key: 'support', label: 'Support' },
    ];
    return types.map((t) => {
      const units = fleet.filter((u) => u.type === t.key);
      const avg = units.reduce((s, u) => s + u.utilizationPct, 0) / Math.max(1, units.length);
      return { name: t.label, utilization: Number(avg.toFixed(1)), count: units.length };
    });
  }, [fleet]);

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`${config.pitCode} · Day Shift Snapshot · Synthetic Simulation`}
        title="Overview Command Center"
        subtitle="Synchronized operational snapshot across open-pit extraction benches, active haulage corridors, and fleet health."
        actions={
          <>
            <Button variant="secondary" onClick={() => setReportOpen(true)}>
              <FileText className="w-3.5 h-3.5 text-[#647181]" />
              <span>Shift Report</span>
            </Button>
            <Button variant="secondary" onClick={resetSimulation}>
              <RotateCcw className="w-3.5 h-3.5 text-[#647181]" />
              <span>Reset clock</span>
            </Button>
            <Button variant="primary" onClick={() => setActiveModule('twin')}>
              <Box className="w-3.5 h-3.5" />
              <span>Open 3D Digital Twin</span>
            </Button>
          </>
        }
      />

      {/* Primary KPI Grid (balanced at 2-col mobile, 3-col tablet, 5-col desktop) */}
      <section aria-label="Operational KPI snapshot" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Material moved"
          value={(snapshot.totalMaterialMoved / 1000).toFixed(1)}
          unit="kt"
          delta={`${snapshot.productionAchievementPct.toFixed(1)}%`}
          deltaTone={snapshot.productionAchievementPct >= 95 ? 'positive' : 'warning'}
          context={`Plan ${(snapshot.plannedMaterialMoved / 1000).toFixed(1)} kt`}
          onClick={() => setActiveModule('production')}
        />
        <KpiCard
          label="Tonnes per hour"
          value={snapshot.tonnesPerHour.toLocaleString()}
          unit="t/h"
          delta={appliedOptimized ? `+${Math.max(0, optimization.deltaProductionPct).toFixed(1)}%` : 'Base'}
          deltaTone={appliedOptimized ? 'positive' : 'neutral'}
          context={`Target ${snapshot.targetTonnesPerHour.toLocaleString()} t/h`}
          onClick={() => setActiveModule('haulage')}
        />
        <KpiCard
          label="Active excavators"
          value={`${snapshot.activeExcavators}/${snapshot.totalExcavators}`}
          context="Primary loading faces"
          onClick={() => setActiveModule('fleet')}
        />
        <KpiCard
          label="Active trucks"
          value={`${snapshot.activeTrucks}/${snapshot.totalTrucks}`}
          context="1 unit in maintenance"
          onClick={() => setActiveModule('fleet')}
        />
        <div className="col-span-2 sm:col-span-1">
          <KpiCard
            label="Fleet utilization"
            value={snapshot.fleetUtilizationPct.toFixed(1)}
            unit="%"
            delta={appliedOptimized ? 'Opt' : 'Sim'}
            deltaTone={snapshot.fleetUtilizationPct >= 80 ? 'positive' : 'warning'}
            context={`Availability ${snapshot.operationalAvailabilityPct.toFixed(1)}%`}
            onClick={() => setActiveModule('fleet')}
          />
        </div>
      </section>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <KpiCard
          label="Avg cycle time"
          value={snapshot.avgCycleTimeMin.toFixed(2)}
          unit="min"
          delta={appliedOptimized ? `${optimization.deltaCycleTimePct.toFixed(1)}%` : undefined}
          deltaTone="positive"
          context={`Queue wait ${snapshot.avgQueueWaitMin.toFixed(2)} min`}
          onClick={() => setActiveModule('cycle')}
        />
        <KpiCard
          label="Achievement"
          value={snapshot.productionAchievementPct.toFixed(1)}
          unit="%"
          context="Actual vs shift target"
          onClick={() => setActiveModule('production')}
        />
        <KpiCard
          label="Fuel consumption"
          value={(snapshot.fuelConsumptionLiters / 1000).toFixed(1)}
          unit="kL"
          context={`${snapshot.fuelPerTonne.toFixed(3)} L/tonne`}
          onClick={() => setActiveModule('energy')}
        />
        <KpiCard
          label="Operational availability"
          value={snapshot.operationalAvailabilityPct.toFixed(1)}
          unit="%"
          context={`Est. cost $${snapshot.costPerTonneUsd.toFixed(2)}/t`}
          onClick={() => setActiveModule('economics')}
        />
      </section>

      {/* Main Split: Time-series production chart + Compact Coal-Black 3D Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <Card className="xl:col-span-7 flex flex-col">
          <SectionHeader
            title="Production output vs target"
            description="Hourly day-shift material moved (tonnes) compared with planned baseline target."
            action={
              <button
                type="button"
                onClick={() => setActiveModule('production')}
                className="text-[12px] text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Detail</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dayProduction} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#EEF2F6" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: '#647181', fontSize: 11 }} axisLine={{ stroke: '#E4E9EF' }} tickLine={false} />
                <YAxis tick={{ fill: '#647181', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E4E9EF',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                  }}
                />
                <Bar dataKey="actualTonnes" name="Actual (t)" fill="#2563EB" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Line
                  type="monotone"
                  dataKey="plannedTonnes"
                  name="Target (t)"
                  stroke="#17212B"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-5 mt-3 pt-3 border-t border-[#EEF2F6] text-[11.5px] text-[#647181]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#2563EB]" />
              Actual tonnes moved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-[2px] bg-[#17212B]" />
              Planned target
            </span>
          </div>
        </Card>

        <div className="xl:col-span-5 bg-[#11161C] border border-[#26303B] rounded-[10px] overflow-hidden flex flex-col min-h-[320px]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#26303B]">
            <div>
              <h2 className="text-[14px] font-semibold text-[#EDF2F7]">3D Mine Preview</h2>
              <p className="text-[11.5px] text-[#A8B3BF]">
                Live Sector B terrain · {weatherMode === 'clear' ? 'Clear' : weatherMode.charAt(0).toUpperCase() + weatherMode.slice(1)}
                {activeHazardCount > 0 ? ` · ${activeHazardCount} hazard${activeHazardCount > 1 ? 's' : ''}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveModule('twin')}
              className="px-2.5 py-1 rounded-[6px] bg-[#202A35] hover:bg-[#2A3746] border border-[#303B47] text-[11.5px] font-medium text-[#EDF2F7] cursor-pointer whitespace-nowrap"
            >
              Expand
            </button>
          </div>
          <div className="flex-1 min-h-[260px] relative">
            <MineScene3D
              compact
              fleet={fleet}
              routes={routes}
              zones={zones}
              benchCount={config.benchCount}
              isPlaying={isPlaying}
              simSpeed={simSpeed}
              cameraMode="orbit"
              lightingMode={lightingMode}
              weatherMode={weatherMode}
              segmentHazards={segmentHazards}
              layers={{
                routes: true,
                traffic: false,
                production: false,
                elevation: true,
                roadConditions: false,
                queueCongestion: true,
                operationalRisk: false,
                gisGrid: true,
                slopeHeatmap: false,
                drillBlast: true,
              }}
              graphicsQuality={graphicsQuality}
              selectedEquipmentId={null}
              selectedZoneId={null}
              onSelectEquipment={(id) => {
                setSelectedEquipmentId(id);
                setActiveModule('twin');
              }}
              onSelectZone={(id) => {
                setSelectedZoneId(id);
                setActiveModule('twin');
              }}
            />
          </div>
        </div>
      </div>

      {/* Lower Analytics Row: Fleet utilization breakdown + Equipment status + Alerts + Activity */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-4">
          <SectionHeader
            title="Fleet utilization by type"
            description="Mean active hours percentage per class."
          />
          <div className="space-y-3 mt-2">
            {utilizationBreakdown.map((item) => (
              <div key={item.name}>
                <div className="flex items-center justify-between text-[12.5px] mb-1">
                  <span className="text-[#17212B] font-medium">
                    {item.name}{' '}
                    <span className="text-[#8B96A3] font-normal">({item.count})</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#17212B]">{item.utilization}%</span>
                </div>
                <div className="h-1.5 w-full bg-[#F0F3F6] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, item.utilization)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-3">
          <SectionHeader
            title="Status distribution"
            description="Current unit allocation."
          />
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusDistribution} layout="vertical" margin={{ top: 0, right: 14, left: 6, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="status" width={78} tick={{ fill: '#647181', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E4E9EF', borderRadius: '8px', fontSize: '12px' }} />
                <Bar dataKey="count" name="Units" radius={[0, 3, 3, 0]} barSize={14}>
                  {statusDistribution.map((entry) => (
                    <Cell key={entry.status} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="xl:col-span-3">
          <SectionHeader
            title="Operational alerts"
            description="Active condition warnings."
          />
          <div className="divide-y divide-[#EEF2F6]">
            {alerts.slice(0, 4).map((a) => (
              <div key={a.id} className="py-2 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <StatusText
                    label={a.category}
                    tone={a.severity === 'critical' ? 'critical' : a.severity === 'warning' ? 'warning' : 'info'}
                  />
                  <span className="text-[11px] font-mono text-[#8B96A3] tabular-nums">{a.timestamp}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    acknowledgeAlert(a.id);
                    if (a.equipmentId) {
                      setSelectedEquipmentId(a.equipmentId);
                      setActiveModule('health');
                    } else if (a.zoneId) {
                      setActiveModule('queues');
                    }
                  }}
                  className="text-left text-[12.5px] font-medium text-[#17212B] hover:text-[#2563EB] mt-0.5 leading-snug cursor-pointer"
                >
                  {a.title}
                </button>
              </div>
            ))}
          </div>
        </Card>

        <Card className="xl:col-span-2">
          <SectionHeader
            title="Recent activity"
            description="Simulation log."
          />
          <div className="space-y-2.5">
            {activities.slice(0, 4).map((act) => (
              <div key={act.id} className="text-[12px]">
                <div className="flex items-center justify-between text-[#8B96A3] font-mono text-[11px]">
                  <span className="truncate">{act.action}</span>
                  <span>{act.timestamp}</span>
                </div>
                <p className="text-[#647181] text-[11.5px] mt-0.5 leading-snug">{act.summary}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
