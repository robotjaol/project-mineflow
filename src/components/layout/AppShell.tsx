import React, { useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Box,
  CheckCheck,
  ChevronRight,
  Clock,
  Cpu,
  DollarSign,
  FlaskConical,
  Fuel,
  Gauge,
  GitCompare,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  Plus,
  Redo2,
  Route,
  Search,
  Settings2,
  Share2,
  SlidersHorizontal,
  Table2,
  TrendingUp,
  Truck,
  Undo2,
  X,
} from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { isWorkspaceRouteEnabled } from '../../domain/modules';
import {
  formatCostPerMass,
  formatFuelPerMass,
  formatMassRate,
  METRIC_UNITS,
} from '../../domain/units';
import type { EnvironmentMode, ModuleId } from '../../types/mine';
import { Modal, StatusText, ToastStack } from '../ui/Primitives';
import { ShiftReportModal } from '../ui/ShiftReportModal';
import { ShortcutsAndTourModal } from '../ui/ShortcutsAndTourModal';

interface NavItem {
  id: ModuleId;
  label: string;
  shortLabel: string;
  group: 'Operations' | 'Analytics' | 'Planning' | 'System';
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview Command Center', shortLabel: 'Overview', group: 'Operations', icon: LayoutDashboard, description: 'Operational KPIs, production velocity, alerts, and mine preview.' },
  { id: 'twin', label: '3D Mine Digital Twin', shortLabel: 'Digital Twin', group: 'Operations', icon: Box, description: 'Interactive coal-black 3D open-pit terrain, fleet, and spatial layers.' },
  { id: 'fleet', label: 'Fleet Management', shortLabel: 'Fleet', group: 'Operations', icon: Truck, description: 'Live equipment status, utilization, maintenance log, and routing.' },
  { id: 'haulage', label: 'Haulage Optimization', shortLabel: 'Haulage', group: 'Operations', icon: Route, description: 'Match-factor mathematical allocation model and route balancing.' },
  { id: 'cycle', label: 'Cycle Time Analytics', shortLabel: 'Cycle Time', group: 'Analytics', icon: Clock, description: 'Phase decomposition, percentiles, trends, and outlier detection.' },
  { id: 'queues', label: 'Queue & Bottleneck Intelligence', shortLabel: 'Queues', group: 'Analytics', icon: Layers, description: 'Shovel and dump waiting times, hotspots, and throughput loss.' },
  { id: 'production', label: 'Production Intelligence', shortLabel: 'Production', group: 'Analytics', icon: BarChart3, description: 'Shift comparison, material classes, and planned vs actual tonnage.' },
  { id: 'predictive', label: 'Predictive Analytics', shortLabel: 'Predictive', group: 'Analytics', icon: TrendingUp, description: 'Local regression forecasting for output, cycle time, and risk.' },
  { id: 'health', label: 'Equipment Health', shortLabel: 'Health', group: 'Analytics', icon: Activity, description: 'Vibration, coolant temp, oil condition, and anomaly thresholds.' },
  { id: 'energy', label: 'Energy & Fuel Analytics', shortLabel: 'Energy & Fuel', group: 'Analytics', icon: Fuel, description: 'Fuel burn by equipment, route, activity phase, and L/tonne.' },
  { id: 'datascience', label: 'Data Science & Algorithms Lab', shortLabel: 'Data Science Lab', group: 'Analytics', icon: FlaskConical, description: '24 live ML, queueing, regression, physics, SPC, and mass-flow charts.' },
  { id: 'scenarios', label: 'Scenario Simulation', shortLabel: 'Scenarios', group: 'Planning', icon: GitCompare, description: 'Create, compare, and reset operational what-if configurations.' },
  { id: 'economics', label: 'Economic Performance', shortLabel: 'Economics', group: 'Planning', icon: DollarSign, description: 'Cost per tonne, operating expense, margin, and sensitivity.' },
  { id: 'explorer', label: 'Data Explorer', shortLabel: 'Data Explorer', group: 'System', icon: Table2, description: 'Multi-dataset table browser with local CSV import and export.' },
  { id: 'config', label: 'Engineering Configuration', shortLabel: 'Configuration', group: 'System', icon: Settings2, description: 'Mine geometry, fleet specs, thresholds, and simulation seed.' },
  { id: 'docs', label: 'System Documentation', shortLabel: 'Documentation', group: 'System', icon: BookOpen, description: 'Model assumptions, formulas, architecture, and limitations.' },
];

const GROUPS: NavItem['group'][] = ['Operations', 'Analytics', 'Planning', 'System'];

const ENVIRONMENTS: EnvironmentMode[] = ['Simulation', 'Baseline', 'Forecast'];

