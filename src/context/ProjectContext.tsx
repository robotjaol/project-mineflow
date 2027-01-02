import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  disableModuleWithDependents,
  enableModuleWithDeps,
} from '../domain/modules';
import { simulateProject } from '../domain/projectSimulation';
import {
  buildProjectShareUrl,
  createVersionSnapshot,
  decodeProjectShareToken,
  hydrateCustomTemplates,
  loadWorkspaceState,
  parseProjectJson,
  restoreVersionSnapshot,
  saveWorkspaceState,
  serializeProjectJson,
  stripTemplateForStorage,
} from '../domain/projectStore';
import {
  BUILT_IN_TEMPLATES,
  createBlankProject,
  duplicateProject as duplicateProjectFn,
  instantiateTemplate,
  saveProjectAsTemplate,
} from '../domain/templates';
import { createUnitPreferences } from '../domain/units';
import type {
  DomainModuleId,
  MineProject,
  ProjectSimulationResult,
  ProjectTemplate,
  ReadinessReport,
  UnitPreferences,
  UnitSystem,
} from '../domain/types';
import { assessProjectReadiness } from '../domain/validation';

export type ProjectScreenMode = 'launcher' | 'wizard' | 'workspace';

export interface ProjectContextValue {
  screenMode: ProjectScreenMode;
  setScreenMode: (mode: ProjectScreenMode) => void;
  wizardDraft: MineProject | null;
  wizardInitialPath: 'blank' | 'template';
  wizardStep: number;
  setWizardStep: (step: number) => void;
  openNewProjectWizard: (
    mode: 'blank' | 'template',
    template?: ProjectTemplate,
    overrides?: {
      name?: string;
      mineType?: MineProject['metadata']['mineType'];
      unitSystem?: UnitSystem;
    },
  ) => void;
  updateWizardDraft: (updater: (prev: MineProject) => MineProject) => void;
  commitWizardProject: () => void;
  cancelWizard: () => void;

  projects: MineProject[];
  activeProject: MineProject | null;
  activeProjectId: string | null;
  switchProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;
  duplicateActiveProject: (newName?: string) => MineProject | null;
  updateActiveProject: (updater: (prev: MineProject) => MineProject, recordUndo?: boolean) => void;

  // Undo / Redo per active project
  canUndo: boolean;
  canRedo: boolean;
  undo: () => void;
  redo: () => void;

  // Module toggles with dependency resolution
  toggleDomainModule: (moduleId: DomainModuleId, enabled: boolean) => {
    ok: boolean;
    message?: string;
    autoEnabled?: DomainModuleId[];
    disabled?: DomainModuleId[];
  };

  // Templates
  allTemplates: ProjectTemplate[];
  customTemplates: ProjectTemplate[];
  saveActiveAsTemplate: (name?: string, subtitle?: string) => ProjectTemplate | null;
  deleteCustomTemplate: (templateId: string) => void;
  createFromTemplateQuick: (template: ProjectTemplate, customName?: string) => MineProject;
  createBlankProjectQuick: (options: {
    name?: string;
    mineType?: MineProject['metadata']['mineType'];
    unitSystem?: UnitSystem;
    company?: string;
    location?: string;
  }) => MineProject;

  // Versioning & Import / Export
  saveSnapshot: (label: string, summary?: string) => boolean;
  restoreSnapshot: (versionId: string) => boolean;
  deleteSnapshot: (versionId: string) => void;
  exportActiveProjectJson: () => string | null;
  importProjectJson: (raw: string, openImmediately?: boolean) => { ok: boolean; error?: string; project?: MineProject };

  // Derived project-level analytics
  activeReadiness: ReadinessReport | null;
  activeSimulation: ProjectSimulationResult | null;
  lastSavedAt: string | null;

