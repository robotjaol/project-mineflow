import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Hand,
  Layers,
  Moon,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Sunset,
  Tag,
  Truck,
  X,
} from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { MATERIAL_LABELS, STATUS_LABELS } from '../../simulation/engine';
import type { CameraMode, GraphicsQuality, LightingMode, SpatialLayerState } from '../../types/mine';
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

const LAYER_META: { key: keyof SpatialLayerState; label: string; color: string; legend: string }[] = [
  { key: 'routes', label: 'Haul Routes & Flow', color: '#3B82F6', legend: 'Active corridors & animated arrows' },
  { key: 'gisGrid', label: 'GIS UTM Survey Grid', color: '#38BDF8', legend: '30m draped grid + North datum' },
  { key: 'elevation', label: 'Elevation Contours', color: '#60A5FA', legend: 'Major & minor bench datum lines' },
  { key: 'drillBlast', label: 'Drill & Blast Pattern', color: '#F59E0B', legend: 'Active 6×5 blasthole collars' },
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

  const [dockExpanded, setDockExpanded] = useState(true);
  const [activePopover, setActivePopover] = useState<'layers' | 'graphics' | 'fleet' | 'radio' | null>(null);

  const selectedUnit = selectedEquipmentId ? fleet.find((u) => u.id === selectedEquipmentId) ?? null : null;
  const selectedZone = selectedZoneId ? zones.find((z) => z.id === selectedZoneId) ?? null : null;
  const excavators = fleet.filter((u) => u.type === 'excavator');

  const activeLayerCount = Object.values(layers).filter(Boolean).length;

  return (
    <div className="relative w-full h-full bg-[#11161C] text-[#EDF2F7] overflow-hidden select-none">
      {/* Unobstructed full-bleed 3D WebGL viewport */}
      <MineScene3D
        fleet={fleet}
        routes={routes}
        zones={zones}
        benchCount={config.benchCount}
        isPlaying={isPlaying}
        simSpeed={simSpeed}
        cameraMode={cameraMode}
        lightingMode={lightingMode}
        layers={layers}
        graphicsQuality={graphicsQuality}
        showLabels3D={showLabels3D}
        heldUnitIds={heldUnitIds}
        selectedEquipmentId={selectedEquipmentId}
        selectedZoneId={selectedZoneId}
        onSelectEquipment={setSelectedEquipmentId}
        onSelectZone={setSelectedZoneId}
        onSelectSegment={setSelectedSegment}
        onSimTick={(dm) => setSimTimeMinutes((simTimeMinutes + dm) % 720)}
      />

      {/* Minimal Top-Left Workspace Title */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 flex flex-col gap-1 max-w-[calc(100vw-2rem)]">
        <div className="inline-flex items-center gap-2 bg-[#19212A]/95 border border-[#303B47] rounded-[8px] px-3 py-1.5 pointer-events-auto">
          <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[#EDF2F7] whitespace-nowrap">
            3D Mine Digital Twin
          </span>
          <span className="text-[#4B5866]" aria-hidden="true">·</span>
          <span className="text-[11.5px] font-mono tabular-nums text-[#A8B3BF] whitespace-nowrap">
            {snapshot.tonnesPerHour.toLocaleString()} t/h
          </span>
          <span className="text-[#4B5866] hidden sm:inline" aria-hidden="true">·</span>
          <span className="text-[11.5px] font-mono text-[#93C5FD] hidden sm:inline whitespace-nowrap">
            {appliedOptimized ? 'Optimized' : 'Baseline'}
          </span>
          <span className="text-[#4B5866] hidden md:inline" aria-hidden="true">·</span>
          <span className="text-[11px] font-mono text-[#A8B3BF] hidden md:inline capitalize">
            {lightingMode}
          </span>
        </div>
        <div className="text-[11px] font-mono text-[#8B96A3] pl-1 hidden sm:block">
          Click unit, bench zone, or haul road segment · Press L for labels · Drag to orbit
        </div>
      </div>

      {/* Contextual Inspector Drawer (Equipment / Zone / Haul Segment) */}
      <AnimatePresence>
        {(selectedUnit || selectedZone || selectedSegment) && (
          <motion.aside
            initial={{ opacity: 0, x: 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 16 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="absolute top-4 right-4 z-20 w-[308px] max-w-[calc(100vw-2rem)] bg-[#19212A]/96 border border-[#303B47] rounded-[10px] overflow-hidden shadow-2xl"
          >
            {selectedUnit && (
              <>
                <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#303B47]">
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
                    className="p-1 rounded hover:bg-[#202A35] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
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
                        {selectedUnit.payloadTonnes} / {selectedUnit.capacityTonnes} t
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Speed</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {selectedUnit.speedKmh.toFixed(1)} km/h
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
                        {selectedUnit.fuelRateLph.toFixed(1)} L/h
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Health Score</div>
                      <div className="font-mono tabular-nums text-[#EDF2F7] mt-0.5">
                        {selectedUnit.healthScore} / 100
                      </div>
                    </div>
                  </div>

                  {/* Interactive 1:1 Dispatch Controls for Haul Trucks */}
                  {selectedUnit.type === 'truck' && (
                    <div className="pt-2.5 border-t border-[#303B47] space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="twin-reassign" className="text-[11px] text-[#A8B3BF]">
                          Dispatch shovel
                        </label>
                        <select
                          id="twin-reassign"
                          value={selectedUnit.assignedExcavatorId ?? ''}
                          onChange={(e) => reassignTruck(selectedUnit.id, e.target.value)}
                          className="h-7 px-2 rounded-[6px] bg-[#11161C] border border-[#303B47] text-[11.5px] font-mono text-[#93C5FD] cursor-pointer"
                        >
                          {excavators.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.id} ({ex.benchLevel})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="pt-1 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraMode('tracking')}
                      className="flex-1 h-7 rounded-[6px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11.5px] font-medium cursor-pointer transition-colors"
                    >
                      Track Cam
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleUnitHold(selectedUnit.id)}
                      className={`flex-1 h-7 rounded-[6px] border text-[11.5px] font-medium cursor-pointer inline-flex items-center justify-center gap-1 transition-colors ${
                        heldUnitIds.includes(selectedUnit.id)
                          ? 'bg-[#D97706] border-[#F59E0B] text-white'
                          : 'bg-[#202A35] hover:bg-[#2A3746] border-[#303B47] text-[#EDF2F7]'
                      }`}
                    >
                      <Hand className="w-3 h-3" />
                      <span>{heldUnitIds.includes(selectedUnit.id) ? 'Release' : 'Hold'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveModule('fleet')}
                      className="px-2.5 h-7 rounded-[6px] bg-[#202A35] hover:bg-[#2A3746] border border-[#303B47] text-[#EDF2F7] text-[11.5px] font-medium cursor-pointer"
                    >
                      Detail
                    </button>
                  </div>
                </div>
              </>
            )}

            {selectedZone && !selectedUnit && (
              <>
                <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#303B47]">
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
                    className="p-1 rounded hover:bg-[#202A35] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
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
                        {selectedZone.throughputTph.toLocaleString()} t/h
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
                <div className="flex items-start justify-between gap-2 px-4 py-3 border-b border-[#303B47]">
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
                    className="p-1 rounded hover:bg-[#202A35] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="px-4 py-3 space-y-2.5 text-[12px]">
                  <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Length</div>
                      <div className="font-mono text-[#EDF2F7]">{selectedSegment.lengthM} m</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Grade</div>
                      <div className="font-mono text-[#EDF2F7]">
                        {selectedSegment.gradePct > 0 ? '+' : ''}{selectedSegment.gradePct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Rolling Resistance</div>
                      <div className="font-mono text-[#EDF2F7]">{selectedSegment.rollingResistancePct}%</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Speed Limit</div>
                      <div className="font-mono text-[#EDF2F7]">{selectedSegment.speedLimitKmh} km/h</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Roughness (IRI)</div>
                      <div className="font-mono text-[#EDF2F7]">{selectedSegment.surfaceIri} m/km</div>
                    </div>
                    <div>
                      <div className="text-[10.5px] text-[#7C8997]">Risk Level</div>
                      <StatusText
                        dark
                        label={selectedSegment.riskLevel}
                        tone={selectedSegment.riskLevel === 'High' ? 'critical' : selectedSegment.riskLevel === 'Moderate' ? 'warning' : 'ok'}
                      />
                    </div>
                  </div>
                  <div className="pt-2 border-t border-[#303B47] font-mono text-[10.5px] text-[#8B96A3] space-y-0.5">
                    <div>Start: {selectedSegment.utmStart}</div>
                    <div>End: {selectedSegment.utmEnd}</div>
                  </div>
                </div>
              </>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Dock Popovers */}
      <AnimatePresence>
        {activePopover === 'layers' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[82px] left-1/2 -translate-x-1/2 z-30 w-[332px] max-w-[92vw] bg-[#19212A] border border-[#303B47] rounded-[10px] shadow-2xl p-3.5"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12.5px] font-semibold text-[#EDF2F7]">GIS &amp; Spatial Layers</span>
              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                aria-label="Close layers menu"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1 max-h-[290px] overflow-y-auto dt-scroll pr-1">
              {LAYER_META.map((layer) => {
                const active = layers[layer.key];
                return (
                  <button
                    key={layer.key}
                    type="button"
                    onClick={() => toggleLayer(layer.key)}
                    className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-[7px] text-left cursor-pointer border transition-colors ${
                      active
                        ? 'bg-[#202A35] border-[#3B82F6]/60 text-[#EDF2F7]'
                        : 'bg-transparent border-transparent text-[#A8B3BF] hover:bg-[#202A35]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: active ? layer.color : '#475569' }}
                      />
                      <div className="min-w-0">
                        <div className="text-[12px] font-medium truncate">{layer.label}</div>
                        <div className="text-[10.5px] text-[#7C8997] truncate">{layer.legend}</div>
                      </div>
                    </div>
                    <span className={`text-[10.5px] font-mono ${active ? 'text-[#93C5FD]' : 'text-[#64748B]'}`}>
                      {active ? 'ON' : 'OFF'}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}

        {activePopover === 'radio' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[82px] left-1/2 -translate-x-1/2 z-30 w-[340px] max-w-[92vw] bg-[#19212A] border border-[#303B47] rounded-[10px] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#303B47]">
              <span className="text-[12.5px] font-semibold text-[#EDF2F7]">Dispatch Radio Log</span>
              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                aria-label="Close dispatch log"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-[240px] overflow-y-auto dt-scroll divide-y divide-[#26303B]">
              {radioEvents.map((ev) => (
                <div key={ev.id} className="px-3.5 py-2 text-[11.5px]">
                  <div className="flex items-center justify-between font-mono text-[10.5px] mb-0.5">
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
                  <div className="text-[#CBD5E1] leading-snug">{ev.event}</div>
                </div>
              ))}
            </div>
          </motion.div>
        )}

        {activePopover === 'graphics' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[82px] left-1/2 -translate-x-1/2 z-30 w-[280px] max-w-[92vw] bg-[#19212A] border border-[#303B47] rounded-[10px] shadow-2xl p-3.5"
          >
            <div className="flex items-center justify-between mb-3">
              <span className="text-[12.5px] font-semibold text-[#EDF2F7]">Rendering &amp; Atmosphere</span>
              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                aria-label="Close graphics settings"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <div className="text-[11px] text-[#A8B3BF] mb-1.5">Graphics quality</div>
                <div className="grid grid-cols-3 gap-1 bg-[#11161C] p-0.5 rounded-[7px] border border-[#303B47]">
                  {(['low', 'medium', 'high'] as GraphicsQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setGraphicsQuality(q)}
                      className={`py-1 rounded-[5px] text-[11.5px] font-medium capitalize cursor-pointer ${
                        graphicsQuality === q
                          ? 'bg-[#2563EB] text-white'
                          : 'text-[#A8B3BF] hover:text-[#EDF2F7]'
                      }`}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-[11px] text-[#7C8997] leading-relaxed">
                Terrain strata, hydraulic kinematics, headlight cones, and dust plumes adapt automatically to GPU capability.
              </div>
            </div>
          </motion.div>
        )}

        {activePopover === 'fleet' && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.16 }}
            className="absolute bottom-[82px] left-1/2 -translate-x-1/2 z-30 w-[320px] max-w-[92vw] bg-[#19212A] border border-[#303B47] rounded-[10px] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#303B47]">
              <span className="text-[12.5px] font-semibold text-[#EDF2F7]">Select Equipment ({fleet.length})</span>
              <button
                type="button"
                onClick={() => setActivePopover(null)}
                className="text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
                aria-label="Close fleet selector"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="max-h-[240px] overflow-y-auto dt-scroll divide-y divide-[#26303B]">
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
                      ? 'bg-[#2563EB]/20 text-[#EDF2F7]'
                      : 'hover:bg-[#202A35] text-[#CBD5E1]'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono font-semibold text-[#EDF2F7]">{u.id}</span>
                    <span className="text-[#7C8997] truncate">{u.model}</span>
                  </div>
                  <span className="font-mono text-[11px] text-[#A8B3BF] shrink-0">
                    {heldUnitIds.includes(u.id) ? 'Held' : STATUS_LABELS[u.status]}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Unified Collapsible Single-Row Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
        <button
          type="button"
          onClick={() => {
            setDockExpanded((v) => !v);
            setActivePopover(null);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-t-[7px] bg-[#19212A] border border-b-0 border-[#303B47] text-[10.5px] font-medium text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
        >
          {dockExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
          <span>{dockExpanded ? 'Hide Controls' : 'Show Controls'}</span>
        </button>

        {dockExpanded && (
          <div className="flex flex-nowrap items-center gap-1 sm:gap-1.5 overflow-x-auto max-w-[calc(100vw-20px)] bg-[#19212A]/96 border border-[#303B47] rounded-[10px] px-2 sm:px-2.5 py-1.5 shadow-2xl">
            {/* Playback */}
            <div className="flex items-center gap-1 pr-2 border-r border-[#303B47] shrink-0">
              <button
                type="button"
                onClick={() => setIsPlaying(!isPlaying)}
                aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-[#2563EB] hover:bg-[#1D4ED8] text-white cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={resetSimulation}
                aria-label="Reset simulation"
                className="w-7 h-7 flex items-center justify-center rounded-[6px] bg-[#202A35] hover:bg-[#2A3746] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <select
                aria-label="Simulation speed"
                value={simSpeed}
                onChange={(e) => setSimSpeed(Number(e.target.value))}
                className="h-7 px-1 rounded-[6px] bg-[#11161C] border border-[#303B47] text-[11px] font-mono text-[#EDF2F7] cursor-pointer"
              >
                <option value={0.5}>0.5×</option>
                <option value={1}>1×</option>
                <option value={2}>2×</option>
                <option value={4}>4×</option>
              </select>
              <span className="hidden xl:inline font-mono text-[11px] tabular-nums text-[#A8B3BF] pl-1 w-10">
                {formatShiftTime(simTimeMinutes)}
              </span>
            </div>

            {/* Day / Dusk / Night Lighting Selector */}
            <div className="flex items-center gap-0.5 pr-2 border-r border-[#303B47] shrink-0" role="group" aria-label="Lighting mode">
              {LIGHTING_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = lightingMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLightingMode(opt.id)}
                    title={`${opt.label} lighting`}
                    aria-label={`${opt.label} lighting`}
                    className={`inline-flex items-center gap-1 px-1.5 h-7 rounded-[6px] text-[11px] font-medium cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#A8B3BF] hover:bg-[#202A35] hover:text-[#EDF2F7]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden lg:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Camera Modes */}
            <div className="flex items-center gap-1 pr-2 border-r border-[#303B47] shrink-0">
              <Camera className="w-3.5 h-3.5 text-[#7C8997] mr-0.5 hidden xl:block" />
              {CAMERA_MODES.slice(0, 4).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCameraMode(m.id)}
                  className={`px-2 h-7 rounded-[6px] text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    cameraMode === m.id
                      ? 'bg-[#2563EB] text-white'
                      : 'text-[#A8B3BF] hover:bg-[#202A35] hover:text-[#EDF2F7]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {/* Labels, Layers, Units, Radio, Graphics */}
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowLabels3D(!showLabels3D)}
                aria-label="Toggle 3D unit labels"
                title="Toggle 3D unit labels (L)"
                className={`inline-flex items-center gap-1 px-2 h-7 rounded-[6px] text-[11px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                  showLabels3D
                    ? 'bg-[#2563EB]/25 border-[#3B82F6] text-[#93C5FD]'
                    : 'bg-[#202A35] border-[#303B47] text-[#A8B3BF] hover:text-[#EDF2F7]'
                }`}
              >
                <Tag className="w-3 h-3" />
                <span className="hidden md:inline">Labels</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePopover((p) => (p === 'layers' ? null : 'layers'))}
                className={`inline-flex items-center gap-1 px-2 h-7 rounded-[6px] text-[11px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                  activePopover === 'layers'
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#202A35] border-[#303B47] text-[#EDF2F7] hover:bg-[#2A3746]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Layers ({activeLayerCount})</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePopover((p) => (p === 'fleet' ? null : 'fleet'))}
                className={`inline-flex items-center gap-1 px-2 h-7 rounded-[6px] text-[11px] font-medium whitespace-nowrap cursor-pointer border transition-colors ${
                  activePopover === 'fleet'
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#202A35] border-[#303B47] text-[#EDF2F7] hover:bg-[#2A3746]'
                }`}
              >
                <Truck className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Units</span>
              </button>
              <button
                type="button"
                onClick={() => setActivePopover((p) => (p === 'radio' ? null : 'radio'))}
                aria-label="Dispatch radio log"
                title="Dispatch radio log"
                className={`inline-flex items-center gap-1 px-2 h-7 rounded-[6px] text-[11px] cursor-pointer border transition-colors ${
                  activePopover === 'radio'
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#202A35] border-[#303B47] text-[#A8B3BF] hover:text-[#EDF2F7]'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setActivePopover((p) => (p === 'graphics' ? null : 'graphics'))}
                aria-label="Rendering settings"
                className={`inline-flex items-center gap-1 px-2 h-7 rounded-[6px] text-[11px] cursor-pointer border transition-colors ${
                  activePopover === 'graphics'
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : 'bg-[#202A35] border-[#303B47] text-[#A8B3BF] hover:text-[#EDF2F7]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCameraMode(cameraMode === 'rim' ? 'firstperson' : 'rim')}
                title="Cycle bench/rim viewpoint"
                aria-label="Cycle inspection viewpoint"
                className="hidden xl:inline-flex items-center gap-1 px-2 h-7 rounded-[6px] bg-[#202A35] border border-[#303B47] text-[11px] text-[#A8B3BF] hover:text-[#EDF2F7] cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
