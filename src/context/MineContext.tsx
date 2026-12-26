import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_HAULAGE_PARAMS,
  DEFAULT_MINE_CONFIG,
  DEFAULT_SCENARIOS,
  buildZonesAndRoutes,
  classifyMaintenanceStatus,
  computeHealthScore,
  computeSnapshot,
  evaluateScenario,
  generateAlerts,
  generateCycleRecords,
  generateFleet,
  generateInitialActivity,
  generatePredictiveForecast,
  generateShiftProduction,
  runHaulageOptimization,
} from '../simulation/engine';
import {
  HAZARD_PRESETS,
  WEATHER_EFFECTS,
  applyOperationalModifiersToSnapshot,
  decodeScenarioShareParam,
} from '../simulation/operations';
import { clearAllStored, loadStored, saveStored } from '../utils/storage';
import type {
  BayDetourTarget,
  CameraMode,
  CycleRecord,
  DispatchAlgorithm,
  DispatchRadioEvent,
  EnvironmentMode,
  EquipmentUnit,
  GraphicsQuality,
  HaulRoute,
  HaulSegmentInfo,
  HaulageOptimizationResult,
  HaulageParams,
  LightingMode,
  LiveOperationalEvent,
  MineConfig,
  ModuleId,
  OperationalAlert,
  OperationalSnapshot,
  OperationalZone,
  OreBlockCell,
  PredictiveForecastPoint,
  RoadHazardKind,
  ScenarioDefinition,
  ScenarioEvaluation,
  ScheduledPmRecord,
  SegmentHazard,
  ShiftProductionPoint,
  SimulationActivity,
  SpatialLayerState,
  WeatherMode,
} from '../types/mine';

export interface ToastItem {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  title: string;
  message?: string;
}

