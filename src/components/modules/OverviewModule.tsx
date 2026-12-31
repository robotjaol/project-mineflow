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
import { ArrowRight, Box, FileText, RotateCcw, ShieldCheck } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import {
  convertMass,
  formatCostPerMass,
  formatFuelPerMass,
  formatKiloFuel,
  formatKiloMass,
  formatMassRate,
  METRIC_UNITS,
} from '../../domain/units';
import { STATUS_LABELS } from '../../simulation/engine';
import { AHS_PROFILES, buildDispatchMitigationRules, computeTruckTkphAnalysis } from '../../simulation/operations';
import { MineScene3D } from '../twin/MineScene3D';
import { Button, Card, DisclosureSection, InlineMetric, KpiCard, PageHeader, SectionHeader, StatusText } from '../ui/Primitives';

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
    ahsMode,
    oreCutoffGrade,
    detourUnits,
    heldUnitIds,
    executeMitigation,
    setReportOpen,
    haulageParams,
    ambientTempC,
    tkphGovernorEnabled,
  } = useMine();
  const { activeProject, activeReadiness, setScreenMode } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;
  const activeHazardCount = Object.keys(segmentHazards).length;
  const ahsProfile = ahsMode ? AHS_PROFILES.autonomous : AHS_PROFILES.manned;
  const tkphCheck = useMemo(
    () =>
      computeTruckTkphAnalysis({
        fleet,
        routes,
        ambientTempC,
        rollingResistancePct: haulageParams.roadRollingResistancePct,
        ahsMode,
        weatherMode,
        tkphGovernorEnabled,
      }),
    [fleet, routes, ambientTempC, haulageParams.roadRollingResistancePct, ahsMode, weatherMode, tkphGovernorEnabled],
  );
  const mitigationRules = useMemo(
    () =>
      buildDispatchMitigationRules({
        weatherMode,
        hazardCount: activeHazardCount,
        heldCount: heldUnitIds.length,
        ahsMode,
        appliedOptimized,
        avgWaitMin: snapshot.avgQueueWaitMin,
        overLimitTkphCount: tkphCheck.overLimitCount,
        tkphGovernorEnabled,
      }),
    [
      weatherMode,
      activeHazardCount,
      heldUnitIds.length,
      ahsMode,
      appliedOptimized,
      snapshot.avgQueueWaitMin,
      tkphCheck.overLimitCount,
      tkphGovernorEnabled,
    ],
  );

  const dayProduction = useMemo(
    () =>
      shiftProduction.slice(0, 12).map((row) => ({
        ...row,
        actualMass: Math.round(convertMass(row.actualTonnes, units.massUnit)),
        plannedMass: Math.round(convertMass(row.plannedTonnes, units.massUnit)),
      })),
    [shiftProduction, units.massUnit],
  );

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
                ? '#0071E3'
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

  if (activeProject && activeProject.fleet.length === 0) {
    return (
      <div className="space-y-5 max-w-[960px]">
        <PageHeader
          meta={`${activeProject.metadata.code} · ${activeProject.metadata.mineType.replace(/_/g, ' ')} · ${activeReadiness?.status ?? 'Setup Required'}`}
          title={activeProject.metadata.name || 'Untitled Project'}
          subtitle="This blank workspace has zero hidden demo fleet, routes, or sample coordinates."
          actions={
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => setScreenMode('launcher')}>
                Templates
              </Button>
              <Button variant="primary" onClick={() => setActiveModule('config')}>
                Open Project Studio
              </Button>
            </div>
          }
        />

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-5 space-y-1.5">
            <div className="text-[11px] font-mono text-[#86868B]">01 · SPATIAL</div>
            <div className="text-[15px] font-semibold text-[#1D1D1F] font-mono tabular-nums">
              {activeProject.spatialNodes.length} nodes · {activeProject.routes.length} routes
            </div>
            <p className="text-[12px] text-[#6E6E73]">
              Draw boundary vertices, place loading/dumping nodes, and link haul routes.
            </p>
          </div>
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-5 space-y-1.5">
            <div className="text-[11px] font-mono text-[#86868B]">02 · FLEET</div>
            <div className="text-[15px] font-semibold text-[#1D1D1F] font-mono tabular-nums">
              {activeProject.fleet.length} units configured
            </div>
            <p className="text-[12px] text-[#6E6E73]">
              Add haul trucks, excavators, shovels, or custom specs to start simulation.
            </p>
          </div>
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-5 space-y-1.5">
            <div className="text-[11px] font-mono text-[#86868B]">03 · READINESS</div>
            <div className="text-[15px] font-semibold text-[#1D1D1F] font-mono tabular-nums">
              {activeReadiness?.readinessPct ?? 0}% complete
            </div>
            <p className="text-[12px] text-[#6E6E73]">
              {activeReadiness?.missingMandatory.length
                ? `${activeReadiness.missingMandatory.length} mandatory item(s) pending.`
                : 'Ready to simulate.'}
            </p>
          </div>
        </div>

        <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-6 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1 max-w-[560px]">
            <div className="text-[14px] font-semibold text-[#1D1D1F]">Ready to configure your mine?</div>
            <p className="text-[12.5px] text-[#6E6E73]">
              Open Project Studio to set up site geometry, add equipment, toggle any of the 19 domain modules, or switch to an editable starter template anytime.
            </p>
          </div>
          <Button variant="primary" onClick={() => setActiveModule('config')}>
            Configure Project
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <PageHeader
        meta={`${config.pitCode} · ${ahsProfile.label} · Fatigue Factor ${ahsProfile.fatigueFactor.toFixed(2)}x${activeProject?.metadata.dataProvenance === 'illustrative_template' ? ' · Illustrative Template' : ''}`}
        title="Overview Command Center"
        subtitle="Synchronized operational snapshot across open-pit extraction benches, active haulage corridors, and fleet health."
        actions={
          <>
            <Button variant="secondary" onClick={() => setReportOpen(true)}>
              <FileText className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Shift Report</span>
            </Button>
            <Button variant="secondary" onClick={resetSimulation}>
              <RotateCcw className="w-3.5 h-3.5 text-[#6E6E73]" />
              <span>Reset clock</span>
            </Button>
            <Button variant="primary" onClick={() => setActiveModule('twin')}>
              <Box className="w-3.5 h-3.5" />
              <span>Open 3D Digital Twin</span>
            </Button>
          </>
        }
      />

      {/* Primary KPI Grid (5 key operational metrics) */}
      <section aria-label="Operational KPI snapshot" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiCard
          label="Material moved"
          value={formatKiloMass(snapshot.totalMaterialMoved, units, 1).split(' ')[0]}
          unit={units.massUnit === 't' ? 'kt' : 'kst'}
          delta={`${snapshot.productionAchievementPct.toFixed(1)}%`}
          deltaTone={snapshot.productionAchievementPct >= 95 ? 'positive' : 'warning'}
          context={`Plan ${formatKiloMass(snapshot.plannedMaterialMoved, units, 1)}`}
          onClick={() => setActiveModule('production')}
        />
        <KpiCard
          label={units.massUnit === 't' ? 'Tonnes per hour' : 'Short tons per hour'}
          value={formatMassRate(snapshot.tonnesPerHour, units).split(' ')[0]}
          unit={units.massUnit === 't' ? 't/h' : 'st/h'}
          delta={appliedOptimized ? `+${Math.max(0, optimization.deltaProductionPct).toFixed(1)}%` : 'Base'}
          deltaTone={appliedOptimized ? 'positive' : 'neutral'}
          context={`Target ${formatMassRate(snapshot.targetTonnesPerHour, units)}`}
          onClick={() => setActiveModule('haulage')}
        />
        <KpiCard
          label="Active trucks"
          value={`${snapshot.activeTrucks}/${snapshot.totalTrucks}`}
          context={`${snapshot.activeExcavators}/${snapshot.totalExcavators} excavators active`}
          onClick={() => setActiveModule('fleet')}
        />
        <KpiCard
          label="Avg cycle time"
          value={snapshot.avgCycleTimeMin.toFixed(2)}
          unit="min"
          delta={appliedOptimized ? `${optimization.deltaCycleTimePct.toFixed(1)}%` : undefined}
          deltaTone="positive"
          context={`Queue wait ${snapshot.avgQueueWaitMin.toFixed(2)} min`}
          onClick={() => setActiveModule('cycle')}
        />
        <div className="col-span-2 sm:col-span-1">
          <KpiCard
            label="Fuel consumption"
            value={formatKiloFuel(snapshot.fuelConsumptionLiters, units, 1).split(' ')[0]}
            unit={units.fuelUnit === 'L' ? 'kL' : 'kgal'}
            context={formatFuelPerMass(snapshot.fuelPerTonne, units, 3)}
            onClick={() => setActiveModule('energy')}
          />
        </div>
      </section>

      {/* Secondary Quiet Inline Metric Strip */}
      <div className="bg-white border border-[#E5E5EA] rounded-[12px] px-4 py-3 grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#F2F2F7] gap-y-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className="lg:pr-4">
          <InlineMetric
            label="Fleet utilization"
            value={`${snapshot.fleetUtilizationPct.toFixed(1)}%`}
            tone={snapshot.fleetUtilizationPct >= 80 ? 'positive' : 'warning'}
          />
        </div>
        <div className="lg:px-4">
          <InlineMetric
            label="Operational availability"
            value={`${snapshot.operationalAvailabilityPct.toFixed(1)}%`}
          />
        </div>
        <div className="lg:px-4 pt-2.5 lg:pt-0">
          <InlineMetric
            label="Queue wait time"
            value={`${snapshot.avgQueueWaitMin.toFixed(2)} min`}
            tone={snapshot.avgQueueWaitMin > 1.5 ? 'warning' : 'neutral'}
          />
        </div>
        <div className="lg:pl-4 pt-2.5 lg:pt-0">
          <InlineMetric
            label={`Est. cost / ${units.massUnit}`}
            value={formatCostPerMass(snapshot.costPerTonneUsd, units)}
          />
        </div>
      </div>

      {/* Main Split: Time-series production chart + Compact Coal-Black 3D Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        <Card className="xl:col-span-7 flex flex-col">
          <SectionHeader
            title="Production output vs target"
            description={`Hourly day-shift material moved (${units.massUnit === 't' ? 'tonnes' : 'short tons'}) compared with planned baseline target.`}
            action={
              <button
                type="button"
                onClick={() => setActiveModule('production')}
                className="text-[12px] text-[#0071E3] hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Detail</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={dayProduction} margin={{ top: 8, right: 8, left: -10, bottom: 0 }}>
                <CartesianGrid stroke="#F2F2F7" vertical={false} />
                <XAxis dataKey="hour" tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={{ stroke: '#E5E5EA' }} tickLine={false} />
                <YAxis tick={{ fill: '#6E6E73', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5E5EA',
                    borderRadius: '8px',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                  }}
                />
                <Bar dataKey="actualMass" name={`Actual (${units.massUnit})`} fill="#0071E3" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Line
                  type="monotone"
                  dataKey="plannedMass"
                  name={`Target (${units.massUnit})`}
                  stroke="#1D1D1F"
                  strokeWidth={1.75}
                  strokeDasharray="4 4"
                  dot={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-5 mt-3 pt-3 border-t border-[#F2F2F7] text-[11.5px] text-[#6E6E73]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0071E3]" />
              Actual {units.massUnit === 't' ? 'tonnes' : 'short tons'} moved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-[2px] bg-[#1D1D1F]" />
              Planned target
            </span>
          </div>
        </Card>

        <div className="xl:col-span-5 bg-[#161618] border border-[#2C2C2E] rounded-[10px] overflow-hidden flex flex-col min-h-[320px]">
          <div className="flex items-center justify-between px-4 py-3 border-b border-[#2C2C2E]">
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
              className="px-2.5 py-1 rounded-[6px] bg-[#2C2C2E] hover:bg-[#2A3746] border border-[#3A3A3C] text-[11.5px] font-medium text-[#EDF2F7] cursor-pointer whitespace-nowrap"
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
              ahsMode={ahsMode}
              oreCutoffGrade={oreCutoffGrade}
              detourUnits={detourUnits}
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
                blockModel: false,
                trolleyRamp: false,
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
                  <span className="text-[#1D1D1F] font-medium">
                    {item.name}{' '}
                    <span className="text-[#86868B] font-normal">({item.count})</span>
                  </span>
                  <span className="font-mono tabular-nums text-[#1D1D1F]">{item.utilization}%</span>
                </div>
                <div className="h-1.5 w-full bg-[#F2F2F7] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0071E3] rounded-full transition-all duration-300"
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
                <YAxis type="category" dataKey="status" width={78} tick={{ fill: '#6E6E73', fontSize: 11.5 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#FFFFFF', border: '1px solid #E5E5EA', borderRadius: '8px', fontSize: '12px' }} />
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
          <div className="divide-y divide-[#F2F2F7]">
            {alerts.slice(0, 4).map((a) => (
              <div key={a.id} className="py-2 first:pt-0 last:pb-0">
                <div className="flex items-center justify-between gap-2">
                  <StatusText
                    label={a.category}
                    tone={a.severity === 'critical' ? 'critical' : a.severity === 'warning' ? 'warning' : 'info'}
                  />
                  <span className="text-[11px] font-mono text-[#86868B] tabular-nums">{a.timestamp}</span>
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
                  className="text-left text-[12.5px] font-medium text-[#1D1D1F] hover:text-[#0071E3] mt-0.5 leading-snug cursor-pointer"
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
                <div className="flex items-center justify-between text-[#86868B] font-mono text-[11px]">
                  <span className="truncate">{act.action}</span>
                  <span>{act.timestamp}</span>
                </div>
                <p className="text-[#6E6E73] text-[11.5px] mt-0.5 leading-snug">{act.summary}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Rule-Based Dispatch Mitigation Actions */}
      {mitigationRules.length > 0 && (
        <DisclosureSection
          icon={<ShieldCheck className="w-4 h-4 text-[#0071E3]" />}
          title="Rule-Based Dispatch Mitigations"
          description="Automated operational recommendations with one-click live remediation."
          summary={`${mitigationRules.length} active`}
          defaultOpen
        >
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {mitigationRules.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-col justify-between gap-3 p-3.5 rounded-[10px] border border-[#E5E5EA] bg-[#FAFAFC]"
              >
                <div>
                  <StatusText
                    label={rule.severity === 'critical' ? 'Critical' : rule.severity === 'warning' ? 'Warning' : 'Opportunity'}
                    tone={rule.severity === 'critical' ? 'critical' : rule.severity === 'warning' ? 'warning' : 'info'}
                  />
                  <div className="text-[13px] font-semibold text-[#1D1D1F] mt-1">{rule.title}</div>
                  <p className="text-[12px] text-[#6E6E73] mt-0.5 leading-relaxed">{rule.detail}</p>
                </div>
                <button
                  type="button"
                  onClick={() => executeMitigation(rule.actionType)}
                  className="self-start px-3 py-1.5 rounded-[7px] bg-white border border-[#D2D2D7] text-[11.5px] font-medium text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3] cursor-pointer transition-colors"
                >
                  {rule.actionLabel}
                </button>
              </div>
            ))}
          </div>
        </DisclosureSection>
      )}
    </div>
  );
}
