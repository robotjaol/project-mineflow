import React, { useMemo } from 'react';
import { ArrowLeft, ArrowRight, Check, Compass, X } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useProject } from '../../context/ProjectContext';
import { useTour } from '../../context/TourContext';
import { DEFAULT_MODULE_ORDER, DOMAIN_MODULES, disableModuleWithDependents, enableModuleWithDeps } from '../../domain/modules';
import type { DomainModuleId, MineType, MiningMethod, OperationalPhase, UnitSystem } from '../../domain/types';
import { assessProjectReadiness } from '../../domain/validation';
import { EquipmentBuilder } from './EquipmentBuilder';
import { SpatialMapEditor } from './SpatialMapEditor';

const STEPS = [
  { id: 0, code: '01', label: 'Identity & Units' },
  { id: 1, code: '02', label: 'Site & Spatial Map' },
  { id: 2, code: '03', label: 'Equipment Fleet' },
  { id: 3, code: '04', label: 'Production & Shifts' },
  { id: 4, code: '05', label: 'Modules & Readiness' },
];

export function ProjectSetupWizard() {
  const { startTour } = useTour();
  const { pushToast } = useMine();
  const {
    wizardDraft,
    wizardInitialPath,
    wizardStep: step,
    setWizardStep: setStep,
    updateWizardDraft,
    commitWizardProject,
    cancelWizard,
  } = useProject();

  const readiness = useMemo(
    () => (wizardDraft ? assessProjectReadiness(wizardDraft) : null),
    [wizardDraft],
  );

  if (!wizardDraft || !readiness) return null;

  const setUnitSystem = (system: UnitSystem) => {
    updateWizardDraft((prev) => ({
      ...prev,
      units:
        system === 'imperial'
          ? {
              ...prev.units,
              system: 'imperial',
              massUnit: 'st',
              volumeUnit: 'yd3',
              distanceUnit: 'mi',
              shortLengthUnit: 'ft',
              speedUnit: 'mph',
              fuelUnit: 'gal',
              powerUnit: 'hp',
              areaUnit: 'ac',
            }
          : {
              ...prev.units,
              system: 'metric',
              massUnit: 't',
              volumeUnit: 'BCM',
              distanceUnit: 'km',
              shortLengthUnit: 'm',
              speedUnit: 'km/h',
              fuelUnit: 'L',
              powerUnit: 'kW',
              areaUnit: 'ha',
            },
    }));
  };

  const toggleModule = (modId: DomainModuleId, enabled: boolean) => {
    updateWizardDraft((prev) => {
      if (enabled) {
        return { ...prev, modules: enableModuleWithDeps(prev.modules, modId).next };
      }
      const res = disableModuleWithDependents(prev.modules, modId);
      if (res.blockedByRequired) return prev;
      return { ...prev, modules: res.next };
    });
  };

  const handleCreateProject = () => {
    const label = wizardDraft.metadata.name.trim() || 'Untitled Mining Project';
    commitWizardProject();
    pushToast('success', 'Project created', `${label} is now open in your workspace.`);
  };

  const handleGuideStep = () => {
    if (wizardInitialPath === 'template') {
      const idx = step >= 4 ? 5 : step >= 2 ? 4 : 3;
      startTour('template', idx);
    } else {
      startTour('build', Math.min(step + 1, 5));
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F5F5F7] text-[#1D1D1F] flex flex-col">
      {/* Persistent Wizard Header */}
      <header className="h-[56px] shrink-0 bg-white border-b border-[#E5E5EA] px-5 sm:px-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={cancelWizard}
            aria-label="Cancel setup"
            className="w-8 h-8 rounded-[7px] border border-[#E5E5EA] flex items-center justify-center text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold truncate">
              {wizardInitialPath === 'blank' ? 'New Blank Project' : 'Customize Template'}
            </div>
            <div className="text-[11px] text-[#6E6E73] truncate">
              {wizardDraft.metadata.name || 'Untitled Project'} · Step {step + 1} of {STEPS.length}
            </div>
          </div>
        </div>

        {/* Stepper Pills */}
        <nav className="hidden lg:flex items-center gap-1">
          {STEPS.map((s) => {
            const active = s.id === step;
            const done = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(s.id)}
                className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] text-[12px] font-medium cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#1D1D1F] text-white'
                    : done
                      ? 'text-[#0071E3] hover:bg-[#0071E3]/[0.06]'
                      : 'text-[#6E6E73] hover:bg-[#F2F2F7]'
                }`}
              >
                <span className="font-mono text-[10.5px] opacity-80">{s.code}</span>
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="wizard-guide-btn"
            onClick={handleGuideStep}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[7px] bg-[#FFD60A] text-[#111827] text-[11.5px] font-semibold hover:bg-[#FACC15] cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {wizardInitialPath === 'template' ? 'Template Guide' : 'Guide this step'}
            </span>
          </button>
          <button
            type="button"
            data-testid="wizard-create-btn"
            onClick={handleCreateProject}
            className="h-8 px-3.5 rounded-[7px] bg-[#0071E3] text-white text-[12px] font-medium hover:bg-[#0066CC] cursor-pointer whitespace-nowrap"
          >
            Create Project
          </button>
        </div>
      </header>

      {/* Mobile / Tablet Stepper Bar */}
      <nav
        aria-label="Setup steps"
        className="lg:hidden bg-white border-b border-[#E5E5EA] px-4 py-2 overflow-x-auto flex items-center gap-1.5"
      >
        {STEPS.map((s) => {
          const active = s.id === step;
          const done = s.id < step;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStep(s.id)}
              className={`shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] text-[11.5px] font-medium cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#1D1D1F] text-white'
                  : done
                    ? 'bg-[#EFF6FF] text-[#0071E3]'
                    : 'bg-[#F5F5F7] text-[#6E6E73]'
              }`}
            >
              <span className="font-mono text-[10px] opacity-80">{s.code}</span>
              <span>{s.label}</span>
            </button>
          );
        })}
      </nav>

      <main className="flex-1 w-full max-w-[1220px] mx-auto px-5 sm:px-8 py-6 grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Main Step Canvas */}
        <div data-testid="wizard-step-panel" className="xl:col-span-9 space-y-5">
          {step === 0 && (
            <div className="rounded-[14px] border border-[#E5E5EA] bg-white p-6 space-y-5">
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Identity & Measurement Units</h2>
                <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                  Core metadata, mining method, coordinate reference system, and unit preferences.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[12.5px]">
                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Project Name</span>
                  <input
                    data-testid="wizard-name-input"
                    value={wizardDraft.metadata.name}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, name: e.target.value },
                      }))
                    }
                    placeholder="e.g. West Ridge Quarry"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Project Code</span>
                  <input
                    value={wizardDraft.metadata.code}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, code: e.target.value },
                      }))
                    }
                    placeholder="WRQ-01"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Company / Operator</span>
                  <input
                    value={wizardDraft.metadata.company}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, company: e.target.value },
                      }))
                    }
                    placeholder="Company name"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Site Location</span>
                  <input
                    value={wizardDraft.metadata.location}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, location: e.target.value },
                      }))
                    }
                    placeholder="Region, Country"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Commodity / Mine Type</span>
                  <select
                    value={wizardDraft.metadata.mineType}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, mineType: e.target.value as MineType },
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#E5E5EA] bg-white focus:outline-none focus:border-[#0071E3]"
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

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Mining Method</span>
                  <select
                    value={wizardDraft.metadata.miningMethod}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, miningMethod: e.target.value as MiningMethod },
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#E5E5EA] bg-white focus:outline-none focus:border-[#0071E3]"
                  >
                    <option value="open_pit_truck_shovel">Open-Pit Truck & Shovel</option>
                    <option value="strip_mining">Strip Mining</option>
                    <option value="contour_mining">Contour Mining</option>
                    <option value="terrace_quarry">Terrace Quarry</option>
                    <option value="selective_mining">Selective Mining</option>
                    <option value="custom">Custom</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Operational Phase</span>
                  <select
                    value={wizardDraft.metadata.operationalPhase}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        metadata: { ...p.metadata, operationalPhase: e.target.value as OperationalPhase },
                      }))
                    }
                    className="w-full h-9 px-2.5 rounded-[8px] border border-[#E5E5EA] bg-white focus:outline-none focus:border-[#0071E3]"
                  >
                    <option value="concept">Concept</option>
                    <option value="feasibility">Feasibility</option>
                    <option value="pre_production">Pre-Production</option>
                    <option value="production">Production</option>
                    <option value="expansion">Expansion</option>
                    <option value="rehabilitation">Rehabilitation</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[#6E6E73] font-medium">Coordinate Reference System</span>
                  <input
                    value={wizardDraft.siteBoundary.crs}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        siteBoundary: { ...p.siteBoundary, crs: e.target.value },
                      }))
                    }
                    placeholder="WGS84 / UTM Zone 50S"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono text-[12px] focus:outline-none focus:border-[#0071E3]"
                  />
                </label>
              </div>

              <div className="pt-4 border-t border-[#F2F2F7] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-[12.5px] font-medium text-[#1D1D1F]">Unit System</div>
                  <div className="text-[11.5px] text-[#6E6E73]">Internal engine computes canonical metric; UI formats accordingly.</div>
                </div>
                <div className="inline-flex items-center p-0.5 rounded-[8px] border border-[#E5E5EA] bg-[#F5F5F7]">
                  {(['metric', 'imperial'] as const).map((sys) => (
                    <button
                      key={sys}
                      type="button"
                      onClick={() => setUnitSystem(sys)}
                      className={`h-7 px-3 rounded-[6px] text-[12px] font-medium cursor-pointer capitalize ${
                        wizardDraft.units.system === sys
                          ? 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                          : 'text-[#6E6E73]'
                      }`}
                    >
                      {sys}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Site Boundary & Spatial Workspace</h2>
                <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                  Draw your site polygon, place loading/dumping/facility nodes, link haul routes, or import GeoJSON.
                </p>
              </div>
              <SpatialMapEditor project={wizardDraft} onChange={updateWizardDraft} compact />
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Equipment Fleet Builder</h2>
                <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                  Build a heterogeneous fleet from the catalog or add custom equipment specs with your own payloads and costs.
                </p>
              </div>
              <EquipmentBuilder project={wizardDraft} onChange={updateWizardDraft} />
            </div>
          )}

          {step === 3 && (
            <div className="rounded-[14px] border border-[#E5E5EA] bg-white p-6 space-y-5">
              <div>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Production, Shifts & Economics</h2>
                <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                  Optional baseline operating assumptions. All figures remain editable inside Project Studio.
                </p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-[12px]">
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Target (t/h)</span>
                  <input
                    type="number"
                    min={0}
                    value={wizardDraft.production.targetTonnesPerHour}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        production: { ...p.production, targetTonnesPerHour: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Default Haul (km)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0.1}
                    value={wizardDraft.production.defaultHaulDistanceKm}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        production: { ...p.production, defaultHaulDistanceKm: Math.max(0.1, Number(e.target.value) || 0.1) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Rolling Resistance (%)</span>
                  <input
                    type="number"
                    step="0.5"
                    min={1}
                    value={wizardDraft.production.roadRollingResistancePct}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        production: { ...p.production, roadRollingResistancePct: Math.max(1, Number(e.target.value) || 2) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Shift Duration (h)</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={wizardDraft.shifts.shiftDurationHours}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        shifts: { ...p.shifts, shiftDurationHours: Math.max(1, Math.min(24, Number(e.target.value) || 8)) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Operating h/day</span>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={wizardDraft.shifts.operatingHoursPerDay}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        shifts: { ...p.shifts, operatingHoursPerDay: Math.max(1, Math.min(24, Number(e.target.value) || 16)) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Fuel Price ($/L)</span>
                  <input
                    type="number"
                    step="0.05"
                    min={0}
                    value={wizardDraft.costs.fuelPricePerLiter}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        costs: { ...p.costs, fuelPricePerLiter: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Ore Density (t/BCM)</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0.5}
                    value={wizardDraft.geology.oreDensityTPerBcm}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        geology: { ...p.geology, oreDensityTPerBcm: Math.max(0.5, Number(e.target.value) || 1.3) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Ore Revenue ($/t)</span>
                  <input
                    type="number"
                    min={0}
                    value={wizardDraft.costs.oreRevenuePerTonne}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        costs: { ...p.costs, oreRevenuePerTonne: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#6E6E73]">Stripping Ratio</span>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={wizardDraft.geology.strippingRatio}
                    onChange={(e) =>
                      updateWizardDraft((p) => ({
                        ...p,
                        geology: { ...p.geology, strippingRatio: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] font-mono tabular-nums"
                  />
                </label>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="rounded-[14px] border border-[#E5E5EA] bg-white overflow-hidden">
              <div className="px-6 py-4 border-b border-[#E5E5EA]">
                <h2 className="text-[18px] font-semibold tracking-[-0.02em]">Active Domain Modules (19)</h2>
                <p className="text-[12.5px] text-[#6E6E73] mt-0.5">
                  Enable only the capabilities this project needs. Dependencies resolve automatically.
                </p>
              </div>
              <div className="divide-y divide-[#F2F2F7]">
                {DEFAULT_MODULE_ORDER.map((modId) => {
                  const desc = DOMAIN_MODULES.find((d) => d.id === modId);
                  if (!desc) return null;
                  const state = wizardDraft.modules[modId];
                  const isReq = desc.tier === 'required';
                  return (
                    <div key={modId} className="px-6 py-3 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[13px] font-medium text-[#1D1D1F]">
                          <span>{desc.name}</span>
                          <span className="text-[10.5px] font-mono text-[#86868B] uppercase">
                            {desc.tier}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[#6E6E73] truncate">{desc.description}</div>
                      </div>
                      <button
                        type="button"
                        disabled={isReq}
                        onClick={() => toggleModule(modId, !state.enabled)}
                        className={`shrink-0 h-7 w-12 rounded-full p-0.5 transition-colors flex items-center ${
                          state.enabled ? 'bg-[#0071E3] justify-end' : 'bg-[#E5E5EA] justify-start'
                        } ${isReq ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                        aria-label={`Toggle ${desc.name}`}
                      >
                        <span className="w-6 h-6 rounded-full bg-white shadow-sm flex items-center justify-center">
                          {state.enabled && <Check className="w-3 h-3 text-[#0071E3]" />}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step Footer Navigation */}
          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={step === 0}
              onClick={() => setStep(Math.max(0, step - 1))}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] border border-[#E5E5EA] bg-white text-[12.5px] font-medium text-[#1D1D1F] disabled:opacity-40 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <div className="flex items-center gap-2">
              {step < STEPS.length - 1 ? (
                <>
                  <button
                    type="button"
                    onClick={handleCreateProject}
                    className="h-9 px-3.5 rounded-[8px] border border-[#E5E5EA] bg-white text-[12.5px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                  >
                    Skip Optional & Create
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(Math.min(STEPS.length - 1, step + 1))}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#1D1D1F] text-white text-[12.5px] font-medium hover:bg-[#3A3A3C] cursor-pointer"
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleCreateProject}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#0071E3] text-white text-[12.5px] font-medium hover:bg-[#0066CC] cursor-pointer"
                >
                  <span>Open Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Live Readiness Summary Rail */}
        <aside
          data-testid="wizard-readiness-panel"
          className="xl:col-span-3 rounded-[14px] border border-[#E5E5EA] bg-white p-5 space-y-4 sticky top-6"
        >
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.04em] text-[#86868B]">Readiness</div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-[26px] font-semibold font-mono tabular-nums tracking-[-0.03em]">
                {readiness.readinessPct}%
              </span>
              <span className="text-[12px] font-medium text-[#6E6E73]">{readiness.status}</span>
            </div>
            <div className="mt-2 h-1.5 w-full rounded-full bg-[#F2F2F7] overflow-hidden">
              <div
                className="h-full bg-[#0071E3] rounded-full transition-all"
                style={{ width: `${readiness.readinessPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-1.5 text-[12px] pt-2 border-t border-[#F2F2F7] font-mono tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#6E6E73] font-sans">Required</span>
              <span>{readiness.requiredComplete}/{readiness.requiredTotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E6E73] font-sans">Recommended</span>
              <span>{readiness.recommendedComplete}/{readiness.recommendedTotal}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E6E73] font-sans">Fleet units</span>
              <span>{wizardDraft.fleet.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E6E73] font-sans">Spatial nodes</span>
              <span>{wizardDraft.spatialNodes.length}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E6E73] font-sans">Haul routes</span>
              <span>{wizardDraft.routes.length}</span>
            </div>
          </div>

          {readiness.missingMandatory.length > 0 && (
            <div className="pt-2 border-t border-[#F2F2F7] space-y-1.5">
              <div className="text-[11px] font-medium text-[#B45309]">Still needed for simulation</div>
              <ul className="space-y-1 text-[11.5px] text-[#6E6E73]">
                {readiness.missingMandatory.slice(0, 4).map((m, i) => (
                  <li key={i}>· {m}</li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-[11px] text-[#86868B] leading-relaxed pt-2 border-t border-[#F2F2F7]">
            You can create the project now and finish optional setup later inside Project Studio.
          </p>
        </aside>
      </main>
    </div>
  );
}