  // Read-only sharing & unit preferences
  isSharedReadOnly: boolean;
  getShareUrl: () => string | null;
  cloneSharedToWorkspace: () => MineProject | null;
  exitSharedPreview: () => void;
  setUnitSystem: (system: UnitSystem, currency?: UnitPreferences['currency']) => void;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

const MAX_UNDO_HISTORY = 25;

export function ProjectProvider({ children }: { children: React.ReactNode }) {
  const initialWorkspace = useMemo(() => {
    const loaded = loadWorkspaceState();
    // Respect ?autostart=1 for automated checks / direct workspace entry
    const autostart =
      typeof window !== 'undefined' && window.location.search.includes('autostart=1');
    if (autostart && loaded.projects.length === 0) {
      const starter = instantiateTemplate(BUILT_IN_TEMPLATES[0]);
      return {
        ...loaded,
        projects: [starter],
        activeProjectId: starter.metadata.id,
        hasCompletedOnboarding: true,
      };
    }
    return loaded;
  }, []);

  const [projects, setProjects] = useState<MineProject[]>(initialWorkspace.projects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(
    initialWorkspace.activeProjectId,
  );
  const [customTemplates, setCustomTemplates] = useState<ProjectTemplate[]>(() =>
    hydrateCustomTemplates(initialWorkspace.customTemplates),
  );
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState<boolean>(
    initialWorkspace.hasCompletedOnboarding,
  );
  // Read-only ?project= share link inspection
  const initialShared = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const token = new URLSearchParams(window.location.search).get('project');
    if (!token) return null;
    const res = decodeProjectShareToken(token);
    return res.project;
  }, []);

  const [sharedProject, setSharedProject] = useState<MineProject | null>(initialShared);
  const isSharedReadOnly = Boolean(sharedProject);

  const [screenMode, setScreenMode] = useState<ProjectScreenMode>(() =>
    initialShared ? 'workspace' : 'launcher',
  );

  // Setup wizard draft state
  const [wizardDraft, setWizardDraft] = useState<MineProject | null>(null);
  const [wizardInitialPath, setWizardInitialPath] = useState<'blank' | 'template'>('blank');
  const [wizardStep, setWizardStep] = useState<number>(0);

  // Per-project undo/redo stacks (isolated per project ID)
  const [undoStacks, setUndoStacks] = useState<Record<string, MineProject[]>>({});
  const [redoStacks, setRedoStacks] = useState<Record<string, MineProject[]>>({});
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const activeProject = useMemo(
    () => sharedProject ?? projects.find((p) => p.metadata.id === activeProjectId) ?? null,
    [sharedProject, projects, activeProjectId],
  );

  // Autosave entire workspace whenever projects / active selection / templates change
  useEffect(() => {
    const ok = saveWorkspaceState({
      schemaVersion: 2,
      activeProjectId,
      hasCompletedOnboarding,
      projects,
      customTemplates: customTemplates.map(stripTemplateForStorage),
    });
    if (ok) {
      setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }
  }, [projects, activeProjectId, hasCompletedOnboarding, customTemplates]);

  const allTemplates = useMemo<ProjectTemplate[]>(
    () => [...BUILT_IN_TEMPLATES, ...customTemplates],
    [customTemplates],
  );

  const openNewProjectWizard = useCallback(
    (
      mode: 'blank' | 'template',
      template?: ProjectTemplate,
      overrides?: {
        name?: string;
        mineType?: MineProject['metadata']['mineType'];
        unitSystem?: UnitSystem;
      },
    ) => {
      setWizardInitialPath(mode);
      setWizardStep(0);
      const base =
        mode === 'template' && template
          ? instantiateTemplate(template, overrides?.name?.trim() || undefined)
          : createBlankProject({ name: overrides?.name });
      const customized: MineProject = {
        ...base,
        metadata: {
          ...base.metadata,
          ...(overrides?.mineType ? { mineType: overrides.mineType } : {}),
        },
        units: overrides?.unitSystem
          ? createUnitPreferences(overrides.unitSystem, base.units.currency)
          : base.units,
      };
      setWizardDraft(customized);
      setScreenMode('wizard');
    },
    [],
  );

  const updateWizardDraft = useCallback((updater: (prev: MineProject) => MineProject) => {
    setWizardDraft((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      return {
        ...next,
        metadata: { ...next.metadata, updatedAt: new Date().toISOString() },
      };
    });
  }, []);

