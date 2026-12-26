import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Info,
  Loader2,
  X,
} from 'lucide-react';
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
  const base = `bg-white border border-[#E5E5EA] rounded-[12px] shadow-[0_1px_2px_rgba(0,0,0,0.025)] ${padding} ${
    onClick ? 'cursor-pointer transition-colors hover:border-[#D2D2D7] focus-visible:outline-2 focus-visible:outline-[#0071E3]' : ''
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
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3.5 ${className}`}>
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-[-0.014em] text-[#1D1D1F] leading-snug">
          {title}
        </h2>
        {description && (
          <p className="text-[12.5px] text-[#6E6E73] mt-0.5 leading-relaxed">{description}</p>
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
    <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 pb-4 mb-5 border-b border-[#E5E5EA]">
      <div className="min-w-0">
        {meta && (
          <div className="text-[11.5px] text-[#86868B] mb-1 tracking-[0.005em]">
            {meta}
          </div>
        )}
        <h1 className="text-[24px] font-semibold tracking-[-0.028em] text-[#1D1D1F] leading-tight text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="text-[13px] text-[#6E6E73] mt-1 max-w-2xl leading-relaxed">{subtitle}</p>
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
          : 'text-[#86868B]';

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={onClick ? (e) => (e.key === 'Enter' || e.key === ' ') && onClick() : undefined}
      className={`bg-white border border-[#E5E5EA] rounded-[12px] px-4 py-3.5 transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.02)] ${
        onClick
          ? 'cursor-pointer hover:border-[#D2D2D7] hover:bg-[#FAFAFC] focus-visible:outline-2 focus-visible:outline-[#0071E3]'
          : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[#6E6E73] truncate">{label}</span>
        {delta && (
          <span className={`text-[11.5px] font-mono tabular-nums shrink-0 ${toneColor}`}>
            {delta}
          </span>
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1.5 min-w-0">
        <span className="text-[22px] font-semibold font-mono tabular-nums tracking-[-0.025em] text-[#1D1D1F] leading-none">
          {value}
        </span>
        {unit && <span className="text-[11.5px] font-mono text-[#86868B] shrink-0">{unit}</span>}
      </div>
      {context && (
        <div className="mt-1.5 text-[11.5px] text-[#86868B] truncate">{context}</div>
      )}
    </div>
  );
}

// Quiet unboxed metric item for horizontal summary strips (avoids nested box clutter)
export function InlineMetric({
  label,
  value,
  unit,
  detail,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: string | number;
  unit?: string;
  detail?: string;
  tone?: 'neutral' | 'positive' | 'warning' | 'negative';
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  const valColor =
    tone === 'positive'
      ? 'text-[#15803D]'
      : tone === 'warning'
        ? 'text-[#B45309]'
        : tone === 'negative'
          ? 'text-[#B91C1C]'
          : 'text-[#1D1D1F]';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`text-left min-w-0 px-4 py-2.5 transition-colors ${
        onClick ? 'cursor-pointer hover:bg-[#F5F5F7]/80 focus-visible:outline-2 focus-visible:outline-[#0071E3]' : ''
      }`}
    >
      <div className="text-[11.5px] text-[#6E6E73] truncate">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-1.5">
        <span className={`text-[16px] font-semibold font-mono tabular-nums tracking-[-0.015em] ${valColor}`}>
          {value}
        </span>
        {unit && <span className="text-[11px] font-mono text-[#86868B]">{unit}</span>}
        {detail && <span className="text-[11px] text-[#86868B] truncate ml-1">{detail}</span>}
      </div>
    </Tag>
  );
}

// State-preserving Apple-style expandable / collapsible disclosure section
export function DisclosureSection({
  title,
  description,
  icon: Icon,
  summary,
  badge,
  defaultOpen = false,
  open: controlledOpen,
  onOpenChange,
  dark = false,
  children,
  className = '',
  contentClassName = 'px-5 pb-5 pt-4',
  testId,
}: {
  title: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }> | React.ReactNode;
  summary?: string;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (next: boolean) => void;
  dark?: boolean;
  children: React.ReactNode;
  className?: string;
  contentClassName?: string;
  testId?: string;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const toggle = () => {
    const next = !isOpen;
    if (controlledOpen === undefined) setInternalOpen(next);
    onOpenChange?.(next);
  };

  const renderIcon = () => {
    if (!Icon) return null;
    if (React.isValidElement(Icon)) return Icon;
    const IconComp = Icon as React.ComponentType<{ className?: string }>;
    return <IconComp className="w-[15px] h-[15px] stroke-[1.75]" />;
  };

  return (
    <section
      data-testid={testId}
      className={`rounded-[12px] border overflow-hidden transition-colors ${
        dark
          ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#F5F5F7]'
          : 'bg-white border-[#E5E5EA] text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.02)]'
      } ${className}`}
    >
      <button
        type="button"
        onClick={toggle}
        aria-expanded={isOpen}
        className={`w-full flex items-center justify-between gap-3 px-5 py-3.5 text-left cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#0071E3] focus-visible:outline-offset-[-2px] ${
          dark ? 'hover:bg-[#2C2C2E]/60' : 'hover:bg-[#F5F5F7]/65'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          {Icon && (
            <span
              className={`w-7 h-7 rounded-[7px] flex items-center justify-center shrink-0 ${
                dark ? 'bg-[#2C2C2E] text-[#A1A1A6]' : 'bg-[#F2F2F7] text-[#6E6E73]'
              }`}
              aria-hidden="true"
            >
              {renderIcon()}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[13.5px] font-semibold tracking-[-0.01em] truncate">
                {title}
              </span>
              {badge}
            </div>
            {description && (
              <div className={`text-[12px] truncate mt-0.5 ${dark ? 'text-[#8E8E93]' : 'text-[#6E6E73]'}`}>
                {description}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {summary && (
            <span
              className={`hidden sm:inline text-[12px] font-mono tabular-nums max-w-[440px] truncate ${
                dark ? 'text-[#A1A1A6]' : 'text-[#86868B]'
              }`}
            >
              {summary}
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform duration-200 ease-out ${
              isOpen ? 'rotate-180' : ''
            } ${dark ? 'text-[#8E8E93]' : 'text-[#86868B]'}`}
            aria-hidden="true"
          />
        </div>
      </button>

      {/* CSS grid-rows transition preserves child state & focus without unmounting */}
      <div
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
          isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
        aria-hidden={!isOpen}
      >
        <div className="overflow-hidden min-h-0">
          <div
            className={`border-t ${
              dark ? 'border-[#3A3A3C]/70' : 'border-[#F2F2F7]'
            } ${contentClassName}`}
          >
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}

// Accessible Apple-style toggle switch
export function Switch({
  checked,
  onChange,
  label,
  disabled = false,
  dark = false,
  size = 'sm',
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  dark?: boolean;
  size?: 'xs' | 'sm';
}) {
  const track = size === 'xs' ? 'w-7 h-4' : 'w-8 h-[18px]';
  const thumb = size === 'xs' ? 'w-3 h-3' : 'w-[14px] h-[14px]';
  const shift = size === 'xs' ? 'translate-x-[12px]' : 'translate-x-[14px]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex items-center rounded-full shrink-0 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#0071E3] focus-visible:outline-offset-2 ${track} ${
        checked
          ? dark
            ? 'bg-[#0A84FF]'
            : 'bg-[#0071E3]'
          : dark
            ? 'bg-[#3A3A3C]'
            : 'bg-[#D2D2D7]'
      }`}
    >
      <span
        className={`pointer-events-none block rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.2)] transform transition-transform duration-150 ease-out ml-[2px] ${thumb} ${
          checked ? shift : 'translate-x-0'
        }`}
      />
    </button>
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
        ok: { dot: 'bg-[#30D158]', text: 'text-[#86EFAC]' },
        info: { dot: 'bg-[#0A84FF]', text: 'text-[#93C5FD]' },
        warning: { dot: 'bg-[#FF9F0A]', text: 'text-[#FCD34D]' },
        critical: { dot: 'bg-[#FF453A]', text: 'text-[#FCA5A5]' },
        neutral: { dot: 'bg-[#636366]', text: 'text-[#A1A1A6]' },
      }[tone]
    : {
        ok: { dot: 'bg-[#16A34A]', text: 'text-[#15803D]' },
        info: { dot: 'bg-[#0071E3]', text: 'text-[#0066CC]' },
        warning: { dot: 'bg-[#D97706]', text: 'text-[#B45309]' },
        critical: { dot: 'bg-[#DC2626]', text: 'text-[#B91C1C]' },
        neutral: { dot: 'bg-[#86868B]', text: 'text-[#6E6E73]' },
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
          ? 'bg-[#161618] border-[#3A3A3C]'
          : 'bg-[#F2F2F7] border-[#E5E5EA]'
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
            className={`whitespace-nowrap shrink-0 rounded-[6px] font-medium transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0071E3] ${
              size === 'xs' ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1 text-[12px]'
            } ${
              active
                ? dark
                  ? 'bg-[#3A3A3C] text-[#F5F5F7] shadow-[0_1px_2px_rgba(0,0,0,0.3)]'
                  : 'bg-white text-[#1D1D1F] shadow-[0_1px_2px_rgba(0,0,0,0.08)]'
                : dark
                  ? 'text-[#A1A1A6] hover:text-[#F5F5F7]'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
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
        <label htmlFor={id} className="text-[12.5px] font-medium text-[#1D1D1F]">
          {label}
        </label>
        <div className="flex items-center gap-2 font-mono tabular-nums text-[12px]">
          {modified && (
            <span className="text-[#86868B] line-through text-[11px]">
              {baselineValue}
              {unit}
            </span>
          )}
          <span className={modified ? 'text-[#0071E3] font-medium' : 'text-[#1D1D1F]'}>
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
      <div className="flex justify-between text-[10.5px] font-mono text-[#86868B]">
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
  loading = false,
  type = 'button',
  className = '',
  title,
  ariaLabel,
}: {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary' | 'ghost' | 'tertiary' | 'danger' | 'destructive';
  size?: 'xs' | 'sm' | 'md';
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  loading?: boolean;
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  title?: string;
  ariaLabel?: string;
}) {
  const sizeCls =
    size === 'xs'
      ? 'h-7 px-2.5 text-[11.5px] gap-1.5 rounded-[7px]'
      : size === 'md'
        ? 'h-9 px-4 text-[13px] gap-2 rounded-[8px]'
        : 'h-8 px-3 text-[12.5px] gap-1.5 rounded-[7px]';

  const normalizedVariant =
    variant === 'tertiary' ? 'ghost' : variant === 'destructive' ? 'danger' : variant;

  const variantCls = {
    primary: 'bg-[#0071E3] text-white border border-[#0071E3] hover:bg-[#0077ED] shadow-[0_1px_2px_rgba(0,113,227,0.2)] disabled:opacity-45',
    secondary: 'bg-white text-[#1D1D1F] border border-[#E5E5EA] hover:bg-[#F5F5F7] hover:border-[#D2D2D7] disabled:opacity-45',
    ghost: 'bg-transparent text-[#6E6E73] border border-transparent hover:bg-[#F2F2F7] hover:text-[#1D1D1F] disabled:opacity-45',
    danger: 'bg-white text-[#B91C1C] border border-[#FECACA] hover:bg-[#FEF2F2] disabled:opacity-45',
  }[normalizedVariant];

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      title={title}
      aria-label={ariaLabel}
      className={`inline-flex items-center justify-center font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#0071E3] focus-visible:outline-offset-1 ${sizeCls} ${variantCls} ${className}`}
    >
      {loading && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
      {children}
    </button>
  );
}

export function IconButton({
  children,
  onClick,
  ariaLabel,
  title,
  dark = false,
  active = false,
  size = 'sm',
  disabled = false,
  className = '',
}: {
  children: React.ReactNode;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  ariaLabel: string;
  title?: string;
  dark?: boolean;
  active?: boolean;
  size?: 'xs' | 'sm' | 'md';
  disabled?: boolean;
  className?: string;
}) {
  const dim = size === 'xs' ? 'w-7 h-7 rounded-[6px]' : size === 'md' ? 'w-9 h-9 rounded-[8px]' : 'w-8 h-8 rounded-[7px]';
  const tone = dark
    ? active
      ? 'bg-[#2C2C2E] text-[#F5F5F7] border border-[#3A3A3C]'
      : 'bg-transparent text-[#A1A1A6] border border-transparent hover:bg-[#2C2C2E] hover:text-[#F5F5F7]'
    : active
      ? 'bg-[#F2F2F7] text-[#1D1D1F] border border-[#E5E5EA]'
      : 'bg-transparent text-[#6E6E73] border border-transparent hover:bg-[#F2F2F7] hover:text-[#1D1D1F]';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      title={title ?? ariaLabel}
      className={`inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-[#0071E3] ${dim} ${tone} ${className}`}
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
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[#D2D2D7] rounded-[12px] bg-[#FAFAFC]">
      {icon && <div className="text-[#86868B] mb-3">{icon}</div>}
      <h3 className="text-[14px] font-semibold text-[#1D1D1F]">{title}</h3>
      <p className="text-[12.5px] text-[#6E6E73] mt-1 max-w-sm leading-relaxed">{description}</p>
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
            className="absolute inset-0 bg-black/25"
          />
          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${widthClass} h-full flex flex-col border-l shadow-[0_12px_40px_rgba(0,0,0,0.14)] ${
              dark
                ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#F5F5F7]'
                : 'bg-white border-[#E5E5EA] text-[#1D1D1F]'
            }`}
          >
            <div
              className={`flex items-start justify-between gap-3 px-5 py-4 border-b shrink-0 ${
                dark ? 'border-[#3A3A3C]' : 'border-[#E5E5EA]'
              }`}
            >
              <div className="min-w-0">
                <h2 className="text-[15.5px] font-semibold tracking-[-0.015em] truncate">{title}</h2>
                {subtitle && (
                  <p className={`text-[12px] mt-0.5 truncate ${dark ? 'text-[#A1A1A6]' : 'text-[#6E6E73]'}`}>
                    {subtitle}
                  </p>
                )}
              </div>
              <IconButton
                onClick={onClose}
                ariaLabel={`Close ${title}`}
                dark={dark}
                size="xs"
              >
                <X className="w-4 h-4" />
              </IconButton>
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
            className="absolute inset-0 bg-black/30"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full ${widthClass} rounded-[14px] border shadow-[0_20px_60px_rgba(0,0,0,0.18)] overflow-hidden ${
              dark
                ? 'bg-[#1C1C1E] border-[#3A3A3C] text-[#F5F5F7]'
                : 'bg-white border-[#E5E5EA] text-[#1D1D1F]'
            }`}
          >
            <div
              className={`flex items-start justify-between gap-3 px-5 py-4 border-b ${
                dark ? 'border-[#3A3A3C]' : 'border-[#E5E5EA]'
              }`}
            >
              <div>
                <h2 className="text-[15px] font-semibold tracking-[-0.012em]">{title}</h2>
                {subtitle && (
                  <p className={`text-[12px] mt-0.5 ${dark ? 'text-[#A1A1A6]' : 'text-[#6E6E73]'}`}>
                    {subtitle}
                  </p>
                )}
              </div>
              <IconButton
                onClick={onClose}
                ariaLabel={`Close ${title}`}
                dark={dark}
                size="xs"
              >
                <X className="w-4 h-4" />
              </IconButton>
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
                  : 'text-[#0071E3]';
          return (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="pointer-events-auto bg-white border border-[#E5E5EA] rounded-[12px] shadow-[0_8px_28px_rgba(0,0,0,0.1)] px-3.5 py-2.5 flex items-start gap-2.5"
            >
              <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
              <div className="min-w-0 flex-1">
                <div className="text-[12.5px] font-semibold text-[#1D1D1F] leading-tight">
                  {t.title}
                </div>
                {t.message && (
                  <div className="text-[11.5px] text-[#6E6E73] mt-0.5 leading-snug">
                    {t.message}
                  </div>
                )}
              </div>
              <IconButton onClick={() => onDismiss(t.id)} ariaLabel="Dismiss notification" size="xs">
                <X className="w-3.5 h-3.5" />
              </IconButton>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
