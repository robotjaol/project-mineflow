import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Compass, Play, X } from 'lucide-react';
import { useTour } from '../../context/TourContext';

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

const SPOT_PAD = 8;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function SpotlightTour() {
  const {
    isActive,
    track,
    stepIndex,
    steps,
    currentStep,
    nextStep,
    prevStep,
    goToStep,
    switchTrack,
    stopTour,
  } = useTour();

  const [rect, setRect] = useState<TargetRect | null>(null);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const measure = useCallback(() => {
    if (!currentStep || typeof window === 'undefined') {
      setRect(null);
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    setViewport({ w: vw, h: vh });

    const el = document.querySelector(currentStep.selector) as HTMLElement | null;
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) {
      setRect(null);
      return;
    }

    // Clamp spotlight visually to viewport when a highlighted container is taller than screen (e.g. long wizard steps)
    const rawTop = r.top - SPOT_PAD;
    const rawLeft = r.left - SPOT_PAD;
    const rawRight = r.right + SPOT_PAD;
    const rawBottom = r.bottom + SPOT_PAD;

    const top = clamp(rawTop, 8, vh - 40);
    const left = clamp(rawLeft, 8, vw - 40);
    const right = clamp(rawRight, left + 32, vw - 8);
    const bottom = clamp(rawBottom, top + 32, vh - 8);

    setRect({
      top,
      left,
      width: Math.max(32, right - left),
      height: Math.max(32, bottom - top),
    });
  }, [currentStep]);

  // Scroll target into view and retry measurement across module transition animations
  useEffect(() => {
    if (!isActive || !currentStep) {
      setRect(null);
      return;
    }

    let cancelled = false;
    let scrolled = false;

    const tick = () => {
      if (cancelled) return;
      const el = document.querySelector(currentStep.selector) as HTMLElement | null;
      if (el && !scrolled) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && (r.top < 0 || r.bottom > window.innerHeight)) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
        scrolled = true;
      }
      measure();
    };

    tick();
    const timers = [80, 220, 420, 700].map((ms) => window.setTimeout(tick, ms));

    const handleResizeOrScroll = () => measure();
    window.addEventListener('resize', handleResizeOrScroll);
    window.addEventListener('scroll', handleResizeOrScroll, true);

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('resize', handleResizeOrScroll);
      window.removeEventListener('scroll', handleResizeOrScroll, true);
    };
  }, [isActive, currentStep, measure]);

  // Keyboard shortcuts during guided tour
  useEffect(() => {
    if (!isActive) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        stopTour();
      } else if (e.key === 'ArrowRight' || (e.key === 'Enter' && (e.target as HTMLElement)?.tagName !== 'BUTTON')) {
        e.preventDefault();
        nextStep();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        prevStep();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isActive, nextStep, prevStep, stopTour]);

  if (!isActive || !currentStep) return null;

  const isMobile = viewport.w < 680;
  const cardW = isMobile ? viewport.w - 24 : 388;
  const estCardH = isMobile ? 360 : 440;

  const isLast = stepIndex === steps.length - 1;
  const labelBelow = rect ? rect.top < 42 : false;
  const labelAlignRight = rect ? rect.left + 240 > viewport.w && rect.left + rect.width >= 180 : false;

  let cardStyle: React.CSSProperties;
  if (isMobile || !rect) {
    cardStyle = isMobile
      ? { left: 12, right: 12, bottom: 12 }
      : {
          width: cardW,
          left: Math.round((viewport.w - cardW) / 2),
          top: Math.round(clamp((viewport.h - estCardH) / 2, 24, viewport.h - estCardH - 24)),
        };
  } else {
    const gap = 18;
    const bottomGap = labelBelow ? 44 : gap;
    const topGap = labelBelow ? gap : 46;
    const spaceRight = viewport.w - (rect.left + rect.width);
    const spaceLeft = rect.left;
    const spaceBottom = viewport.h - (rect.top + rect.height) - (bottomGap - gap);
    const spaceTop = rect.top - (topGap - gap);

    const pref = currentStep.preferredPlacement ?? 'bottom';
    let placement: 'right' | 'left' | 'bottom' | 'top' = 'bottom';

    if (pref === 'right' && spaceRight >= cardW + gap) placement = 'right';
    else if (pref === 'left' && spaceLeft >= cardW + gap) placement = 'left';
    else if (pref === 'top' && spaceTop >= estCardH + gap) placement = 'top';
    else if (pref === 'bottom' && spaceBottom >= estCardH + gap) placement = 'bottom';
    else if (spaceRight >= cardW + gap) placement = 'right';
    else if (spaceLeft >= cardW + gap) placement = 'left';
    else if (spaceBottom >= estCardH + gap) placement = 'bottom';
    else if (spaceTop >= estCardH + gap) placement = 'top';
    else placement = 'bottom';

    if (placement === 'right') {
      cardStyle = {
        width: cardW,
        left: clamp(rect.left + rect.width + gap, 16, viewport.w - cardW - 16),
        top: clamp(rect.top, 16, Math.max(16, viewport.h - estCardH - 24)),
      };
    } else if (placement === 'left') {
      cardStyle = {
        width: cardW,
        left: clamp(rect.left - cardW - gap, 16, viewport.w - cardW - 16),
        top: clamp(rect.top, 16, Math.max(16, viewport.h - estCardH - 24)),
      };
    } else if (placement === 'top') {
      cardStyle = {
        width: cardW,
        left: clamp(rect.left + rect.width / 2 - cardW / 2, 16, viewport.w - cardW - 16),
        bottom: clamp(viewport.h - rect.top + topGap, 16, viewport.h - 200),
      };
    } else {
      const topVal = rect.top + rect.height + bottomGap;
      if (topVal + estCardH > viewport.h - 12) {
        // Target covers most of viewport (like wizard step card); float card bottom-right so user can still see highlighted frame
        cardStyle = {
          width: cardW,
          right: 20,
          bottom: 20,
        };
      } else {
        cardStyle = {
          width: cardW,
          left: clamp(rect.left + rect.width / 2 - cardW / 2, 16, viewport.w - cardW - 16),
          top: clamp(topVal, 16, viewport.h - estCardH - 16),
        };
      }
    }
  }

  return (
    <div
      data-testid="spotlight-tour-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Guided tour step ${stepIndex + 1} of ${steps.length}: ${currentStep.title}`}
      className="fixed inset-0 z-[100]"
    >
      {/* Click-blocker backdrop when target is missing */}
      {!rect && (
        <div
          className="fixed inset-0 bg-[#090D16]/78 backdrop-blur-[2px]"
          onClick={stopTour}
        />
      )}

      {/* Brutal High-Contrast Spotlight Cutout + Glowing Safety-Yellow Ring */}
      {rect && (
        <>
          {/* Translucent click-capture layer */}
          <div className="fixed inset-0 bg-transparent" onClick={stopTour} />

          {/* Exact Target Cutout + Outer Dark Mask + Electric Amber Border */}
          <div
            data-testid="spotlight-tour-ring"
            className="fixed rounded-[12px] pointer-events-none transition-all duration-200 ease-out"
            style={{
              top: rect.top,
              left: rect.left,
              width: rect.width,
              height: rect.height,
              boxShadow:
                '0 0 0 9999px rgba(9, 13, 22, 0.78), 0 0 0 4px #FFD60A, 0 0 28px 6px rgba(255, 214, 10, 0.55)',
            }}
          >
            {/* Pulsing outer halo */}
            <div className="absolute -inset-1.5 rounded-[16px] border-2 border-[#FFD60A]/80 animate-pulse" />

            {/* Unmistakable "LOOK HERE" flag */}
            <div
              className={`absolute flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] bg-[#FFD60A] text-[#111827] text-[10.5px] font-black tracking-[0.06em] uppercase shadow-[0_6px_18px_rgba(0,0,0,0.45)] whitespace-nowrap max-w-[calc(100vw-24px)] ${
                labelAlignRight ? 'right-0' : 'left-0'
              } ${labelBelow ? 'top-[calc(100%+10px)]' : '-top-8'}`}
            >
              <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-ping shrink-0" />
              <span className="truncate">Look here · {currentStep.badge}</span>
            </div>
          </div>
        </>
      )}

      {/* Brutally Clear Plain-English Step Card */}
      <div
        data-testid="spotlight-tour-card"
        className="fixed z-[101] rounded-[16px] bg-white text-[#1D1D1F] border-2 border-[#FFD60A] shadow-[0_24px_60px_rgba(0,0,0,0.55)] overflow-y-auto max-h-[calc(100vh-24px)]"
        style={cardStyle}
      >
        {/* Top bar: track switch + close */}
        <div className="px-3.5 py-2.5 bg-[#111827] text-white flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Compass className="w-3.5 h-3.5 text-[#FFD60A] shrink-0" />
            <span className="text-[11px] font-bold tracking-[0.04em] uppercase text-[#FFD60A] whitespace-nowrap font-mono">
              {stepIndex + 1}/{steps.length}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {([
              { id: 'build', label: 'Build' },
              { id: 'template', label: 'Templates' },
              { id: 'explore', label: 'Explore' },
            ] as const).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => switchTrack(t.id)}
                className={`h-6 px-1.5 rounded-[5px] text-[10px] font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  track === t.id
                    ? 'bg-[#FFD60A] text-[#111827]'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
            <button
              type="button"
              onClick={stopTour}
              aria-label="Close guided tour"
              className="w-6 h-6 ml-0.5 rounded-[5px] hover:bg-white/15 flex items-center justify-center text-[#CBD5E1] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Step progress dots */}
        <div className="px-4 pt-3 flex items-center gap-1">
          {steps.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goToStep(i)}
              aria-label={`Jump to step ${i + 1}`}
              className={`h-1.5 flex-1 rounded-full cursor-pointer transition-colors ${
                i === stepIndex ? 'bg-[#0071E3]' : i < stepIndex ? 'bg-[#FFD60A]' : 'bg-[#E5E5EA]'
              }`}
            />
          ))}
        </div>

        {/* Body */}
        <div className="p-4 space-y-2.5">
          <h3 className="text-[16px] font-bold tracking-[-0.02em] leading-snug text-[#111827]">
            {currentStep.title}
          </h3>

          <div className="rounded-[10px] bg-[#F5F5F7] px-3 py-2 text-[12px] leading-relaxed text-[#374151]">
            <span className="font-bold text-[#111827] uppercase text-[10px] tracking-[0.04em] block mb-0.5">
              What this is
            </span>
            {currentStep.whatItIs}
          </div>

          <div className="rounded-[10px] bg-[#EFF6FF] border border-[#BFDBFE] px-3 py-2 text-[12px] leading-relaxed text-[#1E3A8A]">
            <span className="font-bold text-[#0071E3] uppercase text-[10px] tracking-[0.04em] flex items-center gap-1 mb-0.5">
              <Play className="w-2.5 h-2.5 fill-current" />
              Do this right now
            </span>
            {currentStep.doThis}
          </div>

          <div className="text-[11.5px] text-[#4B5563] leading-snug px-0.5">
            <span className="font-semibold text-[#111827]">Why it matters: </span>
            {currentStep.whyItMatters}
          </div>
        </div>

        {/* Footer controls */}
        <div className="px-4 py-3 border-t border-[#E5E5EA] bg-[#FAFAFC] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={stopTour}
            className="text-[11.5px] font-medium text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
          >
            Skip
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={prevStep}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[7px] border border-[#D2D2D7] bg-white text-[12px] font-medium text-[#1D1D1F] disabled:opacity-35 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              data-testid="spotlight-next-btn"
              onClick={nextStep}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[7px] bg-[#0071E3] hover:bg-[#0066CC] text-white text-[12px] font-semibold cursor-pointer"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Finish</span>
                </>
              ) : (
                <>
                  <span>Next</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