  const commitWizardProject = useCallback(() => {
    if (!wizardDraft) return;
    const finalized: MineProject = {
      ...wizardDraft,
      metadata: {
        ...wizardDraft.metadata,
        name: wizardDraft.metadata.name.trim() || 'Untitled Mining Project',
        updatedAt: new Date().toISOString(),
      },
    };
    setProjects((prev) => [finalized, ...prev]);
    setActiveProjectId(finalized.metadata.id);
    setHasCompletedOnboarding(true);
    setWizardDraft(null);
    setScreenMode('workspace');
  }, [wizardDraft]);

  const cancelWizard = useCallback(() => {
    setWizardDraft(null);
    setScreenMode(projects.length > 0 && hasCompletedOnboarding ? 'workspace' : 'launcher');
  }, [projects.length, hasCompletedOnboarding]);

  const createFromTemplateQuick = useCallback(
    (template: ProjectTemplate, customName?: string) => {
      const created = instantiateTemplate(template, customName);
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.metadata.id);
      setHasCompletedOnboarding(true);
      setScreenMode('workspace');
      return created;
    },
    [],
  );

  const createBlankProjectQuick = useCallback(
    (options: {
      name?: string;
      mineType?: MineProject['metadata']['mineType'];
      unitSystem?: UnitSystem;
      company?: string;
      location?: string;
    }) => {
      const blank = createBlankProject({
        name: options.name,
        company: options.company,
        location: options.location,
      });
      const created: MineProject = {
        ...blank,
        metadata: {
          ...blank.metadata,
          mineType: options.mineType ?? blank.metadata.mineType,
        },
        units: options.unitSystem
          ? createUnitPreferences(options.unitSystem, blank.units.currency)
          : blank.units,
      };
      setProjects((prev) => [created, ...prev]);
      setActiveProjectId(created.metadata.id);
      setHasCompletedOnboarding(true);
      setScreenMode('workspace');
      return created;
    },
    [],
  );

  const switchProject = useCallback((projectId: string) => {
    setActiveProjectId(projectId);
    setHasCompletedOnboarding(true);
    setScreenMode('workspace');
  }, []);

  const deleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => {
        const remaining = prev.filter((p) => p.metadata.id !== projectId);
        if (activeProjectId === projectId) {
          const nextId = remaining[0]?.metadata.id ?? null;
          setActiveProjectId(nextId);
          if (!nextId) {
            setHasCompletedOnboarding(false);
            setScreenMode('launcher');
          }
        }
        return remaining;
      });
      setUndoStacks((u) => {
        const next = { ...u };
        delete next[projectId];
        return next;
      });
      setRedoStacks((r) => {
        const next = { ...r };
        delete next[projectId];
        return next;
      });
    },
    [activeProjectId, sharedProject],
  );

  const duplicateActiveProject = useCallback(
    (newName?: string) => {
      if (!activeProject) return null;
      const copy = duplicateProjectFn(activeProject, newName);
      setProjects((prev) => [copy, ...prev]);
      setActiveProjectId(copy.metadata.id);
      return copy;
    },
    [activeProject],
  );

  const updateActiveProject = useCallback(
    (updater: (prev: MineProject) => MineProject, recordUndo = true) => {
      if (sharedProject) return;
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((proj) => {
          if (proj.metadata.id !== activeProjectId) return proj;
          const next = updater(proj);
          if (next === proj) return proj;
          if (recordUndo) {
            setUndoStacks((u) => ({
              ...u,
              [activeProjectId]: [...(u[activeProjectId] ?? []).slice(-(MAX_UNDO_HISTORY - 1)), proj],
            }));
            setRedoStacks((r) => ({ ...r, [activeProjectId]: [] }));
          }
          return {
            ...next,
            metadata: { ...next.metadata, updatedAt: new Date().toISOString() },
          };
        }),
      );
    },
    [activeProjectId, sharedProject],
  );

  const canUndo = Boolean(activeProjectId && (undoStacks[activeProjectId]?.length ?? 0) > 0);
  const canRedo = Boolean(activeProjectId && (redoStacks[activeProjectId]?.length ?? 0) > 0);

  const undo = useCallback(() => {
    if (!activeProjectId || !activeProject) return;
    const stack = undoStacks[activeProjectId] ?? [];
    if (stack.length === 0) return;
    const previous = stack[stack.length - 1];
    setUndoStacks((u) => ({ ...u, [activeProjectId]: stack.slice(0, -1) }));
    setRedoStacks((r) => ({
      ...r,
      [activeProjectId]: [...(r[activeProjectId] ?? []).slice(-(MAX_UNDO_HISTORY - 1)), activeProject],
    }));
    setProjects((prev) => prev.map((p) => (p.metadata.id === activeProjectId ? previous : p)));
  }, [activeProjectId, activeProject, undoStacks]);

  const redo = useCallback(() => {
    if (!activeProjectId || !activeProject) return;
    const stack = redoStacks[activeProjectId] ?? [];
    if (stack.length === 0) return;
    const nextState = stack[stack.length - 1];
    setRedoStacks((r) => ({ ...r, [activeProjectId]: stack.slice(0, -1) }));
    setUndoStacks((u) => ({
      ...u,
      [activeProjectId]: [...(u[activeProjectId] ?? []).slice(-(MAX_UNDO_HISTORY - 1)), activeProject],
    }));
    setProjects((prev) => prev.map((p) => (p.metadata.id === activeProjectId ? nextState : p)));
  }, [activeProjectId, activeProject, redoStacks]);

  const toggleDomainModule = useCallback(
    (moduleId: DomainModuleId, enabled: boolean) => {
      if (!activeProject) return { ok: false, message: 'No active project.' };
      if (enabled) {
        const res = enableModuleWithDeps(activeProject.modules, moduleId);
        updateActiveProject((p) => ({ ...p, modules: res.next }));
        return {
          ok: true,
          autoEnabled: res.autoEnabled,
          message:
            res.autoEnabled.length > 0
              ? `Enabled with dependencies: ${res.autoEnabled.map((d) => d.replace(/_/g, ' ')).join(', ')}.`
              : 'Module enabled.',
        };
      }
      const res = disableModuleWithDependents(activeProject.modules, moduleId);
      if (res.blockedByRequired) {
        return {
          ok: false,
          message: 'Required core modules cannot be disabled.',
        };
      }
      updateActiveProject((p) => ({ ...p, modules: res.next }));
      return {
        ok: true,
        disabled: res.disabled,
        message:
          res.disabled.length > 1
            ? `Disabled along with dependent modules (${res.disabled.length}).`
            : 'Module disabled.',
      };
    },
    [activeProject, updateActiveProject],
  );

  const saveActiveAsTemplate = useCallback(
    (name?: string, subtitle?: string) => {
      if (!activeProject) return null;
      const tpl = saveProjectAsTemplate(activeProject, name, subtitle);
      setCustomTemplates((prev) => [tpl, ...prev]);
      return tpl;
    },
    [activeProject],
  );

  const deleteCustomTemplate = useCallback((templateId: string) => {
    setCustomTemplates((prev) => prev.filter((t) => t.id !== templateId));
  }, []);

  const saveSnapshot = useCallback(
    (label: string, summary?: string) => {
      if (!activeProject) return false;
      const entry = createVersionSnapshot(activeProject, label, summary);
      updateActiveProject((p) => ({ ...p, versions: [entry, ...p.versions].slice(0, 20) }), false);
      return true;
    },
    [activeProject, updateActiveProject],
  );

  const restoreSnapshot = useCallback(
    (versionId: string) => {
      if (!activeProject) return false;
      const found = activeProject.versions.find((v) => v.id === versionId);
      if (!found) return false;
      const restored = restoreVersionSnapshot(activeProject, found);
      if (!restored) return false;
      updateActiveProject(() => restored, true);
      return true;
    },
    [activeProject, updateActiveProject],
  );

  const deleteSnapshot = useCallback(
    (versionId: string) => {
      updateActiveProject((p) => ({ ...p, versions: p.versions.filter((v) => v.id !== versionId) }), false);
    },
    [updateActiveProject],
  );

  const exportActiveProjectJson = useCallback(() => {
    if (!activeProject) return null;
    return serializeProjectJson(activeProject);
  }, [activeProject]);

  const importProjectJson = useCallback((raw: string, openImmediately = true) => {
    const { project, error } = parseProjectJson(raw);
    if (error || !project) {
      return { ok: false, error: error ?? 'Failed to import project.' };
    }
    const fresh: MineProject = {
      ...project,
      metadata: {
        ...project.metadata,
        id: `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        sourceKind: 'imported',
        updatedAt: new Date().toISOString(),
      },
    };
    setProjects((prev) => [fresh, ...prev]);
    if (openImmediately) {
      setActiveProjectId(fresh.metadata.id);
      setHasCompletedOnboarding(true);
      setScreenMode('workspace');
    }
    return { ok: true, project: fresh };
  }, []);

  const getShareUrl = useCallback(() => {
    if (!activeProject) return null;
    return buildProjectShareUrl(activeProject);
  }, [activeProject]);

  const cloneSharedToWorkspace = useCallback(() => {
    if (!sharedProject) return null;
    const copy = duplicateProjectFn(sharedProject, `${sharedProject.metadata.name} (Copy)`);
    setProjects((prev) => [copy, ...prev]);
    setSharedProject(null);
    setActiveProjectId(copy.metadata.id);
    setHasCompletedOnboarding(true);
    setScreenMode('workspace');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('project');
      window.history.replaceState(null, '', url.toString());
    }
    return copy;
  }, [sharedProject]);

  const exitSharedPreview = useCallback(() => {
    setSharedProject(null);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('project');
      window.history.replaceState(null, '', url.toString());
    }
    setScreenMode(projects.length > 0 && hasCompletedOnboarding ? 'workspace' : 'launcher');
  }, [projects.length, hasCompletedOnboarding]);

  const setUnitSystem = useCallback(
    (system: UnitSystem, currency?: UnitPreferences['currency']) => {
      updateActiveProject((prev) => ({
        ...prev,
        units: createUnitPreferences(system, currency ?? prev.units.currency),
      }));
    },
    [updateActiveProject],
  );

  const activeReadiness = useMemo(
    () => (activeProject ? assessProjectReadiness(activeProject) : null),
    [activeProject],
  );

  const activeSimulation = useMemo(
    () => (activeProject ? simulateProject(activeProject) : null),
    [activeProject],
  );

  const value = useMemo<ProjectContextValue>(
    () => ({
      screenMode,
      setScreenMode,
      wizardDraft,
      wizardInitialPath,
      wizardStep,
      setWizardStep,
      openNewProjectWizard,
      updateWizardDraft,
      commitWizardProject,
      cancelWizard,
      projects,
      activeProject,
      activeProjectId,
      switchProject,
      deleteProject,
      duplicateActiveProject,
      updateActiveProject,
      canUndo,
      canRedo,
      undo,
      redo,
      toggleDomainModule,
      allTemplates,
      customTemplates,
      saveActiveAsTemplate,
      deleteCustomTemplate,
      createFromTemplateQuick,
      createBlankProjectQuick,
      saveSnapshot,
      restoreSnapshot,
      deleteSnapshot,
      exportActiveProjectJson,
      importProjectJson,
      activeReadiness,
      activeSimulation,
      lastSavedAt,
      isSharedReadOnly,
      getShareUrl,
      cloneSharedToWorkspace,
      exitSharedPreview,
      setUnitSystem,
    }),
    [
      screenMode,
      wizardDraft,
      wizardInitialPath,
      wizardStep,
      openNewProjectWizard,
      updateWizardDraft,
      commitWizardProject,
      cancelWizard,
      projects,
      activeProject,
      activeProjectId,
      switchProject,
      deleteProject,
      duplicateActiveProject,
      updateActiveProject,
      canUndo,
      canRedo,
      undo,
      redo,
      toggleDomainModule,
      allTemplates,
      customTemplates,
      saveActiveAsTemplate,
      deleteCustomTemplate,
      createFromTemplateQuick,
      createBlankProjectQuick,
      saveSnapshot,
      restoreSnapshot,
      deleteSnapshot,
      exportActiveProjectJson,
      importProjectJson,
      activeReadiness,
      activeSimulation,
      lastSavedAt,
      isSharedReadOnly,
      getShareUrl,
      cloneSharedToWorkspace,
      exitSharedPreview,
      setUnitSystem,
    ],
  );

  return <ProjectContext.Provider value={value}>{children}</ProjectContext.Provider>;
}

export function useProject(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProject must be used inside ProjectProvider');
  return ctx;
}
