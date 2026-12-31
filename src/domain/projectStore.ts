import { DEFAULT_MODULE_ORDER, createDefaultModuleStates } from './modules';
import { BUILT_IN_TEMPLATES, createBlankProject, instantiateTemplate } from './templates';
import {
  PROJECT_SCHEMA_VERSION,
  type MineProject,
  type ProjectTemplate,
  type ProjectVersionEntry,
} from './types';

export const WORKSPACE_STORAGE_KEY = 'mineflow_projects_v2';

export interface PersistedWorkspaceState {
  schemaVersion: number;
  activeProjectId: string | null;
  hasCompletedOnboarding: boolean;
  projects: MineProject[];
  customTemplates: Omit<ProjectTemplate, 'build'>[];
}

export function createEmptyWorkspaceState(): PersistedWorkspaceState {
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    activeProjectId: null,
    hasCompletedOnboarding: false,
    projects: [],
    customTemplates: [],
  };
}

/**
 * Validates and migrates an imported or stored MineProject JSON payload.
 */
export function parseProjectJson(raw: string): { project: MineProject | null; error: string | null } {
  try {
    const parsed = JSON.parse(raw) as Partial<MineProject>;
    if (!parsed || typeof parsed !== 'object') {
      return { project: null, error: 'JSON root must be a valid project object.' };
    }
    if (!parsed.metadata || typeof parsed.metadata.name !== 'string') {
      return { project: null, error: 'Missing required metadata.name field.' };
    }

    const base = createBlankProject({
      name: parsed.metadata.name,
      company: parsed.metadata.company,
      location: parsed.metadata.location,
    });

    const migrated: MineProject = {
      ...base,
      ...parsed,
      schemaVersion: PROJECT_SCHEMA_VERSION,
      metadata: {
        ...base.metadata,
        ...parsed.metadata,
        id: parsed.metadata.id || base.metadata.id,
        updatedAt: new Date().toISOString(),
      },
      units: { ...base.units, ...(parsed.units ?? {}) },
      modules: { ...createDefaultModuleStates('blank'), ...(parsed.modules ?? {}) },
      navOrder: Array.isArray(parsed.navOrder) && parsed.navOrder.length > 0 ? parsed.navOrder : [...DEFAULT_MODULE_ORDER],
      siteBoundary: { ...base.siteBoundary, ...(parsed.siteBoundary ?? {}) },
      pitGeometry: { ...base.pitGeometry, ...(parsed.pitGeometry ?? {}) },
      geology: { ...base.geology, ...(parsed.geology ?? {}) },
      spatialNodes: Array.isArray(parsed.spatialNodes) ? parsed.spatialNodes : [],
      miningBlocks: Array.isArray(parsed.miningBlocks) ? parsed.miningBlocks : [],
      routes: Array.isArray(parsed.routes) ? parsed.routes : [],
      equipmentLibrary: Array.isArray(parsed.equipmentLibrary) && parsed.equipmentLibrary.length > 0 ? parsed.equipmentLibrary : base.equipmentLibrary,
      fleet: Array.isArray(parsed.fleet) ? parsed.fleet : [],
      production: { ...base.production, ...(parsed.production ?? {}) },
      shifts: { ...base.shifts, ...(parsed.shifts ?? {}) },
      costs: { ...base.costs, ...(parsed.costs ?? {}) },
      safety: { ...base.safety, ...(parsed.safety ?? {}) },
      environmental: { ...base.environmental, ...(parsed.environmental ?? {}) },
      permissions: { ...base.permissions, ...(parsed.permissions ?? {}) },
      versions: Array.isArray(parsed.versions) ? parsed.versions : [],
    };
    return { project: migrated, error: null };
  } catch (err) {
    return { project: null, error: err instanceof Error ? err.message : 'Invalid JSON file.' };
  }
}

export function serializeProjectJson(project: MineProject): string {
  return JSON.stringify(project, null, 2);
}