export interface MineContextValue {
  activeModule: ModuleId;
  setActiveModule: (module: ModuleId) => void;
  sidebarExpanded: boolean;
  setSidebarExpanded: (expanded: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  reportOpen: boolean;
  setReportOpen: (open: boolean) => void;

  environmentMode: EnvironmentMode;
  setEnvironmentMode: (mode: EnvironmentMode) => void;
  selectedSite: string;
  setSelectedSite: (site: string) => void;

  // Simulation playback
  isPlaying: boolean;
  setIsPlaying: (playing: boolean) => void;
  simSpeed: number;
  setSimSpeed: (speed: number) => void;
  simTimeMinutes: number; // 0..720 (12-hour shift)
  setSimTimeMinutes: (mins: number) => void;
  resetSimulation: () => void;

  // 3D viewport state
  cameraMode: CameraMode;
  setCameraMode: (mode: CameraMode) => void;
  lightingMode: LightingMode;
  setLightingMode: (mode: LightingMode) => void;
  layers: SpatialLayerState;
  toggleLayer: (key: keyof SpatialLayerState) => void;
  setLayers: React.Dispatch<React.SetStateAction<SpatialLayerState>>;
  graphicsQuality: GraphicsQuality;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  animationIntensity: 'reduced' | 'standard' | 'cinematic';
  setAnimationIntensity: (level: 'reduced' | 'standard' | 'cinematic') => void;
  showLabels3D: boolean;
  setShowLabels3D: (v: boolean) => void;

  // Weather, road hazards, live events & PM scheduler
  weatherMode: WeatherMode;
  setWeatherMode: (mode: WeatherMode) => void;
  segmentHazards: Record<string, SegmentHazard>;
  setSegmentHazard: (segId: string, routeId: string, kind: RoadHazardKind | null) => void;
  clearAllHazards: () => void;
  liveEvents: LiveOperationalEvent[];
  injectLiveEvent: (preset: 'rain_squall' | 'rockfall' | 'breakdown' | 'queue_surge' | 'clear_all') => void;
  scheduledPms: ScheduledPmRecord[];
  scheduleUnitPm: (unitId: string, component: string, windowLabel: string) => void;
  unscheduleUnitPm: (id: string) => void;

  // Autonomous Haulage System (AHS), ore block model & bay detours
  ahsMode: boolean;
  setAhsMode: (enabled: boolean) => void;
  oreCutoffGrade: number;
  setOreCutoffGrade: (grade: number) => void;
  selectedBlock: OreBlockCell | null;
  setSelectedBlock: (block: OreBlockCell | null) => void;
  detourUnits: Record<string, BayDetourTarget>;
  toggleUnitDetour: (unitId: string, target: BayDetourTarget | null) => void;
  executeMitigation: (actionType: 'clear_hazards' | 'enable_ahs' | 'release_holds' | 'apply_opt' | 'clear_weather' | 'enable_tkph_guard') => void;
  ambientTempC: number;
  setAmbientTempC: (tempC: number) => void;
  carbonPriceUsd: number;
  setCarbonPriceUsd: (price: number) => void;
  tkphGovernorEnabled: boolean;
  setTkphGovernorEnabled: (enabled: boolean) => void;

  // Dispatch algorithm & live unit holds
  dispatchAlgorithm: DispatchAlgorithm;
  setDispatchAlgorithm: (alg: DispatchAlgorithm) => void;
  heldUnitIds: string[];
  toggleUnitHold: (unitId: string) => void;
  radioEvents: DispatchRadioEvent[];
  pushRadioEvent: (unitId: string, event: string, tone?: DispatchRadioEvent['tone']) => void;

  // Selection
  selectedEquipmentId: string | null;
  setSelectedEquipmentId: (id: string | null) => void;
  selectedZoneId: string | null;
  setSelectedZoneId: (id: string | null) => void;
  selectedSegment: HaulSegmentInfo | null;
  setSelectedSegment: (seg: HaulSegmentInfo | null) => void;

  // Domain config & optimization
  config: MineConfig;
  updateConfig: (patch: Partial<MineConfig>) => void;
  resetConfig: () => void;
  haulageParams: HaulageParams;
  updateHaulageParams: (patch: Partial<HaulageParams>) => void;
  resetHaulageParams: () => void;
  appliedOptimized: boolean;
  applyOptimizationToTwin: () => void;
  revertToBaseline: () => void;
  resetSavedWorkspace: () => void;

  // Scenarios
  scenarios: ScenarioDefinition[];
  activeScenarioId: string;
  setActiveScenarioId: (id: string) => void;
  addScenario: (scn: Omit<ScenarioDefinition, 'id' | 'isPreset'>) => void;
  deleteScenario: (id: string) => void;
  resetScenarios: () => void;
  scenarioEvaluations: ScenarioEvaluation[];

  // Derived synchronized data model
  zones: OperationalZone[];
  routes: HaulRoute[];
  fleet: EquipmentUnit[];
  reassignTruck: (truckId: string, excavatorId: string) => void;
  optimization: HaulageOptimizationResult;
  shiftProduction: ShiftProductionPoint[];
  cycleRecords: CycleRecord[];
  predictiveForecast: PredictiveForecastPoint[];
  snapshot: OperationalSnapshot;
  baselineSnapshot: OperationalSnapshot;
  alerts: OperationalAlert[];
  acknowledgeAlert: (id: string) => void;
  acknowledgeAllAlerts: () => void;
  activities: SimulationActivity[];
  logActivity: (action: string, module: ModuleId, summary: string) => void;

  // Toasts
  toasts: ToastItem[];
  pushToast: (tone: ToastItem['tone'], title: string, message?: string) => void;
  dismissToast: (id: string) => void;
}

const VALID_MODULES: ModuleId[] = [
  'overview',
  'twin',
  'fleet',
  'haulage',
  'cycle',
  'queues',
  'production',
  'predictive',
  'health',
  'energy',
  'datascience',
  'scenarios',
  'economics',
  'explorer',
  'config',
  'docs',
];

const DEFAULT_LAYERS: SpatialLayerState = {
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
};

const INITIAL_RADIO: DispatchRadioEvent[] = [
  { id: 'RD-1', time: '10:42', unitId: 'EX-02', event: 'Queue reached 2 trucks · recommend routing HT-08 to EX-04', tone: 'warn' },
  { id: 'RD-2', time: '10:41', unitId: 'HT-03', event: 'Completed 4-pass load (186t) · climbing North Ramp', tone: 'ok' },
  { id: 'RD-3', time: '10:40', unitId: 'CR-01', event: 'Primary crusher grizzly clear · feed rate 2,140 t/h', tone: 'info' },
  { id: 'RD-4', time: '10:38', unitId: 'HT-08', event: 'Vibration spike 7.4 mm/s logged · monitor drivetrain', tone: 'warn' },
];

function readInitialModule(): ModuleId {
  if (typeof window === 'undefined') return 'overview';
  const hash = window.location.hash.replace(/^#\/?/, '').trim() as ModuleId;
  return VALID_MODULES.includes(hash) ? hash : 'overview';
}

const MineContext = createContext<MineContextValue | null>(null);

export function MineProvider({ children }: { children: React.ReactNode }) {
  const [activeModule, setActiveModuleState] = useState<ModuleId>(readInitialModule);
  const [sidebarExpanded, setSidebarExpanded] = useState<boolean>(false);
  const [mobileNavOpen, setMobileNavOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [reportOpen, setReportOpen] = useState<boolean>(false);

  const [environmentMode, setEnvironmentMode] = useState<EnvironmentMode>('Simulation');
  const [selectedSite, setSelectedSite] = useState<string>(() =>
    loadStored('selectedSite', 'Kaltim East Pit - Sector B'),
  );

  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [simSpeed, setSimSpeed] = useState<number>(1.0);
  const [simTimeMinutes, setSimTimeMinutes] = useState<number>(282);

  const [cameraMode, setCameraMode] = useState<CameraMode>('orbit');
  const [lightingMode, setLightingMode] = useState<LightingMode>(() =>
    loadStored<LightingMode>('lightingMode', 'dusk'),
  );
  const [layers, setLayers] = useState<SpatialLayerState>(() => ({
    ...DEFAULT_LAYERS,
    ...loadStored<Partial<SpatialLayerState>>('layers', {}),
  }));
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQuality>(() =>
    loadStored<GraphicsQuality>('graphicsQuality', 'high'),
  );
  const [animationIntensity, setAnimationIntensity] = useState<'reduced' | 'standard' | 'cinematic'>(() =>
    loadStored('animationIntensity', 'standard'),
  );
  const [showLabels3D, setShowLabels3D] = useState<boolean>(() =>
    loadStored<boolean>('showLabels3D', true),
  );

  const [weatherMode, setWeatherModeState] = useState<WeatherMode>(() =>
    loadStored<WeatherMode>('weatherMode', 'clear'),
  );
  const [segmentHazards, setSegmentHazards] = useState<Record<string, SegmentHazard>>(() =>
    loadStored<Record<string, SegmentHazard>>('segmentHazards', {}),
  );
  const [liveEvents, setLiveEvents] = useState<LiveOperationalEvent[]>([
    {
      id: 'EVT-INIT-1',
      time: '10:34',
      category: 'Delay',
      severity: 'warning',
      unitId: 'EX-02',
      message: 'East Cut queue exceeded 1.4 min mean wait threshold.',
    },
    {
      id: 'EVT-INIT-2',
      time: '10:38',
      category: 'Breakdown',
      severity: 'warning',
      unitId: 'HT-08',
      message: 'Elevated vibration signature flagged (7.4 mm/s). Monitoring.',
    },
    {
      id: 'EVT-INIT-3',
      time: '10:42',
      category: 'Dispatch',
      severity: 'info',
      message: 'Shift weather nominal (Clear). Full ramp speed limits active.',
    },
  ]);
  const [scheduledPms, setScheduledPms] = useState<ScheduledPmRecord[]>(() =>
    loadStored<ScheduledPmRecord[]>('scheduledPms', []),
  );

  const sharedUrlState = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return decodeScenarioShareParam(params.get('scn'));
  }, []);

  const [ahsMode, setAhsModeState] = useState<boolean>(() =>
    sharedUrlState ? sharedUrlState.ahs : loadStored<boolean>('ahsMode', false),
  );
  const [oreCutoffGrade, setOreCutoffGrade] = useState<number>(() =>
    sharedUrlState ? sharedUrlState.cut : loadStored<number>('oreCutoffGrade', 0.75),
  );
  const [ambientTempC, setAmbientTempC] = useState<number>(() =>
    loadStored<number>('ambientTempC', 41),
  );
  const [carbonPriceUsd, setCarbonPriceUsd] = useState<number>(() =>
    loadStored<number>('carbonPriceUsd', 45),
  );
  const [tkphGovernorEnabled, setTkphGovernorEnabled] = useState<boolean>(() =>
    loadStored<boolean>('tkphGovernorEnabled', false),
  );
  const [selectedBlock, setSelectedBlock] = useState<OreBlockCell | null>(null);
  const [detourUnits, setDetourUnits] = useState<Record<string, BayDetourTarget>>({});

  const [dispatchAlgorithm, setDispatchAlgorithm] = useState<DispatchAlgorithm>(() =>
    loadStored<DispatchAlgorithm>('dispatchAlgorithm', 'dynamic_mf'),
  );
  const [heldUnitIds, setHeldUnitIds] = useState<string[]>([]);
  const [radioEvents, setRadioEvents] = useState<DispatchRadioEvent[]>(INITIAL_RADIO);

  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string | null>(null);
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<HaulSegmentInfo | null>(null);

  const [config, setConfig] = useState<MineConfig>(() => ({
    ...DEFAULT_MINE_CONFIG,
    ...loadStored<Partial<MineConfig>>('config', {}),
  }));
  const [haulageParams, setHaulageParams] = useState<HaulageParams>(() => ({
    ...DEFAULT_HAULAGE_PARAMS,
    ...loadStored<Partial<HaulageParams>>('haulageParams', {}),
  }));
  const [appliedOptimized, setAppliedOptimized] = useState<boolean>(() =>
    loadStored<boolean>('appliedOptimized', false),
  );
  const [truckOverrides, setTruckOverrides] = useState<Record<string, string>>(() =>
    loadStored<Record<string, string>>('truckOverrides', {}),
  );

  const [customScenarios, setCustomScenarios] = useState<ScenarioDefinition[]>(() =>
    loadStored<ScenarioDefinition[]>('customScenarios', []),
  );
  const scenarios = useMemo<ScenarioDefinition[]>(
    () => [...DEFAULT_SCENARIOS, ...customScenarios],
    [customScenarios],
  );
  const [activeScenarioId, setActiveScenarioId] = useState<string>('scn-baseline');

  const [acknowledgedAlertIds, setAcknowledgedAlertIds] = useState<string[]>(() =>
    loadStored<string[]>('ackAlerts', ['ALR-OPT-01']),
  );
  const [activities, setActivities] = useState<SimulationActivity[]>(generateInitialActivity);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Persist user settings cleanly in localStorage
  useEffect(() => { saveStored('selectedSite', selectedSite); }, [selectedSite]);
  useEffect(() => { saveStored('lightingMode', lightingMode); }, [lightingMode]);
  useEffect(() => { saveStored('weatherMode', weatherMode); }, [weatherMode]);
  useEffect(() => { saveStored('segmentHazards', segmentHazards); }, [segmentHazards]);
  useEffect(() => { saveStored('scheduledPms', scheduledPms); }, [scheduledPms]);
  useEffect(() => { saveStored('ahsMode', ahsMode); }, [ahsMode]);
  useEffect(() => { saveStored('oreCutoffGrade', oreCutoffGrade); }, [oreCutoffGrade]);
  useEffect(() => { saveStored('ambientTempC', ambientTempC); }, [ambientTempC]);
  useEffect(() => { saveStored('carbonPriceUsd', carbonPriceUsd); }, [carbonPriceUsd]);
  useEffect(() => { saveStored('tkphGovernorEnabled', tkphGovernorEnabled); }, [tkphGovernorEnabled]);
  useEffect(() => { saveStored('layers', layers); }, [layers]);
  useEffect(() => { saveStored('graphicsQuality', graphicsQuality); }, [graphicsQuality]);
  useEffect(() => { saveStored('animationIntensity', animationIntensity); }, [animationIntensity]);
  useEffect(() => { saveStored('showLabels3D', showLabels3D); }, [showLabels3D]);
  useEffect(() => { saveStored('dispatchAlgorithm', dispatchAlgorithm); }, [dispatchAlgorithm]);
  useEffect(() => { saveStored('config', config); }, [config]);
  useEffect(() => { saveStored('haulageParams', haulageParams); }, [haulageParams]);
  useEffect(() => { saveStored('appliedOptimized', appliedOptimized); }, [appliedOptimized]);
  useEffect(() => { saveStored('truckOverrides', truckOverrides); }, [truckOverrides]);
  useEffect(() => { saveStored('customScenarios', customScenarios); }, [customScenarios]);
  useEffect(() => { saveStored('ackAlerts', acknowledgedAlertIds); }, [acknowledgedAlertIds]);

  const setActiveModule = useCallback((mod: ModuleId) => {
    setActiveModuleState(mod);
    setMobileNavOpen(false);
    if (typeof window !== 'undefined' && window.location.hash !== `#${mod}`) {
      window.history.pushState(null, '', `#${mod}`);
    }
  }, []);

  useEffect(() => {
    const onHash = () => setActiveModuleState(readInitialModule());
    window.addEventListener('hashchange', onHash);
    window.addEventListener('popstate', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('popstate', onHash);
    };
  }, []);

  // Global keyboard shortcuts ('/', Cmd/Ctrl+K, '?', Space, 'L', '1'-'5', Esc)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }

      if (e.key === 'Escape') {
        setSearchOpen(false);
        setHelpOpen(false);
        setReportOpen(false);
        setMobileNavOpen(false);
        return;
      }

      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        setSearchOpen(true);
      } else if (e.key === '?') {
        e.preventDefault();
        setHelpOpen((v) => !v);
      } else if (e.code === 'Space' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'l' && !e.metaKey && !e.ctrlKey) {
        setShowLabels3D((v) => !v);
      } else if (e.key === '1') {
        setActiveModule('overview');
      } else if (e.key === '2') {
        setActiveModule('twin');
      } else if (e.key === '3') {
        setActiveModule('fleet');
      } else if (e.key === '4') {
        setActiveModule('haulage');
      } else if (e.key === '5') {
        setActiveModule('datascience');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveModule]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (tone: ToastItem['tone'], title: string, message?: string) => {
      const id = `tst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, title, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    [],
  );

  const stampClock = useCallback(() => {
    const hrs = 6 + Math.floor((simTimeMinutes % 720) / 60);
    const mins = Math.floor(simTimeMinutes % 60);
    return `${String(hrs % 24).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }, [simTimeMinutes]);

