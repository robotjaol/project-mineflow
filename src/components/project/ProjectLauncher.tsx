import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  FolderOpen,
  Layers,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useProject } from '../../context/ProjectContext';
import { assessProjectReadiness } from '../../domain/validation';

export function ProjectLauncher() {
  const {
    projects,
    activeProject,
    allTemplates,
    openNewProjectWizard,
    createFromTemplateQuick,
    switchProject,
    deleteProject,
    deleteCustomTemplate,
    importProjectJson,
    setScreenMode,
  } = useProject();

  const [tplFilter, setTplFilter] = useState<'all' | 'builtin' | 'custom'>('all');
  const [importMsg, setImportMsg] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
      <header className="h-[56px] shrink-0 bg-white border-b border-[#E5E5EA] px-5 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 flex items-center justify-center rounded-[7px] bg-[#161618]">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
              <polygon points="12,3 20,7.5 18.5,16.5 12,21 5.5,16.5 4,7.5" stroke="#6E6E73" strokeWidth="1.5" />
              <polygon points="12,7 16,9.2 15.2,14 12,16.2 8.8,14 8,9.2" stroke="#0071E3" strokeWidth="1.8" fill="#0071E3" fillOpacity="0.22" />
            </svg>
          </span>
          <span className="text-[14px] font-semibold tracking-[-0.02em]">mineflow</span>
          <span className="hidden sm:inline text-[12px] text-[#86868B]">· Project Studio</span>
        </div>

        <div className="flex items-center gap-2">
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
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[7px] border border-[#E5E5EA] bg-white text-[12px] font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
          </button>
          {activeProject && (
            <button
              type="button"
              onClick={() => setScreenMode('workspace')}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[7px] bg-[#1D1D1F] text-white text-[12px] font-medium hover:bg-[#3A3A3C] cursor-pointer"
            >
              <span>Resume</span>
              <ArrowRight className="w-3.5 h-3.5" />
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

        {/* Calm Hero & Dual Initialization Paths */}
        <section className="space-y-6">
          <div className="max-w-[640px] space-y-2">
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] leading-tight text-[#1D1D1F]">
              Configure your mining operation.
            </h1>
            <p className="text-[14px] text-[#6E6E73] leading-relaxed">
              Start with a completely blank site and define every boundary, fleet unit, route, and module yourself, or launch from an editable starter template.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <button
              type="button"
              data-testid="launch-blank-btn"
              onClick={() => openNewProjectWizard('blank')}
              className="group text-left rounded-[14px] border border-[#E5E5EA] bg-white p-6 hover:border-[#0071E3] transition-colors cursor-pointer flex flex-col justify-between min-h-[156px]"
            >
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-[9px] bg-[#0071E3]/[0.08] text-[#0071E3] flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </div>
                <div className="text-[16px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Build from Scratch
                </div>
                <p className="text-[12.5px] text-[#6E6E73] leading-relaxed">
                  Zero pre-filled fleet, routes, or sample coordinates. Set your units, draw boundaries, build a heterogeneous fleet, and enable only the modules you need.
                </p>
              </div>
              <div className="pt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#0071E3]">
                <span>Start blank setup</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>

            <a
              href="#templates"
              className="group text-left rounded-[14px] border border-[#E5E5EA] bg-white p-6 hover:border-[#1D1D1F]/30 transition-colors flex flex-col justify-between min-h-[156px]"
            >
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-[9px] bg-[#F2F2F7] text-[#1D1D1F] flex items-center justify-center">
                  <Layers className="w-4 h-4" />
                </div>
                <div className="text-[16px] font-semibold tracking-[-0.01em] text-[#1D1D1F]">
                  Start from Template
                </div>
                <p className="text-[12.5px] text-[#6E6E73] leading-relaxed">
                  Choose from {allTemplates.length} editable configurations across coal, nickel, copper, quarry, small-scale, large-scale, and custom fleet simulations.
                </p>
              </div>
              <div className="pt-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#1D1D1F]">
                <span>Browse templates</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </a>
          </div>
        </section>

        {/* Saved Projects List */}
        {projects.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#1D1D1F]">
                Your Projects ({projects.length})
              </h2>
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
        <section id="templates" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[14px] font-semibold text-[#1D1D1F]">Starter Templates</h2>
              <p className="text-[12px] text-[#6E6E73]">
                Illustrative engineering assumptions · Fully editable before and after launch
              </p>
            </div>
            <div className="inline-flex items-center p-0.5 rounded-[8px] border border-[#E5E5EA] bg-white">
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

          {visibleTemplates.length === 0 ? (
            <div className="rounded-[12px] border border-[#E5E5EA] bg-white p-8 text-center text-[12.5px] text-[#6E6E73]">
              No saved custom templates yet. Open any project and save it as a template from Project Studio.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleTemplates.map((tpl) => (
                <div
                  key={tpl.id}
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

                  <div className="flex items-center gap-2 pt-2 border-t border-[#F2F2F7]">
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
    </div>
  );
}