function formatSimClock(totalMinutes: number): string {
  const m = Math.floor(totalMinutes) % 1440;
  const hh = (6 + Math.floor(m / 60)) % 24;
  const mm = m % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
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
    simTimeMinutes,
    ahsMode,
    setAhsMode,
    layers,
    toggleLayer,
    tkphGovernorEnabled,
    setTkphGovernorEnabled,
    weatherMode,
    setWeatherMode,
    segmentHazards,
    clearAllHazards,
    snapshot,
    baselineSnapshot,
    alerts,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    fleet,
    zones,
    setSelectedEquipmentId,
    setSelectedZoneId,
    toasts,
    dismissToast,
    pushToast,
  } = useMine();

  const {
    projects,
    activeProject,
    switchProject,
    openNewProjectWizard,
    duplicateActiveProject,
    setScreenMode,
    canUndo,
    canRedo,
    undo,
    redo,
    isSharedReadOnly,
    getShareUrl,
    cloneSharedToWorkspace,
    exitSharedPreview,
    setUnitSystem,
  } = useProject();
  const units = activeProject?.units ?? METRIC_UNITS;

  const [notifOpen, setNotifOpen] = useState(false);
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [railHovered, setRailHovered] = useState(false);
  const hoverTimerRef = useRef<number | null>(null);

  const visibleNavItems = useMemo(
    () =>
      activeProject
        ? NAV_ITEMS.filter((item) => isWorkspaceRouteEnabled(item.id, activeProject.modules))
        : NAV_ITEMS,
    [activeProject],
  );

  const handleRailEnter = () => {
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setRailHovered(true);
  };
  const handleRailLeave = () => {
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => setRailHovered(false), 110);
  };

  const visualExpanded = sidebarExpanded || railHovered;

  const isTwin = activeModule === 'twin';
  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0];
  const unackCount = alerts.filter((a) => !a.acknowledged).length;

  const hazardCount = Object.keys(segmentHazards).length;
  const activeModes: string[] = [];
  if (ahsMode) activeModes.push('AHS');
  if (layers.trolleyRamp) activeModes.push('Trolley Ramp');
  if (tkphGovernorEnabled) activeModes.push('TKPH Guard');
  if (weatherMode !== 'clear') activeModes.push(`Weather: ${weatherMode}`);
  if (hazardCount > 0) activeModes.push(`${hazardCount} Hazard${hazardCount > 1 ? 's' : ''}`);
  const hasActiveModifiers = activeModes.length > 0;

  const deltaTph = snapshot.tonnesPerHour - baselineSnapshot.tonnesPerHour;
  const deltaCost = snapshot.costPerTonneUsd - baselineSnapshot.costPerTonneUsd;
  const deltaFuel = snapshot.fuelPerTonne - baselineSnapshot.fuelPerTonne;
  const deltaAvail = snapshot.operationalAvailabilityPct - baselineSnapshot.operationalAvailabilityPct;

  const handleResetToBaseline = () => {
    if (ahsMode) setAhsMode(false);
    if (layers.trolleyRamp) toggleLayer('trolleyRamp');
    if (tkphGovernorEnabled) setTkphGovernorEnabled(false);
    if (weatherMode !== 'clear') setWeatherMode('clear');
    if (hazardCount > 0) clearAllHazards();
  };

  const fmtSigned = (v: number, digits: number, suffix = '') => {
    const fixed = Math.abs(v).toFixed(digits);
    if (Math.abs(v) < Math.pow(10, -digits) / 2) return `0${digits > 0 ? '.' + '0'.repeat(digits) : ''}${suffix}`;
    return `${v > 0 ? '+' : '-'}${fixed}${suffix}`;
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matchedModules = NAV_ITEMS.filter(
      (n) => !q || n.label.toLowerCase().includes(q) || n.description.toLowerCase().includes(q),
    ).slice(0, q ? 6 : 5);
    const matchedUnits = q
      ? fleet
          .filter(
            (u) =>
              u.id.toLowerCase().includes(q) ||
              u.name.toLowerCase().includes(q) ||
              u.model.toLowerCase().includes(q) ||
              u.location.toLowerCase().includes(q),
          )
          .slice(0, 6)
      : [];
    const matchedZones = q
      ? zones
          .filter(
            (z) =>
              z.id.toLowerCase().includes(q) ||
              z.name.toLowerCase().includes(q),
          )
          .slice(0, 4)
      : [];
    return { matchedModules, matchedUnits, matchedZones };
  }, [searchQuery, fleet, zones]);

  const railBg = isTwin
    ? 'bg-[#161618] border-[#2C2C2E] text-[#EDF2F7]'
    : 'bg-white border-[#E5E5EA] text-[#1D1D1F]';

  const topBg = isTwin
    ? 'bg-[#161618] border-[#2C2C2E] text-[#EDF2F7]'
    : 'bg-white border-[#E5E5EA] text-[#1D1D1F]';

  const renderSidebarContent = (expanded: boolean, isMobile = false) => (
    <div className="flex flex-col h-full select-none">
      {/* Brand mark */}
      <div
        className={`h-[48px] flex items-center shrink-0 border-b px-3 ${
          isTwin ? 'border-[#2C2C2E]' : 'border-[#E5E5EA]'
        } ${expanded ? 'justify-between' : 'justify-center'}`}
      >
        <button
          type="button"
          onClick={() => setActiveModule('overview')}
          className="flex items-center gap-2.5 cursor-pointer min-w-0 focus-visible:outline-2 focus-visible:outline-[#0071E3] rounded-md"
          title="MineFlow Intelligence"
        >
          <span className="w-7 h-7 shrink-0 flex items-center justify-center rounded-[7px] bg-[#161618] border border-[#3A3A3C]">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <polygon points="12,3 20,7.5 18.5,16.5 12,21 5.5,16.5 4,7.5" stroke="#6E6E73" strokeWidth="1.5" />
              <polygon points="12,7 16,9.2 15.2,14 12,16.2 8.8,14 8,9.2" stroke="#0071E3" strokeWidth="1.8" fill="#0071E3" fillOpacity="0.22" />
            </svg>
          </span>
          {expanded && (
            <span className={`text-[14px] font-semibold tracking-[-0.02em] truncate ${isTwin ? 'text-[#EDF2F7]' : 'text-[#1D1D1F]'}`}>
              mineflow
            </span>
          )}
        </button>
        {isMobile && (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="p-1.5 rounded-md hover:bg-black/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation items */}
      <nav
        aria-label="Primary modules"
        className={`flex-1 py-2 px-2 ${expanded ? 'space-y-2' : 'space-y-1.5'} ${
          isMobile ? 'overflow-y-auto no-scrollbar' : 'overflow-hidden'
        }`}
      >
        {GROUPS.map((group, gIdx) => {
          const items = visibleNavItems.filter((i) => i.group === group);
          if (items.length === 0) return null;
          return (
            <div key={group}>
              {expanded ? (
                <div
                  className={`px-2.5 mb-0.5 text-[10px] font-medium tracking-[0.02em] leading-4 ${
                    isTwin ? 'text-[#7C8997]' : 'text-[#86868B]'
                  }`}
                >
                  {group}
                </div>
              ) : (
                gIdx > 0 && (
                  <div
                    className={`mx-2 my-1 border-t ${
                      isTwin ? 'border-[#2C2C2E]' : 'border-[#E5E5EA]'
                    }`}
                    aria-hidden="true"
                  />
                )
              )}
              <div className="space-y-px">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveModule(item.id)}
                      title={item.label}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={`group relative w-full flex items-center gap-2.5 rounded-[6px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0071E3] ${
                        expanded ? 'px-2.5 h-7' : 'justify-center h-8'
                      } ${
                        active
                          ? isTwin
                            ? 'bg-[#2C2C2E] text-[#EDF2F7]'
                            : 'bg-[#0071E3]/[0.08] text-[#0071E3]'
                          : isTwin
                            ? 'text-[#A8B3BF] hover:bg-[#1C1C1E] hover:text-[#EDF2F7]'
                            : 'text-[#6E6E73] hover:bg-[#F2F2F7] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Icon
                        className={`w-[15px] h-[15px] shrink-0 stroke-[1.75] ${
                          active
                            ? isTwin
                              ? 'text-[#3B82F6]'
                              : 'text-[#0071E3]'
                            : ''
                        }`}
                      />
                      {expanded && (
                        <span className="text-[12.5px] font-medium truncate">
                          {item.shortLabel}
                        </span>
                      )}
                      {active && !expanded && (
                        <span
                          className={`absolute right-0 top-1.5 bottom-1.5 w-[2px] rounded-l ${
                            isTwin ? 'bg-[#3B82F6]' : 'bg-[#0071E3]'
                          }`}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Collapse toggle (desktop) */}
      {!isMobile && (
        <div
          className={`p-1.5 border-t shrink-0 ${
            isTwin ? 'border-[#2C2C2E]' : 'border-[#E5E5EA]'
          }`}
        >
          <button
            type="button"
            onClick={() => setSidebarExpanded(!sidebarExpanded)}
            aria-label={sidebarExpanded ? 'Unpin sidebar' : 'Pin sidebar open'}
            aria-expanded={expanded}
            title={sidebarExpanded ? 'Unpin sidebar (hover mode)' : 'Pin navigation open'}
            className={`w-full flex items-center gap-2 rounded-[7px] h-8 transition-colors cursor-pointer ${
              expanded ? 'px-2.5' : 'justify-center'
            } ${
              isTwin
                ? 'text-[#A8B3BF] hover:bg-[#1C1C1E] hover:text-[#EDF2F7]'
                : 'text-[#6E6E73] hover:bg-[#F2F2F7] hover:text-[#1D1D1F]'
            }`}
          >
            {sidebarExpanded ? (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span className="text-[12px] font-medium truncate">Unpin rail</span>
              </>
            ) : (
              <>
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
                {expanded && <span className="text-[12px] font-medium truncate">Pin open</span>}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`h-screen w-full flex overflow-hidden ${
        isTwin ? 'bg-[#161618]' : 'bg-[#F5F5F7]'
      }`}
    >
      {/* Desktop left navbar: stays w-[56px] in layout flow (or w-[216px] if pinned), expands smoothly as floating overlay on hover */}
      <div
        className={`hidden md:block shrink-0 relative z-40 transition-[width] duration-200 ease-out ${
          sidebarExpanded ? 'w-[216px]' : 'w-[56px]'
        }`}
        onMouseEnter={handleRailEnter}
        onMouseLeave={handleRailLeave}
      >
        <aside
          data-testid="desktop-left-nav"
          data-expanded={visualExpanded ? 'true' : 'false'}
          className={`absolute top-0 left-0 bottom-0 flex flex-col border-r transition-[width,box-shadow] duration-200 ease-out overflow-hidden ${railBg} ${
            visualExpanded ? 'w-[216px]' : 'w-[56px]'
          } ${
            railHovered && !sidebarExpanded
              ? isTwin
                ? 'shadow-[12px_0_28px_rgba(0,0,0,0.45)]'
                : 'shadow-[12px_0_28px_rgba(15,23,42,0.12)]'
              : ''
          }`}
        >
          {renderSidebarContent(visualExpanded)}
        </aside>
      </div>

      {/* Mobile navigation drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <div className="fixed inset-0 z-50 md:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setMobileNavOpen(false)}
              className="absolute inset-0 bg-[#0F172A]/40"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className={`relative w-[248px] max-w-[82vw] h-full border-r shadow-xl ${railBg}`}
            >
              {renderSidebarContent(true, true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Compact Top Header */}
        <header
          className={`h-[52px] shrink-0 border-b px-3 sm:px-4 flex items-center justify-between gap-3 ${topBg}`}
        >
          {/* Left: Mobile trigger + Site selector + Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className={`md:hidden p-1.5 rounded-[7px] cursor-pointer ${
                isTwin
                  ? 'text-[#A8B3BF] hover:bg-[#1C1C1E]'
                  : 'text-[#6E6E73] hover:bg-[#F2F2F7]'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Project switcher popover */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                data-testid="project-switcher-btn"
                onClick={() => setSiteMenuOpen((o) => !o)}
                className={`flex items-center gap-1.5 px-2.5 h-8 rounded-[7px] text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  isTwin
                    ? 'hover:bg-[#1C1C1E] text-[#EDF2F7]'
                    : 'hover:bg-[#F2F2F7] text-[#1D1D1F]'
                }`}
              >
                <span className="truncate max-w-[190px] lg:max-w-[240px]">
                  {activeProject?.metadata.name ?? selectedSite}
                </span>
              </button>
              {siteMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setSiteMenuOpen(false)} />
                  <div
                    className={`absolute left-0 mt-1.5 z-30 w-64 rounded-[10px] border shadow-xl overflow-hidden py-1 ${
                      isTwin
                        ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#EDF2F7]'
                        : 'bg-white border-[#E5E5EA] text-[#1D1D1F]'
                    }`}
                  >
                    <div className="px-3 py-1.5 text-[10.5px] font-medium text-[#86868B]">
                      Projects ({projects.length})
                    </div>
                    <div className="max-h-[200px] overflow-y-auto">
                      {projects.map((p) => {
                        const isActive = p.metadata.id === activeProject?.metadata.id;
                        return (
                          <button
                            key={p.metadata.id}
                            type="button"
                            onClick={() => {
                              switchProject(p.metadata.id);
                              setSiteMenuOpen(false);
                            }}
                            className={`w-full text-left px-3 py-1.5 text-[12.5px] cursor-pointer flex items-center justify-between gap-2 ${
                              isActive
                                ? isTwin
                                  ? 'bg-[#2C2C2E] text-[#93C5FD]'
                                  : 'bg-[#0071E3]/[0.08] text-[#0071E3] font-medium'
                                : isTwin
                                  ? 'hover:bg-[#2C2C2E]'
                                  : 'hover:bg-[#F5F5F7]'
                            }`}
                          >
                            <span className="truncate">{p.metadata.name}</span>
                            <span className="text-[10.5px] font-mono text-[#86868B] shrink-0">
                              {p.fleet.length}u
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className={`mt-1 pt-1 border-t ${isTwin ? 'border-[#3A3A3C]' : 'border-[#E5E5EA]'}`}>
                      <button
                        type="button"
                        onClick={() => {
                          setSiteMenuOpen(false);
                          openNewProjectWizard('blank');
                        }}
                        className={`w-full text-left px-3 py-1.5 text-[12px] flex items-center gap-2 cursor-pointer ${
                          isTwin ? 'hover:bg-[#2C2C2E]' : 'hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5 text-[#0071E3]" />
                        <span>New Blank Project</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          duplicateActiveProject();
                          setSiteMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 text-[12px] cursor-pointer ${
                          isTwin ? 'hover:bg-[#2C2C2E]' : 'hover:bg-[#F5F5F7]'
                        }`}
                      >
                        Duplicate Active
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSiteMenuOpen(false);
                          setScreenMode('launcher');
                        }}
                        className={`w-full text-left px-3 py-1.5 text-[12px] text-[#0071E3] cursor-pointer ${
                          isTwin ? 'hover:bg-[#2C2C2E]' : 'hover:bg-[#F5F5F7]'
                        }`}
                      >
                        All Projects & Templates
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            <ChevronRight
              className={`hidden sm:block w-3.5 h-3.5 shrink-0 ${
                isTwin ? 'text-[#4B5866]' : 'text-[#D2D2D7]'
              }`}
              aria-hidden="true"
            />
            <span
              className={`text-[13px] font-medium truncate whitespace-nowrap ${
                isTwin ? 'text-[#EDF2F7]' : 'text-[#1D1D1F]'
              }`}
            >
              {currentNav.shortLabel}
            </span>
          </div>

          {/* Right: Quiet Apple-inspired icon cluster */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Search icon button */}
            <button
              type="button"
              data-testid="header-search-btn"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search"
              title="Search modules, fleet, zones ( / or Cmd/Ctrl+K )"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-[7px] border cursor-pointer transition-colors ${
                isTwin
                  ? 'border-[#3A3A3C] bg-[#1C1C1E] text-[#A8B3BF] hover:text-[#EDF2F7]'
                  : 'border-[#E5E5EA] bg-[#FAFAFC] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F2F2F7]'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            {/* Consolidated Controls Popover (Env, AHS, Sim Clock, Undo/Redo, Shortcuts) */}
            <div className="relative">
              <button
                type="button"
                data-testid="header-controls-btn"
                onClick={() => setControlsOpen((o) => !o)}
                aria-label="Simulation and workspace controls"
                title="Mode, simulation clock, AHS, and undo/redo"
                className={`inline-flex items-center justify-center w-8 h-8 rounded-[7px] border cursor-pointer transition-colors ${
                  controlsOpen
                    ? 'border-[#0071E3] bg-[#0071E3]/[0.08] text-[#0071E3]'
                    : isTwin
                      ? 'border-[#3A3A3C] bg-[#1C1C1E] text-[#A8B3BF] hover:text-[#EDF2F7]'
                      : 'border-[#E5E5EA] bg-[#FAFAFC] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F2F2F7]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
              </button>

              {controlsOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setControlsOpen(false)} />
                  <div
                    className={`absolute right-0 mt-1.5 z-30 w-[264px] max-w-[calc(100vw-1.5rem)] rounded-[11px] border shadow-xl p-3 space-y-3 text-[12px] ${
                      isTwin
                        ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#EDF2F7]'
                        : 'bg-white border-[#E5E5EA] text-[#1D1D1F]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="text-[10.5px] font-medium text-[#86868B]">Workspace Mode</div>
                      <div
                        className={`grid grid-cols-3 p-0.5 rounded-[7px] border ${
                          isTwin ? 'border-[#3A3A3C] bg-[#161618]' : 'border-[#E5E5EA] bg-[#F5F5F7]'
                        }`}
                      >
                        {ENVIRONMENTS.map((env) => {
                          const active = environmentMode === env;
                          return (
                            <button
                              key={env}
                              type="button"
                              onClick={() => setEnvironmentMode(env)}
                              className={`h-7 rounded-[5px] text-[11px] font-medium cursor-pointer transition-colors ${
                                active
                                  ? isTwin
                                    ? 'bg-[#0071E3] text-white'
                                    : 'bg-white text-[#1D1D1F] shadow-sm'
                                  : isTwin
                                    ? 'text-[#A8B3BF]'
                                    : 'text-[#6E6E73]'
                              }`}
                            >
                              {env}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className={`pt-2.5 border-t space-y-2 ${isTwin ? 'border-[#3A3A3C]' : 'border-[#F2F2F7]'}`}>
                      <button
                        type="button"
                        onClick={() => setIsPlaying(!isPlaying)}
                        className={`w-full h-8 px-2.5 rounded-[7px] border flex items-center justify-between cursor-pointer ${
                          isTwin ? 'border-[#3A3A3C] hover:bg-[#2C2C2E]' : 'border-[#E5E5EA] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          {isPlaying ? <Pause className="w-3.5 h-3.5 text-[#0071E3]" /> : <Play className="w-3.5 h-3.5 text-[#6E6E73]" />}
                          <span>{isPlaying ? 'Simulation Running' : 'Simulation Paused'}</span>
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#86868B]">
                          {formatSimClock(simTimeMinutes)}
                        </span>
                      </button>

                      <button
                        type="button"
                        data-testid="ahs-toggle"
                        onClick={() => setAhsMode(!ahsMode)}
                        className={`w-full h-8 px-2.5 rounded-[7px] border flex items-center justify-between cursor-pointer ${
                          ahsMode
                            ? 'border-[#0071E3] bg-[#0071E3]/[0.08] text-[#0071E3]'
                            : isTwin
                              ? 'border-[#3A3A3C] hover:bg-[#2C2C2E]'
                              : 'border-[#E5E5EA] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Cpu className="w-3.5 h-3.5" />
                          <span>Autonomous Haulage</span>
                        </span>
                        <span className="text-[11px] font-mono">{ahsMode ? 'ON' : 'OFF'}</span>
                      </button>

                      {/* Global Metric / Imperial Toggle */}
                      <div className="space-y-1">
                        <div className="text-[10.5px] font-medium text-[#86868B]">Units</div>
                        <div
                          className={`grid grid-cols-2 p-0.5 rounded-[7px] border ${
                            isTwin ? 'border-[#3A3A3C] bg-[#161618]' : 'border-[#E5E5EA] bg-[#F5F5F7]'
                          }`}
                        >
                          {(['metric', 'imperial'] as const).map((sys) => {
                            const active = units.system === sys;
                            return (
                              <button
                                key={sys}
                                type="button"
                                data-testid={`unit-toggle-${sys}`}
                                disabled={isSharedReadOnly}
                                onClick={() => setUnitSystem(sys)}
                                className={`h-7 rounded-[5px] text-[11px] font-medium capitalize cursor-pointer transition-colors disabled:opacity-50 ${
                                  active
                                    ? isTwin
                                      ? 'bg-[#0071E3] text-white'
                                      : 'bg-white text-[#1D1D1F] shadow-sm'
                                    : isTwin
                                      ? 'text-[#A8B3BF]'
                                      : 'text-[#6E6E73]'
                                }`}
                              >
                                {sys}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Read-Only Share Link Action */}
                      {activeProject && (
                        <button
                          type="button"
                          data-testid="copy-share-link-btn"
                          onClick={() => {
                            const url = getShareUrl();
                            if (!url) return;
                            navigator.clipboard?.writeText(url).catch(() => {});
                            pushToast('success', 'Share link copied', 'Read-only project link copied to clipboard.');
                            setControlsOpen(false);
                          }}
                          className={`w-full h-8 px-2.5 rounded-[7px] border flex items-center justify-between cursor-pointer ${
                            isTwin ? 'border-[#3A3A3C] hover:bg-[#2C2C2E]' : 'border-[#E5E5EA] hover:bg-[#F5F5F7]'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <Share2 className="w-3.5 h-3.5 text-[#0071E3]" />
                            <span>Copy Share Link</span>
                          </span>
                          <span className="text-[10.5px] font-mono text-[#86868B]">Read-only</span>
                        </button>
                      )}
                    </div>

                    <div className={`pt-2.5 border-t flex items-center gap-1.5 ${isTwin ? 'border-[#3A3A3C]' : 'border-[#F2F2F7]'}`}>
                      <button
                        type="button"
                        disabled={!canUndo}
                        onClick={undo}
                        className={`flex-1 h-7 rounded-[6px] border inline-flex items-center justify-center gap-1 text-[11px] disabled:opacity-35 cursor-pointer ${
                          isTwin ? 'border-[#3A3A3C] hover:bg-[#2C2C2E]' : 'border-[#E5E5EA] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <Undo2 className="w-3 h-3" />
                        <span>Undo</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canRedo}
                        onClick={redo}
                        className={`flex-1 h-7 rounded-[6px] border inline-flex items-center justify-center gap-1 text-[11px] disabled:opacity-35 cursor-pointer ${
                          isTwin ? 'border-[#3A3A3C] hover:bg-[#2C2C2E]' : 'border-[#E5E5EA] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <Redo2 className="w-3 h-3" />
                        <span>Redo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setControlsOpen(false);
                          setHelpOpen(true);
                        }}
                        title="Shortcuts & Tour"
                        className={`w-7 h-7 rounded-[6px] border inline-flex items-center justify-center cursor-pointer ${
                          isTwin ? 'border-[#3A3A3C] hover:bg-[#2C2C2E]' : 'border-[#E5E5EA] hover:bg-[#F5F5F7]'
                        }`}
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                title="Operational alerts"
                className={`relative inline-flex items-center justify-center w-8 h-8 rounded-[7px] border cursor-pointer transition-colors ${
                  isTwin
                    ? 'border-[#3A3A3C] bg-[#1C1C1E] text-[#A8B3BF] hover:text-[#EDF2F7]'
                    : 'border-[#E5E5EA] bg-[#FAFAFC] text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F2F2F7]'
                }`}
              >
                <Bell className="w-3.5 h-3.5" />
                {unackCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-mono tabular-nums flex items-center justify-center">
                    {unackCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setNotifOpen(false)} />
                  <div
                    className={`absolute right-0 mt-1.5 z-30 w-[330px] max-w-[calc(100vw-1.5rem)] rounded-[10px] border shadow-xl overflow-hidden ${
                      isTwin
                        ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#EDF2F7]'
                        : 'bg-white border-[#E5E5EA] text-[#1D1D1F]'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between px-3.5 py-2.5 border-b ${
                        isTwin ? 'border-[#3A3A3C]' : 'border-[#E5E5EA]'
                      }`}
                    >
                      <span className="text-[12.5px] font-semibold">
                        Operational alerts ({unackCount} active)
                      </span>
                      <button
                        type="button"
                        onClick={acknowledgeAllAlerts}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[#0071E3] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto divide-y divide-[#F2F2F7]/10">
                      {alerts.map((al) => (
                        <button
                          key={al.id}
                          type="button"
                          onClick={() => {
                            acknowledgeAlert(al.id);
                            if (al.equipmentId) {
                              setSelectedEquipmentId(al.equipmentId);
                              setActiveModule('fleet');
                            } else if (al.zoneId) {
                              setSelectedZoneId(al.zoneId);
                              setActiveModule('queues');
                            }
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                            isTwin
                              ? 'hover:bg-[#2C2C2E] border-b border-[#2C2C2E]'
                              : 'hover:bg-[#F5F5F7] border-b border-[#F2F2F7]'
                          } ${al.acknowledged ? 'opacity-60' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <StatusText
                              dark={isTwin}
                              tone={
                                al.severity === 'critical'
                                  ? 'critical'
                                  : al.severity === 'warning'
                                    ? 'warning'
                                    : 'info'
                              }
                              label={al.category}
                            />
                            <span className="text-[11px] font-mono text-[#86868B] tabular-nums">
                              {al.timestamp}
                            </span>
                          </div>
                          <div className="text-[12.5px] font-medium leading-snug">{al.title}</div>
                          <div className={`text-[11.5px] mt-0.5 leading-snug ${isTwin ? 'text-[#A8B3BF]' : 'text-[#6E6E73]'}`}>
                            {al.detail}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* User profile chip (clean initials) */}
            <button
              type="button"
              onClick={() => setActiveModule('config')}
              title="Operations Engineer - Open configuration"
              aria-label="Open engineering configuration"
              className={`w-8 h-8 rounded-[7px] border text-[11.5px] font-mono font-semibold flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                isTwin
                  ? 'border-[#3A3A3C] bg-[#2C2C2E] text-[#EDF2F7] hover:bg-[#2A3746]'
                  : 'border-[#E5E5EA] bg-[#F2F2F7] text-[#1D1D1F] hover:bg-[#E5E5EA]'
              }`}
            >
              PE
            </button>
          </div>
        </header>

        {/* Read-Only Shared Project Preview Banner */}
        {isSharedReadOnly && activeProject && (
          <div
            data-testid="shared-readonly-banner"
            className={`shrink-0 border-b px-3 sm:px-4 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px] ${
              isTwin
                ? 'bg-[#1D2D44] border-[#3B82F6]/40 text-[#E2E8F0]'
                : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <Share2 className="w-3.5 h-3.5 shrink-0 text-[#0071E3]" />
              <span className="font-semibold">Read-Only Shared Link</span>
              <span className="truncate opacity-80 hidden sm:inline">
                Viewing {activeProject.metadata.name}. Clone to make edits locally.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="clone-shared-btn"
                onClick={() => {
                  const cloned = cloneSharedToWorkspace();
                  if (cloned) {
                    pushToast('success', 'Project cloned', `${cloned.metadata.name} added to your workspace.`);
                  }
                }}
                className="px-2.5 h-6 rounded-[6px] bg-[#0071E3] text-white text-[11px] font-medium hover:bg-[#0066CC] cursor-pointer"
              >
                Clone to Edit
              </button>
              <button
                type="button"
                onClick={exitSharedPreview}
                className={`px-2 h-6 rounded-[6px] border text-[11px] font-medium cursor-pointer ${
                  isTwin ? 'border-[#475569] text-[#E2E8F0] hover:bg-[#334155]' : 'border-[#93C5FD] text-[#1E40AF] hover:bg-white'
                }`}
              >
                Exit
              </button>
            </div>
          </div>
        )}

        {/* Compact Live vs Baseline Delta Banner */}
        {hasActiveModifiers && (
          <div
            data-testid="live-delta-banner"
            className={`shrink-0 border-b px-3 sm:px-4 h-8 flex items-center justify-between gap-3 text-[11px] overflow-x-auto no-scrollbar ${
              isTwin
                ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#E5E5EA]'
                : 'bg-[#F5F5F7] border-[#E5E5EA] text-[#1D1D1F]'
            }`}
          >
            <div className="flex items-center gap-2 whitespace-nowrap min-w-0">
              <span className={`font-semibold ${isTwin ? 'text-[#F5F5F7]' : 'text-[#1D1D1F]'}`}>
                Live vs Baseline
              </span>
              <span className={isTwin ? 'text-[#636366]' : 'text-[#C7C7CC]'}>·</span>
              <span className={`font-mono text-[10.5px] truncate max-w-[260px] ${isTwin ? 'text-[#A1A1A6]' : 'text-[#6E6E73]'}`}>
                {activeModes.join(' + ')}
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono tabular-nums whitespace-nowrap shrink-0">
              <span className={deltaTph >= 0 ? (isTwin ? 'text-[#30D158]' : 'text-[#15803D]') : (isTwin ? 'text-[#FF453A]' : 'text-[#B91C1C]')}>
                {deltaTph >= 0 ? '+' : '-'}{formatMassRate(Math.abs(deltaTph), units)}
              </span>
              <span className={deltaCost <= 0 ? (isTwin ? 'text-[#30D158]' : 'text-[#15803D]') : (isTwin ? 'text-[#FF453A]' : 'text-[#B91C1C]')}>
                {deltaCost <= 0 ? '-' : '+'}{formatCostPerMass(Math.abs(deltaCost), units)}
              </span>
              <span className={deltaFuel <= 0 ? (isTwin ? 'text-[#30D158]' : 'text-[#15803D]') : (isTwin ? 'text-[#FF453A]' : 'text-[#B91C1C]')}>
                {deltaFuel >= 0 ? '+' : '-'}{formatFuelPerMass(Math.abs(deltaFuel), units, 3)}
              </span>
              <span className={deltaAvail >= 0 ? (isTwin ? 'text-[#30D158]' : 'text-[#15803D]') : (isTwin ? 'text-[#FF453A]' : 'text-[#B91C1C]')}>
                {fmtSigned(deltaAvail, 1, '% Avail')}
              </span>
              <button
                type="button"
                onClick={handleResetToBaseline}
                data-testid="reset-baseline-btn"
                className={`ml-1 px-2 h-5 rounded-[5px] border font-sans text-[10.5px] font-medium cursor-pointer transition-colors ${
                  isTwin
                    ? 'border-[#3A3A3C] bg-[#2C2C2E] text-[#F5F5F7] hover:bg-[#3A3A3C]'
                    : 'border-[#D2D2D7] bg-white text-[#1D1D1F] hover:border-[#0071E3] hover:text-[#0071E3]'
                }`}
              >
                Reset
              </button>
            </div>
          </div>
        )}

        {/* Active module body */}
        <main
          className={`flex-1 min-h-0 overflow-y-auto ${
            isTwin ? 'overflow-hidden bg-[#161618]' : 'bg-[#F5F5F7] pb-20 md:pb-0'
          }`}
        >
          {isTwin ? (
            <div className="w-full h-full">{children}</div>
          ) : (
            <motion.div
              key={activeModule}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5"
            >
              {children}
            </motion.div>
          )}
        </main>

        {/* Persistent quiet disclaimer footer (hidden on narrow mobile to maximize field viewport) */}
        <footer
          className={`hidden md:flex h-7 shrink-0 border-t px-4 items-center justify-between gap-4 text-[11px] overflow-hidden ${
            isTwin
              ? 'bg-[#161618] border-[#2C2C2E] text-[#7C8997]'
              : 'bg-white border-[#E5E5EA] text-[#86868B]'
          }`}
        >
          <span className="truncate">
            MineFlow Intelligence is an independent engineering simulation using synthetic data and is not an official Petrosea product or a representation of actual Petrosea operational data.
          </span>
          <span className="hidden sm:inline font-mono whitespace-nowrap shrink-0">
            2026-12-23 · {environmentMode} · {units.system}
          </span>
        </footer>

        {/* Mobile & Tablet Field Quick-Nav Bar (44px+ thumb targets) */}
        <nav
          aria-label="Mobile quick navigation"
          data-testid="mobile-bottom-nav"
          className={`md:hidden fixed bottom-0 left-0 right-0 z-30 border-t grid grid-cols-5 pb-[env(safe-area-inset-bottom)] ${
            isTwin
              ? 'bg-[#161618]/95 backdrop-blur-lg border-[#2C2C2E] text-[#A8B3BF]'
              : 'bg-white/95 backdrop-blur-lg border-[#E5E5EA] text-[#6E6E73]'
          }`}
        >
          {([
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'twin', label: '3D Twin', icon: Box },
            { id: 'fleet', label: 'Fleet', icon: Truck },
            { id: 'config', label: 'Studio', icon: Settings2 },
          ] as const).map((item) => {
            const Icon = item.icon;
            const active = activeModule === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveModule(item.id)}
                className={`min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer transition-colors ${
                  active
                    ? isTwin
                      ? 'text-[#3B82F6]'
                      : 'text-[#0071E3]'
                    : ''
                }`}
              >
                <Icon className="w-[18px] h-[18px] stroke-[1.8]" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            className="min-h-[52px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer"
          >
            <Menu className="w-[18px] h-[18px] stroke-[1.8]" />
            <span>More</span>
          </button>
        </nav>
      </div>

      {/* Global Command Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => {
          setSearchOpen(false);
          setSearchQuery('');
        }}
        title="Search MineFlow"
        subtitle="Jump to any module, equipment unit, or operational zone."
        dark={isTwin}
        widthClass="max-w-[540px]"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search HT-01, EX-02, Crusher, Haulage..."
              className={`w-full h-10 pl-9 pr-3 text-[13px] rounded-[8px] border focus:outline-none focus:border-[#0071E3] ${
                isTwin
                  ? 'bg-[#161618] border-[#3A3A3C] text-[#EDF2F7] placeholder:text-[#7C8997]'
                  : 'bg-[#F5F5F7] border-[#E5E5EA] text-[#1D1D1F] placeholder:text-[#86868B] focus:bg-white'
              }`}
            />
          </div>

          <div className="space-y-3 max-h-[340px] overflow-y-auto">
            <div>
              <div className="text-[11px] font-medium text-[#86868B] mb-1.5">Modules</div>
              <div className="space-y-1">
                {searchResults.matchedModules.map((m) => {
                  const Icon = m.icon;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setActiveModule(m.id);
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-[8px] text-left cursor-pointer transition-colors ${
                        isTwin ? 'hover:bg-[#2C2C2E]' : 'hover:bg-[#F5F5F7]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#6E6E73] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium truncate">{m.label}</div>
                        <div className="text-[11.5px] text-[#86868B] truncate">{m.description}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {searchResults.matchedUnits.length > 0 && (
              <div>
                <div className="text-[11px] font-medium text-[#86868B] mb-1.5">Fleet equipment</div>
                <div className="space-y-1">
                  {searchResults.matchedUnits.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        setSelectedEquipmentId(u.id);
                        setActiveModule('twin');
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] text-left cursor-pointer transition-colors ${
                        isTwin ? 'hover:bg-[#2C2C2E]' : 'hover:bg-[#F5F5F7]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Gauge className="w-4 h-4 text-[#0071E3] shrink-0" />
                        <span className="font-mono text-[12px] font-semibold">{u.id}</span>
                        <span className="text-[12.5px] truncate">{u.model}</span>
                      </div>
                      <span className="text-[11.5px] text-[#86868B] truncate">{u.location}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {searchResults.matchedZones.length > 0 && (
              <div>
                <div className="text-[11px] font-medium text-[#86868B] mb-1.5">Operational zones</div>
                <div className="space-y-1">
                  {searchResults.matchedZones.map((z) => (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => {
                        setSelectedZoneId(z.id);
                        setActiveModule('twin');
                        setSearchOpen(false);
                        setSearchQuery('');
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[8px] text-left cursor-pointer transition-colors ${
                        isTwin ? 'hover:bg-[#2C2C2E]' : 'hover:bg-[#F5F5F7]'
                      }`}
                    >
                      <span className="text-[12.5px] font-medium truncate">{z.name}</span>
                      <span className="text-[11px] font-mono text-[#86868B]">{z.benchLevel}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </Modal>

      <ShortcutsAndTourModal open={helpOpen} onClose={() => setHelpOpen(false)} />
      <ShiftReportModal open={reportOpen} onClose={() => setReportOpen(false)} />
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
