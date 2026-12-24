import { RotateCcw } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import type { GraphicsQuality } from '../../types/mine';
import { Button, Card, PageHeader, SectionHeader, SegmentedControl, SliderField } from '../ui/Primitives';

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

  return (
    <div className="space-y-5">
      <PageHeader
        meta="Site Geometry · Operational Constraints · Rendering"
        title="Engineering Configuration"
        subtitle="Modify open-pit bench geometry, fleet assumptions, anomaly thresholds, random simulation seed, and 3D viewport rendering preferences."
        actions={
          <>
            <Button variant="secondary" onClick={resetSavedWorkspace}>
              <span>Reset saved workspace</span>
            </Button>
            <Button variant="secondary" onClick={resetConfig}>
              <RotateCcw className="w-3.5 h-3.5 text-[#647181]" />
              <span>Restore defaults</span>
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card className="space-y-4">
          <SectionHeader title="Mine geometry parameters" description="Controls synthetic terrain profile and haulage ramp assumptions." />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
            <div>
              <label htmlFor="cfg-site" className="block font-medium text-[#17212B] mb-1">Site name</label>
              <input
                id="cfg-site"
                type="text"
                value={config.siteName}
                onChange={(e) => updateConfig({ siteName: e.target.value })}
                className="w-full h-9 px-3 rounded-[7px] border border-[#E4E9EF] focus:outline-none focus:border-[#2563EB]"
              />
            </div>
            <div>
              <label htmlFor="cfg-code" className="block font-medium text-[#17212B] mb-1">Pit sector code</label>
              <input
                id="cfg-code"
                type="text"
                value={config.pitCode}
                onChange={(e) => updateConfig({ pitCode: e.target.value })}
                className="w-full h-9 px-3 font-mono rounded-[7px] border border-[#E4E9EF] focus:outline-none focus:border-[#2563EB]"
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
        </Card>

        <Card className="space-y-4">
          <SectionHeader title="Fleet & operational constraints" description="Propagates directly to Overview, Haulage, and Digital Twin." />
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
          <div>
            <label htmlFor="cfg-seed" className="block text-[12.5px] font-medium text-[#17212B] mb-1">
              Deterministic random seed
            </label>
            <input
              id="cfg-seed"
              type="number"
              value={config.randomSeed}
              onChange={(e) => updateConfig({ randomSeed: Number(e.target.value) || 40219 })}
              className="w-44 h-9 px-3 font-mono tabular-nums rounded-[7px] border border-[#E4E9EF] focus:outline-none focus:border-[#2563EB]"
            />
            <p className="text-[11px] text-[#8B96A3] mt-1">
              Changing the seed deterministically regenerates fleet health and shift variance profiles.
            </p>
          </div>
        </Card>

        <Card className="space-y-4 lg:col-span-2">
          <SectionHeader title="Graphics & motion preferences" description="Tune 3D Digital Twin rendering fidelity and interface animation intensity." />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <div className="text-[12.5px] font-medium text-[#17212B] mb-2">3D graphics quality preset</div>
              <SegmentedControl<GraphicsQuality>
                value={graphicsQuality}
                onChange={setGraphicsQuality}
                options={[
                  { value: 'low', label: 'Low (Max FPS)' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High (Default)' },
                ]}
              />
              <p className="text-[11.5px] text-[#8B96A3] mt-1.5">
                Software WebGL environments automatically cap pixel ratio and disable shadow maps to stay responsive.
              </p>
            </div>
            <div>
              <div className="text-[12.5px] font-medium text-[#17212B] mb-2">Interface motion intensity</div>
              <SegmentedControl
                value={animationIntensity}
                onChange={setAnimationIntensity}
                options={[
                  { value: 'reduced', label: 'Reduced' },
                  { value: 'standard', label: 'Standard' },
                  { value: 'cinematic', label: 'Cinematic' },
                ]}
              />
              <p className="text-[11.5px] text-[#8B96A3] mt-1.5">
                Honors the operating system prefers-reduced-motion accessibility preference automatically.
              </p>
            </div>
          </div>
          <div className="pt-3 border-t border-[#EEF2F6] text-[11.5px] text-[#647181]">
            Workspace changes (custom scenarios, truck assignments, lighting mode, layers, and engineering parameters) save automatically in local browser storage.
          </div>
        </Card>
      </div>
    </div>
  );
}
