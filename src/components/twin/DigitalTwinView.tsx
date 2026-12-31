import { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  Boxes,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Cloud,
  CloudLightning,
  CloudRain,
  Fuel,
  Hand,
  Layers,
  MapPin,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  SunMedium,
  Sunset,
  Tag,
  Truck,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import {
  formatFuelRate,
  formatMass,
  formatMassRate,
  formatShortLength,
  formatSpeed,
  METRIC_UNITS,
} from '../../domain/units';
import { MATERIAL_LABELS, STATUS_LABELS } from '../../simulation/engine';
import {
  HAZARD_PRESETS,
  WEATHER_EFFECTS,
  classifyOreBlock,
  computeBlockModelSummary,
  computeTruckTkphAnalysis,
  generateOreBlockModel,
} from '../../simulation/operations';
import type {
  CameraMode,
  GraphicsQuality,
  LightingMode,
  RoadHazardKind,
  SpatialLayerState,
  WeatherMode,
} from '../../types/mine';
import { StatusText } from '../ui/Primitives';
import { MineScene3D } from './MineScene3D';

const CAMERA_MODES: { id: CameraMode; label: string }[] = [
  { id: 'orbit', label: 'Orbit' },
  { id: 'topdown', label: 'Top-Down' },
  { id: 'cinematic', label: 'Cinematic' },
  { id: 'rim', label: 'Pit Rim' },
  { id: 'tracking', label: 'Track Unit' },
  { id: 'firstperson', label: 'Bench View' },
];

const LIGHTING_OPTIONS: { id: LightingMode; label: string; icon: typeof Sun }[] = [
  { id: 'day', label: 'Day', icon: Sun },
  { id: 'dusk', label: 'Dusk', icon: Sunset },
  { id: 'night', label: 'Night', icon: Moon },
];

const WEATHER_OPTIONS: { id: WeatherMode; label: string; icon: typeof SunMedium }[] = [
  { id: 'clear', label: 'Clear', icon: SunMedium },
  { id: 'overcast', label: 'Overcast', icon: Cloud },
  { id: 'rain', label: 'Rain', icon: CloudRain },
  { id: 'storm', label: 'Storm', icon: CloudLightning },
];

const HAZARD_KIND_LIST: RoadHazardKind[] = ['wet_slip', 'rockfall', 'speed_zone', 'grading'];

const LAYER_META: { key: keyof SpatialLayerState; label: string; color: string; legend: string }[] = [
  { key: 'routes', label: 'Haul Routes & Flow', color: '#3B82F6', legend: 'Active corridors & animated arrows' },
  { key: 'gisGrid', label: 'GIS UTM Survey Grid', color: '#38BDF8', legend: '30m draped grid + North datum' },
  { key: 'elevation', label: 'Elevation Contours', color: '#60A5FA', legend: 'Major & minor bench datum lines' },
  { key: 'drillBlast', label: 'Drill & Blast Pattern', color: '#F59E0B', legend: 'Active 6×5 blasthole collars' },
  { key: 'blockModel', label: 'Ore Grade Block Model', color: '#B89352', legend: 'Earth-to-gold grade vs cutoff' },
  { key: 'trolleyRamp', label: 'Trolley-Assist Ramp', color: '#F59E0B', legend: 'RT-01 overhead catenary & substation' },
  { key: 'slopeHeatmap', label: 'Slope Stability Map', color: '#10B981', legend: 'Highwall batter grade risk' },
  { key: 'traffic', label: 'Traffic Density', color: '#F59E0B', legend: 'Width scaled by truck count' },
  { key: 'production', label: 'Production Intensity', color: '#22C55E', legend: 'Scaled hourly TPH rings' },
  { key: 'roadConditions', label: 'Road Conditions', color: '#EF4444', legend: 'Green good · Amber fair · Red degraded' },
  { key: 'queueCongestion', label: 'Queue Congestion', color: '#F59E0B', legend: 'Shovel & crusher wait halos' },
  { key: 'operationalRisk', label: 'Operational Risk', color: '#EF4444', legend: 'Elevated grade/condition pins' },
];

function formatShiftTime(mins: number): string {
  const m = Math.floor(mins) % 720;
  const hh = (6 + Math.floor(m / 60)) % 24;
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function DigitalTwinView() {
  const {
    fleet,
    routes,
    zones,
    config,
    isPlaying,
    setIsPlaying,
    simSpeed,
    setSimSpeed,
    simTimeMinutes,
    setSimTimeMinutes,
    resetSimulation,
    cameraMode,
    setCameraMode,
    lightingMode,
    setLightingMode,
    weatherMode,
    setWeatherMode,
    segmentHazards,
    setSegmentHazard,
    clearAllHazards,
    liveEvents,
    injectLiveEvent,
    ahsMode,
    oreCutoffGrade,
    setOreCutoffGrade,
    selectedBlock,
    setSelectedBlock,
    detourUnits,
    toggleUnitDetour,
    ambientTempC,
    haulageParams,
    tkphGovernorEnabled,
    showLabels3D,
    setShowLabels3D,
    layers,
    toggleLayer,
    graphicsQuality,
    setGraphicsQuality,
    selectedEquipmentId,
    setSelectedEquipmentId,
    selectedZoneId,
    setSelectedZoneId,
    selectedSegment,
    setSelectedSegment,
    heldUnitIds,
    toggleUnitHold,
    reassignTruck,
    radioEvents,
    snapshot,
    appliedOptimized,
    setActiveModule,
  } = useMine();
  const { activeProject, updateActiveProject, isSharedReadOnly } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;
  const isBlankSandbox = Boolean(
    activeProject &&
      activeProject.fleet.length === 0 &&
      activeProject.routes.length === 0 &&
      activeProject.spatialNodes.length === 0,
  );

  const [dockExpanded, setDockExpanded] = useState(true);
  const [dragMode, setDragMode] = useState<'orbit' | 'pan'>('orbit');
  const [placementMode, setPlacementMode] = useState(false);
  const [activePopover, setActivePopover] = useState<
    'playback' | 'environment' | 'camera' | 'layers' | 'fleet' | 'events' | 'radio' | 'graphics' | null
  >(null);

  useEffect(() => {
    if (!activePopover) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActivePopover(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePopover]);

  const togglePopover = (id: NonNullable<typeof activePopover>) => {
    setActivePopover((prev) => (prev === id ? null : id));
  };

  const activeLightingOption = LIGHTING_OPTIONS.find((o) => o.id === lightingMode) ?? LIGHTING_OPTIONS[0];
  const ActiveLightingIcon = activeLightingOption.icon;
  const activeCameraLabel = CAMERA_MODES.find((c) => c.id === cameraMode)?.label ?? 'Orbit';

  const selectedUnit = selectedEquipmentId ? fleet.find((u) => u.id === selectedEquipmentId) ?? null : null;
  const selectedZone = selectedZoneId ? zones.find((z) => z.id === selectedZoneId) ?? null : null;
  const excavators = fleet.filter((u) => u.type === 'excavator');

  const activeLayerCount = Object.values(layers).filter(Boolean).length;
  const activeHazardList = Object.values(segmentHazards);
  const activeHazardCount = activeHazardList.length;
  const selectedSegHazard = selectedSegment ? segmentHazards[selectedSegment.id] ?? null : null;
  const weatherMeta = WEATHER_EFFECTS[weatherMode];
  const criticalEventCount = liveEvents.filter((e) => e.severity === 'critical' || e.severity === 'warning').length;

  const blockModelSummary = useMemo(() => {
    const blocks = generateOreBlockModel(config.benchCount);
    return computeBlockModelSummary(blocks, oreCutoffGrade);
  }, [config.benchCount, oreCutoffGrade]);

  const tkphAnalysis = useMemo(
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
  const selectedTruckTkph =
    selectedUnit && selectedUnit.type === 'truck'
      ? tkphAnalysis.trucks.find((t) => t.unitId === selectedUnit.id) ?? null
      : null;

  return (
    <div className="relative w-full h-full bg-[#161618] text-[#EDF2F7] overflow-hidden select-none">
      {/* Unobstructed full-bleed 3D WebGL viewport */}
      <MineScene3D
        key={`${activeProject?.metadata.id ?? 'default'}-${isBlankSandbox ? 'blank' : 'site'}`}
        fleet={fleet}
        routes={routes}
        zones={zones}
        benchCount={config.benchCount}
        isPlaying={isPlaying}
        simSpeed={simSpeed}
        cameraMode={cameraMode}
        lightingMode={lightingMode}
        weatherMode={weatherMode}
        segmentHazards={segmentHazards}
        ahsMode={ahsMode}
        oreCutoffGrade={oreCutoffGrade}
        detourUnits={detourUnits}
        ambientTempC={ambientTempC}
        rollingResistancePct={haulageParams.roadRollingResistancePct}
        tkphGovernorEnabled={tkphGovernorEnabled}
        layers={layers}
        graphicsQuality={graphicsQuality}
        showLabels3D={showLabels3D}
        heldUnitIds={heldUnitIds}
        selectedEquipmentId={selectedEquipmentId}
        selectedZoneId={selectedZoneId}
        onSelectEquipment={setSelectedEquipmentId}
        onSelectZone={setSelectedZoneId}
        onSelectSegment={setSelectedSegment}
        onSelectBlock={setSelectedBlock}
        onSimTick={(dm) => setSimTimeMinutes((simTimeMinutes + dm) % 720)}
        dragMode={dragMode}
        onReleaseCameraMode={() => setCameraMode('orbit')}
        boundaryVertices={activeProject?.siteBoundary.vertices}
        customNodes={activeProject?.spatialNodes}
        isBlankSandbox={isBlankSandbox}
        placementMode={placementMode && !isSharedReadOnly}
        onPlaceNode={(pt) => {
          if (isSharedReadOnly || !activeProject) return;
          updateActiveProject((prev) => {
            const idx = prev.spatialNodes.length + 1;
            const nodeId = `N-${Date.now().toString(36).slice(-4)}-${idx}`;
            return {
              ...prev,
              spatialNodes: [
                ...prev.spatialNodes,
                {
                  id: nodeId,
                  name: `Node ${idx}`,
                  kind: idx === 1 ? 'pit' : idx === 2 ? 'processing_facility' : 'loading_point',
                  x: pt.x,
                  y: pt.y,
                  elevationM: pt.elevationM,
                  radiusM: 18,
                },
              ],
            };
          });
          setPlacementMode(false);
        }}
      />

      {/* Minimal Top-Left Workspace Title */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-1.5 max-w-[calc(100vw-2rem)]">
        <div className="inline-flex flex-wrap items-center gap-2 bg-[#1C1C1E]/95 border border-[#3A3A3C] rounded-[8px] px-3 py-1.5 pointer-events-auto">
          <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#EDF2F7] whitespace-nowrap">
            {isBlankSandbox ? '3D Blank Site Sandbox' : '3D Mine Digital Twin'}
          </span>
          <span className="text-[#4B5866]" aria-hidden="true">·</span>
          <span className="text-[11.5px] font-mono tabular-nums text-[#A8B3BF] whitespace-nowrap">
            {formatMassRate(snapshot.tonnesPerHour, units)}
          </span>
          <span className="text-[#4B5866] hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-[11.5px] font-mono text-[#93C5FD] hidden sm:inline whitespace-nowrap">
            {appliedOptimized ? 'Optimized' : 'Baseline'}
          </span>
          <span className="text-[#4B5866] hidden md:inline" aria-hidden="true">·</span>
          <span className="text-[11px] font-mono text-[#A8B3BF] hidden md:inline capitalize">
            {lightingMode}
          </span>
          {ahsMode && (
            <>
              <span className="text-[#4B5866]" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-[#60A5FA] whitespace-nowrap">
                AHS Active
              </span>
            </>
          )}
          {layers.trolleyRamp && (
            <>
              <span className="text-[#4B5866]" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-[#F59E0B] whitespace-nowrap">
                Trolley Ramp
              </span>
            </>
          )}
          {tkphGovernorEnabled && (
            <>
              <span className="text-[#4B5866]" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-[#34D399] whitespace-nowrap">
                TKPH Guard
              </span>
            </>
          )}
          {weatherMode !== 'clear' && (
            <>
              <span className="text-[#4B5866]" aria-hidden="true">·</span>
              <span className="text-[11px] font-mono text-[#38BDF8] whitespace-nowrap">
                {weatherMeta.label} ({Math.round(weatherMeta.speedMultiplier * 100)}% spd)
              </span>
            </>
          )}
          {activeHazardCount > 0 && (
            <>
              <span className="text-[#4B5866]" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setActivePopover('events')}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[#FBBF24] hover:text-[#FDE68A] cursor-pointer whitespace-nowrap"
              >
                <AlertTriangle className="w-3 h-3" />
                <span>{activeHazardCount} Hazard{activeHazardCount > 1 ? 's' : ''}</span>
              </button>
            </>
          )}
        </div>
        <div className="w-fit px-2 py-0.5 rounded-[5px] bg-[#0B1117]/60 backdrop-blur-md text-[11px] font-mono text-[#D2D2D7] hidden sm:block">
          {placementMode
            ? 'Click terrain to place a spatial node · Press Pin icon again to cancel'
            : isBlankSandbox
              ? 'Clean survey grid ready · Place nodes in 3D or configure site in Project Studio'
              : `${dragMode === 'pan' ? 'Drag pan · Right-drag orbit' : 'Drag orbit · Right-drag pan'} · Scroll to cursor · Dbl-click focus · WASD`}
        </div>
        {isBlankSandbox && (
          <div className="pointer-events-auto w-fit max-w-[360px] rounded-[8px] bg-[#1C1C1E]/92 border border-[#38BDF8]/40 px-3 py-2 text-[11.5px] text-[#E2E8F0] shadow-lg flex items-center gap-2.5">
            <span>Empty site canvas. Use the Pin tool below to drop nodes directly in 3D, or open Project Studio.</span>
            <button
              type="button"
              onClick={() => setActiveModule('config')}
              className="shrink-0 px-2 py-1 rounded-[5px] bg-[#0071E3] text-white text-[11px] font-medium hover:bg-[#0066CC] cursor-pointer"
            >
              Studio
            </button>
          </div>
        )}
      </div>

      {/* Compact Ore Grade Block Model Cutoff Control (muted earth-to-gold gradient) */}
      <AnimatePresence>
        {layers.blockModel && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.16 }}
            data-testid="block-model-hud"
            className="absolute left-4 bottom-[86px] z-10 w-[264px] max-w-[calc(100vw-2rem)] bg-[#1C1C1E]/95 border border-[#3A3A3C] rounded-[10px] p-3 shadow-xl space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#EDF2F7]">
                <Boxes className="w-3.5 h-3.5 text-[#D4A942]" />
                <span>Ore Grade Cutoff</span>
              </div>
              <span className="font-mono text-[11.5px] tabular-nums text-[#D4A942]">
                {oreCutoffGrade.toFixed(2)} g/t
              </span>
            </div>
            <input
              type="range"
              aria-label="Ore cutoff grade"
              min={0.2}
              max={1.8}
              step={0.05}
              value={oreCutoffGrade}
              onChange={(e) => setOreCutoffGrade(Number(e.target.value))}
              className="w-full dt-slider cursor-pointer"
            />
            <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono">
              <div className="bg-[#161618] border border-[#2C2C2E] rounded px-1.5 py-1">
                <div className="text-[#7C8997]">Ore</div>
                <div className="text-[#EDF2F7] tabular-nums">{(blockModelSummary.oreTonnes / 1000).toFixed(0)} kt</div>
              </div>
              <div className="bg-[#161618] border border-[#2C2C2E] rounded px-1.5 py-1">
                <div className="text-[#7C8997]">Strip</div>
                <div className="text-[#EDF2F7] tabular-nums">{blockModelSummary.stripRatio.toFixed(2)}:1</div>
              </div>
              <div className="bg-[#161618] border border-[#2C2C2E] rounded px-1.5 py-1">
                <div className="text-[#7C8997]">Avg g/t</div>
                <div className="text-[#D4A942] tabular-nums">{blockModelSummary.avgOreGradeGt.toFixed(2)}</div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] text-[#A8B3BF] pt-0.5">
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-[2px] bg-[#6B5D4D]" />Waste</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-[2px] bg-[#8F7A58]" />Low</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-[2px] bg-[#B89352]" />Med</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-[2px] bg-[#D4A942]" />High</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Contextual Inspector Drawer (Equipment / Zone / Haul Segment / Ore Block) */}
      <AnimatePresence>
        {(selectedUnit || selectedZone || selectedSegment || selectedBlock) && (
          <motion.aside
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute top-4 right-4 z-20 w-[308px] max-w-[calc(100vw-2rem)] bg-[#1C1C1E]/96 border border-[#3A3A3C] rounded-[10px] overflow-hidden shadow-2xl"
          >
            {selectedUnit && (
              <>
                <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#3A3A3C]">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[13px] font-semibold text-[#EDF2F7]">
                        {selectedUnit.id}
                      </span>
                      <StatusText
                        dark
                        label={heldUnitIds.includes(selectedUnit.id) ? 'Held' : STATUS_LABELS[selectedUnit.status]}
                        tone={
                          selectedUnit.status === 'maintenance' || selectedUnit.status === 'down'
                            ? 'critical'
                            : heldUnitIds.includes(selectedUnit.id) || selectedUnit.status === 'queued'
                              ? 'warning'
                              : 'ok'
                        }
                      />
                    </div>
                    <div className="text-[11.5px] text-[#A8B3BF] mt-0.5">{selectedUnit.model}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedEquipmentId(null)}
                    aria-label="Close equipment inspector"
                    className="p-1 rounded hover:bg-[#2C2C2E] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="px-4 py-3 space-y-3 text-[12px]">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2.5">
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Location</div>
                      <div className="text-[#EDF2F7] truncate mt-0.5">{selectedUnit.location}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Bench / Elev</div>
                      <div className="font-mono text-[#EDF2F7] mt-0.5">{selectedUnit.benchLevel}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Payload</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {formatMass(selectedUnit.payloadTonnes, units, 0)} / {formatMass(selectedUnit.capacityTonnes, units, 0)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Speed</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {formatSpeed(selectedUnit.speedKmh, units, 1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Utilization</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {selectedUnit.utilizationPct.toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Cycle Time</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {selectedUnit.cycleTimeMin > 0 ? `${selectedUnit.cycleTimeMin.toFixed(2)} min` : '-'}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Fuel Rate</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {formatFuelRate(selectedUnit.fuelRateLph, units, 1)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Health Score</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {selectedUnit.healthScore} / 100
                      </div>
                    </div>
                  </div>

                  {selectedTruckTkph && (
                    <div className="px-2.5 py-2 rounded-[7px] bg-[#161618] border border-[#2C2C2E] flex items-center justify-between gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="text-[#7C8997]">Tire Thermal (TKPH)</div>
                        <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                          {selectedTruckTkph.effectiveTkph} / {selectedTruckTkph.adjustedLimitTkph}
                          {selectedTruckTkph.isGoverned && (
                            <span className="text-[#34D399] ml-1">(capped)</span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`font-mono font-semibold tabular-nums ${
                            selectedTruckTkph.riskLevel === 'Over-Limit'
                              ? 'text-[#F87171]'
                              : selectedTruckTkph.riskLevel === 'Watch'
                                ? 'text-[#FBBF24]'
                                : 'text-[#4ADE80]'
                          }`}
                        >
                          {selectedTruckTkph.thermalUtilizationPct.toFixed(1)}%
                        </div>
                        <div className="text-[10px] text-[#86868B]">{selectedTruckTkph.riskLevel}</div>
                      </div>
                    </div>
                  )}

                  {/* Interactive 1:1 Dispatch & Bay Detour Controls for Haul Trucks */}
                  {selectedUnit.type === 'truck' && (
                    <div className="pt-2.5 border-t border-[#3A3A3C] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="twin-reassign" className="text-[11px] text-[#A8B3BF]">
                          Dispatch shovel
                        </label>
                        <select
                          id="twin-reassign"
                          value={selectedUnit.assignedExcavatorId ?? ''}
                          onChange={(e) => reassignTruck(selectedUnit.id, e.target.value)}
                          className="h-7 px-2 rounded-[6px] bg-[#161618] border border-[#3A3A3C] text-[11.5px] font-mono text-[#93C5FD] cursor-pointer"
                        >
                          {excavators.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.id} ({ex.benchLevel})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            toggleUnitDetour(
                              selectedUnit.id,
                              detourUnits[selectedUnit.id] === 'fuel' ? null : 'fuel',
                            )
                          }
                          className={`inline-flex items-center justify-center gap-1 h-7 rounded-[6px] border text-[11px] font-medium cursor-pointer transition-colors ${
                            detourUnits[selectedUnit.id] === 'fuel'
                              ? 'bg-[#0284C7] border-[#38BDF8] text-white'
                              : 'bg-[#2C2C2E] border-[#3A3A3C] text-[#D2D2D7] hover:bg-[#2A3746]'
                          }`}
                        >
                          <Fuel className="w-3 h-3" />
                          <span>{detourUnits[selectedUnit.id] === 'fuel' ? 'Resume Haul' : 'Fuel Bay'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            toggleUnitDetour(
                              selectedUnit.id,
                              detourUnits[selectedUnit.id] === 'workshop' ? null : 'workshop',
                            )
                          }
                          className={`inline-flex items-center justify-center gap-1 h-7 rounded-[6px] border text-[11px] font-medium cursor-pointer transition-colors ${
                            detourUnits[selectedUnit.id] === 'workshop'
                              ? 'bg-[#D97706] border-[#F59E0B] text-white'
                              : 'bg-[#2C2C2E] border-[#3A3A3C] text-[#D2D2D7] hover:bg-[#2A3746]'
                          }`}
                        >
                          <Wrench className="w-3 h-3" />
                          <span>{detourUnits[selectedUnit.id] === 'workshop' ? 'Resume Haul' : 'Workshop'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="pt-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraMode('tracking')}
                      className="flex-1 h-7 rounded-[6px] bg-[#0071E3] hover:bg-[#0066CC] text-white text-[11.5px] font-medium cursor-pointer transition-colors"
                    >
                      Track Cam
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleUnitHold(selectedUnit.id)}
                      className={`flex-1 h-7 rounded-[6px] border text-[11.5px] font-medium cursor-pointer inline-flex items-center justify-center gap-1 transition-colors ${
                        heldUnitIds.includes(selectedUnit.id)
                          ? 'bg-[#D97706] border-[#F59E0B] text-white'
                          : 'bg-[#2C2C2E] hover:bg-[#2A3746] border-[#3A3A3C] text-[#EDF2F7]'
                      }`}
                    >
                      <Hand className="w-3 h-3" />
                      <span>{heldUnitIds.includes(selectedUnit.id) ? 'Release' : 'Hold'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModule('fleet')}
                      className="px-2.5 h-7 rounded-[6px] bg-[#2C2C2E] hover:bg-[#2A3746] border border-[#3A3A3C] text-[#EDF2F7] text-[11.5px] font-medium cursor-pointer"
                    >
                      Detail
                    </button>
                  </div>
                </div>
              </>
            )}

            {selectedZone && !selectedUnit && (
              <>
                <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#3A3A3C]">
                  <div>
                    <div className="text-[13px] font-semibold text-[#EDF2F7] leading-snug">
                      {selectedZone.name}
                    </div>
                    <div className="text-[11px] font-mono text-[#A8B3BF] mt-0.5">
                      {selectedZone.id} · {selectedZone.benchLevel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedZoneId(null)}
                    aria-label="Close zone inspector"
                    className="p-1 rounded hover:bg-[#2C2C2E] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="px-4 py-3 space-y-2.5 text-[12px]">
                  <p className="text-[11.5px] text-[#A8B3BF] leading-relaxed">
                    {selectedZone.description}
                  </p>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2 pt-1">
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Throughput</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7]">
                        {formatMassRate(selectedZone.throughputTph, units)}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Queue / Wait</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7]">
                        {selectedZone.queueCount} trucks · {selectedZone.avgWaitMin.toFixed(1)} m
                      </div>
                    </div>
                    {selectedZone.material && (
                      <div>
                        <div className="text-[10.5px] text-[#7C8997]">Material</div>
                        <div className="text-[#EDF2F7]">{MATERIAL_LABELS[selectedZone.material]}</div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Status</div>
                      <StatusText
                        dark
                        label={selectedZone.status === 'congested' ? 'Congested' : 'Nominal'}
                        tone={selectedZone.status === 'congested' ? 'warning' : 'ok'}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}

            {selectedSegment && !selectedUnit && !selectedZone && (
              <>
                <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#3A3A3C]">
                  <div>
                    <div className="text-[13px] font-semibold text-[#EDF2F7]">
                      Haul Segment {selectedSegment.id}
                    </div>
                    <div className="text-[11px] text-[#A8B3BF] mt-0.5">{selectedSegment.routeName}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedSegment(null)}
                    aria-label="Close segment inspector"
                    className="p-1 rounded hover:bg-[#2C2C2E] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="px-4 py-3 space-y-2.5 text-[12px]">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Length</div>
                      <div className="font-mono text-[#EDF2F7]">{formatShortLength(selectedSegment.lengthM, units, 0)}</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Grade</div>
                      <div className="font-mono text-[#EDF2F7]">
                        {selectedSegment.gradePct > 0 ? '+' : ''}{selectedSegment.gradePct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Rolling Resistance</div>
                      <div className="font-mono text-[#EDF2F7]">
                        {(
                          selectedSegment.rollingResistancePct +
                          weatherMeta.rrDeltaPct +
                          (selectedSegHazard ? selectedSegHazard.rrPenaltyPct : 0)
                        ).toFixed(1)}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Effective Speed Cap</div>
                      <div className={`font-mono ${selectedSegHazard || weatherMode !== 'clear' ? 'text-[#FBBF24]' : 'text-[#EDF2F7]'}`}>
                        {formatSpeed(
                          Math.min(
                            selectedSegment.speedLimitKmh,
                            selectedSegHazard ? selectedSegHazard.speedCapKmh : selectedSegment.speedLimitKmh,
                          ) * weatherMeta.speedMultiplier,
                          units,
                          0,
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Roughness (IRI)</div>
                      <div className="font-mono text-[#EDF2F7]">{selectedSegment.surfaceIri} m/km</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Risk Level</div>
                      <StatusText
                        dark
                        label={selectedSegHazard ? 'Hazard Active' : selectedSegment.riskLevel}
                        tone={
                          selectedSegHazard || selectedSegment.riskLevel === 'High'
                            ? 'critical'
                            : selectedSegment.riskLevel === 'Moderate'
                              ? 'warning'
                              : 'ok'
                        }
                      />
                    </div>
                  </div>

                  {/* Interactive Road Hazard & Temporary Speed Cap Controls */}
                  <div className="pt-2.5 border-t border-[#3A3A3C] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[#A8B3BF]">Road Hazard &amp; Speed Limit</span>
                      {selectedSegHazard && (
                        <button
                          type="button"
                          onClick={() => setSegmentHazard(selectedSegment.id, selectedSegment.routeId, null)}
                          className="text-[10.5px] text-[#93C5FD] hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {HAZARD_KIND_LIST.map((kind) => {
                        const preset = HAZARD_PRESETS[kind];
                        const isActive = selectedSegHazard?.kind === kind;
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() =>
                              setSegmentHazard(
                                selectedSegment.id,
                                selectedSegment.routeId,
                                isActive ? null : kind,
                              )
                            }
                            className={`px-2 py-1.5 rounded-[6px] text-left text-[11px] border cursor-pointer transition-colors ${
                              isActive
                                ? 'bg-[#D97706]/25 border-[#F59E0B] text-[#FDE68A]'
                                : 'bg-[#2C2C2E] border-[#3A3A3C] text-[#D2D2D7] hover:bg-[#2A3746]'
                            }`}
                          >
                            <div className="font-medium leading-tight">{preset.label}</div>
                            <div className="text-[10px] font-mono text-[#86868B] mt-0.5">
                              Cap {formatSpeed(preset.speedCapKmh, units, 0)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-[#3A3A3C] font-mono text-[10.5px] text-[#86868B] space-y-0.5">
                    <div>Start: {selectedSegment.utmStart}</div>
                    <div>End: {selectedSegment.utmEnd}</div>
                  </div>
                </div>
              </>
            )}

            {selectedBlock && !selectedUnit && !selectedZone && !selectedSegment && (() => {
              const cls = classifyOreBlock(selectedBlock.gradeGt, oreCutoffGrade);
              return (
                <>
                  <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#3A3A3C]">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[13px] font-semibold text-[#EDF2F7]">
                          {selectedBlock.id}
                        </span>
                        <span
                          className="inline-block w-2.5 h-2.5 rounded-[2px]"
                          style={{ backgroundColor: cls.cssColor }}
                        />
                      </div>
                      <div className="text-[11px] text-[#A8B3BF] mt-0.5">
                        {selectedBlock.rockType} · {selectedBlock.benchLevel}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedBlock(null)}
                      aria-label="Close block inspector"
                      className="p-1 rounded hover:bg-[#2C2C2E] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="px-4 py-3 space-y-2.5 text-[12px]">
                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div>
                        <div className="text-[10.5px] text-[#7C8997]">Grade (Au eq)</div>
                        <div className="font-mono font-semibold text-[#D4A942]">{selectedBlock.gradeGt.toFixed(2)} g/t</div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#7C8997]">Cutoff Class</div>
                        <StatusText
                          dark
                          label={cls.label}
                          tone={cls.isOre ? 'ok' : 'neutral'}
                        />
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#7C8997]">Block Tonnes</div>
                        <div className="font-mono text-[#EDF2F7]">{selectedBlock.tonnes.toLocaleString()} t</div>
                      </div>
                      <div>
                        <div className="text-[10.5px] text-[#7C8997]">Active Cutoff</div>
                        <div className="font-mono text-[#EDF2F7]">{oreCutoffGrade.toFixed(2)} g/t</div>
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Click-outside scrim to close active dock popover */}
      {activePopover && (
        <div
          className="fixed inset-0 z-20"
          aria-hidden="true"
          onClick={() => setActivePopover(null)}
        />
      )}

      {/* Apple-style Expandable Glass Popovers per Setting Category */}
      <AnimatePresence mode="wait">
        {activePopover === 'playback' && (
          <motion.div
            key="popover-playback"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            data-testid="popover-playback"
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[264px] max-w-[92vw] bg-[#161D26]/90 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#F1F5F9]">Playback</span>
              <span className="font-mono text-[11px] tabular-nums text-[#94A3B8]">
                {formatShiftTime(simTimeMinutes)}
              </span>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-medium text-[#94A3B8]">Simulation Speed</div>
              <div className="grid grid-cols-4 gap-1 bg-white/[0.05] p-0.5 rounded-[10px] border border-white/[0.06]">
                {[0.5, 1, 2, 4].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => setSimSpeed(spd)}
                    className={`h-7 rounded-[8px] font-mono text-[11px] font-medium cursor-pointer transition-all ${
                      simSpeed === spd
                        ? 'bg-[#0071E3] text-white shadow-sm'
                        : 'text-[#D2D2D7] hover:bg-white/[0.07]'
                    }`}
                  >
                    {spd}×
                  </button>
                ))}
              </div>
            </div>
            <div className="pt-2 border-t border-white/[0.08] flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 h-8 rounded-[9px] bg-[#0071E3] hover:bg-[#3B82F6] text-white text-[11.5px] font-medium cursor-pointer transition-colors"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? 'Pause' : 'Play'}</span>
              </button>
              <button
                type="button"
                onClick={resetSimulation}
                aria-label="Reset simulation"
                className="inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-[9px] bg-white/[0.07] hover:bg-white/[0.12] text-[#E2E8F0] text-[11.5px] font-medium cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </motion.div>
        )}

        {activePopover === 'environment' && (
          <motion.div
            key="popover-environment"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            data-testid="popover-environment"
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[288px] max-w-[92vw] bg-[#161D26]/90 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] p-3.5 space-y-3.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#F1F5F9]">Environment</span>
              <span className="text-[10.5px] font-mono text-[#94A3B8] capitalize">
                {lightingMode} · {weatherMeta.label}
              </span>
            </div>
            <div className="space-y-1.5" role="group" aria-label="Lighting mode">
              <div className="text-[10.5px] font-medium text-[#94A3B8]">Lighting</div>
              <div className="grid grid-cols-3 gap-1 bg-white/[0.05] p-0.5 rounded-[10px] border border-white/[0.06]">
                {LIGHTING_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = lightingMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setLightingMode(opt.id)}
                      aria-label={`${opt.label} lighting`}
                      className={`inline-flex items-center justify-center gap-1.5 h-8 rounded-[8px] text-[11.5px] font-medium cursor-pointer transition-all ${
                        active
                          ? 'bg-[#0071E3] text-white shadow-sm'
                          : 'text-[#D2D2D7] hover:bg-white/[0.07]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="space-y-1.5" role="group" aria-label="Weather mode">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-medium text-[#94A3B8]">Weather</span>
                <span className="text-[10.5px] font-mono text-[#38BDF8]">
                  {Math.round(weatherMeta.speedMultiplier * 100)}% speed
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {WEATHER_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = weatherMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setWeatherMode(opt.id)}
                      aria-label={`${opt.label} weather`}
                      className={`flex items-center gap-2 px-2.5 h-8 rounded-[9px] text-[11.5px] font-medium border cursor-pointer transition-all ${
                        active
                          ? 'bg-[#0284C7]/30 border-[#38BDF8]/70 text-[#E0F2FE]'
                          : 'bg-white/[0.04] border-white/[0.07] text-[#D2D2D7] hover:bg-white/[0.09]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#38BDF8]' : 'text-[#94A3B8]'}`} />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {activePopover === 'camera' && (
          <motion.div
            key="popover-camera"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            data-testid="popover-camera"
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[264px] max-w-[92vw] bg-[#161D26]/90 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#F1F5F9]">Camera Viewpoint</span>
              <span className="text-[10.5px] text-[#94A3B8]">{activeCameraLabel}</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {CAMERA_MODES.map((m) => {
                const active = cameraMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setCameraMode(m.id);
                      setActivePopover(null);
                    }}
                    className={`flex items-center justify-between px-2.5 h-8 rounded-[9px] text-[11.5px] font-medium border cursor-pointer transition-all ${
                      active
                        ? 'bg-[#0071E3]/25 border-[#3B82F6]/70 text-white'
                        : 'bg-white/[0.04] border-white/[0.06] text-[#D2D2D7] hover:bg-white/[0.09]'
                    }`}
                  >
                    <span>{m.label}</span>
                    {active && <Check className="w-3 h-3 text-[#60A5FA]" />}
                  </button>
                );
              })}
            </div>
            <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-[#94A3B8]">Left-drag control</span>
                <span className="text-[10.5px] font-mono text-[#64748B]">Scroll &rarr; cursor</span>
              </div>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[9px] bg-white/[0.05] border border-white/[0.06]">
                {(['orbit', 'pan'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDragMode(mode)}
                    className={`h-7 rounded-[7px] text-[11.5px] font-medium capitalize cursor-pointer transition-colors ${
                      dragMode === mode
                        ? 'bg-[#0071E3] text-white'
                        : 'text-[#A1A1A6] hover:text-white'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] text-[#8E8E93] leading-snug">
                Right-drag always {dragMode === 'pan' ? 'orbits' : 'pans'}. Double-click terrain or units to pivot there, or use WASD / Q / E.
              </p>
            </div>
          </motion.div>
        )}

        {activePopover === 'layers' && (
          <motion.div
            key="popover-layers"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            data-testid="popover-layers"
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[328px] max-w-[92vw] bg-[#161D26]/92 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] p-3.5"
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#F1F5F9]">Layers &amp; Overlays</span>
              <span className="text-[10.5px] font-mono text-[#94A3B8]">{activeLayerCount} active</span>
            </div>

            {/* Quick Feature Switches */}
            <div className="space-y-1 pb-2.5 mb-2.5 border-b border-white/[0.08]">
              <button
                type="button"
                onClick={() => setShowLabels3D(!showLabels3D)}
                aria-label="Toggle 3D unit labels"
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[10px] hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Tag className={`w-3.5 h-3.5 shrink-0 ${showLabels3D ? 'text-[#60A5FA]' : 'text-[#94A3B8]'}`} />
                  <div className="text-left">
                    <div className="text-[12px] font-medium text-[#F1F5F9]">3D Unit Labels</div>
                    <div className="text-[10px] text-[#94A3B8]">IDs, TA &amp; TKPH tags (shortcut L)</div>
                  </div>
                </div>
                <span
                  className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${
                    showLabels3D ? 'bg-[#0071E3]' : 'bg-white/[0.14]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all ${
                      showLabels3D ? 'left-[16px]' : 'left-[2px]'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleLayer('blockModel')}
                data-testid="toggle-ore-blocks"
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[10px] hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Boxes className={`w-3.5 h-3.5 shrink-0 ${layers.blockModel ? 'text-[#D4A942]' : 'text-[#94A3B8]'}`} />
                  <div className="text-left">
                    <div className="text-[12px] font-medium text-[#F1F5F9]">Ore Grade Blocks</div>
                    <div className="text-[10px] text-[#94A3B8]">Earth-to-gold grade vs cutoff</div>
                  </div>
                </div>
                <span
                  className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${
                    layers.blockModel ? 'bg-[#B89352]' : 'bg-white/[0.14]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all ${
                      layers.blockModel ? 'left-[16px]' : 'left-[2px]'
                    }`}
                  />
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleLayer('trolleyRamp')}
                data-testid="toggle-trolley-ramp"
                className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-[10px] hover:bg-white/[0.06] cursor-pointer transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Zap className={`w-3.5 h-3.5 shrink-0 ${layers.trolleyRamp ? 'text-[#F59E0B]' : 'text-[#94A3B8]'}`} />
                  <div className="text-left">
                    <div className="text-[12px] font-medium text-[#F1F5F9]">Trolley-Assist Ramp</div>
                    <div className="text-[10px] text-[#94A3B8]">RT-01 overhead catenary &amp; substation</div>
                  </div>
                </div>
                <span
                  className={`relative w-8 h-[18px] rounded-full transition-colors shrink-0 ${
                    layers.trolleyRamp ? 'bg-[#D97706]' : 'bg-white/[0.14]'
                  }`}
                >
                  <span
                    className={`absolute top-[2px] w-[14px] h-[14px] rounded-full bg-white shadow transition-all ${
                      layers.trolleyRamp ? 'left-[16px]' : 'left-[2px]'
                    }`}
                  />
                </span>
              </button>
            </div>

            {/* GIS & Spatial Layers */}
            <div className="text-[11px] font-medium text-[#8E8E93] px-2.5 mb-1">
              Spatial Layers
            </div>
            <div className="space-y-0.5 max-h-[228px] overflow-y-auto dt-scroll pr-0.5">
              {LAYER_META.filter((l) => l.key !== 'blockModel' && l.key !== 'trolleyRamp').map((layer) => {
                const active = layers[layer.key];
                return (
                  <button
                    key={layer.key}
                    type="button"
                    onClick={() => toggleLayer(layer.key)}
                    className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[9px] text-left cursor-pointer hover:bg-white/[0.06] transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: active ? layer.color : '#475569' }}
                      />
                      <div className="min-w-0">
                        <div className={`text-[11.5px] font-medium truncate ${active ? 'text-[#F1F5F9]' : 'text-[#94A3B8]'}`}>
                          {layer.label}
                        </div>
                        <div className="text-[10px] text-[#64748B] truncate">{layer.legend}</div>
                      </div>
                    </div>
                    <span
                      className={`relative w-7 h-4 rounded-full transition-colors shrink-0 ${
                        active ? 'bg-[#0071E3]' : 'bg-white/[0.12]'
                      }`}
                    >
                      <span
                        className={`absolute top-[2px] w-3 h-3 rounded-full bg-white shadow transition-all ${
                          active ? 'left-[14px]' : 'left-[2px]'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {activePopover === 'events' && (
          <motion.div
            key="popover-events"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[364px] max-w-[94vw] bg-[#161D26]/92 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08]">
              <div className="flex items-center gap-2">
                <Activity className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span className="text-[12px] font-semibold text-[#F1F5F9]">Live Events</span>
              </div>
              {activeHazardCount > 0 && (
                <button
                  type="button"
                  onClick={clearAllHazards}
                  className="text-[10.5px] text-[#93C5FD] hover:underline cursor-pointer"
                >
                  Clear Hazards
                </button>
              )}
            </div>

            <div className="px-3.5 py-2.5 border-b border-white/[0.06] bg-white/[0.02]">
              <div className="text-[10px] font-medium text-[#94A3B8] mb-1.5">Inject Event (Silent Visual Alert)</div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'rain_squall' as const, label: 'Rain Squall' },
                  { id: 'rockfall' as const, label: 'Rockfall' },
                  { id: 'breakdown' as const, label: 'Breakdown' },
                  { id: 'queue_surge' as const, label: 'Queue Surge' },
                  { id: 'clear_all' as const, label: 'Restore All' },
                ].map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => injectLiveEvent(act.id)}
                    className={`px-2.5 py-1 rounded-[8px] text-[11px] font-medium border cursor-pointer transition-colors ${
                      act.id === 'clear_all'
                        ? 'bg-[#14532D]/40 border-[#16A34A]/50 text-[#86EFAC] hover:bg-[#14532D]/70'
                        : 'bg-white/[0.06] border-white/[0.08] text-[#E2E8F0] hover:bg-white/[0.12]'
                    }`}
                  >
                    {act.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[220px] overflow-y-auto dt-scroll divide-y divide-white/[0.06]">
              {liveEvents.map((ev) => (
                <div key={ev.id} className="px-3.5 py-2 text-[11.5px]">
                  <div className="flex items-center justify-between font-mono text-[10px] mb-0.5">
                    <span className="inline-flex items-center gap-1.5">
                      <span
                        className={
                          ev.severity === 'critical'
                            ? 'text-[#F87171]'
                            : ev.severity === 'warning'
                              ? 'text-[#FBBF24]'
                              : 'text-[#93C5FD]'
                        }
                      >
                        {ev.category}
                      </span>
                      {ev.unitId && <span className="text-[#D2D2D7]">{ev.unitId}</span>}
                    </span>
                    <span className="text-[#7C8997]">{ev.time}</span>
                  </div>
                  <div className="text-[#D2D2D7] leading-snug">{ev.message}</div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {activePopover === 'radio' && (
          <motion.div
            key="popover-radio"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[332px] max-w-[92vw] bg-[#161D26]/92 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08]">
              <button
                type="button"
                onClick={() => setActivePopover('graphics')}
                className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-[#93C5FD] hover:text-white cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                <span>Settings</span>
              </button>
              <span className="text-[12px] font-semibold text-[#F1F5F9]">Dispatch Radio Log</span>
              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="text-[#94A3B8] hover:text-white cursor-pointer"
                aria-label="Close dispatch log"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-[240px] overflow-y-auto dt-scroll divide-y divide-white/[0.06]">
              {radioEvents.map((ev) => (
                <div key={ev.id} className="px-3.5 py-2 text-[11.5px]">
                  <div className="flex items-center justify-between font-mono text-[10px] mb-0.5">
                    <span
                      className={
                        ev.tone === 'warn'
                          ? 'text-[#FBBF24]'
                          : ev.tone === 'ok'
                            ? 'text-[#4ADE80]'
                            : 'text-[#93C5FD]'
                      }
                    >
                      {ev.unitId}
                    </span>
                    <span className="text-[#7C8997]">{ev.time}</span>
                  </div>
                  <div className="text-[#D2D2D7] leading-snug">{ev.event}</div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {activePopover === 'graphics' && (
          <motion.div
            key="popover-graphics"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            data-testid="popover-graphics"
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[280px] max-w-[92vw] bg-[#161D26]/92 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold tracking-[-0.01em] text-[#F1F5F9]">Display &amp; Logs</span>
              <span className="text-[10.5px] font-mono text-[#94A3B8] capitalize">{graphicsQuality}</span>
            </div>
            <div className="space-y-1.5">
              <div className="text-[10.5px] font-medium text-[#94A3B8]">Rendering Quality</div>
              <div className="grid grid-cols-3 gap-1 bg-white/[0.05] p-0.5 rounded-[10px] border border-white/[0.06]">
                {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setGraphicsQuality(q)}
                    className={`h-8 rounded-[8px] text-[11.5px] font-medium capitalize cursor-pointer transition-all ${
                      graphicsQuality === q
                        ? 'bg-[#0071E3] text-white shadow-sm'
                        : 'text-[#D2D2D7] hover:bg-white/[0.07]'
                    }`}
                  >
                    {q}
                  </button>
                ))}
              </div>
              <p className="text-[10.5px] text-[#7C8997] leading-relaxed pt-0.5">
                Terrain strata, headlights, and dust plumes adapt to GPU capability.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActivePopover('radio')}
              aria-label="Dispatch radio log"
              className="w-full flex items-center justify-between px-2.5 h-9 rounded-[10px] bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] text-[11.5px] font-medium text-[#E2E8F0] cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-2">
                <Radio className="w-3.5 h-3.5 text-[#93C5FD]" />
                <span>Dispatch Radio Log</span>
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-[#94A3B8]" />
            </button>
          </motion.div>
        )}

        {activePopover === 'fleet' && (
          <motion.div
            key="popover-fleet"
            initial={{ opacity: 0, y: 8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute bottom-[68px] left-1/2 -translate-x-1/2 z-30 w-[316px] max-w-[92vw] bg-[#161D26]/92 backdrop-blur-xl border border-white/[0.12] rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.5)] overflow-hidden"
          >
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.08]">
              <span className="text-[12px] font-semibold text-[#F1F5F9]">Equipment</span>
              <span className="text-[10.5px] font-mono text-[#94A3B8]">{fleet.length} units</span>
            </div>
            <div className="max-h-[248px] overflow-y-auto dt-scroll divide-y divide-white/[0.05]">
              {fleet.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setSelectedEquipmentId(u.id);
                    setSelectedZoneId(null);
                    setSelectedSegment(null);
                    setActivePopover(null);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2 text-left text-[12px] cursor-pointer transition-colors ${
                    selectedEquipmentId === u.id
                      ? 'bg-[#0071E3]/25 text-white'
                      : 'hover:bg-white/[0.06] text-[#D2D2D7]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-[#F1F5F9]">{u.id}</span>
                    <span className="text-[#7C8997] truncate">{u.model}</span>
                  </div>
                  <span className="font-mono text-[10.5px] text-[#94A3B8] shrink-0">
                    {heldUnitIds.includes(u.id) ? 'Held' : STATUS_LABELS[u.status]}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimal Apple-Style Floating Frosted Dock (mobile-safe, zero scrollbar) */}
      <div className="absolute bottom-[72px] md:bottom-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-1rem)]">
        {!dockExpanded ? (
          <motion.button
            type="button"
            initial={{ opacity: 0, scale: 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            onClick={() => setDockExpanded(true)}
            aria-label="Show Controls"
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-[#161D26]/82 backdrop-blur-xl border border-white/[0.12] text-[11.5px] font-medium text-[#E2E8F0] hover:bg-[#1E2733]/90 shadow-[0_10px_30px_rgba(0,0,0,0.4)] cursor-pointer transition-colors"
          >
            <ChevronUp className="w-3.5 h-3.5 text-[#94A3B8]" />
            <span>Controls</span>
          </motion.button>
        ) : (
          <div
            data-testid="twin-control-dock"
            className="flex flex-nowrap justify-center items-center gap-0.5 sm:gap-1 bg-[#161D26]/86 backdrop-blur-xl border border-white/[0.12] rounded-full px-1.5 sm:px-2 py-1 sm:py-1.5 shadow-[0_14px_40px_rgba(0,0,0,0.48)]"
          >
            {/* Primary Play / Pause */}
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
              title={isPlaying ? 'Pause simulation' : 'Play simulation'}
              className="w-7 h-7 sm:w-8 sm:h-8 flex items-center justify-center rounded-full bg-[#0071E3] hover:bg-[#3B82F6] text-white cursor-pointer transition-colors shrink-0"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />}
            </button>

            {/* Playback Speed & Reset popover trigger */}
            <button
              type="button"
              onClick={() => togglePopover('playback')}
              data-testid="dock-playback-btn"
              aria-expanded={activePopover === 'playback'}
              title="Playback speed, clock, and reset"
              className={`h-7 sm:h-8 px-1.5 sm:px-2.5 rounded-full font-mono text-[10.5px] sm:text-[11px] font-medium tabular-nums cursor-pointer transition-colors shrink-0 ${
                activePopover === 'playback'
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              {simSpeed}×
            </button>

            <div className="hidden sm:block w-px h-5 bg-white/[0.10] mx-0.5 shrink-0" aria-hidden="true" />

            {/* Environment (Lighting + Weather) */}
            <button
              type="button"
              onClick={() => togglePopover('environment')}
              data-testid="dock-environment-btn"
              aria-expanded={activePopover === 'environment'}
              aria-label="Environment settings"
              title={`Environment (${activeLightingOption.label} · ${weatherMeta.label})`}
              className={`relative w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                activePopover === 'environment'
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <ActiveLightingIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {weatherMode !== 'clear' && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
              )}
            </button>

            {/* Camera Viewpoint */}
            <button
              type="button"
              onClick={() => togglePopover('camera')}
              data-testid="dock-camera-btn"
              aria-expanded={activePopover === 'camera'}
              aria-label="Camera viewpoints"
              title={`Camera (${activeCameraLabel})`}
              className={`w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                activePopover === 'camera'
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Camera className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Quick Pan / Free-Move Toggle (trackpad friendly) */}
            <button
              type="button"
              onClick={() => {
                setPlacementMode(false);
                setDragMode((m) => (m === 'pan' ? 'orbit' : 'pan'));
              }}
              data-testid="dock-pan-btn"
              aria-pressed={dragMode === 'pan'}
              aria-label={dragMode === 'pan' ? 'Switch left-drag to orbit' : 'Switch left-drag to free pan'}
              title={dragMode === 'pan' ? 'Free Pan active (click for Orbit)' : 'Free Pan mode (left-drag glides anywhere)'}
              className={`w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                dragMode === 'pan' && !placementMode
                  ? 'bg-[#0071E3] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Hand className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Live Click-to-Place Spatial Node Tool */}
            {!isSharedReadOnly && activeProject && (
              <button
                type="button"
                onClick={() => setPlacementMode((p) => !p)}
                data-testid="dock-place-node-btn"
                aria-pressed={placementMode}
                aria-label={placementMode ? 'Cancel 3D node placement' : 'Place spatial node in 3D'}
                title={placementMode ? 'Click terrain to place node' : 'Place spatial node directly on terrain'}
                className={`w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                  placementMode
                    ? 'bg-[#10B981] text-white'
                    : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            )}

            {/* Layers & Overlays (includes Labels, Ore Blocks, Trolley Ramp) */}
            <button
              type="button"
              onClick={() => togglePopover('layers')}
              data-testid="dock-layers-btn"
              aria-expanded={activePopover === 'layers'}
              aria-label="Layers and overlays"
              title={`Layers & Overlays (${activeLayerCount} active)`}
              className={`relative inline-flex items-center justify-center gap-0.5 sm:gap-1 h-7 sm:h-8 px-1.5 sm:px-2.5 rounded-full cursor-pointer transition-colors shrink-0 ${
                activePopover === 'layers'
                  ? 'bg-white/[0.16] text-white'
                  : layers.trolleyRamp || layers.blockModel
                    ? 'bg-[#D97706]/20 text-[#FDE68A] hover:bg-[#D97706]/30'
                    : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Layers className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="text-[10px] sm:text-[11px] font-mono tabular-nums">{activeLayerCount}</span>
            </button>

            <div className="hidden sm:block w-px h-5 bg-white/[0.10] mx-0.5 shrink-0" aria-hidden="true" />

            {/* Fleet Units */}
            <button
              type="button"
              onClick={() => togglePopover('fleet')}
              data-testid="dock-fleet-btn"
              aria-expanded={activePopover === 'fleet'}
              aria-label="Equipment fleet"
              title="Select equipment unit"
              className={`w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                activePopover === 'fleet'
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Truck className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            {/* Live Events & Hazard Injector */}
            <button
              type="button"
              onClick={() => togglePopover('events')}
              data-testid="dock-events-btn"
              aria-expanded={activePopover === 'events'}
              aria-label="Live simulation events"
              title="Live events and hazard injector"
              className={`relative w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                activePopover === 'events'
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              {criticalEventCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[#F59E0B]" aria-hidden="true" />
              )}
            </button>

            {/* Display Settings & Radio Log */}
            <button
              type="button"
              onClick={() => togglePopover('graphics')}
              data-testid="dock-settings-btn"
              aria-expanded={activePopover === 'graphics' || activePopover === 'radio'}
              aria-label="Display settings and radio log"
              title="Rendering quality & dispatch radio log"
              className={`w-7 h-7 sm:w-9 sm:h-8 flex items-center justify-center rounded-full cursor-pointer transition-colors shrink-0 ${
                activePopover === 'graphics' || activePopover === 'radio'
                  ? 'bg-white/[0.16] text-white'
                  : 'text-[#D2D2D7] hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </button>

            <div className="hidden sm:block w-px h-5 bg-white/[0.10] mx-0.5 shrink-0" aria-hidden="true" />

            {/* Collapse Dock */}
            <button
              type="button"
              onClick={() => {
                setDockExpanded(false);
                setActivePopover(null);
              }}
              aria-label="Hide Controls"
              title="Collapse dock"
              className="w-6 h-7 sm:w-7 sm:h-8 flex items-center justify-center rounded-full text-[#94A3B8] hover:text-white hover:bg-white/[0.08] cursor-pointer transition-colors shrink-0"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