export function createVersionSnapshot(project: MineProject, label: string, summary?: string): ProjectVersionEntry {
  const withoutVersions: MineProject = { ...project, versions: [] };
  return {
    id: `ver-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    label: label.trim() || `Snapshot ${project.versions.length + 1}`,
    savedAt: new Date().toISOString(),
    summary:
      summary ||
      `${project.fleet.length} units · ${project.routes.length} routes · ${project.production.targetTonnesPerHour.toLocaleString()} t/h target`,
    payloadJson: JSON.stringify(withoutVersions),
  };
}

export function restoreVersionSnapshot(current: MineProject, entry: ProjectVersionEntry): MineProject | null {
  const { project } = parseProjectJson(entry.payloadJson);
  if (!project) return null;
  return {
    ...project,
    metadata: {
      ...project.metadata,
      id: current.metadata.id,
      updatedAt: new Date().toISOString(),
    },
    versions: current.versions,
  };
}

/**
 * Loads multi-project workspace from localStorage with backward compatibility
 * for legacy single-project mineflow_v2_* settings.
 */
export function loadWorkspaceState(): PersistedWorkspaceState {
  if (typeof window === 'undefined') return createEmptyWorkspaceState();
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedWorkspaceState>;
      const projects = Array.isArray(parsed.projects)
        ? parsed.projects
            .map((p) => parseProjectJson(JSON.stringify(p)).project)
            .filter((p): p is MineProject => p !== null)
        : [];
      const customTemplates = Array.isArray(parsed.customTemplates) ? parsed.customTemplates : [];
      const activeProjectId =
        parsed.activeProjectId && projects.some((p) => p.metadata.id === parsed.activeProjectId)
          ? parsed.activeProjectId
          : projects[0]?.metadata.id ?? null;
      return {
        schemaVersion: PROJECT_SCHEMA_VERSION,
        activeProjectId,
        hasCompletedOnboarding: Boolean(parsed.hasCompletedOnboarding && projects.length > 0),
        projects,
        customTemplates,
      };
    }

    // Backward-compatible migration: detect legacy config saved under mineflow_v2_config
    const legacyConfigRaw = window.localStorage.getItem('mineflow_v2_config');
    if (legacyConfigRaw) {
      const legacy = JSON.parse(legacyConfigRaw) as { siteName?: string; pitCode?: string; benchCount?: number; benchHeightM?: number };
      const coalTpl = BUILT_IN_TEMPLATES[0];
      const migrated = instantiateTemplate(coalTpl, legacy.siteName || 'Kaltim East Pit - Sector B');
      migrated.metadata.sourceKind = 'migrated';
      if (legacy.pitCode) migrated.metadata.code = legacy.pitCode;
      if (legacy.benchCount) migrated.pitGeometry.benchCount = legacy.benchCount;
      if (legacy.benchHeightM) migrated.pitGeometry.benchHeightM = legacy.benchHeightM;
      return {
        schemaVersion: PROJECT_SCHEMA_VERSION,
        activeProjectId: migrated.metadata.id,
        hasCompletedOnboarding: true,
        projects: [migrated],
        customTemplates: [],
      };
    }
  } catch {
    // Corrupted storage falls back cleanly to empty workspace launcher
  }
  return createEmptyWorkspaceState();
}

export function saveWorkspaceState(state: PersistedWorkspaceState): boolean {
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function hydrateCustomTemplates(raw: Omit<ProjectTemplate, 'build'>[]): ProjectTemplate[] {
  return raw
    .filter((t) => t && t.serialized)
    .map((t) => ({
      ...t,
      build: () => JSON.parse(JSON.stringify(t.serialized)) as MineProject,
    }));
}

export function stripTemplateForStorage(tpl: ProjectTemplate): Omit<ProjectTemplate, 'build'> {
  const { build: _build, ...rest } = tpl;
  void _build;
  return {
    ...rest,
    serialized: tpl.serialized ?? tpl.build(),
  };
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Encodes a MineProject into a compact URL-safe token for read-only teammate sharing.
 * Strips version history snapshots to keep URLs lean and safe for browsers.
 */
export function encodeProjectShareToken(project: MineProject): string {
  const lean: MineProject = { ...project, versions: [] };
  const json = JSON.stringify(lean);
  const bytes = new TextEncoder().encode(json);
  return bytesToBase64Url(bytes);
}

export function decodeProjectShareToken(token: string): { project: MineProject | null; error: string | null } {
  try {
    if (!token || token.length < 8) return { project: null, error: 'Share token is empty or malformed.' };
    const bytes = base64UrlToBytes(token);
    const json = new TextDecoder().decode(bytes);
    const res = parseProjectJson(json);
    if (!res.project || res.error) return res;
    res.project.metadata.sourceKind = 'imported';
    return res;
  } catch {
    return { project: null, error: 'Could not decode shared project link.' };
  }
}

export function buildProjectShareUrl(project: MineProject): string {
  const token = encodeProjectShareToken(project);
  if (typeof window === 'undefined') return `?project=${token}`;
  const url = new URL(window.location.href);
  url.searchParams.set('project', token);
  url.hash = '#overview';
  return url.toString();
}

export function serializeProjectFleetCsv(project: MineProject): string {
  const headers = [
    'code',
    'category',
    'manufacturer',
    'model',
    'status',
    'payload_t',
    'bucket_m3',
    'power_kw',
    'fuel_lph',
    'speed_loaded_kmh',
    'speed_empty_kmh',
    'availability_pct',
    'utilization_pct',
    'cost_usd_hr',
    'assigned_route_id',
  ];
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = project.fleet.map((u) =>
    [
      u.code,
      u.category,
      u.manufacturer,
      u.model,
      u.status,
      u.payloadTonnes,
      u.bucketCapacityM3,
      u.enginePowerKw,
      u.fuelConsumptionLph,
      u.speedLoadedKmh,
      u.speedEmptyKmh,
      u.availabilityPct,
      u.utilizationPct,
      u.operatingCostPerHrUsd,
      u.assignedRouteId ?? '',
    ]
      .map(esc)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

