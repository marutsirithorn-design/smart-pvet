import { type ReactNode, useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { Alert, Button, Card, cx, inputCls } from './ui';

/** Load JSON from the API with loading/error state and a reload function. */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    setError(null);
    try {
      setData(await api.get<T>(path));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    }
  }, [path]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, reload, setData };
}

export type Msg = { tone: 'success' | 'error' | 'warning' | 'info'; text: ReactNode } | null;

/** Run an API action, show success/error, then optionally reload. */
export function useAction() {
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = useCallback(async (key: string, fn: () => Promise<unknown>, ok?: ReactNode, after?: () => unknown) => {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg({ tone: 'success', text: ok });
      await after?.();
      return true;
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ' });
      return false;
    } finally {
      setBusy(null);
    }
  }, []);
  const view = msg ? <Alert tone={msg.tone} className="mb-4">{msg.text}</Alert> : null;
  return { run, busy, msg, setMsg, view };
}

export function Toggle({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={cx('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:opacity-50', on ? 'bg-emerald-600' : 'bg-slate-300')}
    >
      <span className={cx('inline-block h-5 w-5 rounded-full bg-white shadow transition-transform', on ? 'translate-x-6' : 'translate-x-1')} />
    </button>
  );
}

/** CSV import box: choose a file or paste text, then send it. */
export function CsvImport({
  title,
  help,
  endpoint,
  onDone,
  extra,
  extraBody,
}: {
  title: string;
  help: ReactNode;
  endpoint: string;
  onDone: () => void;
  /** extra controls shown above the file box */
  extra?: ReactNode;
  /** extra fields sent with the CSV */
  extraBody?: Record<string, unknown>;
}) {
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ imported: number; skipped: string[] } | null>(null);
  const { run, busy, view } = useAction();
  return (
    <Card className="p-5">
      <h3 className="mb-1 font-semibold">{title}</h3>
      <div className="mb-3 text-sm text-slate-600">{help}</div>
      {view}
      {extra}
      <input
        type="file"
        accept=".csv,text/csv"
        className="mb-2 block text-sm"
        aria-label={`${title} ไฟล์`}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) setText(await f.text());
        }}
      />
      <textarea className={cx(inputCls, 'h-28 font-mono text-sm')} placeholder="หรือวางข้อมูล CSV ที่นี่" value={text} onChange={(e) => setText(e.target.value)} aria-label={`${title} ข้อมูล`} />
      <div className="mt-3 flex items-center gap-3">
        <Button
          loading={busy === 'import'}
          disabled={!text.trim()}
          onClick={() =>
            run('import', async () => {
              const r = await api.post<{ imported: number; skipped: string[] }>(endpoint, { csv: text, ...extraBody });
              setResult(r);
              setText('');
              onDone();
            })
          }
        >
          นำเข้า
        </Button>
        {result && (
          <span className="text-sm text-emerald-700">
            นำเข้า/อัปเดต {result.imported} รายการ{result.skipped.length ? `, ข้าม ${result.skipped.length} แถว` : ''}
          </span>
        )}
      </div>
      {result && result.skipped.length > 0 && (
        <details className="mt-2 text-sm text-slate-600">
          <summary className="cursor-pointer">แถวที่ข้าม</summary>
          <ul className="ml-5 list-disc">{result.skipped.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </details>
      )}
    </Card>
  );
}

export const th = 'px-3 py-2.5 text-left text-sm font-semibold text-slate-600';
export const td = 'px-3 py-2.5 align-top';