  const logActivity = useCallback(
    (action: string, module: ModuleId, summary: string) => {
      setActivities((prev) => [
        { id: `ACT-${Date.now()}`, timestamp: stampClock(), action, module, summary },
        ...prev.slice(0, 11),
      ]);
    },
    [stampClock],
  );

  const pushRadioEvent = useCallback(
    (unitId: string, event: string, tone: DispatchRadioEvent['tone'] = 'info') => {
      setRadioEvents((prev) => [
        { id: `RD-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, time: stampClock(), unitId, event, tone },
        ...prev.slice(0, 19),
      ]);
    },
    [stampClock],
  );

  const toggleUnitHold = useCallback(
    (unitId: string) => {
      setHeldUnitIds((prev) => {
        const held = prev.includes(unitId);
        pushRadioEvent(
          unitId,
          held ? 'Released from dispatch hold · resuming haul cycle' : 'Placed on manual dispatch hold by engineer',
          held ? 'ok' : 'warn',
        );
        pushToast(held ? 'success' : 'warning', `${unitId} ${held ? 'resumed' : 'held'}`, held ? 'Unit returned to live dispatch circuit.' : 'Unit paused in-place on digital twin.');
        return held ? prev.filter((x) => x !== unitId) : [...prev, unitId];
      });
    },
    [pushRadioEvent, pushToast],
  );

  // Derived deterministic data model
  const { zones: baseZones, routes: baseRoutes } = useMemo(() => buildZonesAndRoutes(), []);

  const optimization = useMemo(
    () => runHaulageOptimization(haulageParams, config, baseRoutes, baseZones),
    [haulageParams, config, baseRoutes, baseZones],
  );

  const routes = useMemo<HaulRoute[]>(() => {
    return baseRoutes.map((rt, idx) => {
      const alloc = optimization.allocations[idx];
      const scale = haulageParams.haulDistanceKm / 3.2;
      const traffic = alloc
        ? appliedOptimized
          ? alloc.optimizedTrucks
          : alloc.baselineTrucks
        : rt.trafficDensity;
      return {
        ...rt,
        distanceKm: Number((rt.distanceKm * scale).toFixed(2)),
        trafficDensity: traffic,
      };
    });
  }, [baseRoutes, optimization.allocations, haulageParams.haulDistanceKm, appliedOptimized]);

  const fleet = useMemo<EquipmentUnit[]>(() => {
    const generated = generateFleet(config, haulageParams, routes, baseZones);
    const allocRouteList: string[] = [];
    if (appliedOptimized) {
      optimization.allocations.forEach((a, idx) => {
        const rt = routes[idx];
        if (rt) {
          for (let k = 0; k < a.optimizedTrucks; k++) allocRouteList.push(rt.id);
        }
      });
    }

    let truckCursor = 0;
    return generated.map((unit) => {
      const health = computeHealthScore(unit.vibrationMmS, unit.coolantTempC, unit.oilConditionPct, config);
      const maintStatus = classifyMaintenanceStatus(health);
      const isHeld = heldUnitIds.includes(unit.id);

      if (unit.type !== 'truck') {
        return {
          ...unit,
          status: isHeld ? 'idle' : unit.status,
          healthScore: health,
          maintenanceStatus: maintStatus,
        };
      }

      const overrideExId = truckOverrides[unit.id];
      let targetRoute = routes.find((r) => r.id === unit.routeId) ?? routes[0];
      if (overrideExId) {
        const rByEx = routes.find((r) => r.excavatorId === overrideExId);
        if (rByEx) targetRoute = rByEx;
      } else if (appliedOptimized && allocRouteList[truckCursor]) {
        const rOpt = routes.find((r) => r.id === allocRouteList[truckCursor]);
        if (rOpt) targetRoute = rOpt;
      }
      truckCursor++;

      return {
        ...unit,
        status: isHeld ? 'idle' : unit.status,
        speedKmh: isHeld ? 0 : unit.speedKmh,
        routeId: targetRoute.id,
        assignedExcavatorId: targetRoute.excavatorId,
        assignedDumpId: targetRoute.toZoneId,
        material: targetRoute.material,
        healthScore: health,
        maintenanceStatus: maintStatus,
      };
    });
  }, [config, haulageParams, routes, baseZones, appliedOptimized, optimization.allocations, truckOverrides, heldUnitIds]);

  const zones = useMemo<OperationalZone[]>(() => {
    return baseZones.map((z) => {
      if (z.kind === 'loading') {
        const assigned = fleet.filter((u) => u.type === 'truck' && routes.find((r) => r.id === u.routeId)?.fromZoneId === z.id);
        const queued = assigned.filter((u) => u.status === 'queued').length;
        const alloc = optimization.allocations.find((a) => a.excavatorId === routes.find((r) => r.fromZoneId === z.id)?.excavatorId);
        const waitMin = alloc
          ? appliedOptimized
            ? alloc.waitTimeMinOptimized
            : alloc.waitTimeMinBaseline
          : z.avgWaitMin;
        const tph = alloc
          ? appliedOptimized
            ? alloc.estimatedTphOptimized
            : alloc.estimatedTphBaseline
          : z.throughputTph;
        return {
          ...z,
          assignedEquipmentCount: assigned.length + 1,
          queueCount: queued,
          avgWaitMin: waitMin,
          throughputTph: tph,
          status: waitMin >= 1.65 ? 'congested' : 'normal',
        };
      }
      if (z.kind === 'dumping' || z.kind === 'stockpile') {
        const assigned = fleet.filter((u) => u.type === 'truck' && u.assignedDumpId === z.id);
        const avgWait = Number(Math.max(0.3, (assigned.length - 3) * 0.38).toFixed(1));
        return {
          ...z,
          assignedEquipmentCount: assigned.length,
          throughputTph: assigned.length * 245,
          queueCount: Math.max(0, Math.floor((assigned.length - 4) / 2)),
          avgWaitMin: avgWait,
          status: avgWait >= 1.4 ? 'congested' : 'normal',
        };
      }
      return z;
    });
  }, [baseZones, fleet, routes, optimization.allocations, appliedOptimized]);

  const shiftProduction = useMemo(
    () => generateShiftProduction(config, haulageParams, optimization),
    [config, haulageParams, optimization],
  );

  const cycleRecords = useMemo(
    () => generateCycleRecords(fleet, routes, haulageParams, config),
    [fleet, routes, haulageParams, config],
  );

  const predictiveForecast = useMemo(
    () => generatePredictiveForecast(shiftProduction, optimization),
    [shiftProduction, optimization],
  );

  const scenarioEvaluations = useMemo(
    () =>
      scenarios.map((s) =>
        evaluateScenario(s, haulageParams, config, routes, zones, optimization.baseline),
      ),
    [scenarios, haulageParams, config, routes, zones, optimization.baseline],
  );

  const rawBaselineSnapshot = useMemo(
    () => computeSnapshot(fleet, shiftProduction, optimization, haulageParams, appliedOptimized),
    [fleet, shiftProduction, optimization, haulageParams, appliedOptimized],
  );

  const baselineSnapshot = useMemo(
    () => applyOperationalModifiersToSnapshot(rawBaselineSnapshot, false, 0, 0, 'clear', false, false),
    [rawBaselineSnapshot],
  );

  const snapshot = useMemo(() => {
    return applyOperationalModifiersToSnapshot(
      rawBaselineSnapshot,
      ahsMode,
      scheduledPms.length,
      heldUnitIds.length,
      weatherMode,
      layers.trolleyRamp,
      tkphGovernorEnabled,
    );
  }, [rawBaselineSnapshot, ahsMode, scheduledPms.length, heldUnitIds.length, weatherMode, layers.trolleyRamp, tkphGovernorEnabled]);

  const rawAlerts = useMemo(
    () => generateAlerts(fleet, zones, routes, config),
    [fleet, zones, routes, config],
  );

  const alerts = useMemo<OperationalAlert[]>(
    () =>
      rawAlerts.map((a) => ({
        ...a,
        acknowledged: a.acknowledged || acknowledgedAlertIds.includes(a.id),
      })),
    [rawAlerts, acknowledgedAlertIds],
  );

  // Actions
  const toggleLayer = useCallback((key: keyof SpatialLayerState) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const updateConfig = useCallback((patch: Partial<MineConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetConfig = useCallback(() => {
    setConfig(DEFAULT_MINE_CONFIG);
    pushToast('info', 'Configuration reset', 'Engineering parameters restored to baseline defaults.');
    logActivity('Config reset', 'config', 'All mine geometry and cost assumptions restored to defaults.');
  }, [pushToast, logActivity]);

  const updateHaulageParams = useCallback((patch: Partial<HaulageParams>) => {
    setHaulageParams((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetHaulageParams = useCallback(() => {
    setHaulageParams(DEFAULT_HAULAGE_PARAMS);
    setAppliedOptimized(false);
    setTruckOverrides({});
    pushToast('info', 'Haulage parameters reset', 'Restored default fleet size and cycle parameters.');
  }, [pushToast]);

  const resetSavedWorkspace = useCallback(() => {
    clearAllStored();
    setSelectedSite('Kaltim East Pit - Sector B');
    setConfig(DEFAULT_MINE_CONFIG);
    setHaulageParams(DEFAULT_HAULAGE_PARAMS);
    setAppliedOptimized(false);
    setTruckOverrides({});
    setCustomScenarios([]);
    setAcknowledgedAlertIds(['ALR-OPT-01']);
    setLayers(DEFAULT_LAYERS);
    setLightingMode('dusk');
    setWeatherModeState('clear');
    setSegmentHazards({});
    setScheduledPms([]);
    setAhsModeState(false);
    setOreCutoffGrade(0.75);
    setAmbientTempC(41);
    setCarbonPriceUsd(45);
    setTkphGovernorEnabled(false);
    setDetourUnits({});
    setSelectedBlock(null);
    setShowLabels3D(true);
    setGraphicsQuality('high');
    setAnimationIntensity('standard');
    setDispatchAlgorithm('dynamic_mf');
    setHeldUnitIds([]);
    pushToast('success', 'Workspace cleared', 'Saved browser settings reset to clean defaults.');
    logActivity('Workspace reset', 'config', 'Cleared localStorage state and restored baseline.');
  }, [pushToast, logActivity]);

  const setWeatherMode = useCallback((mode: WeatherMode) => {
    setWeatherModeState(mode);
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    const eff = WEATHER_EFFECTS[mode];
    const nextEvt: LiveOperationalEvent = {
      id: `EVT-${Date.now()}`,
      time: stamp,
      category: 'Weather',
      severity: mode === 'storm' ? 'critical' : mode === 'rain' ? 'warning' : 'info',
      message: `Weather changed to ${eff.label}. Ramp speed ${Math.round(eff.speedMultiplier * 100)}%, RR +${eff.rrDeltaPct.toFixed(1)}%.`,
    };
    setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
    pushRadioEvent('METEO', `Pit weather set to ${eff.label} (speed ${Math.round(eff.speedMultiplier * 100)}%)`, mode === 'clear' ? 'ok' : 'warn');
  }, [simTimeMinutes, pushRadioEvent]);

  const setSegmentHazard = useCallback((segId: string, routeId: string, kind: RoadHazardKind | null) => {
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    setSegmentHazards((prev) => {
      const next = { ...prev };
      if (!kind) {
        delete next[segId];
      } else {
        const preset = HAZARD_PRESETS[kind];
        next[segId] = {
          segmentId: segId,
          routeId,
          kind,
          speedCapKmh: preset.speedCapKmh,
          rrPenaltyPct: preset.rrPenaltyPct,
          label: preset.label,
          appliedAt: stamp,
        };
      }
      return next;
    });
    if (!kind) {
      const nextEvt: LiveOperationalEvent = {
        id: `EVT-${Date.now()}`,
        time: stamp,
        category: 'Hazard',
        severity: 'info',
        message: `Cleared hazard on haul segment ${segId}. Normal speed resumed.`,
      };
      setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
      pushRadioEvent(segId, 'Road hazard cleared. Normal speed resumed.', 'ok');
    } else {
      const preset = HAZARD_PRESETS[kind];
      const nextEvt: LiveOperationalEvent = {
        id: `EVT-${Date.now()}`,
        time: stamp,
        category: 'Hazard',
        severity: kind === 'rockfall' ? 'critical' : 'warning',
        message: `${preset.label} placed on ${segId}. Temporary speed cap ${preset.speedCapKmh} km/h.`,
      };
      setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
      pushRadioEvent(segId, `${preset.label} active. Cap ${preset.speedCapKmh} km/h.`, 'warn');
    }
  }, [simTimeMinutes, pushRadioEvent]);

  const clearAllHazards = useCallback(() => {
    setSegmentHazards({});
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    const nextEvt: LiveOperationalEvent = {
      id: `EVT-${Date.now()}`,
      time: stamp,
      category: 'Hazard',
      severity: 'info',
      message: 'All active haul road hazards cleared by dispatch.',
    };
    setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
    pushToast('success', 'Hazards cleared', 'All haul road segments restored to normal speed limits.');
  }, [simTimeMinutes, pushToast]);

  const injectLiveEvent = useCallback((preset: 'rain_squall' | 'rockfall' | 'breakdown' | 'queue_surge' | 'clear_all') => {
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    if (preset === 'rain_squall') {
      setWeatherMode('rain');
      pushToast('warning', 'Rain squall injected', 'Wet haul roads and reduced traction active.');
    } else if (preset === 'rockfall') {
      setSegmentHazard('RT-01-S3', 'RT-01', 'rockfall');
      pushToast('warning', 'Rockfall on RT-01-S3', 'Trucks slowed to 12 km/h pending cleanup.');
    } else if (preset === 'breakdown') {
      setHeldUnitIds((prev) => (prev.includes('HT-08') ? prev : [...prev, 'HT-08']));
      const nextEvt: LiveOperationalEvent = {
        id: `EVT-${Date.now()}`,
        time: stamp,
        category: 'Breakdown',
        severity: 'critical',
        unitId: 'HT-08',
        message: 'HT-08 unplanned hydraulic hose failure. Unit held for service crew.',
      };
      setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
      pushRadioEvent('HT-08', 'Hydraulic fault reported. Unit stopped and held.', 'warn');
      pushToast('error', 'Breakdown: HT-08', 'Held on ramp awaiting maintenance crew.');
    } else if (preset === 'queue_surge') {
      setSegmentHazard('RT-02-S1', 'RT-02', 'speed_zone');
      const nextEvt: LiveOperationalEvent = {
        id: `EVT-${Date.now()}`,
        time: stamp,
        category: 'Delay',
        severity: 'warning',
        unitId: 'EX-02',
        message: 'Shovel spotting surge at EX-02. Temporary 20 km/h approach zone active.',
      };
      setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
      pushToast('warning', 'Queue surge active', 'Approach speed cap enabled at EX-02.');
    } else {
      setWeatherModeState('clear');
      setSegmentHazards({});
      setHeldUnitIds([]);
      const nextEvt: LiveOperationalEvent = {
        id: `EVT-${Date.now()}`,
        time: stamp,
        category: 'Dispatch',
        severity: 'info',
        message: 'All simulated delays, weather holds, and hazards cleared.',
      };
      setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
      pushToast('success', 'Pit restored to normal', 'Clear weather, no active hazards, all holds released.');
    }
  }, [simTimeMinutes, setWeatherMode, setSegmentHazard, pushRadioEvent, pushToast]);

  const scheduleUnitPm = useCallback((unitId: string, component: string, windowLabel: string) => {
    const id = `${unitId}-${component.replace(/\s+/g, '-').toLowerCase()}`;
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    setScheduledPms((prev) => {
      if (prev.some((p) => p.id === id)) return prev;
      return [{ id, unitId, component, window: windowLabel, scheduledAt: stamp }, ...prev];
    });
    const nextEvt: LiveOperationalEvent = {
      id: `EVT-${Date.now()}`,
      time: stamp,
      category: 'Maintenance',
      severity: 'info',
      unitId,
      message: `PM scheduled for ${unitId} ${component} (${windowLabel}).`,
    };
    setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
    pushToast('success', 'PM scheduled', `${unitId} ${component} booked for ${windowLabel}.`);
  }, [simTimeMinutes, pushToast]);

  const unscheduleUnitPm = useCallback((id: string) => {
    setScheduledPms((prev) => prev.filter((p) => p.id !== id));
    pushToast('info', 'PM canceled', 'Removed maintenance slot from schedule.');
  }, [pushToast]);

  const setAhsMode = useCallback((enabled: boolean) => {
    setAhsModeState(enabled);
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    const nextEvt: LiveOperationalEvent = {
      id: `EVT-${Date.now()}`,
      time: stamp,
      category: 'Dispatch',
      severity: 'info',
      message: enabled
        ? 'Autonomous Haulage System (AHS) activated. Optimized speed profiles and low fatigue drift active.'
        : 'Reverted haul fleet to manned operator profiles.',
    };
    setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
    pushRadioEvent('AHS', enabled ? 'Autonomous convoy control engaged.' : 'Returned to manual operator control.', enabled ? 'ok' : 'info');
    pushToast(
      enabled ? 'success' : 'info',
      enabled ? 'AHS Mode Enabled' : 'Manned Mode Restored',
      enabled ? 'Optimized ramp speed profiles, tighter convoy spacing, and reduced fatigue active.' : 'Standard manned speed and fatigue profiles restored.',
    );
  }, [simTimeMinutes, pushRadioEvent, pushToast]);

  const toggleUnitDetour = useCallback((unitId: string, target: BayDetourTarget | null) => {
    setDetourUnits((prev) => {
      const next = { ...prev };
      if (!target) delete next[unitId];
      else next[unitId] = target;
      return next;
    });
    const mm = Math.floor(simTimeMinutes) % 1440;
    const stamp = `${String((6 + Math.floor(mm / 60)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
    const label = target === 'fuel' ? 'Fuel Bay' : target === 'workshop' ? 'Workshop Bay' : 'Haul Route';
    const nextEvt: LiveOperationalEvent = {
      id: `EVT-${Date.now()}`,
      time: stamp,
      category: target === 'workshop' ? 'Maintenance' : 'Dispatch',
      severity: 'info',
      unitId,
      message: target
        ? `${unitId} detouring to ${label} (Z-FAC-01).`
        : `${unitId} returned to assigned haul loop.`,
    };
    setLiveEvents((prev) => [nextEvt, ...prev].slice(0, 40));
    pushToast('info', target ? `Routing ${unitId} to ${label}` : `${unitId} returning to haul`, target ? 'Live 3D detour path active.' : 'Normal production cycle resumed.');
  }, [simTimeMinutes, pushToast]);

  const executeMitigation = useCallback((actionType: 'clear_hazards' | 'enable_ahs' | 'release_holds' | 'apply_opt' | 'clear_weather' | 'enable_tkph_guard') => {
    if (actionType === 'clear_hazards') {
      clearAllHazards();
    } else if (actionType === 'enable_ahs') {
      setAhsMode(true);
    } else if (actionType === 'release_holds') {
      setHeldUnitIds([]);
      pushToast('success', 'All holds released', 'Held trucks returned to active haul circuits.');
    } else if (actionType === 'clear_weather') {
      setWeatherMode('clear');
    } else if (actionType === 'apply_opt') {
      setAppliedOptimized(true);
      setTruckOverrides({});
      pushToast('success', 'Optimization applied', 'Matched truck-to-shovel allocation updated live.');
    } else if (actionType === 'enable_tkph_guard') {
      setTkphGovernorEnabled(true);
      pushToast('success', 'TKPH guard enabled', 'Over-limit haul trucks governed below 95% tire thermal capacity.');
    }
  }, [clearAllHazards, setAhsMode, setWeatherMode, pushToast]);

  const applyOptimizationToTwin = useCallback(() => {
    setAppliedOptimized(true);
    setTruckOverrides({});
    setEnvironmentMode('Simulation');
    pushRadioEvent('DISPATCH', `Applied ${dispatchAlgorithm.toUpperCase()} allocation across ${haulageParams.excavatorCount} shovels`, 'ok');
    pushToast(
      'success',
      'Allocation applied to Digital Twin',
      `Projected +${Math.max(0, optimization.deltaProductionPct).toFixed(1)}% throughput and ${optimization.deltaWaitTimePct.toFixed(1)}% queue wait.`,
    );
    logActivity(
      'Allocation applied',
      'haulage',
      `Applied optimal truck distribution (${haulageParams.truckCount} trucks across ${haulageParams.excavatorCount} shovels).`,
    );
  }, [optimization.deltaProductionPct, optimization.deltaWaitTimePct, haulageParams.truckCount, haulageParams.excavatorCount, dispatchAlgorithm, pushRadioEvent, pushToast, logActivity]);

  const revertToBaseline = useCallback(() => {
    setAppliedOptimized(false);
    setTruckOverrides({});
    setEnvironmentMode('Baseline');
    pushRadioEvent('DISPATCH', 'Reverted fleet to uniform baseline routing', 'info');
    pushToast('info', 'Reverted to baseline', 'Uniform baseline truck assignments restored.');
    logActivity('Reverted baseline', 'haulage', 'Switched dispatch assignments back to static baseline.');
  }, [pushRadioEvent, pushToast, logActivity]);

  const reassignTruck = useCallback(
    (truckId: string, excavatorId: string) => {
      setTruckOverrides((prev) => ({ ...prev, [truckId]: excavatorId }));
      pushRadioEvent(truckId, `Reassigned dynamically to loading face ${excavatorId}`, 'ok');
      pushToast('success', `${truckId} reassigned`, `Now routed to shovel ${excavatorId}.`);
      logActivity('Truck reassigned', 'fleet', `Manually assigned ${truckId} to ${excavatorId}.`);
    },
    [pushRadioEvent, pushToast, logActivity],
  );

  const resetSimulation = useCallback(() => {
    setSimTimeMinutes(282);
    setIsPlaying(true);
    setSimSpeed(1.0);
    setSelectedEquipmentId(null);
    setSelectedZoneId(null);
    setSelectedSegment(null);
    setHeldUnitIds([]);
    pushToast('info', 'Simulation reset', 'Timeline returned to shift hour 10:42.');
  }, [pushToast]);

  const addScenario = useCallback(
    (scn: Omit<ScenarioDefinition, 'id' | 'isPreset'>) => {
      const id = `scn-custom-${Date.now()}`;
      setCustomScenarios((prev) => [...prev, { ...scn, id, isPreset: false }]);
      setActiveScenarioId(id);
      pushToast('success', 'Scenario created', `"${scn.name}" evaluated against baseline.`);
      logActivity('Scenario created', 'scenarios', `Added custom scenario "${scn.name}".`);
    },
    [pushToast, logActivity],
  );

  const deleteScenario = useCallback(
    (id: string) => {
      setCustomScenarios((prev) => prev.filter((s) => s.id !== id));
      if (activeScenarioId === id) setActiveScenarioId('scn-baseline');
      pushToast('info', 'Scenario removed', 'Custom scenario deleted from comparison set.');
    },
    [activeScenarioId, pushToast],
  );

  const resetScenarios = useCallback(() => {
    setCustomScenarios([]);
    setActiveScenarioId('scn-baseline');
    pushToast('info', 'Scenarios reset', 'Preset library restored.');
  }, [pushToast]);

  const acknowledgeAlert = useCallback((id: string) => {
    setAcknowledgedAlertIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  }, []);

  const acknowledgeAllAlerts = useCallback(() => {
    setAcknowledgedAlertIds(rawAlerts.map((a) => a.id));
    pushToast('success', 'Alerts acknowledged', 'All active notifications marked reviewed.');
  }, [rawAlerts, pushToast]);

  const value = useMemo<MineContextValue>(
    () => ({
      activeModule,
      setActiveModule,
      sidebarExpanded,
      setSidebarExpanded,
      mobileNavOpen,
      setMobileNavOpen,
      searchOpen,
      setSearchOpen,
      helpOpen,
      setHelpOpen,
      reportOpen,
      setReportOpen,
      environmentMode,
      setEnvironmentMode,
      selectedSite,
      setSelectedSite,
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
      scheduledPms,
      scheduleUnitPm,
      unscheduleUnitPm,
      ahsMode,
      setAhsMode,
      oreCutoffGrade,
      setOreCutoffGrade,
      selectedBlock,
      setSelectedBlock,
      detourUnits,
      toggleUnitDetour,
      executeMitigation,
      ambientTempC,
      setAmbientTempC,
      carbonPriceUsd,
      setCarbonPriceUsd,
      tkphGovernorEnabled,
      setTkphGovernorEnabled,
      layers,
      toggleLayer,
      setLayers,
      graphicsQuality,
      setGraphicsQuality,
      animationIntensity,
      setAnimationIntensity,
      showLabels3D,
      setShowLabels3D,
      dispatchAlgorithm,
      setDispatchAlgorithm,
      heldUnitIds,
      toggleUnitHold,
      radioEvents,
      pushRadioEvent,
      selectedEquipmentId,
      setSelectedEquipmentId,
      selectedZoneId,
      setSelectedZoneId,
      selectedSegment,
      setSelectedSegment,
      config,
      updateConfig,
      resetConfig,
      haulageParams,
      updateHaulageParams,
      resetHaulageParams,
      appliedOptimized,
      applyOptimizationToTwin,
      revertToBaseline,
      resetSavedWorkspace,
      scenarios,
      activeScenarioId,
      setActiveScenarioId,
      addScenario,
      deleteScenario,
      resetScenarios,
      scenarioEvaluations,
      zones,
      routes,
      fleet,
      reassignTruck,
      optimization,
      shiftProduction,
      cycleRecords,
      predictiveForecast,
      snapshot,
      baselineSnapshot,
      alerts,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      activities,
      logActivity,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      activeModule,
      setActiveModule,
      sidebarExpanded,
      mobileNavOpen,
      searchOpen,
      helpOpen,
      reportOpen,
      environmentMode,
      selectedSite,
      isPlaying,
      simSpeed,
      simTimeMinutes,
      resetSimulation,
      cameraMode,
      lightingMode,
      weatherMode,
      setWeatherMode,
      segmentHazards,
      setSegmentHazard,
      clearAllHazards,
      liveEvents,
      injectLiveEvent,
      scheduledPms,
      scheduleUnitPm,
      unscheduleUnitPm,
      ahsMode,
      setAhsMode,
      oreCutoffGrade,
      setOreCutoffGrade,
      selectedBlock,
      setSelectedBlock,
      detourUnits,
      toggleUnitDetour,
      executeMitigation,
      ambientTempC,
      carbonPriceUsd,
      tkphGovernorEnabled,
      layers,
      toggleLayer,
      graphicsQuality,
      animationIntensity,
      showLabels3D,
      dispatchAlgorithm,
      heldUnitIds,
      toggleUnitHold,
      radioEvents,
      pushRadioEvent,
      selectedEquipmentId,
      selectedZoneId,
      selectedSegment,
      config,
      updateConfig,
      resetConfig,
      haulageParams,
      updateHaulageParams,
      resetHaulageParams,
      appliedOptimized,
      applyOptimizationToTwin,
      revertToBaseline,
      resetSavedWorkspace,
      scenarios,
      activeScenarioId,
      addScenario,
      deleteScenario,
      resetScenarios,
      scenarioEvaluations,
      zones,
      routes,
      fleet,
      reassignTruck,
      optimization,
      shiftProduction,
      cycleRecords,
      predictiveForecast,
      snapshot,
      baselineSnapshot,
      alerts,
      acknowledgeAlert,
      acknowledgeAllAlerts,
      activities,
      logActivity,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return <MineContext.Provider value={value}>{children}</MineContext.Provider>;
}

export function useMine() {
  const ctx = useContext(MineContext);
  if (!ctx) throw new Error('useMine must be used inside MineProvider');
  return ctx;
}
