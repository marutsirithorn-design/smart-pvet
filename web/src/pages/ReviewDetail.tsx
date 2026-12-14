import { calculateAssessmentResult, type Mark as EvalMark } from '@shared/evaluator';
import { confirmDialog, promptDialog } from '../components/dialog';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useAuth } from '../auth';
import { AdminAssessmentTools } from './admin/AdminMisc';
import { api, ApiError, type Mark, type ReviewDetail } from '../api';
import { AssessmentHeader, LevelSummary, levelTabLabel, MarkPill, OpenLink, SubLabel } from '../components/assessment';
import { Alert, Button, Card, cx, inputCls, Loading, Tabs } from '../components/ui';

type Entry = { result: Mark; comment: string };
type SaveState = 'saving' | 'saved' | 'error';

export default function ReviewDetailPage() {
  const { id } = useParams();
  const { me } = useAuth();
  const nav = useNavigate();
  const [data, setData] = useState<ReviewDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [marks, setMarks] = useState<Record<number, Entry>>({});
  const [saved, setSaved] = useState<Record<number, Entry>>({});
  const [state, setState] = useState<Record<number, SaveState>>({});
  const [tab, setTab] = useState(0);
  const [busy, setBusy] = useState<'save' | 'copy' | 'approve' | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error' | 'warning'; text: string } | null>(null);
  const timers = useRef<Record<number, ReturnType<typeof setTimeout>>>({});

  const load = useCallback(async () => {
    try {
      const d = await api.get<ReviewDetail>(`/api/review/assessments/${id}`);
      // the stage shown in the inputs: the editable stage, else set 2 if visible, else set 1
      const stage = d.editableStage ?? (d.summaryL2 ? 2 : 1);
      const m: Record<number, Entry> = {};
      for (const l of d.levels)
        for (const c of l.criteria)
          for (const s of c.subs) {
            const src = stage === 1 ? s.l1 : s.l2;
            m[s.id] = { result: src?.result ?? null, comment: src?.comment ?? '' };
          }
      setData(d);
      setMarks(m);
      setSaved(m);
      setState({});
      setTab((t) => t || d.levels[0]?.id || 0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const stage = data ? (data.editableStage ?? (data.summaryL2 ? 2 : 1)) : 1;
  const editable = !!data?.editableStage;

  // live summary from what is on screen (shared evaluator = same rule as the backend)
  const summary = useMemo(() => {
    if (!data) return null;
    const levels = data.levels.map((l) => ({ id: l.id, name: l.name, criteria: l.criteria.map((c) => ({ id: c.id, logic: c.logic, subs: c.subs })) }));
    return calculateAssessmentResult(levels, new Map(Object.entries(marks).map(([k, v]) => [Number(k), v.result as EvalMark])));
  }, [data, marks]);

  const dirtyIds = useMemo(
    () => Object.keys(marks).map(Number).filter((k) => marks[k].result !== saved[k]?.result || marks[k].comment !== saved[k]?.comment),
    [marks, saved],
  );

  useEffect(() => {
    if (!dirtyIds.length) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirtyIds.length]);

  const saveItems = useCallback(
    async (ids: number[], current: Record<number, Entry>) => {
      const items = ids.map((k) => ({ subId: k, result: current[k].result, comment: current[k].comment }));
      if (!items.length) return true;
      setState((s) => ({ ...s, ...Object.fromEntries(ids.map((k) => [k, 'saving' as const])) }));
      try {
        await api.post(`/api/review/assessments/${id}/marks`, { items });
        setSaved((s) => ({ ...s, ...Object.fromEntries(ids.map((k) => [k, current[k]])) }));
        setState((s) => ({ ...s, ...Object.fromEntries(ids.map((k) => [k, 'saved' as const])) }));
        return true;
      } catch (e) {
        setState((s) => ({ ...s, ...Object.fromEntries(ids.map((k) => [k, 'error' as const])) }));
        setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'บันทึกไม่สำเร็จ' });
        return false;
      }
    },
    [id],
  );

  /** Update one sub-item; save right away for มี/ไม่มี, debounced for comments. */
  function update(subId: number, patch: Partial<Entry>, delay: number) {
    setMarks((m) => {
      const next = { ...m, [subId]: { ...m[subId], ...patch } };
      clearTimeout(timers.current[subId]);
      timers.current[subId] = setTimeout(() => saveItems([subId], next), delay);
      return next;
    });
  }

  if (error) return <Alert tone="error">{error} <Link className="ml-2 underline" to="/review">กลับ</Link></Alert>;
  if (!data || !summary) return <Loading />;

  const a = data.assessment;
  const allSubs = data.levels.flatMap((l) => l.criteria.flatMap((c) => c.subs));
  const withLink = allSubs.filter((s) => s.evidenceUrl);
  const unmarked = withLink.filter((s) => !marks[s.id]?.result);
  const level = data.levels.find((l) => l.id === tab) ?? data.levels[0];

  async function saveAll() {
    setMsg(null);
    setBusy('save');
    Object.values(timers.current).forEach(clearTimeout);
    const ok = await saveItems(dirtyIds, marks);
    if (ok) setMsg({ tone: 'success', text: 'บันทึกผลตรวจเรียบร้อยแล้ว' });
    setBusy(null);
  }

  async function copyL1() {
    if (!(await confirmDialog({ title: 'คัดลอกผลชุดที่ 1?', text: 'คัดลอกผลและข้อเสนอแนะของกรรมการชุดที่ 1 มาใส่ข้อที่คุณยังไม่ได้ตรวจ', confirmText: 'คัดลอก' }))) return;
    setBusy('copy');
    setMsg(null);
    try {
      await saveItems(dirtyIds, marks);
      const r = await api.post<{ copied: number }>(`/api/review/assessments/${id}/copy-l1`);
      await load();
      setMsg({ tone: 'success', text: `คัดลอกผลชุดที่ 1 แล้ว ${r.copied} ข้อ` });
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'คัดลอกไม่สำเร็จ' });
    } finally {
      setBusy(null);
    }
  }

  async function approve() {
    setMsg(null);
    if (unmarked.length) {
      setMsg({ tone: 'warning', text: `ยังไม่ได้ตรวจ ${unmarked.length} ข้อที่มีลิงก์ กรุณาตรวจให้ครบก่อนยืนยัน` });
      const first = data!.levels.find((l) => l.criteria.some((c) => c.subs.some((s) => s.evidenceUrl && !marks[s.id]?.result)));
      if (first) setTab(first.id);
      return;
    }
    const label = stage === 1 ? 'อนุมัติส่งต่อกรรมการชุดที่ 2' : 'อนุมัติผลการประเมินขั้นสุดท้าย';
    const remark = await promptDialog({ title: label, text: `ระดับที่ได้: ${summary!.achievedLevelName}`, input: { label: 'ความเห็นภาพรวม (ถ้ามี)', multiline: true }, confirmText: 'ยืนยัน' });
    if (remark === null) return;
    setBusy('approve');
    try {
      Object.values(timers.current).forEach(clearTimeout);
      if (!(await saveItems(dirtyIds, marks))) return;
      await api.post(`/api/review/assessments/${id}/approve`, { remark });
      await load();
      setMsg({ tone: 'success', text: stage === 1 ? 'ยืนยันผลแล้ว ส่งต่อกรรมการชุดที่ 2' : 'อนุมัติผลการประเมินขั้นสุดท้ายแล้ว' });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'ยืนยันไม่สำเร็จ' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="mb-3 text-sm"><Link to="/review" className="text-brand-700 hover:underline">← รายการตรวจประเมิน</Link></div>
      <AssessmentHeader a={a} showResult={a.status === 'final_approved'} />
      {me?.user.role === 'admin' && <AdminAssessmentTools id={a.id} status={a.status} onChanged={load} onDeleted={() => nav('/review', { replace: true })} />}
      {!editable && data.lockedReason && <Alert tone="warning" className="mb-4">ดูได้อย่างเดียว: {data.lockedReason}</Alert>}
      {msg && <Alert tone={msg.tone} className="mb-4">{msg.text}</Alert>}

      <div className="sticky top-[57px] z-10 -mx-4 bg-lavender/95 px-4 pt-2 backdrop-blur">
        <LevelSummary
          summary={summary}
          title={editable ? `ผลการตรวจของคุณ (กรรมการชุดที่ ${stage})` : `ผลการตรวจของกรรมการชุดที่ ${stage}`}
          live={editable}
        />
      </div>

      <Card>
        <Tabs
          tabs={data.levels.map((l) => {
            const subs = l.criteria.flatMap((c) => c.subs);
            return { id: l.id, label: levelTabLabel(`${l.no}. ${l.name}`, subs.filter((s) => marks[s.id]?.result).length, subs.length) };
          })}
          value={level.id}
          onChange={setTab}
        />
        <div className="divide-y divide-slate-100">
          {level.criteria.map((c) => (
            <div key={c.id} className="p-5">
              <div className="mb-3 font-semibold text-slate-900">
                {c.no} {c.title}
                {c.logic === 'any' && c.subs.length > 1 && <span className="ml-2 text-sm font-normal text-slate-500">(ผ่านเมื่อมีข้อย่อยใดข้อหนึ่ง)</span>}
              </div>
              <div className="space-y-3">
                {c.subs.map((s) => {
                  const m = marks[s.id] ?? { result: null, comment: '' };
                  const st = state[s.id];
                  return (
                    <div
                      key={s.id}
                      data-sub={s.id}
                      className={cx(
                        'rounded-lg border p-4',
                        m.result === 'yes' ? 'border-emerald-200 bg-emerald-50/40' : m.result === 'no' ? 'border-red-200 bg-red-50/30' : 'border-slate-200 bg-slate-50/60',
                      )}
                    >
                      <SubLabel sub={s} />
                      <div className="flex flex-wrap items-center gap-3">
                        <OpenLink url={s.evidenceUrl} />
                        {!s.evidenceUrl && <span className="text-sm text-slate-500">ไม่ได้แนบลิงก์ ระบบนับเป็น "ไม่มี" ถ้าไม่ได้ติ๊ก</span>}
                      </div>
                      {stage === 2 && s.l1 && (
                        <div className="mt-3 rounded-md border-l-4 border-sky-300 bg-white px-3 py-2 text-sm">
                          <span className="text-slate-500">กรรมการชุดที่ 1: </span>
                          <MarkPill mark={s.l1.result} />
                          {s.l1.comment && <span className="ml-2">{s.l1.comment}</span>}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        {(['yes', 'no'] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            disabled={!editable}
                            aria-pressed={m.result === v}
                            onClick={() => update(s.id, { result: m.result === v ? null : v }, 0)}
                            className={cx(
                              'rounded-lg border px-4 py-1.5 text-[15px] font-semibold transition-colors disabled:cursor-default',
                              m.result === v
                                ? v === 'yes'
                                  ? 'border-emerald-600 bg-emerald-600 text-white'
                                  : 'border-red-600 bg-red-600 text-white'
                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50',
                              !editable && m.result !== v && 'opacity-50',
                            )}
                          >
                            {v === 'yes' ? 'มี (ผ่าน)' : 'ไม่มี (ไม่ผ่าน)'}
                          </button>
                        ))}
                        <span className="text-sm">
                          {st === 'saving' && <span className="text-slate-500">กำลังบันทึก...</span>}
                          {st === 'saved' && <span className="text-emerald-700">บันทึกแล้ว ✓</span>}
                          {st === 'error' && <span className="text-red-600">บันทึกไม่สำเร็จ</span>}
                        </span>
                      </div>
                      {editable ? (
                        <textarea
                          className={cx(inputCls, 'mt-3 min-h-[64px]')}
                          placeholder="ข้อคิดเห็น / ข้อเสนอแนะรายข้อ (ถ้ามี)"
                          value={m.comment}
                          maxLength={3000}
                          onChange={(e) => update(s.id, { comment: e.target.value }, 1000)}
                        />
                      ) : (
                        m.comment && <div className="mt-2 text-[15px] text-slate-700">ข้อเสนอแนะ: {m.comment}</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
            <div className="mr-auto text-sm text-slate-600">
              ตรวจแล้ว <b>{withLink.length - unmarked.length}</b> / {withLink.length} ข้อที่มีลิงก์
              {dirtyIds.length > 0 && <span className="ml-3 text-amber-700">● รอบันทึก {dirtyIds.length} ข้อ</span>}
            </div>
            {stage === 2 && (
              <Button variant="secondary" loading={busy === 'copy'} disabled={!!busy} onClick={copyL1}>คัดลอกผลชุดที่ 1</Button>
            )}
            <Button variant="secondary" loading={busy === 'save'} disabled={!!busy} onClick={saveAll}>บันทึกผลตรวจชั่วคราว</Button>
            <Button variant="success" loading={busy === 'approve'} disabled={!!busy} onClick={approve}>
              {stage === 1 ? 'อนุมัติส่งต่อ (ชุดที่ 1)' : 'อนุมัติผลขั้นสุดท้าย (ชุดที่ 2)'}
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
