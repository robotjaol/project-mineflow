import type { ModuleId } from '../types/mine';
import type { DomainModuleDescriptor, DomainModuleId, ModuleActivationState } from './types';

export const DOMAIN_MODULES: DomainModuleDescriptor[] = [
  {
    id: 'project_config',
    name: 'Project Configuration',
    shortName: 'Configuration',
    description: 'Project identity, units, coordinate datum, and modular workspace toggles.',
    tier: 'required',
    dependencies: [],
    defaultEnabled: true,
    workspaceGroup: 'System',
  },
  {
    id: 'mine_geometry',
    name: 'Mine Geometry & Spatial',
    shortName: 'Geometry',
    description: 'Site boundaries, pit benches, ramps, dumps, stockpiles, and facilities.',
    tier: 'recommended',
    dependencies: ['project_config'],
    defaultEnabled: true,
    workspaceGroup: 'Operations',
  },
  {
    id: 'geological_model',
    name: 'Geological Model',
    shortName: 'Geology',
    description: 'Mining blocks, density, swell factor, grades, cutoff, and stripping ratio.',
    tier: 'recommended',
    dependencies: ['project_config', 'mine_geometry'],
    defaultEnabled: true,
    workspaceGroup: 'Planning',
  },
  {
    id: 'equipment_fleet',
    name: 'Equipment Fleet',
    shortName: 'Fleet',
    description: 'Heterogeneous fleet roster, custom specs library, and assignments.',
    tier: 'required',
    dependencies: ['project_config'],
    defaultEnabled: true,
    workspaceGroup: 'Operations',
  },
  {
    id: 'haul_road_network',
    name: 'Haul Road Network',
    shortName: 'Haul Roads',
    description: 'Haul route links, distances, grades, rolling resistance, and speed caps.',
    tier: 'recommended',
    dependencies: ['mine_geometry'],
    defaultEnabled: true,
    workspaceGroup: 'Operations',
  },
  {
    id: 'fleet_dispatch',
    name: 'Fleet Dispatch',
    shortName: 'Dispatch',
    description: 'Dynamic shovel-to-truck assignment, hold/release, and queueing rules.',
    tier: 'recommended',
    dependencies: ['equipment_fleet', 'haul_road_network'],
    defaultEnabled: true,
    workspaceGroup: 'Operations',
  },
  {
    id: 'production_planning',
    name: 'Production Planning',
    shortName: 'Production',
    description: 'Shift targets, ore/waste split, payload compliance, and blast inventory.',
    tier: 'required',
    dependencies: ['project_config', 'equipment_fleet'],
    defaultEnabled: true,
    workspaceGroup: 'Analytics',
  },
  {
    id: 'material_movement',
    name: 'Material Movement',
    shortName: 'Movement',
    description: 'Cycle time decomposition, truck-count reconciliation, and carryback loss.',
    tier: 'recommended',
    dependencies: ['production_planning', 'haul_road_network'],
    defaultEnabled: true,
    workspaceGroup: 'Analytics',
  },
  {
    id: 'maintenance',
    name: 'Maintenance & Health',
    shortName: 'Health',
    description: 'Vibration, coolant, oil condition monitoring, RUL, and PM scheduling.',
    tier: 'optional',
    dependencies: ['equipment_fleet'],
    defaultEnabled: true,
    workspaceGroup: 'Analytics',
  },
  {
    id: 'fuel_energy',
    name: 'Fuel & Energy',
    shortName: 'Energy',
    description: 'Diesel burn, L/t intensity, trolley assist offset, and CO2e per BCM.',
    tier: 'optional',
    dependencies: ['equipment_fleet', 'haul_road_network'],
    defaultEnabled: true,
    workspaceGroup: 'Analytics',
  },
  {
    id: 'workforce_shifts',
    name: 'Workforce & Shifts',
    shortName: 'Shifts',
    description: 'Shift roster, operating hours/day, crew count, and changeover losses.',
    tier: 'recommended',
    dependencies: ['project_config'],
    defaultEnabled: true,
    workspaceGroup: 'Planning',
  },
  {
    id: 'cost_management',
    name: 'Cost Management',
    shortName: 'Economics',
    description: 'Unit operating cost, hourly fleet rates, revenue, and margin sensitivity.',
    tier: 'optional',
    dependencies: ['equipment_fleet', 'production_planning'],
    defaultEnabled: true,
    workspaceGroup: 'Planning',
  },
  {
    id: 'safety_risk',
    name: 'Safety & Risk',
    shortName: 'Safety',
    description: 'Ramp grade caps, TKPH thermal guard, berm heights, and road hazards.',
    tier: 'optional',
    dependencies: ['haul_road_network', 'equipment_fleet'],
    defaultEnabled: true,
    workspaceGroup: 'Analytics',
  },
  {
    id: 'environmental',
    name: 'Environmental Monitoring',
    shortName: 'Environment',
    description: 'Weather effects, dust suppression, carbon exposure, and rehab targets.',
    tier: 'optional',
    dependencies: ['fuel_energy'],
    defaultEnabled: true,
    workspaceGroup: 'Planning',
  },
  {
    id: 'digital_twin',
    name: 'Digital Twin Visualization',
    shortName: 'Digital Twin',
    description: 'Interactive 3D open-pit terrain, fleet kinematics, layers, and camera.',
    tier: 'recommended',
    dependencies: ['mine_geometry', 'equipment_fleet'],
    defaultEnabled: true,
    workspaceGroup: 'Operations',
  },
  {
    id: 'simulation_engine',
    name: 'Simulation Engine',
    shortName: 'Simulation',
    description: 'Deterministic cycle time, productivity, queueing, and scenario solver.',
    tier: 'required',
    dependencies: ['project_config', 'equipment_fleet', 'production_planning'],
    defaultEnabled: true,
    workspaceGroup: 'Planning',
  },
  {
    id: 'optimization_engine',
    name: 'Optimization Engine',
    shortName: 'Optimization',
    description: 'Match-factor heuristics, fleet sensitivity sweeps, and road ROI ranking.',
    tier: 'optional',
    dependencies: ['simulation_engine', 'haul_road_network'],
    defaultEnabled: true,
    workspaceGroup: 'Operations',
  },
  {
    id: 'analytics',
    name: 'Analytics & Data Science',
    shortName: 'Analytics',
    description: '24-chart algorithms lab, regression forecasts, and local CSV cleaner.',
    tier: 'optional',
    dependencies: ['simulation_engine'],
    defaultEnabled: true,
    workspaceGroup: 'Analytics',
  },
  {
    id: 'reporting',
    name: 'Reporting & Export',
    shortName: 'Reporting',
    description: 'Printable shift reports, JSON config export, and version snapshots.',
    tier: 'optional',
    dependencies: ['project_config'],
    defaultEnabled: true,
    workspaceGroup: 'System',
  },
];

