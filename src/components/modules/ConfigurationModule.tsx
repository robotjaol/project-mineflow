import { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Copy,
  Database,
  Download,
  History,
  Monitor,
  Mountain,
  Redo2,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { DEFAULT_MODULE_ORDER, DOMAIN_MODULES } from '../../domain/modules';
import { serializeProjectFleetCsv } from '../../domain/projectStore';
import { formatMassRate } from '../../domain/units';
import type { GraphicsQuality } from '../../types/mine';
import { EquipmentBuilder } from '../project/EquipmentBuilder';
import { SpatialMapEditor } from '../project/SpatialMapEditor';
import { Button, DisclosureSection, PageHeader, SegmentedControl, SliderField } from '../ui/Primitives';

type StudioTab = 'readiness' | 'modules' | 'spatial' | 'fleet' | 'engineering' | 'versions';

export function ConfigurationModule() {
  const {
    config,
    updateConfig,
    graphicsQuality,
    setGraphicsQuality,
    animationIntensity,
    setAnimationIntensity,
    pushToast,
  } = useMine();

  const {
    activeProject,
    activeReadiness,
    activeSimulation,
    updateActiveProject,
    toggleDomainModule,
    canUndo,
    canRedo,
    undo,
    redo,
    duplicateActiveProject,
    saveActiveAsTemplate,
    saveSnapshot,
    restoreSnapshot,
    deleteSnapshot,
    exportActiveProjectJson,
    importProjectJson,
    lastSavedAt,
    setScreenMode,
    isSharedReadOnly,
    getShareUrl,
    setUnitSystem,
  } = useProject();

  const [tab, setTab] = useState<StudioTab>('readiness');
  const [snapshotLabel, setSnapshotLabel] = useState('');
  const [tplName, setTplName] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!activeProject || !activeReadiness || !activeSimulation) {
    return (
      <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-10 text-center space-y-3">
        <div className="text-[15px] font-semibold text-[#1D1D1F]">No active project</div>
        <Button variant="primary" onClick={() => setScreenMode('launcher')}>
          Open Project Launcher
        </Button>
      </div>
    );
  }

  const handleExport = () => {
    const raw = exportActiveProjectJson();
    if (!raw) return;
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeProject.metadata.code || 'mineflow-project').toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Exported JSON', `${activeProject.metadata.name} downloaded.`);
  };

  const handleImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProjectJson(String(reader.result), true);
      if (res.ok) {
        pushToast('success', 'Project imported', res.project?.metadata.name ?? 'Loaded.');
      } else {
        pushToast('error', 'Import failed', res.error ?? 'Invalid JSON schema.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportFleetCsv = () => {
    const csv = serializeProjectFleetCsv(activeProject);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeProject.metadata.code || 'mineflow').toLowerCase()}-fleet.csv`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'CSV exported', `${activeProject.fleet.length} fleet unit rows downloaded.`);
  };

  const handleCopyShareLink = () => {
    const url = getShareUrl();
    if (!url) return;
    navigator.clipboard?.writeText(url).catch(() => {});
    pushToast('success', 'Share link copied', 'Anyone with this link opens a read-only preview.');
  };

  const enabledModuleCount = DEFAULT_MODULE_ORDER.filter((m) => activeProject.modules[m]?.enabled).length;

  return (
    <div className="space-y-5 max-w-[1160px]">
      <PageHeader
        meta={`${activeProject.metadata.code} · ${activeProject.units.system} · ${enabledModuleCount}/19 modules${lastSavedAt ? ` · Saved ${lastSavedAt}` : ''}`}
        title="Project Studio"
        subtitle="Configure site boundaries, heterogeneous equipment, active modules, assumptions, and version snapshots."
        actions={
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={!canUndo}
              onClick={undo}
              title="Undo project change"
              className="w-8 h-8 rounded-[7px] border border-[#E5E5EA] bg-white flex items-center justify-center text-[#1D1D1F] disabled:opacity-35 hover:bg-[#F5F5F7] cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={!canRedo}
              onClick={redo}
              title="Redo project change"
              className="w-8 h-8 rounded-[7px] border border-[#E5E5EA] bg-white flex items-center justify-center text-[#1D1D1F] disabled:opacity-35 hover:bg-[#F5F5F7] cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <Button variant="secondary" size="sm" onClick={() => setScreenMode('launcher')}>
              All Projects
            </Button>
          </div>
        }
      />

      {/* Minimalist Underline Navigation Tabs */}
      <div
        data-testid="studio-tabs"
        className="border-b border-[#E5E5EA] flex items-center gap-5 overflow-x-auto no-scrollbar"
      >
        {([
          { id: 'readiness', label: 'Readiness' },
          { id: 'modules', label: `Modules (${enabledModuleCount})` },
          { id: 'spatial', label: `Site & Routes (${activeProject.routes.length})` },
          { id: 'fleet', label: `Fleet & Library (${activeProject.fleet.length})` },
          { id: 'engineering', label: 'Parameters' },
          { id: 'versions', label: `Versions (${activeProject.versions.length})` },
        ] as const).map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`studio-tab-${item.id}`}
            onClick={() => setTab(item.id)}
            className={`pb-2.5 text-[12.5px] font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
              tab === item.id
                ? 'border-[#0071E3] text-[#1D1D1F]'
                : 'border-transparent text-[#6E6E73] hover:text-[#1D1D1F]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'readiness' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-4">
              <div className="text-[11px] text-[#86868B]">Readiness</div>
              <div className="mt-1 text-[24px] font-semibold font-mono tabular-nums tracking-[-0.02em]">
                {activeReadiness.readinessPct}%
              </div>
              <div className="text-[11.5px] text-[#6E6E73] mt-0.5">{activeReadiness.status}</div>
            </div>
            <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-4">
              <div className="text-[11px] text-[#86868B]">Fleet Configured</div>
              <div className="mt-1 text-[24px] font-semibold font-mono tabular-nums tracking-[-0.02em]">
                {activeProject.fleet.length}
              </div>
              <div className="text-[11.5px] text-[#6E6E73] mt-0.5 font-mono">
                {activeSimulation.loaderCount}L · {activeSimulation.truckCount}T
              </div>
            </div>
            <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-4">
              <div className="text-[11px] text-[#86868B]">Throughput Estimate</div>
              <div className="mt-1 text-[24px] font-semibold font-mono tabular-nums tracking-[-0.02em]">
                {formatMassRate(activeSimulation.systemThroughputTph, activeProject.units).split(' ')[0]}
              </div>
              <div className="text-[11.5px] text-[#6E6E73] mt-0.5">
                {activeProject.units.massUnit === 't' ? 't/h' : 'st/h'} · Simulated
              </div>
            </div>
            <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-4">
              <div className="text-[11px] text-[#86868B]">Match Factor</div>
              <div className="mt-1 text-[24px] font-semibold font-mono tabular-nums tracking-[-0.02em]">
                {activeSimulation.hasMinimumSimulationInputs ? activeSimulation.matchFactor.toFixed(2) : '0.00'}
              </div>
              <div className="text-[11.5px] text-[#6E6E73] mt-0.5">{activeSimulation.bottleneck}</div>
            </div>
          </div>

          <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-[#E5E5EA] flex items-center justify-between">
              <div className="text-[13px] font-semibold text-[#1D1D1F]">Configuration Diagnostics</div>
              <div className="text-[11.5px] text-[#6E6E73] font-mono tabular-nums">
                {activeReadiness.requiredComplete}/{activeReadiness.requiredTotal} required · {activeReadiness.issues.length} items
              </div>
            </div>
            {activeReadiness.issues.length === 0 ? (
              <div className="px-4 py-8 text-center text-[12.5px] text-[#15803D]">
                All required and recommended checks passed.
              </div>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {activeReadiness.issues.map((issue) => (
                  <div key={issue.id} className="px-4 py-3 flex items-start justify-between gap-4 text-[12px]">
                    <div className="min-w-0">
                      <div className="font-medium text-[#1D1D1F]">
                        <span
                          className={`mr-2 font-mono text-[10.5px] uppercase ${
                            issue.severity === 'error'
                              ? 'text-[#B91C1C]'
                              : issue.severity === 'warning'
                                ? 'text-[#B45309]'
                                : 'text-[#0071E3]'
                          }`}
                        >
                          {issue.severity}
                        </span>
                        {issue.message}
                      </div>
                      <div className="text-[11.5px] text-[#6E6E73] mt-0.5">{issue.remediation}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (issue.module === 'equipment_fleet') setTab('fleet');
                        else if (issue.module === 'mine_geometry' || issue.module === 'haul_road_network') setTab('spatial');
                        else setTab('engineering');
                      }}
                      className="shrink-0 text-[11.5px] font-medium text-[#0071E3] hover:underline cursor-pointer"
                    >
                      Fix
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'modules' && (
        <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E5E5EA]">
            <div className="text-[13px] font-semibold text-[#1D1D1F]">Domain Modules (19)</div>
            <div className="text-[11.5px] text-[#6E6E73]">
              Toggling modules updates the left navigation rail and resolves dependencies automatically.
            </div>
          </div>
          <div className="divide-y divide-[#F2F2F7]">
            {DEFAULT_MODULE_ORDER.map((modId) => {
              const desc = DOMAIN_MODULES.find((d) => d.id === modId);
              if (!desc) return null;
              const state = activeProject.modules[modId];
              const isReq = desc.tier === 'required';
              return (
                <div key={modId} className="px-4 py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F]">
                      <span>{desc.name}</span>
                      <span className="text-[10.5px] font-mono text-[#86868B] uppercase">{desc.tier}</span>
                    </div>
                    <div className="text-[11.5px] text-[#6E6E73]">
                      {desc.description}
                      {desc.dependencies.length > 0 &&
                        ` · Requires ${desc.dependencies
                          .map((depId) => DOMAIN_MODULES.find((d) => d.id === depId)?.shortName ?? depId)
                          .join(', ')}`}
                    </div>
                  </div>
                  <button
                    type="button"
                    data-testid={`module-toggle-${modId}`}
                    disabled={isReq}
                    onClick={() => {
                      const res = toggleDomainModule(modId, !state?.enabled);
                      if (res.ok) {
                        pushToast('info', desc.shortName, res.message);
                      } else {
                        pushToast('warning', desc.shortName, res.message);
                      }
                    }}
                    className={`shrink-0 h-7 w-12 rounded-full p-0.5 transition-colors flex items-center ${
                      state?.enabled ? 'bg-[#0071E3] justify-end' : 'bg-[#E5E5EA] justify-start'
                    } ${isReq ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                    aria-label={`Toggle ${desc.name}`}
                  >
                    <span className="w-6 h-6 rounded-full bg-white shadow-sm flex items-center justify-center">
                      {state?.enabled && <Check className="w-3 h-3 text-[#0071E3]" />}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'spatial' && (
        <SpatialMapEditor project={activeProject} onChange={updateActiveProject} readOnly={isSharedReadOnly} />
      )}

      {tab === 'fleet' && (
        <EquipmentBuilder project={activeProject} onChange={updateActiveProject} />
      )}

      {tab === 'engineering' && (
        <div className="space-y-3 max-w-[920px]">
          <DisclosureSection
            icon={<Mountain className="w-4 h-4" />}
            title="Identity, Site & Pit Geometry"
            description="Project naming, CRS, benches, and haul ramp design."
            summary={`${activeProject.metadata.code} · ${config.benchCount} benches · ${config.rampGradePct}%`}
            defaultOpen
          >
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                <label className="space-y-1">
                  <span className="font-medium text-[#1D1D1F]">Project name</span>
                  <input
                    value={activeProject.metadata.name}
                    onChange={(e) =>
                      updateActiveProject((p) => ({ ...p, metadata: { ...p.metadata, name: e.target.value } }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] focus:outline-none focus:bg-white focus:border-[#0071E3]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-medium text-[#1D1D1F]">Pit code</span>
                  <input
                    value={activeProject.metadata.code}
                    onChange={(e) =>
                      updateActiveProject((p) => ({ ...p, metadata: { ...p.metadata, code: e.target.value } }))
                    }
                    className="w-full h-9 px-3 font-mono rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] focus:outline-none focus:bg-white focus:border-[#0071E3]"
                  />
                </label>
                <div className="space-y-1">
                  <span className="font-medium text-[#1D1D1F]">Measurement system</span>
                  <SegmentedControl<'metric' | 'imperial'>
                    value={activeProject.units.system}
                    onChange={(sys) => setUnitSystem(sys)}
                    options={[
                      { value: 'metric', label: 'Metric (t, km, L)' },
                      { value: 'imperial', label: 'Imperial (st, mi, gal)' },
                    ]}
                  />
                </div>
                <label className="space-y-1">
                  <span className="font-medium text-[#1D1D1F]">Reporting currency</span>
                  <select
                    value={activeProject.units.currency}
                    onChange={(e) => setUnitSystem(activeProject.units.system, e.target.value as 'USD' | 'AUD' | 'IDR' | 'EUR' | 'CAD')}
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] focus:outline-none focus:bg-white focus:border-[#0071E3] cursor-pointer"
                  >
                    <option value="USD">USD ($)</option>
                    <option value="AUD">AUD (A$)</option>
                    <option value="IDR">IDR (Rp)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="CAD">CAD (C$)</option>
                  </select>
                </label>
              </div>
              <SliderField
                id="cfg-bench"
                label="Excavation bench count"
                value={config.benchCount}
                min={2}
                max={12}
                step={1}
                unit=" benches"
                onChange={(v) => updateConfig({ benchCount: v })}
              />
              <SliderField
                id="cfg-bh"
                label="Bench height"
                value={config.benchHeightM}
                min={6}
                max={20}
                step={1}
                unit=" m"
                onChange={(v) => updateConfig({ benchHeightM: v })}
              />
              <SliderField
                id="cfg-grade"
                label="Ramp design grade"
                value={config.rampGradePct}
                min={4}
                max={14}
                step={0.5}
                unit="%"
                onChange={(v) => updateConfig({ rampGradePct: v })}
              />
            </div>
          </DisclosureSection>

          <DisclosureSection
            icon={<Monitor className="w-4 h-4" />}
            title="Display, Graphics & Motion"
            description="Tune 3D Digital Twin rendering fidelity and interface animation intensity."
            summary={`${graphicsQuality} · ${animationIntensity}`}
            defaultOpen={false}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <div className="text-[12.5px] font-medium text-[#1D1D1F] mb-2">3D graphics quality</div>
                <SegmentedControl<GraphicsQuality>
                  value={graphicsQuality}
                  onChange={setGraphicsQuality}
                  options={[
                    { value: 'low', label: 'Low' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'high', label: 'High' },
                  ]}
                />
              </div>
              <div>
                <div className="text-[12.5px] font-medium text-[#1D1D1F] mb-2">Motion intensity</div>
                <SegmentedControl
                  value={animationIntensity}
                  onChange={setAnimationIntensity}
                  options={[
                    { value: 'reduced', label: 'Reduced' },
                    { value: 'standard', label: 'Standard' },
                    { value: 'cinematic', label: 'Cinematic' },
                  ]}
                />
              </div>
            </div>
          </DisclosureSection>
        </div>
      )}

      {tab === 'versions' && (
        <div className="space-y-4 max-w-[920px]">
          {/* Actions Card */}
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-5 space-y-4">
            <div className="text-[13px] font-semibold text-[#1D1D1F]">Project Actions & Portability</div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const copy = duplicateActiveProject();
                  if (copy) pushToast('success', 'Project duplicated', `Switched to ${copy.metadata.name}.`);
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate Project</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={handleExportFleetCsv}>
                <Download className="w-3.5 h-3.5" />
                <span>Export Fleet CSV</span>
              </Button>
              <Button variant="secondary" size="sm" onClick={handleCopyShareLink}>
                <Share2 className="w-3.5 h-3.5 text-[#0071E3]" />
                <span>Copy Share Link</span>
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImport(f);
                  e.target.value = '';
                }}
              />
              <Button variant="secondary" size="sm" onClick={() => fileInputRef.current?.click()}>
                <Upload className="w-3.5 h-3.5" />
                <span>Import JSON</span>
              </Button>
            </div>

            <div className="pt-3 border-t border-[#F2F2F7] flex flex-wrap items-center gap-2">
              <input
                placeholder="Save as reusable template name..."
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                className="flex-1 min-w-[200px] h-8 px-3 rounded-[7px] border border-[#E5E5EA] text-[12px] focus:outline-none focus:border-[#0071E3]"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  const saved = saveActiveAsTemplate(tplName.trim() || undefined);
                  if (saved) {
                    setTplName('');
                    pushToast('success', 'Saved as template', `${saved.name} added to launcher.`);
                  }
                }}
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                <span>Save as Template</span>
              </Button>
            </div>
          </div>

          {/* Snapshots */}
          <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1D1D1F]">
                <History className="w-4 h-4 text-[#6E6E73]" />
                <span>Version Snapshots</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  data-testid="snapshot-label-input"
                  placeholder="Snapshot label (e.g. Base Case v1)"
                  value={snapshotLabel}
                  onChange={(e) => setSnapshotLabel(e.target.value)}
                  className="h-8 px-2.5 w-52 rounded-[7px] border border-[#E5E5EA] text-[12px] focus:outline-none focus:border-[#0071E3]"
                />
                <Button
                  size="sm"
                  onClick={() => {
                    const label = snapshotLabel.trim() || `Snapshot ${activeProject.versions.length + 1}`;
                    if (saveSnapshot(label)) {
                      setSnapshotLabel('');
                      pushToast('success', 'Snapshot saved', label);
                    }
                  }}
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </Button>
              </div>
            </div>

            {activeProject.versions.length === 0 ? (
              <div className="px-5 py-8 text-center text-[12px] text-[#6E6E73]">
                No snapshots yet. Save a version before testing major fleet or geometry changes.
              </div>
            ) : (
              <div className="divide-y divide-[#F2F2F7]">
                {activeProject.versions.map((v) => (
                  <div key={v.id} className="px-5 py-3 flex items-center justify-between gap-3 text-[12px]">
                    <div className="min-w-0">
                      <div className="font-medium text-[#1D1D1F]">{v.label}</div>
                      <div className="text-[11px] text-[#6E6E73] font-mono">
                        {new Date(v.savedAt).toLocaleString()} · {v.summary}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          if (restoreSnapshot(v.id)) pushToast('success', 'Snapshot restored', v.label);
                        }}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </Button>
                      <button
                        type="button"
                        onClick={() => deleteSnapshot(v.id)}
                        className="p-1.5 text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                        aria-label={`Delete snapshot ${v.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-[11px] text-[#86868B]">
            <Database className="w-3.5 h-3.5" />
            <span>Schema v{activeProject.schemaVersion} · Stored locally per project with full isolation.</span>
          </div>
        </div>
      )}
    </div>
  );
}
