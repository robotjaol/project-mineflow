import { useState } from 'react';
import { ArrowRight, Compass, Keyboard, Play } from 'lucide-react';
import { useMine } from '../../context/MineContext';
import { useTour } from '../../context/TourContext';
import type { ModuleId } from '../../types/mine';
import { Button, Modal, SegmentedControl } from './Primitives';

const TOUR_STEPS: { title: string; module: ModuleId; body: string; tip: string }[] = [
  {
    title: '01. Overview Command Center',
    module: 'overview',
    body: 'Track shift tonnage, tonnes/hour vs target, utilization, cycle time, fuel intensity, operational alerts, and a live 3D mine preview, all driven by one deterministic simulation engine.',
    tip: 'Click "Shift Report" to export or print a clean PDF engineering summary.',
  },
  {
    title: '02. Coal-Black 3D Digital Twin',
    module: 'twin',
    body: 'Orbit the terraced open-pit mine with articulated shovels, haul trucks that physically queue and dump, trailing dust plumes, headlight cones, floating unit IDs, and Day/Dusk/Night lighting.',
    tip: 'Click any vehicle or bench zone to inspect it, or press L to toggle 3D ID labels.',
  },
  {
    title: '03. Haulage Optimization Engine',
    module: 'haulage',
    body: 'Tune fleet size, payload, distance, speed, and rolling resistance. Compare static baseline vs match-factor optimization, inspect the fleet-size sensitivity curve, and view recommended truck moves.',
    tip: 'Click "Apply to 3D Twin" to push the optimized allocation live across all modules.',
  },
  {
    title: '04. Instant Navigation & Local Persistence',
    module: 'config',
    body: 'Every scenario, truck assignment, threshold, and site setting automatically persists in your browser via localStorage so your workspace stays ready across reloads.',
    tip: 'Press / or ⌘K anywhere to jump instantly to any module, unit, or zone.',
  },
];

const SHORTCUTS = [
  { keys: ['/'], desc: 'Open global search (find modules, units, zones)' },
  { keys: ['⌘/Ctrl', 'K'], desc: 'Alternate quick search shortcut' },
  { keys: ['?'], desc: 'Open this guided tour & shortcut guide' },
  { keys: ['Space'], desc: 'Play / pause simulation clock and 3D fleet' },
  { keys: ['L'], desc: 'Toggle floating 3D unit ID labels in Digital Twin' },
  { keys: ['1', '2', '3', '4'], desc: 'Jump to Overview, Digital Twin, Fleet, Haulage' },
  { keys: ['Esc'], desc: 'Close active search, drawer, or modal' },
];

export function ShortcutsAndTourModal({
  open,
  onClose,
  initialTab = 'tour',
}: {
  open: boolean;
  onClose: () => void;
  initialTab?: 'tour' | 'shortcuts';
}) {
  const { setActiveModule } = useMine();
  const { startTour } = useTour();
  const [tab, setTab] = useState<'tour' | 'shortcuts'>(initialTab);
  const [stepIdx, setStepIdx] = useState(0);

  const step = TOUR_STEPS[stepIdx];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Guide & Keyboard Shortcuts"
      subtitle="Explore MineFlow workflows and navigate rapidly from the keyboard."
      widthClass="max-w-[540px]"
    >
      <div className="space-y-4">
        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'tour', label: 'Quick Tour' },
            { value: 'shortcuts', label: 'Keyboard Shortcuts' },
          ]}
        />

        {tab === 'tour' ? (
          <div className="space-y-4">
            <div className="rounded-[10px] border border-[#FDE047] bg-[#FEFCE8] p-3 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[12px] font-semibold text-[#111827]">
                Launch live yellow-highlight walkthrough
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    startTour('build', 0);
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] bg-[#111827] text-white text-[11.5px] font-semibold hover:bg-[#1F2937] cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Build from Zero</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    startTour('template', 0);
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] bg-[#FFD60A] text-[#111827] text-[11.5px] font-semibold hover:bg-[#FACC15] cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Templates</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    startTour('explore', 0);
                  }}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[6px] bg-[#0071E3] text-white text-[11.5px] font-semibold hover:bg-[#0066CC] cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>Explore App</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {TOUR_STEPS.map((s, i) => (
                <button
                  key={s.title}
                  type="button"
                  onClick={() => setStepIdx(i)}
                  className={`h-1.5 flex-1 rounded-full cursor-pointer transition-colors ${
                    i === stepIdx ? 'bg-[#0071E3]' : i < stepIdx ? 'bg-[#93C5FD]' : 'bg-[#E5E5EA]'
                  }`}
                  aria-label={`Tour step ${i + 1}`}
                />
              ))}
            </div>

            <div className="bg-[#FAFAFC] border border-[#E5E5EA] rounded-[10px] p-4 space-y-2">
              <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1D1D1F]">
                <Compass className="w-4 h-4 text-[#0071E3] shrink-0" />
                <span>{step.title}</span>
              </div>
              <p className="text-[13px] text-[#6E6E73] leading-relaxed">{step.body}</p>
              <div className="text-[12px] text-[#1D1D1F] pt-1 font-medium">{step.tip}</div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setActiveModule(step.module);
                  onClose();
                }}
              >
                Open module
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={stepIdx === 0}
                  onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                >
                  Back
                </Button>
                {stepIdx < TOUR_STEPS.length - 1 ? (
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setStepIdx((i) => Math.min(TOUR_STEPS.length - 1, i + 1))}
                  >
                    <span>Next</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                ) : (
                  <Button variant="primary" size="sm" onClick={onClose}>
                    Done
                  </Button>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-[#F2F2F7] border border-[#E5E5EA] rounded-[10px] overflow-hidden">
            {SHORTCUTS.map((sc) => (
              <div key={sc.desc} className="flex items-center justify-between gap-4 px-4 py-2.5 text-[12.5px]">
                <span className="text-[#6E6E73] flex items-center gap-2">
                  <Keyboard className="w-3.5 h-3.5 text-[#86868B] shrink-0 hidden sm:block" />
                  {sc.desc}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {sc.keys.map((k) => (
                    <kbd
                      key={k}
                      className="px-1.5 py-0.5 font-mono text-[11px] bg-[#F2F2F7] border border-[#D2D2D7] rounded-[5px] text-[#1D1D1F]"
                    >
                      {k}
                    </kbd>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