export const DEFAULT_MODULE_ORDER: DomainModuleId[] = DOMAIN_MODULES.map((m) => m.id);

export function getModuleDescriptor(id: DomainModuleId): DomainModuleDescriptor {
  return DOMAIN_MODULES.find((m) => m.id === id) ?? DOMAIN_MODULES[0];
}

export function createDefaultModuleStates(mode: 'blank' | 'template'): Record<DomainModuleId, ModuleActivationState> {
  const out = {} as Record<DomainModuleId, ModuleActivationState>;
  DOMAIN_MODULES.forEach((m) => {
    out[m.id] = {
      enabled: mode === 'blank' ? m.tier === 'required' || m.id === 'digital_twin' || m.id === 'mine_geometry' || m.id === 'haul_road_network' || m.id === 'reporting' : m.defaultEnabled,
      configured: mode === 'template',
    };
  });
  return out;
}

/**
 * Enable a module and automatically enable all transitive dependencies.
 */
export function enableModuleWithDeps(
  states: Record<DomainModuleId, ModuleActivationState>,
  moduleId: DomainModuleId,
): { next: Record<DomainModuleId, ModuleActivationState>; autoEnabled: DomainModuleId[] } {
  const next: Record<DomainModuleId, ModuleActivationState> = { ...states };
  const autoEnabled: DomainModuleId[] = [];
  const visit = (id: DomainModuleId, root: boolean) => {
    const desc = getModuleDescriptor(id);
    desc.dependencies.forEach((dep) => {
      if (!next[dep]?.enabled) {
        next[dep] = { ...next[dep], enabled: true };
        autoEnabled.push(dep);
        visit(dep, false);
      }
    });
    if (!next[id]?.enabled) {
      next[id] = { ...next[id], enabled: true };
      if (!root) autoEnabled.push(id);
    }
  };
  visit(moduleId, true);
  return { next, autoEnabled };
}

/**
 * Disable a module if not required, and collect dependents that will also disable.
 */
export function disableModuleWithDependents(
  states: Record<DomainModuleId, ModuleActivationState>,
  moduleId: DomainModuleId,
): { next: Record<DomainModuleId, ModuleActivationState>; blockedByRequired: boolean; disabled: DomainModuleId[] } {
  const target = getModuleDescriptor(moduleId);
  if (target.tier === 'required') {
    return { next: states, blockedByRequired: true, disabled: [] };
  }
  const next: Record<DomainModuleId, ModuleActivationState> = { ...states };
  const disabled: DomainModuleId[] = [];
  const visit = (id: DomainModuleId) => {
    if (!next[id]?.enabled) return;
    const desc = getModuleDescriptor(id);
    if (desc.tier === 'required') return;
    next[id] = { ...next[id], enabled: false };
    disabled.push(id);
    DOMAIN_MODULES.forEach((other) => {
      if (other.dependencies.includes(id) && next[other.id]?.enabled) {
        visit(other.id);
      }
    });
  };
  visit(moduleId);
  return { next, blockedByRequired: false, disabled };
}

/**
 * Maps workspace UI navigation routes to their governing domain module(s).
 */
export const WORKSPACE_MODULE_REQUIREMENTS: Record<ModuleId, DomainModuleId[]> = {
  overview: ['project_config'],
  twin: ['digital_twin'],
  fleet: ['equipment_fleet'],
  haulage: ['optimization_engine'],
  cycle: ['material_movement'],
  queues: ['fleet_dispatch'],
  production: ['production_planning'],
  predictive: ['analytics'],
  health: ['maintenance'],
  energy: ['fuel_energy'],
  datascience: ['analytics'],
  scenarios: ['simulation_engine'],
  economics: ['cost_management'],
  explorer: ['analytics'],
  config: ['project_config'],
  docs: ['project_config'],
};

export function isWorkspaceRouteEnabled(
  routeId: ModuleId,
  modules: Record<DomainModuleId, ModuleActivationState>,
): boolean {
  const reqs = WORKSPACE_MODULE_REQUIREMENTS[routeId] ?? ['project_config'];
  return reqs.every((m) => modules[m]?.enabled !== false);
}
