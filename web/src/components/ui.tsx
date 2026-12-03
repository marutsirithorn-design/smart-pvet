import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { Status } from '../api';
import { STATUS_LABEL } from '../api';

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost' | 'success';
const VARIANT: Record<Variant, string> = {
  primary: 'bg-brand-600 text-white hover:bg-brand-700 border-brand-600',
  secondary: 'bg-white text-brand-700 border-brand-600/40 hover:bg-brand-50',
  danger: 'bg-white text-red-700 border-red-300 hover:bg-red-50',
  ghost: 'bg-transparent text-slate-600 border-transparent hover:bg-slate-100',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600',
};

export function Button({
  variant = 'primary',
  size = 'md',
  loading,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition-colors whitespace-nowrap',
        'disabled:cursor-not-allowed disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-600/40',
        size === 'sm' ? 'px-3 py-1.5 text-sm' : 'px-4 py-2 text-[15px]',
        VARIANT[variant],
        className,
      )}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Spinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg className={cx('animate-spin', className)} viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeOpacity=".25" strokeWidth="4" />
      <path d="M22 12a10 10 0 0 1-10 10" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export function Loading({ text = 'กำลังโหลด...' }: { text?: string }) {
  return (
    <div className="flex items-center justify-center gap-3 py-16 text-slate-500">
      <Spinner /> {text}
    </div>
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('rounded-xl border border-slate-200 bg-white shadow-sm', className)}>{children}</div>;
}

type Tone = 'info' | 'success' | 'warning' | 'error';
const TONE: Record<Tone, string> = {
  info: 'bg-sky-50 text-sky-800 border-sky-200',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-800 border-amber-200',
  error: 'bg-red-50 text-red-800 border-red-200',
};
export function Alert({ tone = 'info', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cx('rounded-lg border px-4 py-3 text-[15px]', TONE[tone], className)}>
      {children}
    </div>
  );
}

const STATUS_STYLE: Record<Status, string> = {
  draft: 'bg-slate-100 text-slate-700',
  submitted: 'bg-sky-100 text-sky-800',
  approved_l1: 'bg-amber-100 text-amber-800',
  final_approved: 'bg-emerald-100 text-emerald-800',
};
export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  return (
    <span className={cx('inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap', STATUS_STYLE[status])}>
      {label ?? STATUS_LABEL[status]}
    </span>
  );
}

export function LevelBadge({ name, size = 'sm' }: { name: string | null | undefined; size?: 'sm' | 'lg' }) {
  if (!name) return <span className="text-slate-400">-</span>;
  const none = name.startsWith('ไม่ผ่าน');
  return (
    <span
      className={cx(
        'inline-flex rounded-full font-semibold whitespace-nowrap',
        size === 'lg' ? 'px-4 py-1.5 text-lg' : 'px-2.5 py-0.5 text-[13px]',
        none ? 'bg-red-50 text-red-700 ring-1 ring-red-200' : 'bg-brand-600 text-white',
      )}
    >
      {name}
    </span>
  );
}

export function Tabs<T extends string | number>({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-slate-200">
      {tabs.map((t) => (
        <button
          key={String(t.id)}
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            '-mb-px border-b-2 px-4 py-2.5 text-[15px] font-medium whitespace-nowrap transition-colors',
            value === t.id ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-800',
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
        {subtitle && <div className="mt-1 text-slate-500">{subtitle}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export const inputCls =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[15px] placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:bg-slate-100 disabled:text-slate-500';

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: ReactNode; error?: string | null }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {error ? <span className="mt-1 block text-sm text-red-600">{error}</span> : hint ? <span className="mt-1 block text-sm text-slate-500">{hint}</span> : null}
    </label>
  );
}
