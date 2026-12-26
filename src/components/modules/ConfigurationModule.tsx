import { useState } from 'react';
import { Database, Monitor, Mountain, RotateCcw, Truck } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { DEFAULT_HAULAGE_PARAMS, DEFAULT_MINE_CONFIG } from '../../simulation/engine';
import type { GraphicsQuality } from '../../types/mine';
import { Button, DisclosureSection, PageHeader, SegmentedControl, SliderField } from '../ui/Primitives';

export function ConfigurationModule() {
  const {
    config,
    updateConfig,
    resetConfig,
    graphicsQuality,
    setGraphicsQuality,
    animationIntensity,
    setAnimationIntensity,
    haulageParams,
    updateHaulageParams,
    resetSavedWorkspace,
  } = useMine();

  const [confirmReset, setConfirmReset] = useState(false);

  const geoModified =
    config.siteName !== DEFAULT_MINE_CONFIG.siteName ||
    config.pitCode !== DEFAULT_MINE_CONFIG.pitCode ||
    config.benchCount !== DEFAULT_MINE_CONFIG.benchCount ||
    config.benchHeightM !== DEFAULT_MINE_CONFIG.benchHeightM ||
    config.rampGradePct !== DEFAULT_MINE_CONFIG.rampGradePct;

  const fleetModified =
    config.shiftHours !== DEFAULT_MINE_CONFIG.shiftHours ||
    haulageParams.excavatorCount !== DEFAULT_HAULAGE_PARAMS.excavatorCount ||
    haulageParams.payloadLimitPct !== DEFAULT_HAULAGE_PARAMS.payloadLimitPct;

  const displayModified = graphicsQuality !== 'high' || animationIntensity !== 'standard';
  const seedModified = config.randomSeed !== DEFAULT_MINE_CONFIG.randomSeed;

  return (
    <div className="space-y-5 max-w-[920px]">
      <PageHeader
        meta="Site Geometry · Fleet Constraints · Rendering"
        title="Engineering Configuration"
        subtitle="Organized preferences with preserved state when collapsed. Changes propagate live across all modules and the 3D Digital Twin."
        actions={
          <Button variant="secondary" onClick={resetConfig}>
            <RotateCcw className="w-3.5 h-3.5 text-[#6E6E73]" />
            <span>Restore defaults</span>
          </Button>
        }
      />

      <div className="space-y-3">
        <DisclosureSection
          icon={<Mountain className="w-4 h-4" />}
          title="Site & Pit Geometry"
          description="Controls synthetic terrain benches, site naming, and haul ramp grade."
          summary={`${config.benchCount} benches · ${config.benchHeightM}m · ${config.rampGradePct}% grade`}
          badge={geoModified ? <span className="text-[11px] font-medium text-[#0071E3]">Modified</span> : undefined}
          defaultOpen
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
              <div>
                <label htmlFor="cfg-site" className="block font-medium text-[#1D1D1F] mb-1">
                  Site name
                </label>
                <input
                  id="cfg-site"
                  type="text"
                  value={config.siteName}
                  onChange={(e) => updateConfig({ siteName: e.target.value })}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-[#0071E3]"
                />
              </div>
              <div>
                <label htmlFor="cfg-code" className="block font-medium text-[#1D1D1F] mb-1">
                  Pit sector code
                </label>
                <input
                  id="cfg-code"
                  type="text"
                  value={config.pitCode}
                  onChange={(e) => updateConfig({ pitCode: e.target.value })}
                  className="w-full h-9 px-3 font-mono rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-[#0071E3]"
                />
              </div>
            </div>
            <SliderField
              id="cfg-bench"
              label="Excavation bench count"
              value={config.benchCount}
              min={4}
              max={9}
              step={1}
              unit=" benches"
              onChange={(v) => updateConfig({ benchCount: v })}
            />
            <SliderField
              id="cfg-bh"
              label="Bench height"
              value={config.benchHeightM}
              min={8}
              max={18}
              step={1}
              unit=" m"
              onChange={(v) => updateConfig({ benchHeightM: v })}
            />
            <SliderField
              id="cfg-grade"
              label="Ramp design grade"
              value={config.rampGradePct}
              min={6}
              max={12}
              step={0.5}
              unit="%"
              onChange={(v) => updateConfig({ rampGradePct: v })}
            />
          </div>
        </DisclosureSection>

        <DisclosureSection
          icon={<Truck className="w-4 h-4" />}
          title="Fleet & Shift Constraints"
          description="Shift duration, active loading units, and payload compliance bounds."
          summary={`${config.shiftHours}h · ${haulageParams.excavatorCount} shovels · ${haulageParams.payloadLimitPct}%`}
          badge={fleetModified ? <span className="text-[11px] font-medium text-[#0071E3]">Modified</span> : undefined}
          defaultOpen={false}
        >
          <div className="space-y-4">
            <SliderField
              id="cfg-shift"
              label="Shift duration"
              value={config.shiftHours}
              min={8}
              max={12}
              step={1}
              unit=" h"
              onChange={(v) => updateConfig({ shiftHours: v })}
            />
            <SliderField
              id="cfg-ex"
              label="Active excavators"
              value={haulageParams.excavatorCount}
              min={2}
              max={4}
              step={1}
              unit=" units"
              onChange={(v) => updateHaulageParams({ excavatorCount: v })}
            />
            <SliderField
              id="cfg-pl"
              label="Payload limit compliance"
              value={haulageParams.payloadLimitPct}
              min={85}
              max={112}
              step={1}
              unit="%"
              onChange={(v) => updateHaulageParams({ payloadLimitPct: v })}
            />
          </div>
        </DisclosureSection>

        <DisclosureSection
          icon={<Monitor className="w-4 h-4" />}
          title="Display, Graphics & Motion"
          description="Tune 3D Digital Twin rendering fidelity and interface animation intensity."
          summary={`${graphicsQuality} · ${animationIntensity}`}
          badge={displayModified ? <span className="text-[11px] font-medium text-[#0071E3]">Modified</span> : undefined}
          defaultOpen={false}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="text-[12.5px] font-medium text-[#1D1D1F] mb-2">3D graphics quality preset</div>
              <SegmentedControl<GraphicsQuality>
                value={graphicsQuality}
                onChange={setGraphicsQuality}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                ]}
              />
              <p className="text-[11.5px] text-[#86868B] mt-1.5">
                Software WebGL environments automatically cap pixel ratio and shadows for smooth pacing.
              </p>
            </div>
            <div>
              <div className="text-[12.5px] font-medium text-[#1D1D1F] mb-2">Interface motion intensity</div>
              <SegmentedControl
                value={animationIntensity}
                onChange={setAnimationIntensity}
                options={[
                  { value: 'reduced', label: 'Reduced' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'cinematic', label: 'Cinematic' },
                ]}
              />
              <p className="text-[11.5px] text-[#86868B] mt-1.5">
                Honors system prefers-reduced-motion accessibility settings automatically.
              </p>
            </div>
          </div>
        </DisclosureSection>

        <DisclosureSection
          icon={<Database className="w-4 h-4" />}
          title="Advanced Seed & Workspace Storage"
          description="Deterministic simulation seed and local browser persistence reset."
          summary={`Seed #${config.randomSeed}`}
          badge={seedModified ? <span className="text-[11px] font-medium text-[#0071E3]">Modified</span> : undefined}
          defaultOpen={false}
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <label htmlFor="cfg-seed" className="block text-[12.5px] font-medium text-[#1D1D1F] mb-1">
                Deterministic random seed
              </label>
              <input
                id="cfg-seed"
                type="number"
                value={config.randomSeed}
                onChange={(e) => updateConfig({ randomSeed: Number(e.target.value) || 40219 })}
                className="w-44 h-9 px-3 font-mono tabular-nums rounded-[8px] border border-[#E5E5EA] bg-[#FAFAFC] text-[#1D1D1F] focus:outline-none focus:bg-white focus:border-[#0071E3]"
              />
              <p className="text-[11.5px] text-[#86868B] mt-1">
                Regenerates fleet health, blast buffer, and shift variance reproducibly.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {confirmReset ? (
                <>
                  <span className="text-[12px] text-[#DC2626] font-medium">Erase saved state?</span>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => {
                      resetSavedWorkspace();
                      setConfirmReset(false);
                    }}
                  >
                    Confirm reset
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => setConfirmReset(false)}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => setConfirmReset(true)}>
                  Reset saved workspace
                </Button>
              )}
            </div>
          </div>
        </DisclosureSection>
      </div>
    </div>
  );
}
