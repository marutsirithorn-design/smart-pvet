import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button, cx, inputCls } from './ui';

/**
 * Themed replacement for window.confirm / alert / prompt (SweetAlert style).
 *   if (!(await confirmDialog({ title: 'ลบ?', danger: true }))) return;
 *   const text = await promptDialog({ title: 'ความเห็น' });   // null = cancelled
 * <DialogHost /> is mounted once in main.tsx.
 */
type Icon = 'question' | 'warning' | 'success' | 'info' | 'error';
export interface DialogOptions {
  title: string;
  text?: string;
  icon?: Icon;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  input?: { label?: string; placeholder?: string; initial?: string; multiline?: boolean };
  /** alert: only one button */
  alert?: boolean;
}
interface Pending extends DialogOptions {
  resolve: (v: string | boolean | null) => void;
}

let current: Pending | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function open(o: DialogOptions): Promise<string | boolean | null> {
  return new Promise((resolve) => {
    current?.resolve(o.input ? null : false);
    current = { ...o, resolve };
    emit();
  });
}

export const confirmDialog = (o: DialogOptions) =>
  open({ icon: o.danger ? 'warning' : 'question', ...o }).then((v) => v === true);
export const alertDialog = (o: DialogOptions) => open({ icon: 'info', alert: true, ...o }).then(() => undefined);
export const promptDialog = (o: DialogOptions & { input: NonNullable<DialogOptions['input']> }) =>
  open({ icon: 'question', ...o }).then((v) => (typeof v === 'string' ? v : null));

const ICON_STYLE: Record<Icon, { ring: string; path: string }> = {
  question: { ring: 'border-brand-300 text-brand-600', path: 'M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2.5-3 4.5M12 18h.01' },
  warning: { ring: 'border-amber-300 text-amber-500', path: 'M12 7v6m0 4h.01' },
  info: { ring: 'border-sky-300 text-sky-500', path: 'M12 11v6m0-10h.01' },
  success: { ring: 'border-emerald-300 text-emerald-500', path: 'm7 12.5 3.2 3.2L17 9' },
  error: { ring: 'border-red-300 text-red-500', path: 'm8 8 8 8m0-8-8 8' },
};

export function DialogHost() {
  const d = useSyncExternalStore(subscribe, () => current);
  const [value, setValue] = useState('');
  const okRef = useRef<HTMLButtonElement>(null);
  const inRef = useRef<HTMLTextAreaElement & HTMLInputElement>(null);

  useEffect(() => {
    if (!d) return;
    setValue(d.input?.initial ?? '');
    const t = setTimeout(() => (d.input ? inRef.current : okRef.current)?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(d.input ? null : false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [d]);

  if (!d) return null;
  function close(v: string | boolean | null) {
    const p = current;
    current = null;
    emit();
    p?.resolve(v);
  }
  const ok = () => close(d.input ? value : true);
  const ic = ICON_STYLE[d.icon ?? 'question'];

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-brand-900/30 p-4 backdrop-blur-[2px] print:hidden" onMouseDown={(e) => e.target === e.currentTarget && close(d.input ? null : false)}>
      <div role="dialog" aria-modal="true" aria-labelledby="dlg-title" className="dlg-pop w-full max-w-md rounded-2xl bg-white px-6 pt-7 pb-6 text-center shadow-2xl ring-1 ring-brand-100">
        <div className={cx('mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full border-4', ic.ring)}>
          <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d={ic.path} />
          </svg>
        </div>
        <h2 id="dlg-title" className="text-xl font-semibold text-slate-900">{d.title}</h2>
        {d.text && <p className="mt-2 whitespace-pre-line text-[15px] text-slate-600">{d.text}</p>}
        {d.input && (
          <label className="mt-4 block text-left">
            {d.input.label && <span className="mb-1 block text-sm font-medium text-slate-700">{d.input.label}</span>}
            {d.input.multiline ? (
              <textarea ref={inRef} rows={3} className={inputCls} placeholder={d.input.placeholder} value={value} onChange={(e) => setValue(e.target.value)} />
            ) : (
              <input ref={inRef} className={inputCls} placeholder={d.input.placeholder} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ok()} />
            )}
          </label>
        )}
        <div className="mt-6 flex justify-center gap-3">
          {!d.alert && (
            <Button variant="secondary" className="min-w-24" onClick={() => close(d.input ? null : false)}>
              {d.cancelText ?? 'ยกเลิก'}
            </Button>
          )}
          <Button ref={okRef} className={cx('min-w-24', d.danger && 'border-red-600 bg-red-600 hover:bg-red-700')} onClick={ok}>
            {d.confirmText ?? 'ตกลง'}
          </Button>
        </div>
      </div>
    </div>
  );
}
