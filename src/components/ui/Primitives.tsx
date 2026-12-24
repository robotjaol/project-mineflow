import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import type { ToastItem } from '../../context/MineContext';

export function Card({
  children,
  className = '',
  padding = 'p-5',
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  padding?: string;
  onClick?: () => void;
}) {
  const base = `bg-white border border-[#E4E9EF] rounded-[10px] ${padding} ${
    onClick ? 'cursor-pointer transition-colors hover:border-[#CFD8E3]' : ''
  } ${className}`;
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`text-left w-full ${base}`}>
        {children}
      </button>
    );
  }
  return <div className={base}>{children}</div>;
}

export function SectionHeader({
  title,
  description,
  action,
  className = '',
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#17212B] leading-snug">
          {title}
        </h2>
        {description && (
          <p className="text-[12.5px] text-[#647181] mt-0.5 leading-relaxed">{description}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  meta,
  actions,
}: {
  title: string;
  subtitle?: string;
  meta?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 pb-5 mb-5 border-b border-[#E4E9EF]">
      <div className="min-w-0">
        {meta && (
          <div className="text-[11.5px] font-mono text-[#647181] mb-1 tracking-[0.01em]">
            {meta}
          </div>
        )}
        <h1 className="text-[24px] font-semibold tracking-[-0.025em] text-[#17212B] leading-tight">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[13.5px] text-[#647181] mt-1 max-w-2xl leading-relaxed">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
    </div>
  );
}

export function KpiCard({
  label,
  value,
  unit,
  delta,
  deltaTone = 'neutral',
  context,
  onClick,
}: {
  label: string;
  value: string | number;
  unit?: string;
  delta?: string;
  deltaTone?: 'positive' | 'negative' | 'warning' | 'neutral';
  context?: string;
  onClick?: () => void;
}) {
  const toneColor =
    deltaTone === 'positive'
      ? 'text-[#15803D]'
      : deltaTone === 'negative'
        ? 'text-[#B91C1C]'
        : deltaTone === 'warning'
          ? 'text-[#B45309]'
          : 'text-[#647181]';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      className={`bg-white border border-[#E4E9EF] rounded-[10px] px-4 py-3.5 transition-colors ${
        onClick
          ? 'cursor-pointer hover:border-[#C7D2DF] focus-visible:outline-2 focus-visible:outline-[#2563EB]'
          : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#647181] truncate">{label}</span>
        {delta && (
          <span className={`text-[11.5px] font-mono tabular-nums shrink-0 ${toneColor}`}>
            {delta}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5 min-w-0">
        <span className="text-[23px] font-semibold font-mono tabular-nums tracking-[-0.02em] text-[#17212B] leading-none">
          {value}
        </span>
        {unit && <span className="text-[12px] font-mono text-[#8B96A3] shrink-0">{unit}</span>}
      </div>
      {context && (
        <div className="mt-1.5 text-[11.5px] text-[#8B96A3] truncate">{context}</div>
      )}
    </div>
  );
}

// Semantic text status indicator: restrained, zero pill enclosures, zero pulsing dots
export function StatusText({
  label,
  tone = 'neutral',
  className = '',
  dark = false,
}: {
  label: string;
  tone?: 'ok' | 'info' | 'warning' | 'critical' | 'neutral';
  className?: string;
  dark?: boolean;
}) {
  const styles = dark
    ? {
        ok: { dot: 'bg-[#22C55E]', text: 'text-[#86EFAC]' },
        info: { dot: 'bg-[#3B82F6]', text: 'text-[#93C5FD]' },
        warning: { dot: 'bg-[#F59E0B]', text: 'text-[#FCD34D]' },
        critical: { dot: 'bg-[#EF4444]', text: 'text-[#FCA5A5]' },
        neutral: { dot: 'bg-[#64748B]', text: 'text-[#A8B3BF]' },
      }[tone]
    : {
        ok: { dot: 'bg-[#16A34A]', text: 'text-[#15803D]' },
        info: { dot: 'bg-[#2563EB]', text: 'text-[#1D4ED8]' },
        warning: { dot: 'bg-[#D97706]', text: 'text-[#B45309]' },
        critical: { dot: 'bg-[#DC2626]', text: 'text-[#B91C1C]' },
        neutral: { dot: 'bg-[#8B96A3]', text: 'text-[#647181]' },
      }[tone];

  return (
    <span className={`inline-flex items-center gap-1.5 text-[12px] font-medium whitespace-nowrap ${styles.text} ${className}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${styles.dot}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'sm',
  dark = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (next: T) => void;
  size?: 'xs' | 'sm';
  dark?: boolean;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex items-center p-0.5 rounded-[8px] border ${
        dark
          ? 'bg-[#11161C] border-[#303B47]'
          : 'bg-[#F0F3F6] border-[#E4E9EF]'
      }`}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={`whitespace-nowrap shrink-0 rounded-[6px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#2563EB] ${
              size === 'xs' ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.5 text-[12px]'
            } ${
              active
                ? dark
                  ? 'bg-[#2563EB] text-white'
                  : 'bg-white text-[#17212B] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : dark
                  ? 'text-[#A8B3BF] hover:text-[#EDF2F7]'
                  : 'text-[#647181] hover:text-[#17212B]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  baselineValue,
  onChange,
  id,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  baselineValue?: number;
  onChange: (next: number) => void;
  id: string;
}) {
  const modified = baselineValue !== undefined && Math.abs(value - baselineValue) > 0.001;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[12.5px] font-medium text-[#17212B]">
          {label}
        </label>
        <div className="flex items-center gap-2 font-mono tabular-nums text-[12px]">
          {modified && (
            <span className="text-[#8B96A3] line-through text-[11px]">
              {baselineValue}
              {unit}
            </span>
          )}
          <span className={modified ? 'text-[#2563EB] font-medium' : 'text-[#17212B]'}>
            {value}
            {unit}
          </span>
        </div>
      </div>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full mf-slider cursor-pointer"
      />
      <div className="flex justify-between text-[10.5px] font-mono text-[#8B96A3]">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
}

export function Button({
  children,
  variant = 'secondary',
  size = 'sm',
  onClick,
  disabled = false,
  type = 'button',
  className = '',
  title,
  ariaLabel,
}: {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'xs' | 'sm' | 'md';
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  title?: string;
  ariaLabel?: string;
}) {
  const sizeCls =
    size === 'xs'
      ? 'px-2.5 py-1 text-[11.5px] gap-1.5 rounded-[7px]'
      : size === 'md'
        ? 'px-4 py-2 text-[13px] gap-2 rounded-[8px]'
        : 'px-3 py-1.5 text-[12.5px] gap-1.5 rounded-[7px]';

  const variantCls = {
    primary: 'bg-[#2563EB] text-white border border-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50',
    secondary: 'bg-white text-[#17212B] border border-[#E4E9EF] hover:bg-[#F5F7FA] hover:border-[#D3DBE4] disabled:opacity-50',
    ghost: 'bg-transparent text-[#647181] border border-transparent hover:bg-[#F0F3F6] hover:text-[#17212B] disabled:opacity-50',
    danger: 'bg-white text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] disabled:opacity-50',
  }[variant];

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#2563EB] focus-visible:outline-offset-1 ${sizeCls} ${variantCls} ${className}`}
    >
      {children}
    </button>
  );
}

export function Skeleton({ className = '', dark = false }: { className?: string; dark?: boolean }) {
  return <div className={`rounded-[6px] ${dark ? 'dt-skeleton' : 'mf-skeleton'} ${className}`} />;
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#D3DBE4] rounded-[10px] bg-[#FAFBFD]">
      {icon && <div className="text-[#8B96A3] mb-3">{icon}</div>}
      <h3 className="text-[14px] font-semibold text-[#17212B]">{title}</h3>
      <p className="text-[12.5px] text-[#647181] mt-1 max-w-sm leading-relaxed">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Drawer({
  open,
  onClose,
  title,
  subtitle,
  children,
  dark = false,
  widthClass = 'max-w-[460px]',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  dark?: boolean;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label={title}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0F172A]/25"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${widthClass} h-full flex flex-col border-l shadow-xl ${
              dark
                ? 'bg-[#19212A] border-[#303B47] text-[#EDF2F7]'
                : 'bg-white border-[#E4E9EF] text-[#17212B]'
            }`}
          >
            <div
              className={`flex items-start justify-between gap-3 px-5 py-4 border-b shrink-0 ${
                dark ? 'border-[#303B47]' : 'border-[#E4E9EF]'
              }`}
            >
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold tracking-[-0.01em] truncate">{title}</h2>
                {subtitle && (
                  <p className={`text-[12px] mt-0.5 truncate ${dark ? 'text-[#A8B3BF]' : 'text-[#647181]'}`}>
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className={`p-1.5 rounded-[7px] transition-colors cursor-pointer ${
                  dark
                    ? 'text-[#A8B3BF] hover:bg-[#202A35] hover:text-[#EDF2F7]'
                    : 'text-[#647181] hover:bg-[#F0F3F6] hover:text-[#17212B]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className={`flex-1 overflow-y-auto px-5 py-4 ${dark ? 'dt-scroll' : ''}`}>
              {children}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  dark = false,
  widthClass = 'max-w-[560px]',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  dark?: boolean;
  widthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#0F172A]/35"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${widthClass} rounded-[12px] border shadow-xl overflow-hidden ${
              dark
                ? 'bg-[#19212A] border-[#303B47] text-[#EDF2F7]'
                : 'bg-white border-[#E4E9EF] text-[#17212B]'
            }`}
          >
            <div
              className={`flex items-start justify-between gap-3 px-5 py-4 border-b ${
                dark ? 'border-[#303B47]' : 'border-[#E4E9EF]'
              }`}
            >
              <div>
                <h2 className="text-[15px] font-semibold">{title}</h2>
                {subtitle && (
                  <p className={`text-[12px] mt-0.5 ${dark ? 'text-[#A8B3BF]' : 'text-[#647181]'}`}>
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title}`}
                className={`p-1.5 rounded-[7px] cursor-pointer ${
                  dark
                    ? 'text-[#A8B3BF] hover:bg-[#202A35] hover:text-[#EDF2F7]'
                    : 'text-[#647181] hover:bg-[#F0F3F6] hover:text-[#17212B]'
                }`}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[80vh] overflow-y-auto">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      className="fixed bottom-12 right-4 z-[60] flex flex-col gap-2 w-[320px] max-w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon =
            t.tone === 'success'
              ? CheckCircle2
              : t.tone === 'warning'
                ? AlertTriangle
                : t.tone === 'error'
                  ? AlertCircle
                  : Info;
          const iconColor =
            t.tone === 'success'
              ? 'text-[#15803D]'
              : t.tone === 'warning'
                ? 'text-[#B45309]'
                : t.tone === 'error'
                  ? 'text-[#B91C1C]'
                  : 'text-[#2563EB]';
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto bg-white border border-[#E4E9EF] rounded-[10px] shadow-[0_8px_24px_rgba(15,23,42,0.08)] px-3.5 py-2.5 flex items-start gap-2.5"
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-[#17212B] leading-tight">
                  {t.title}
                </div>
                {t.message && (
                  <div className="text-[11.5px] text-[#647181] mt-0.5 leading-snug">
                    {t.message}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onDismiss(t.id)}
                aria-label="Dismiss notification"
                className="text-[#8B96A3] hover:text-[#17212B] p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
