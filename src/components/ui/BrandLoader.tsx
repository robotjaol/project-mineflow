import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const STAGES = [
  { threshold: 18, label: 'Initializing terraced pit terrain geometry' },
  { threshold: 46, label: 'Generating fleet kinematics and haul corridors' },
  { threshold: 76, label: 'Preparing deterministic telemetry datasets' },
  { threshold: 100, label: 'Haulage optimization solver ready' },
];

export function BrandLoader({ onDone }: { onDone: () => void }) {
  const [progress, setProgress] = useState(0);
  const [stageIdx, setStageIdx] = useState(0);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const totalMs = 950;
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / totalMs);
      const eased = 1 - Math.pow(1 - t, 2.4);
      const pct = Math.round(eased * 100);
      setProgress(pct);
      const idx = STAGES.findIndex((s) => pct <= s.threshold);
      setStageIdx(idx === -1 ? STAGES.length - 1 : idx);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setExiting(true);
        window.setTimeout(onDone, 220);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  return (
    <AnimatePresence>
      {!exiting && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-[100] bg-[#11161C] text-[#EDF2F7] flex flex-col items-center justify-center px-6"
          role="status"
          aria-live="polite"
          aria-label="Loading MineFlow Intelligence"
        >
          {/* Geometric terraced pit animation */}
          <div className="relative w-20 h-20 mb-7">
            <svg viewBox="0 0 80 80" className="w-full h-full" fill="none">
              <motion.polygon
                points="40,8 70,24 64,56 40,72 16,56 10,24"
                stroke="#303B47"
                strokeWidth="1.5"
                initial={{ pathLength: 0, opacity: 0.2 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.polygon
                points="40,18 60,29 56,51 40,62 24,51 20,29"
                stroke="#647181"
                strokeWidth="1.5"
                initial={{ pathLength: 0, opacity: 0.2 }}
                animate={{ pathLength: 1, opacity: 1 }}
                transition={{ duration: 0.65, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.polygon
                points="40,28 50,33.5 48,45.5 40,51 32,45.5 30,33.5"
                stroke="#2563EB"
                strokeWidth="2"
                fill="#2563EB"
                fillOpacity="0.16"
                initial={{ scale: 0.85, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.45, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.path
                d="M16 25 L30 34 L40 40 L51 46"
                stroke="#EDF2F7"
                strokeWidth="1.8"
                strokeLinecap="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.7, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
          </div>

          <div className="text-[18px] font-semibold tracking-[-0.02em] text-[#EDF2F7]">
            MineFlow Intelligence
          </div>
          <div className="text-[12px] text-[#A8B3BF] mt-1 font-mono tabular-nums">
            Open-Pit Digital Twin &amp; Optimization Suite
          </div>

          <div className="w-72 max-w-full mt-7">
            <div className="h-[2px] w-full bg-[#202A35] overflow-hidden rounded-full">
              <div
                className="h-full bg-[#2563EB] transition-transform duration-75 origin-left"
                style={{ transform: `scaleX(${progress / 100})` }}
              />
            </div>
            <div className="flex items-center justify-between mt-2.5 text-[11px] font-mono text-[#7C8997]">
              <span className="truncate pr-2">{STAGES[stageIdx]?.label}</span>
              <span className="tabular-nums text-[#A8B3BF] shrink-0">{progress}%</span>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
