import React, { useMemo, useState } from 'react';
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
  Route,
  Search,
  Settings2,
  Table2,
  TrendingUp,
  Truck,
  X,
} from 'lucide-react';
import { useMine } from '../../context/MineContext';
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

const SITES = [
  'Kaltim East Pit - Sector B',
  'South Terrace Expansion',
  'North Seam Pushback',
];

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
    alerts,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    fleet,
    zones,
    setSelectedEquipmentId,
    setSelectedZoneId,
    toasts,
    dismissToast,
  } = useMine();

  const [notifOpen, setNotifOpen] = useState(false);
  const [siteMenuOpen, setSiteMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const isTwin = activeModule === 'twin';
  const currentNav = NAV_ITEMS.find((n) => n.id === activeModule) ?? NAV_ITEMS[0];
  const unackCount = alerts.filter((a) => !a.acknowledged).length;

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
    ? 'bg-[#11161C] border-[#26303B] text-[#EDF2F7]'
    : 'bg-white border-[#E4E9EF] text-[#17212B]';

  const topBg = isTwin
    ? 'bg-[#11161C] border-[#26303B] text-[#EDF2F7]'
    : 'bg-white border-[#E4E9EF] text-[#17212B]';

  const renderSidebarContent = (expanded: boolean, isMobile = false) => (
    <div className="flex flex-col h-full select-none">
      {/* Brand mark */}
      <div
        className={`h-[48px] flex items-center shrink-0 border-b px-3 ${
          isTwin ? 'border-[#26303B]' : 'border-[#E4E9EF]'
        } ${expanded ? 'justify-between' : 'justify-center'}`}
      >
        <button
          type="button"
          onClick={() => setActiveModule('overview')}
          className="flex items-center gap-2.5 cursor-pointer min-w-0 focus-visible:outline-2 focus-visible:outline-[#2563EB] rounded-md"
          title="MineFlow Intelligence"
        >
          <span className="w-7 h-7 shrink-0 flex items-center justify-center rounded-[7px] bg-[#11161C] border border-[#303B47]">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <polygon points="12,3 20,7.5 18.5,16.5 12,21 5.5,16.5 4,7.5" stroke="#647181" strokeWidth="1.5" />
              <polygon points="12,7 16,9.2 15.2,14 12,16.2 8.8,14 8,9.2" stroke="#2563EB" strokeWidth="1.8" fill="#2563EB" fillOpacity="0.22" />
            </svg>
          </span>
          {expanded && (
            <span className={`text-[14px] font-semibold tracking-[-0.02em] truncate ${isTwin ? 'text-[#EDF2F7]' : 'text-[#17212B]'}`}>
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
          const items = NAV_ITEMS.filter((i) => i.group === group);
          return (
            <div key={group}>
              {expanded ? (
                <div
                  className={`px-2.5 mb-0.5 text-[10px] font-medium tracking-[0.02em] leading-4 ${
                    isTwin ? 'text-[#7C8997]' : 'text-[#8B96A3]'
                  }`}
                >
                  {group}
                </div>
              ) : (
                gIdx > 0 && (
                  <div
                    className={`mx-2 my-1 border-t ${
                      isTwin ? 'border-[#26303B]' : 'border-[#E4E9EF]'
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
                      className={`group relative w-full flex items-center gap-2.5 rounded-[6px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
                        expanded ? 'px-2.5 h-7' : 'justify-center h-8'
                      } ${
                        active
                          ? isTwin
                            ? 'bg-[#202A35] text-[#EDF2F7]'
                            : 'bg-[#2563EB]/[0.08] text-[#2563EB]'
                          : isTwin
                            ? 'text-[#A8B3BF] hover:bg-[#19212A] hover:text-[#EDF2F7]'
                            : 'text-[#647181] hover:bg-[#F0F3F6] hover:text-[#17212B]'
                      }`}
                    >
                      <Icon
                        className={`w-[15px] h-[15px] shrink-0 stroke-[1.75] ${
                          active
                            ? isTwin
                              ? 'text-[#3B82F6]'
                              : 'text-[#2563EB]'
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
                            isTwin ? 'bg-[#3B82F6]' : 'bg-[#2563EB]'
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
            isTwin ? 'border-[#26303B]' : 'border-[#E4E9EF]'
          }`}
        >
          <button
            type="button"
            onClick={() => setSidebarExpanded(!sidebarExpanded)}
            aria-label={sidebarExpanded ? 'Collapse sidebar' : 'Expand sidebar'}
            title={sidebarExpanded ? 'Collapse navigation' : 'Expand navigation'}
            className={`w-full flex items-center gap-2 rounded-[7px] h-8 transition-colors cursor-pointer ${
              sidebarExpanded ? 'px-2.5' : 'justify-center'
            } ${
              isTwin
                ? 'text-[#A8B3BF] hover:bg-[#19212A] hover:text-[#EDF2F7]'
                : 'text-[#647181] hover:bg-[#F0F3F6] hover:text-[#17212B]'
            }`}
          >
            {sidebarExpanded ? (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span className="text-[12px] font-medium truncate">Collapse</span>
              </>
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div
      className={`h-screen w-full flex overflow-hidden ${
        isTwin ? 'bg-[#11161C]' : 'bg-[#F5F7FA]'
      }`}
    >
      {/* Desktop collapsible sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 border-r transition-[width] duration-200 ease-out ${railBg} ${
          sidebarExpanded ? 'w-[216px]' : 'w-[56px]'
        }`}
      >
        {renderSidebarContent(sidebarExpanded)}
      </aside>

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
                  ? 'text-[#A8B3BF] hover:bg-[#19212A]'
                  : 'text-[#647181] hover:bg-[#F0F3F6]'
              }`}
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Site selector dropdown */}
            <div className="relative hidden sm:block">
              <button
                type="button"
                onClick={() => setSiteMenuOpen((o) => !o)}
                className={`flex items-center gap-1.5 px-2.5 h-8 rounded-[7px] text-[12.5px] font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  isTwin
                    ? 'hover:bg-[#19212A] text-[#EDF2F7]'
                    : 'hover:bg-[#F0F3F6] text-[#17212B]'
                }`}
              >
                <span className="truncate max-w-[190px] lg:max-w-[240px]">{selectedSite}</span>
              </button>
              {siteMenuOpen && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setSiteMenuOpen(false)} />
                  <div
                    className={`absolute left-0 mt-1 z-30 w-60 rounded-[9px] border shadow-lg py-1 ${
                      isTwin
                        ? 'bg-[#19212A] border-[#303B47] text-[#EDF2F7]'
                        : 'bg-white border-[#E4E9EF] text-[#17212B]'
                    }`}
                  >
                    {SITES.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          setSelectedSite(s);
                          setSiteMenuOpen(false);
                        }}
                        className={`w-full text-left px-3 py-1.5 text-[12.5px] cursor-pointer ${
                          s === selectedSite
                            ? isTwin
                              ? 'bg-[#202A35] text-[#93C5FD]'
                              : 'bg-[#2563EB]/[0.08] text-[#2563EB] font-medium'
                            : isTwin
                              ? 'hover:bg-[#202A35]'
                              : 'hover:bg-[#F5F7FA]'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>

            <ChevronRight
              className={`hidden sm:block w-3.5 h-3.5 shrink-0 ${
                isTwin ? 'text-[#4B5866]' : 'text-[#CBD5E1]'
              }`}
              aria-hidden="true"
            />
            <span
              className={`text-[13px] font-medium truncate whitespace-nowrap ${
                isTwin ? 'text-[#EDF2F7]' : 'text-[#17212B]'
              }`}
            >
              {currentNav.shortLabel}
            </span>
          </div>

          {/* Right: Env switcher, Sim time/toggle, Search, Notifications, User */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Environment selector */}
            <div className="hidden lg:flex items-center border rounded-[7px] p-0.5 text-[11.5px] font-medium border-[#E4E9EF] bg-[#F5F7FA] data-[dark=true]:border-[#303B47] data-[dark=true]:bg-[#19212A]" data-dark={isTwin}>
              {ENVIRONMENTS.map((env) => {
                const active = environmentMode === env;
                return (
                  <button
                    key={env}
                    type="button"
                    onClick={() => setEnvironmentMode(env)}
                    className={`px-2 py-0.5 rounded-[5px] whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? isTwin
                          ? 'bg-[#2563EB] text-white'
                          : 'bg-white text-[#17212B] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                        : isTwin
                          ? 'text-[#A8B3BF] hover:text-[#EDF2F7]'
                          : 'text-[#647181] hover:text-[#17212B]'
                    }`}
                  >
                    {env}
                  </button>
                );
              })}
            </div>

            {/* Sim time + playback toggle */}
            <button
              type="button"
              onClick={() => setIsPlaying(!isPlaying)}
              title={isPlaying ? 'Pause simulation clock' : 'Resume simulation clock'}
              aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
              className={`hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] border text-[11.5px] font-mono tabular-nums whitespace-nowrap cursor-pointer transition-colors ${
                isTwin
                  ? 'border-[#303B47] bg-[#19212A] text-[#EDF2F7] hover:bg-[#202A35]'
                  : 'border-[#E4E9EF] bg-[#FAFBFD] text-[#17212B] hover:bg-[#F0F3F6]'
              }`}
            >
              {isPlaying ? (
                <Pause className="w-3 h-3 text-[#2563EB]" />
              ) : (
                <Play className="w-3 h-3 text-[#647181]" />
              )}
              <span>{formatSimClock(simTimeMinutes)}</span>
            </button>

            {/* Search button */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Global search"
              title="Search modules, fleet, zones ( / or Cmd/Ctrl+K )"
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] border text-[12px] cursor-pointer transition-colors ${
                isTwin
                  ? 'border-[#303B47] bg-[#19212A] text-[#A8B3BF] hover:text-[#EDF2F7]'
                  : 'border-[#E4E9EF] bg-[#FAFBFD] text-[#647181] hover:text-[#17212B] hover:bg-[#F0F3F6]'
              }`}
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xl:inline">Search</span>
              <span className="hidden xl:inline font-mono text-[10.5px] opacity-70 ml-1">/</span>
            </button>

            {/* Quick Tour & Keyboard Shortcuts button */}
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Guide and keyboard shortcuts"
              title="Quick tour & keyboard shortcuts ( ? )"
              className={`inline-flex items-center justify-center w-8 h-8 rounded-[7px] border cursor-pointer transition-colors ${
                isTwin
                  ? 'border-[#303B47] bg-[#19212A] text-[#A8B3BF] hover:text-[#EDF2F7]'
                  : 'border-[#E4E9EF] bg-[#FAFBFD] text-[#647181] hover:text-[#17212B] hover:bg-[#F0F3F6]'
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>

            {/* Notifications popover */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                title="Operational alerts"
                className={`relative inline-flex items-center justify-center w-8 h-8 rounded-[7px] border cursor-pointer transition-colors ${
                  isTwin
                    ? 'border-[#303B47] bg-[#19212A] text-[#A8B3BF] hover:text-[#EDF2F7]'
                    : 'border-[#E4E9EF] bg-[#FAFBFD] text-[#647181] hover:text-[#17212B] hover:bg-[#F0F3F6]'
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
                        ? 'bg-[#19212A] border-[#303B47] text-[#EDF2F7]'
                        : 'bg-white border-[#E4E9EF] text-[#17212B]'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between px-3.5 py-2.5 border-b ${
                        isTwin ? 'border-[#303B47]' : 'border-[#E4E9EF]'
                      }`}
                    >
                      <span className="text-[12.5px] font-semibold">
                        Operational alerts ({unackCount} active)
                      </span>
                      <button
                        type="button"
                        onClick={acknowledgeAllAlerts}
                        className="inline-flex items-center gap-1 text-[11.5px] text-[#2563EB] hover:underline cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Mark all read</span>
                      </button>
                    </div>
                    <div className="max-h-[300px] overflow-y-auto divide-y divide-[#EEF2F6]/10">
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
                              ? 'hover:bg-[#202A35] border-b border-[#26303B]'
                              : 'hover:bg-[#F5F7FA] border-b border-[#EEF2F6]'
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
                            <span className="text-[11px] font-mono text-[#8B96A3] tabular-nums">
                              {al.timestamp}
                            </span>
                          </div>
                          <div className="text-[12.5px] font-medium leading-snug">{al.title}</div>
                          <div className={`text-[11.5px] mt-0.5 leading-snug ${isTwin ? 'text-[#A8B3BF]' : 'text-[#647181]'}`}>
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
                  ? 'border-[#303B47] bg-[#202A35] text-[#EDF2F7] hover:bg-[#2A3746]'
                  : 'border-[#E4E9EF] bg-[#F0F3F6] text-[#17212B] hover:bg-[#E4E9EF]'
              }`}
            >
              PE
            </button>
          </div>
        </header>

        {/* Active module body */}
        <main
          className={`flex-1 min-h-0 overflow-y-auto ${
            isTwin ? 'overflow-hidden bg-[#11161C]' : 'bg-[#F5F7FA]'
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

        {/* Persistent quiet disclaimer footer */}
        <footer
          className={`h-7 shrink-0 border-t px-4 flex items-center justify-between gap-4 text-[11px] overflow-hidden ${
            isTwin
              ? 'bg-[#11161C] border-[#26303B] text-[#7C8997]'
              : 'bg-white border-[#E4E9EF] text-[#8B96A3]'
          }`}
        >
          <span className="truncate">
            MineFlow Intelligence is an independent engineering simulation using synthetic data and is not an official Petrosea product or a representation of actual Petrosea operational data.
          </span>
          <span className="hidden sm:inline font-mono whitespace-nowrap shrink-0">
            2026-12-23 · {environmentMode}
          </span>
        </footer>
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
            <Search className="w-4 h-4 text-[#8B96A3] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search HT-01, EX-02, Crusher, Haulage..."
              className={`w-full h-10 pl-9 pr-3 text-[13px] rounded-[8px] border focus:outline-none focus:border-[#2563EB] ${
                isTwin
                  ? 'bg-[#11161C] border-[#303B47] text-[#EDF2F7] placeholder:text-[#7C8997]'
                  : 'bg-[#F5F7FA] border-[#E4E9EF] text-[#17212B] placeholder:text-[#8B96A3] focus:bg-white'
              }`}
            />
          </div>

          <div className="space-y-3 max-h-[340px] overflow-y-auto">
            <div>
              <div className="text-[11px] font-medium text-[#8B96A3] mb-1.5">Modules</div>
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
                        isTwin ? 'hover:bg-[#202A35]' : 'hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <Icon className="w-4 h-4 text-[#647181] shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium truncate">{m.label}</div>
                        <div className="text-[11.5px] text-[#8B96A3] truncate">{m.description}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {searchResults.matchedUnits.length > 0 && (
              <div>
                <div className="text-[11px] font-medium text-[#8B96A3] mb-1.5">Fleet equipment</div>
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
                        isTwin ? 'hover:bg-[#202A35]' : 'hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Gauge className="w-4 h-4 text-[#2563EB] shrink-0" />
                        <span className="font-mono text-[12px] font-semibold">{u.id}</span>
                        <span className="text-[12.5px] truncate">{u.model}</span>
                      </div>
                      <span className="text-[11.5px] text-[#8B96A3] truncate">{u.location}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {searchResults.matchedZones.length > 0 && (
              <div>
                <div className="text-[11px] font-medium text-[#8B96A3] mb-1.5">Operational zones</div>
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
                        isTwin ? 'hover:bg-[#202A35]' : 'hover:bg-[#F5F7FA]'
                      }`}
                    >
                      <span className="text-[12.5px] font-medium truncate">{z.name}</span>
                      <span className="text-[11px] font-mono text-[#8B96A3]">{z.benchLevel}</span>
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
