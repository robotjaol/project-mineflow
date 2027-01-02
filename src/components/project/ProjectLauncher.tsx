import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  FolderOpen,
  Layers,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { useTour } from '../../context/TourContext';
import type { MineType, UnitSystem } from '../../domain/types';
import { assessProjectReadiness } from '../../domain/validation';

export function ProjectLauncher() {
  const { startTour } = useTour();
  const { pushToast } = useMine();
  const {
    projects,
    activeProject,
    allTemplates,
    openNewProjectWizard,
    createFromTemplateQuick,
    createBlankProjectQuick,
    switchProject,
    deleteProject,
    deleteCustomTemplate,
    importProjectJson,
    setScreenMode,
  } = useProject();

  const [tplFilter, setTplFilter] = useState<'all' | 'builtin' | 'custom'>('all');
  const [importMsg, setImportMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [qcName, setQcName] = useState('');
  const [qcMineType, setQcMineType] = useState<MineType>('coal');
  const [qcUnits, setQcUnits] = useState<UnitSystem>('metric');
  const [qcSource, setQcSource] = useState<string>('blank');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleQuickCreate = (openWizard: boolean) => {
    const trimmed = qcName.trim();
    const chosenTpl = qcSource === 'blank' ? undefined : allTemplates.find((t) => t.id === qcSource);
    setQuickCreateOpen(false);
    if (openWizard) {
      openNewProjectWizard(chosenTpl ? 'template' : 'blank', chosenTpl, {
        name: trimmed || undefined,
        mineType: qcMineType,
        unitSystem: qcUnits,
      });
      return;
    }
    if (chosenTpl) {
      const created = createFromTemplateQuick(chosenTpl, trimmed || undefined);
      pushToast('success', 'Project created', `${created.metadata.name} launched from ${chosenTpl.name}.`);
    } else {
      const created = createBlankProjectQuick({
        name: trimmed || 'Untitled Mining Project',
        mineType: qcMineType,
        unitSystem: qcUnits,
      });
      pushToast('success', 'Project created', `${created.metadata.name} is ready to configure.`);
    }
    setQcName('');
  };

  const visibleTemplates = useMemo(
    () =>
      allTemplates.filter((t) => {
        if (tplFilter === 'builtin') return t.isBuiltIn;
        if (tplFilter === 'custom') return !t.isBuiltIn;
        return true;
      }),
    [allTemplates, tplFilter],
  );

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = importProjectJson(String(reader.result), true);
      if (!res.ok) {
        setImportMsg({ tone: 'error', text: res.error ?? 'Import failed.' });
      } else {
        setImportMsg({ tone: 'success', text: `Imported ${res.project?.metadata.name ?? 'project'}.` });
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
      {/* Quiet Header */}
      <header className="h-[56px] shrink-0 bg-white border-b border-[#E5E5EA] px-4 sm:px-8 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 shrink-0">
          <span className="w-7 h-7 flex items-center justify-center rounded-[7px] bg-[#161618] shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <polygon points="12,3 20,7.5 18.5,16.5 12,21 5.5,16.5 4,7.5" stroke="#6E6E73" strokeWidth="1.5" />
              <polygon points="12,7 16,9.2 15.2,14 12,16.2 8.8,14 8,9.2" stroke="#0071E3" strokeWidth="1.8" fill="#0071E3" fillOpacity="0.22" />
            </svg>
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.02em] whitespace-nowrap">mineflow</span>
          <span className="hidden sm:inline text-[12px] text-[#86868B] whitespace-nowrap">· Project Studio</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => startTour('build', 0)}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[7px] bg-[#FFD60A] text-[#111827] text-[12px] font-semibold hover:bg-[#FACC15] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span className="sm:hidden">Tour</span>
            <span className="hidden sm:inline">Guided Tour</span>
          </button>
          <button
            type="button"
            aria-label="Import JSON"
            title="Import JSON"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 h-8 w-8 sm:w-auto sm:px-3 rounded-[7px] border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Import JSON</span>
          </button>
          {activeProject && (
            <button
              type="button"
              onClick={() => setScreenMode('workspace')}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-[7px] bg-[#1D1D1F] text-white text-[12px] font-medium hover:bg-[#3A3A3C] cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>Resume</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-[1160px] mx-auto px-5 sm:px-8 py-10 space-y-10">
        {importMsg && (
          <div
            className={`text-[12.5px] px-4 py-2.5 rounded-[10px] border ${
              importMsg.tone === 'error'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
            }`}
          >
            {importMsg.text}
          </div>
        )}

        {/* Unmistakable First-Screen Entry Gate: Build from Zero or Explore */}
        <section className="space-y-5">
          <div className="max-w-[700px] space-y-2">
            <h1 className="text-[30px] sm:text-[38px] font-semibold tracking-[-0.035em] leading-[1.1] text-[#1D1D1F]">
              Where do you want to go?
            </h1>
            <p className="text-[14.5px] text-[#6E6E73] leading-relaxed">
              Build a completely blank mine project from zero, or explore a live working 3D mine right now. No account required.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              data-testid="launch-blank-btn"
              onClick={() => openNewProjectWizard('blank')}
              className="group text-left rounded-[16px] border-2 border-[#0071E3] bg-white p-6 sm:p-7 shadow-[0_8px_28px_rgba(0,113,227,0.10)] hover:shadow-[0_14px_36px_rgba(0,113,227,0.18)] transition-all cursor-pointer flex flex-col justify-between min-h-[196px]"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="w-10 h-10 rounded-[10px] bg-[#0071E3] text-white flex items-center justify-center">
                    <Plus className="w-5 h-5" />
                  </div>
                  <span className="text-[10.5px] font-mono font-bold uppercase tracking-[0.06em] px-2 py-1 rounded-[5px] bg-[#EFF6FF] text-[#0071E3]">
                    Path 01 · Blank
                  </span>
                </div>
                <div className="text-[20px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Build from Zero
                </div>
                <p className="text-[13px] text-[#6E6E73] leading-relaxed">
                  Empty mine site with zero fake trucks or data. Draw your own land, drop pit and crusher nodes, add real machines, and pick only the modules you want.
                </p>
              </div>
              <div className="pt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#0071E3]">
                <span>Start blank project</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
              </div>
            </button>

            <div className="group text-left rounded-[16px] border-2 border-[#1D1D1F] bg-[#161618] text-white p-6 sm:p-7 shadow-[0_8px_28px_rgba(15,23,42,0.18)] hover:shadow-[0_14px_36px_rgba(15,23,42,0.28)] transition-all flex flex-col justify-between min-h-[196px]">
              <button
                type="button"
                data-testid="launch-explore-btn"
                onClick={() => {
                  const first = allTemplates[0];
                  if (first) createFromTemplateQuick(first);
                }}
                className="text-left flex-1 flex flex-col justify-between cursor-pointer"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-10 h-10 rounded-[10px] bg-white/15 text-[#FFD60A] flex items-center justify-center">
                      <Layers className="w-5 h-5" />
                    </div>
                    <span className="text-[10.5px] font-mono font-bold uppercase tracking-[0.06em] px-2 py-1 rounded-[5px] bg-white/10 text-[#E5E7EB]">
                      Path 02 · Live Demo
                    </span>
                  </div>
                  <div className="text-[20px] font-semibold tracking-[-0.02em] text-white">
                    Explore a Live Mine
                  </div>
                  <p className="text-[13px] text-[#A1A1AA] leading-relaxed">
                    Jump straight into a working 3D open-pit mine with moving haul trucks, live KPIs, optimization charts, and editable settings you can play with safely.
                  </p>
                </div>
                <div className="pt-5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#FFD60A]">
                  <span>Launch live demo now</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </div>
              </button>
              <a
                href="#templates"
                className="mt-3 pt-3 border-t border-white/10 text-[11.5px] text-[#A1A1AA] hover:text-white inline-flex items-center gap-1 w-fit"
              >
                <span>Or browse all {allTemplates.length} starter templates below</span>
              </a>
            </div>
          </div>

          {/* Zero-Knowledge Interactive Spotlight Tour Strip */}
          <div className="rounded-[12px] border border-[#FDE047] bg-[#FEFCE8] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[8px] bg-[#FFD60A] text-[#111827] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-[#111827]">
                  Zero experience? Start a highlighted step-by-step tour.
                </div>
                <div className="text-[11.5px] text-[#4B5563]">
                  We spotlight every exact button on screen and explain what to click in plain English.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                data-testid="start-build-tour-btn"
                onClick={() => startTour('build', 0)}
                className="h-8 px-3 rounded-[7px] bg-[#111827] text-white text-[12px] font-semibold hover:bg-[#1F2937] cursor-pointer"
              >
                Guide: Build from Zero
              </button>
              <button
                type="button"
                data-testid="start-template-tour-btn"
                onClick={() => startTour('template', 0)}
                className="h-8 px-3 rounded-[7px] bg-[#FFD60A] text-[#111827] text-[12px] font-semibold hover:bg-[#FACC15] cursor-pointer"
              >
                Guide: Templates
              </button>
              <button
                type="button"
                data-testid="start-explore-tour-btn"
                onClick={() => startTour('explore', 0)}
                className="h-8 px-3 rounded-[7px] border border-[#111827]/25 bg-white text-[#111827] text-[12px] font-semibold hover:bg-[#F5F5F7] cursor-pointer"
              >
                Guide: Explore App
              </button>
            </div>
          </div>
        </section>

        {/* Saved Projects List */}
        {projects.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-[#1D1D1F]">
                Your Projects ({projects.length})
              </h2>
              <button
                type="button"
                data-testid="quick-create-project-btn"
                onClick={() => setQuickCreateOpen(true)}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[7px] bg-[#0071E3] text-white text-[12px] font-semibold hover:bg-[#0066CC] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Project</span>
              </button>
            </div>

            <div className="rounded-[12px] border border-[#E5E5EA] bg-white divide-y divide-[#F2F2F7] overflow-hidden">
              {projects.map((p) => {
                const readiness = assessProjectReadiness(p);
                const isConfirming = confirmDeleteId === p.metadata.id;
                return (
                  <div
                    key={p.metadata.id}
                    className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#FAFAFC] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <FolderOpen className="w-4 h-4 text-[#6E6E73] shrink-0" />
                        <span className="text-[13.5px] font-semibold text-[#1D1D1F] truncate">
                          {p.metadata.name}
                        </span>
                      </div>
                      <div className="mt-0.5 pl-6 text-[11.5px] text-[#6E6E73] font-mono tabular-nums">
                        {p.metadata.mineType.replace(/_/g, ' ')}
                        {` · ${p.fleet.length} units`}
                        {` · ${p.routes.length} routes`}
                        {` · ${readiness.status} (${readiness.readinessPct}%)`}
                        {` · ${new Date(p.metadata.updatedAt).toLocaleDateString()}`}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => switchProject(p.metadata.id)}
                        className="h-8 px-3 rounded-[7px] bg-[#1D1D1F] text-white text-[12px] font-medium hover:bg-[#3A3A3C] cursor-pointer"
                      >
                        Open
                      </button>
                      {isConfirming ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              deleteProject(p.metadata.id);
                              setConfirmDeleteId(null);
                            }}
                            className="h-8 px-2.5 rounded-[7px] bg-[#B91C1C] text-white text-[11.5px] font-medium cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-8 px-2 rounded-[7px] border border-[#E5E5EA] text-[11.5px] text-[#6E6E73] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.metadata.id)}
                          aria-label={`Delete ${p.metadata.name}`}
                          className="w-8 h-8 rounded-[7px] border border-[#E5E5EA] flex items-center justify-center text-[#86868B] hover:text-[#B91C1C] hover:border-[#FECACA] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Template Gallery */}
        <section id="templates" data-testid="templates-section" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[#1D1D1F]">Starter Templates</h2>
              <p className="text-[12px] text-[#6E6E73]">
                Illustrative engineering assumptions · Fully editable before and after launch
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="templates-section-guide-btn"
                onClick={() => {
                  setTplFilter('all');
                  startTour('template', 0);
                }}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[7px] bg-[#FFD60A] text-[#111827] text-[12px] font-semibold hover:bg-[#FACC15] cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>Guide Tour</span>
              </button>
              <div
                data-testid="template-filter-tabs"
                className="inline-flex items-center p-0.5 rounded-[8px] border border-[#E5E5EA] bg-white"
              >
                {([
                  { id: 'all', label: `All (${allTemplates.length})` },
                  { id: 'builtin', label: 'Built-in' },
                  { id: 'custom', label: 'Saved' },
                ] as const).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTplFilter(tab.id)}
                    className={`h-7 px-3 rounded-[6px] text-[12px] font-medium cursor-pointer transition-colors ${
                      tplFilter === tab.id ? 'bg-[#F2F2F7] text-[#1D1D1F]' : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {visibleTemplates.length === 0 ? (
            <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-8 text-center text-[12.5px] text-[#6E6E73]">
              No saved custom templates yet. Open any project and save it as a template from Project Studio.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleTemplates.map((tpl, idx) => (
                <div
                  key={tpl.id}
                  data-testid={idx === 0 ? 'template-first-card' : undefined}
                  className="rounded-[12px] border border-[#E5E5EA] bg-white p-4.5 flex flex-col justify-between gap-4 hover:border-[#D2D2D7] transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <span className="text-[11px] font-mono text-[#6E6E73] truncate">
                        {tpl.scaleLabel}
                        {tpl.isIllustrative ? ' · Illustrative' : ' · Custom'}
                      </span>
                      {!tpl.isBuiltIn && (
                        <button
                          type="button"
                          onClick={() => deleteCustomTemplate(tpl.id)}
                          className="text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                          aria-label={`Delete template ${tpl.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="text-[14.5px] font-semibold text-[#1D1D1F] tracking-[-0.01em]">
                      {tpl.name}
                    </div>
                    <p className="text-[12px] text-[#6E6E73] leading-relaxed">{tpl.subtitle}</p>
                    <div className="pt-1 text-[11px] text-[#86868B] leading-relaxed">
                      {tpl.highlights.slice(0, 3).join(' · ')}
                    </div>
                  </div>

                  <div
                    data-testid={idx === 0 ? 'template-first-actions' : undefined}
                    className="flex items-center gap-2 pt-2 border-t border-[#F2F2F7]"
                  >
                    <button
                      type="button"
                      data-testid={`tpl-open-${tpl.id}`}
                      onClick={() => createFromTemplateQuick(tpl)}
                      className="flex-1 h-8 rounded-[7px] bg-[#0071E3] text-white text-[12px] font-medium hover:bg-[#0066CC] cursor-pointer"
                    >
                      Launch
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewProjectWizard('template', tpl)}
                      className="h-8 px-3 rounded-[7px] border border-[#E5E5EA] bg-white text-[#1D1D1F] text-[12px] font-medium hover:bg-[#F5F5F7] cursor-pointer"
                    >
                      Customize
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* Quick Create Project Modal */}
      {quickCreateOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create new project"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#090D16]/60 backdrop-blur-[2px]"
          onClick={() => setQuickCreateOpen(false)}
        >
          <div
            className="w-full max-w-[460px] rounded-[16px] bg-white border border-[#E5E5EA] shadow-[0_24px_60px_rgba(0,0,0,0.3)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-[#E5E5EA] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-[16px] font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                  Create New Project
                </h3>
                <p className="text-[12px] text-[#6E6E73]">
                  Start immediately or open the 5-step Setup Wizard.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close create project dialog"
                onClick={() => setQuickCreateOpen(false)}
                className="w-8 h-8 rounded-[7px] hover:bg-[#F5F5F7] flex items-center justify-center text-[#6E6E73] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-[12.5px]">
              <label className="block space-y-1">
                <span className="font-medium text-[#1D1D1F]">Project Name</span>
                <input
                  data-testid="quick-create-name-input"
                  value={qcName}
                  onChange={(e) => setQcName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleQuickCreate(false);
                  }}
                  placeholder="e.g. North Ridge Quarry"
                  autoFocus
                  className="w-full h-9 px-3 rounded-[8px] border border-[#D2D2D7] focus:outline-none focus:border-[#0071E3]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-medium text-[#1D1D1F]">Commodity / Type</span>
                  <select
                    value={qcMineType}
                    onChange={(e) => setQcMineType(e.target.value as MineType)}
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#D2D2D7] bg-white focus:outline-none focus:border-[#0071E3]"
                  >
                    <option value="coal">Coal</option>
                    <option value="nickel">Nickel</option>
                    <option value="copper">Copper</option>
                    <option value="gold">Gold</option>
                    <option value="iron_ore">Iron Ore</option>
                    <option value="aggregate_quarry">Aggregate Quarry</option>
                    <option value="limestone">Limestone</option>
                    <option value="bauxite">Bauxite</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-medium text-[#1D1D1F]">Units</span>
                  <div className="grid grid-cols-2 gap-1 p-0.5 rounded-[8px] border border-[#D2D2D7] bg-[#F5F5F7] h-9">
                    {(['metric', 'imperial'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setQcUnits(u)}
                        className={`rounded-[6px] text-[12px] font-medium capitalize cursor-pointer ${
                          qcUnits === u ? 'bg-white text-[#1D1D1F] shadow-sm' : 'text-[#6E6E73]'
                        }`}
                      >
                        {u}
                      </button>
                    ))}
                  </div>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-medium text-[#1D1D1F]">Starting Point</span>
                <select
                  value={qcSource}
                  onChange={(e) => setQcSource(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-[8px] border border-[#D2D2D7] bg-white focus:outline-none focus:border-[#0071E3]"
                >
                  <option value="blank">Blank Mine (zero fake data)</option>
                  {allTemplates.map((t) => (
                    <option key={t.id} value={t.id}>
                      Template: {t.name} ({t.scaleLabel})
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="px-5 py-3.5 border-t border-[#E5E5EA] bg-[#FAFAFC] flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleQuickCreate(true)}
                className="h-9 px-3.5 rounded-[8px] border border-[#D2D2D7] bg-white text-[12.5px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
              >
                Open Setup Wizard
              </button>
              <button
                type="button"
                data-testid="quick-create-submit-btn"
                onClick={() => handleQuickCreate(false)}
                className="h-9 px-4 rounded-[8px] bg-[#0071E3] text-white text-[12.5px] font-semibold hover:bg-[#0066CC] cursor-pointer"
              >
                Create Project
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
