import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react';
import {
  DEFAULT_EQUIPMENT_LIBRARY,
  EQUIPMENT_CATEGORY_LABELS,
  createEquipmentInstance,
  isHaulerCategory,
  isLoaderCategory,
} from '../../domain/equipmentLibrary';
import type {
  EquipmentCategory,
  EquipmentInstance,
  EquipmentSpec,
  MineProject,
} from '../../domain/types';

interface EquipmentBuilderProps {
  project: MineProject;
  onChange: (updater: (prev: MineProject) => MineProject) => void;
}

export function EquipmentBuilder({ project, onChange }: EquipmentBuilderProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | EquipmentCategory>('all');
  const [addCount, setAddCount] = useState<number>(1);
  const [expandedUnitId, setExpandedUnitId] = useState<string | null>(null);
  const [showCustomForm, setShowCustomForm] = useState<boolean>(false);
  const [customSpec, setCustomSpec] = useState({
    category: 'haul_truck' as EquipmentCategory,
    manufacturer: '',
    model: '',
    payloadTonnes: 100,
    bucketCapacityM3: 0,
    enginePowerKw: 900,
    fuelConsumptionLph: 90,
    maxSpeedLoadedKmh: 28,
    maxSpeedEmptyKmh: 42,
    operatingCostPerHrUsd: 165,
  });

  const library = project.equipmentLibrary.length > 0 ? project.equipmentLibrary : DEFAULT_EQUIPMENT_LIBRARY;
  const filteredCatalog = useMemo(
    () =>
      library.filter((s) => categoryFilter === 'all' || s.category === categoryFilter),
    [library, categoryFilter],
  );

  const addInstancesFromSpec = (spec: EquipmentSpec, qty: number) => {
    const count = Math.max(1, Math.min(24, qty));
    onChange((prev) => {
      const nextFleet = [...prev.fleet];
      for (let i = 0; i < count; i++) {
        nextFleet.push(createEquipmentInstance(spec, nextFleet));
      }
      return { ...prev, fleet: nextFleet };
    });
  };

  const handleCreateCustomSpec = () => {
    if (!customSpec.manufacturer.trim() || !customSpec.model.trim()) return;
    const spec: EquipmentSpec = {
      id: `spec-custom-${Date.now().toString(36)}`,
      category: customSpec.category,
      manufacturer: customSpec.manufacturer.trim(),
      model: customSpec.model.trim(),
      payloadTonnes: isHaulerCategory(customSpec.category) ? customSpec.payloadTonnes : 0,
      bucketCapacityM3: isLoaderCategory(customSpec.category) ? customSpec.bucketCapacityM3 || 10 : 0,
      enginePowerKw: customSpec.enginePowerKw,
      fuelConsumptionLph: customSpec.fuelConsumptionLph,
      maxSpeedLoadedKmh: customSpec.maxSpeedLoadedKmh,
      maxSpeedEmptyKmh: customSpec.maxSpeedEmptyKmh,
      availabilityPct: 90,
      utilizationPct: 84,
      loadingTimeMin: isLoaderCategory(customSpec.category) ? 3.0 : 0,
      spottingTimeMin: 0.6,
      dumpingTimeMin: isHaulerCategory(customSpec.category) ? 1.1 : 0,
      acquisitionCostUsd: 0,
      operatingCostPerHrUsd: customSpec.operatingCostPerHrUsd,
      isCustom: true,
      isIllustrative: false,
    };
    onChange((prev) => ({
      ...prev,
      equipmentLibrary: [spec, ...prev.equipmentLibrary],
    }));
    addInstancesFromSpec(spec, 1);
    setCustomSpec((s) => ({ ...s, manufacturer: '', model: '' }));
    setShowCustomForm(false);
  };

  const updateInstance = (id: string, patch: Partial<EquipmentInstance>) => {
    onChange((prev) => ({
      ...prev,
      fleet: prev.fleet.map((u) => (u.id === id ? { ...u, ...patch } : u)),
    }));
  };

  const deleteInstance = (id: string) => {
    onChange((prev) => ({
      ...prev,
      fleet: prev.fleet.filter((u) => u.id !== id),
    }));
  };

  const truckCount = project.fleet.filter((u) => isHaulerCategory(u.category)).length;
  const loaderCount = project.fleet.filter((u) => isLoaderCategory(u.category)).length;
  const supportCount = project.fleet.length - truckCount - loaderCount;

  return (
    <div className="space-y-5">
      {/* Equipment Catalog Strip */}
      <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E5EA] flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[13px] font-semibold text-[#1D1D1F]">Equipment Catalog</div>
            <div className="text-[11.5px] text-[#6E6E73]">
              Illustrative multi-manufacturer specs · Customize any unit after adding
            </div>
          </div>
          <div className="flex items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as 'all' | EquipmentCategory)}
              className="h-8 px-2.5 rounded-[7px] border border-[#E5E5EA] bg-white text-[12px] text-[#1D1D1F]"
            >
              <option value="all">All categories</option>
              {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-[11.5px] text-[#6E6E73]">
              <span>Qty</span>
              <input
                type="number"
                min={1}
                max={20}
                value={addCount}
                onChange={(e) => setAddCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-12 h-8 px-2 rounded-[7px] border border-[#E5E5EA] font-mono tabular-nums text-[12px] text-[#1D1D1F] text-center"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowCustomForm((v) => !v)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[7px] border border-[#E5E5EA] bg-[#FAFAFC] text-[12px] font-medium text-[#1D1D1F] hover:bg-[#F2F2F7] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom Spec</span>
            </button>
          </div>
        </div>

        {showCustomForm && (
          <div className="px-4 py-3 border-b border-[#E5E5EA] bg-[#FAFAFC] grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[12px]">
            <select
              value={customSpec.category}
              onChange={(e) => setCustomSpec((s) => ({ ...s, category: e.target.value as EquipmentCategory }))}
              className="h-8 px-2 rounded-[6px] border border-[#E5E5EA] bg-white"
            >
              {Object.entries(EQUIPMENT_CATEGORY_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <input
              placeholder="Manufacturer"
              value={customSpec.manufacturer}
              onChange={(e) => setCustomSpec((s) => ({ ...s, manufacturer: e.target.value }))}
              className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white"
            />
            <input
              placeholder="Model name"
              value={customSpec.model}
              onChange={(e) => setCustomSpec((s) => ({ ...s, model: e.target.value }))}
              className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white"
            />
            {isHaulerCategory(customSpec.category) ? (
              <input
                type="number"
                placeholder="Payload (t)"
                value={customSpec.payloadTonnes}
                onChange={(e) => setCustomSpec((s) => ({ ...s, payloadTonnes: Number(e.target.value) || 0 }))}
                className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums"
              />
            ) : (
              <input
                type="number"
                placeholder="Bucket (m3)"
                value={customSpec.bucketCapacityM3}
                onChange={(e) => setCustomSpec((s) => ({ ...s, bucketCapacityM3: Number(e.target.value) || 0 }))}
                className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums"
              />
            )}
            <input
              type="number"
              placeholder="Power (kW)"
              value={customSpec.enginePowerKw}
              onChange={(e) => setCustomSpec((s) => ({ ...s, enginePowerKw: Number(e.target.value) || 0 }))}
              className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums"
            />
            <input
              type="number"
              placeholder="Fuel (L/h)"
              value={customSpec.fuelConsumptionLph}
              onChange={(e) => setCustomSpec((s) => ({ ...s, fuelConsumptionLph: Number(e.target.value) || 0 }))}
              className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums"
            />
            <input
              type="number"
              placeholder="Cost ($/h)"
              value={customSpec.operatingCostPerHrUsd}
              onChange={(e) => setCustomSpec((s) => ({ ...s, operatingCostPerHrUsd: Number(e.target.value) || 0 }))}
              className="h-8 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums"
            />
            <button
              type="button"
              onClick={handleCreateCustomSpec}
              className="h-8 rounded-[6px] bg-[#0071E3] text-white font-medium hover:bg-[#0066CC] cursor-pointer"
            >
              Save & Add Unit
            </button>
          </div>
        )}

        <div className="divide-y divide-[#F2F2F7] max-h-[240px] overflow-y-auto">
          {filteredCatalog.map((spec) => (
            <div key={spec.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-[12px] hover:bg-[#FAFAFC]">
              <div className="min-w-0">
                <div className="font-medium text-[#1D1D1F] truncate">
                  {spec.manufacturer} {spec.model}
                </div>
                <div className="text-[11px] text-[#6E6E73] font-mono tabular-nums">
                  {EQUIPMENT_CATEGORY_LABELS[spec.category]}
                  {spec.payloadTonnes > 0 ? ` · ${spec.payloadTonnes} t` : ''}
                  {spec.bucketCapacityM3 > 0 ? ` · ${spec.bucketCapacityM3} m3` : ''}
                  {` · ${spec.fuelConsumptionLph} L/h · $${spec.operatingCostPerHrUsd}/h`}
                </div>
              </div>
              <button
                type="button"
                onClick={() => addInstancesFromSpec(spec, addCount)}
                className="shrink-0 inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] border border-[#E5E5EA] bg-white text-[11.5px] font-medium text-[#0071E3] hover:border-[#0071E3] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add {addCount > 1 ? addCount : ''}</span>
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Active Fleet Roster */}
      <div className="rounded-[12px] border border-[#E5E5EA] bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E5E5EA] flex items-center justify-between gap-2">
          <div className="text-[13px] font-semibold text-[#1D1D1F]">Configured Fleet</div>
          <div className="text-[11.5px] font-mono tabular-nums text-[#6E6E73]">
            {project.fleet.length} total · {loaderCount} loaders · {truckCount} trucks · {supportCount} support
          </div>
        </div>

        {project.fleet.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <div className="text-[13px] font-medium text-[#1D1D1F]">No equipment added yet</div>
            <div className="text-[12px] text-[#6E6E73] mt-1">
              Add haul trucks, excavators, shovels, or custom specs from the catalog above.
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F2F7]">
            {project.fleet.map((unit) => {
              const expanded = expandedUnitId === unit.id;
              return (
                <div key={unit.id} className="bg-white">
                  <div className="px-4 py-2.5 flex items-center gap-3 text-[12px]">
                    <button
                      type="button"
                      onClick={() => setExpandedUnitId(expanded ? null : unit.id)}
                      className="text-[#86868B] hover:text-[#1D1D1F] cursor-pointer"
                      aria-label="Toggle unit details"
                    >
                      {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                    <input
                      value={unit.code}
                      onChange={(e) => updateInstance(unit.id, { code: e.target.value })}
                      className="w-20 h-7 px-1.5 rounded-[6px] border border-transparent hover:border-[#E5E5EA] focus:border-[#0071E3] focus:outline-none font-mono font-semibold text-[#1D1D1F]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[#1D1D1F] truncate">
                        {unit.manufacturer} {unit.model}
                      </div>
                      <div className="text-[11px] text-[#6E6E73] font-mono tabular-nums">
                        {EQUIPMENT_CATEGORY_LABELS[unit.category]}
                        {unit.payloadTonnes > 0 ? ` · ${unit.payloadTonnes} t` : ''}
                        {unit.bucketCapacityM3 > 0 ? ` · ${unit.bucketCapacityM3} m3` : ''}
                        {` · ${unit.availabilityPct}% avail · ${unit.utilizationPct}% util`}
                      </div>
                    </div>
                    <select
                      value={unit.status}
                      onChange={(e) => updateInstance(unit.id, { status: e.target.value as EquipmentInstance['status'] })}
                      className="h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white text-[11.5px] text-[#1D1D1F]"
                    >
                      <option value="active">Active</option>
                      <option value="standby">Standby</option>
                      <option value="maintenance">Maintenance</option>
                      <option value="down">Down</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => deleteInstance(unit.id)}
                      aria-label={`Delete ${unit.code}`}
                      className="p-1 text-[#86868B] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {expanded && (
                    <div className="px-11 pb-3.5 pt-1 grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px] text-[#6E6E73] bg-[#FAFAFC] border-t border-[#F2F2F7]">
                      {isHaulerCategory(unit.category) && (
                        <label className="space-y-0.5">
                          <span>Payload (t)</span>
                          <input
                            type="number"
                            value={unit.payloadTonnes}
                            onChange={(e) => updateInstance(unit.id, { payloadTonnes: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                          />
                        </label>
                      )}
                      {isLoaderCategory(unit.category) && (
                        <label className="space-y-0.5">
                          <span>Bucket (m3)</span>
                          <input
                            type="number"
                            step="0.5"
                            value={unit.bucketCapacityM3}
                            onChange={(e) => updateInstance(unit.id, { bucketCapacityM3: Math.max(0, Number(e.target.value) || 0) })}
                            className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                          />
                        </label>
                      )}
                      <label className="space-y-0.5">
                        <span>Fuel (L/h)</span>
                        <input
                          type="number"
                          value={unit.fuelConsumptionLph}
                          onChange={(e) => updateInstance(unit.id, { fuelConsumptionLph: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Cost ($/h)</span>
                        <input
                          type="number"
                          value={unit.operatingCostPerHrUsd}
                          onChange={(e) => updateInstance(unit.id, { operatingCostPerHrUsd: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Avail (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={unit.availabilityPct}
                          onChange={(e) => updateInstance(unit.id, { availabilityPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                          className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Util (%)</span>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={unit.utilizationPct}
                          onChange={(e) => updateInstance(unit.id, { utilizationPct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                          className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Loaded Speed (km/h)</span>
                        <input
                          type="number"
                          value={unit.speedLoadedKmh}
                          onChange={(e) => updateInstance(unit.id, { speedLoadedKmh: Math.max(0, Number(e.target.value) || 0) })}
                          className="w-full h-7 px-2 rounded-[6px] border border-[#E5E5EA] bg-white font-mono tabular-nums text-[#1D1D1F]"
                        />
                      </label>
                      <label className="space-y-0.5">
                        <span>Route</span>
                        <select
                          value={unit.assignedRouteId ?? ''}
                          onChange={(e) => updateInstance(unit.id, { assignedRouteId: e.target.value || null })}
                          className="w-full h-7 px-1.5 rounded-[6px] border border-[#E5E5EA] bg-white text-[#1D1D1F]"
                        >
                          <option value="">Unassigned</option>
                          {project.routes.map((rt) => (
                            <option key={rt.id} value={rt.id}>
                              {rt.id} ({rt.name})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
