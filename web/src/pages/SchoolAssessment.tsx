import { EvidenceUrl } from '@shared/validation';
import { confirmDialog } from '../components/dialog';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ApiError, type SchoolDetail } from '../api';
import { AssessmentHeader, LevelSummary, levelTabLabel, MarkPill, OpenLink, SubLabel } from '../components/assessment';
import { Alert, Button, Card, cx, inputCls, Loading, Tabs } from '../components/ui';

export default function SchoolAssessment() {
  const { id } = useParams();
  const nav = useNavigate();
  const [data, setData] = useState<SchoolDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<number, string>>({}); // current input values
  const [saved, setSaved] = useState<Record<number, string>>({}); // last saved values
  const [tab, setTab] = useState<number>(0);
  const [busy, setBusy] = useState<'save' | 'submit' | 'delete' | null>(null);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api.get<SchoolDetail>(`/api/school/assessments/${id}`);
      const m: Record<number, string> = {};
      for (const l of d.levels) for (const c of l.criteria) for (const s of c.subs) m[s.id] = s.evidenceUrl;
      setData(d);
      setUrls(m);
      setSaved(m);
      setTab((t) => t || d.levels[0]?.id || 0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const errors = useMemo(() => {
    const out: Record<number, string> = {};
    for (const [k, v] of Object.entries(urls)) {
      const r = EvidenceUrl.safeParse(v);
      if (!r.success) out[Number(k)] = r.error.issues[0]?.message ?? 'ลิงก์ไม่ถูกต้อง';
    }
    return out;
  }, [urls]);
  const dirtyIds = useMemo(() => Object.keys(urls).map(Number).filter((k) => (urls[k] ?? '').trim() !== (saved[k] ?? '')), [urls, saved]);
  const dirty = dirtyIds.length > 0;

  // warn before leaving with unsaved links
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  if (error) return <Alert tone="error">{error} <Link className="ml-2 underline" to="/school">กลับ</Link></Alert>;
  if (!data) return <Loading />;

  const a = data.assessment;
  const editable = data.editable;
  const linkCount = Object.values(urls).filter((u) => u.trim() !== '').length;
  const total = Object.keys(urls).length;
  const hasErrors = Object.keys(errors).length > 0;
  const showResults = !!data.summary;

  async function save(): Promise<boolean> {
    if (hasErrors) {
      setMsg({ tone: 'error', text: 'มีลิงก์ที่ไม่ถูกต้อง กรุณาแก้ไขก่อนบันทึก (ต้องขึ้นต้นด้วย http:// หรือ https://)' });
      const first = data!.levels.find((l) => l.criteria.some((c) => c.subs.some((s) => errors[s.id])));
      if (first) setTab(first.id);
      return false;
    }
    if (!dirty) return true;
    await api.post(`/api/school/assessments/${a.id}/evidence`, { items: dirtyIds.map((k) => ({ subId: k, url: urls[k].trim() })) });
    const next = { ...saved };
    for (const k of dirtyIds) next[k] = urls[k].trim();
    setSaved(next);
    return true;
  }

  async function run(kind: 'save' | 'submit' | 'delete') {
    setMsg(null);
    setBusy(kind);
    try {
      if (kind === 'delete') {
        if (!(await confirmDialog({ title: 'ลบสาขาวิชานี้?', text: 'ลิงก์ทั้งหมดของสาขานี้จะถูกลบ ย้อนกลับไม่ได้', confirmText: 'ลบ', danger: true }))) return;
        await api.post(`/api/school/assessments/${a.id}/delete`);
        nav('/school', { replace: true });
        return;
      }
      if (!(await save())) return;
      if (kind === 'save') {
        setMsg({ tone: 'success', text: 'บันทึกเรียบร้อยแล้ว' });
        return;
      }
      if (!(await confirmDialog({ title: 'ยืนยันส่งข้อมูล?', text: `แนบลิงก์ ${linkCount} จาก ${total} ข้อ\nระหว่างที่ระบบเปิด ยังแก้ไขและส่งซ้ำได้`, confirmText: 'ส่งข้อมูล' }))) return;
      await api.post(`/api/school/assessments/${a.id}/submit`);
      setMsg({ tone: 'success', text: a.status === 'draft' ? 'ส่งข้อมูลเรียบร้อยแล้ว' : 'ส่งข้อมูลซ้ำเรียบร้อยแล้ว' });
      await load();
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'ดำเนินการไม่สำเร็จ' });
    } finally {
      setBusy(null);
    }
  }

  const level = data.levels.find((l) => l.id === tab) ?? data.levels[0];
  const canSubmit = a.status === 'draft' || a.status === 'submitted';

  return (
    <>
      <div className="mb-3 text-sm"><Link to="/school" className="text-brand-700 hover:underline">← สาขาวิชาทั้งหมด</Link></div>
      <AssessmentHeader a={a} showResult={showResults} />
      {!data.open && <Alert tone="warning" className="mb-4">ระบบสถานศึกษาปิดอยู่ในขณะนี้ ดูข้อมูลได้อย่างเดียว</Alert>}
      {a.status === 'final_approved' && !showResults && (
        <Alert tone="info" className="mb-4">ประเมินเสร็จสิ้นแล้ว ผลการประเมินจะแสดงเมื่อผู้ดูแลระบบเผยแพร่ผล</Alert>
      )}
      {showResults && <LevelSummary summary={data.summary!} title="ผลการประเมิน (กรรมการชุดที่ 2)" />}
      {editable && (
        <p className="mb-3 text-[15px] text-slate-600">
          วางลิงก์หลักฐานข้อละ 1 ลิงก์ (เช่น Google Drive ที่เปิดสิทธิ์ "ทุกคนที่มีลิงก์ดูได้") ข้อที่ไม่มีให้เว้นว่าง
        </p>
      )}
      {msg && <Alert tone={msg.tone} className="mb-4">{msg.text}</Alert>}

      <Card>
        <Tabs
          tabs={data.levels.map((l) => {
            const subs = l.criteria.flatMap((c) => c.subs);
            return { id: l.id, label: levelTabLabel(`${l.no}. ${l.name}`, subs.filter((s) => (urls[s.id] ?? '').trim()).length, subs.length) };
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
                {c.subs.map((s) => (
                  <div key={s.id} className="rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                    <SubLabel sub={s} />
                    {editable ? (
                      <div className="flex flex-col gap-2 md:flex-row md:items-start">
                        <div className="flex-1">
                          <input
                            className={cx(inputCls, errors[s.id] && 'border-red-400 focus:border-red-500 focus:ring-red-200')}
                            type="url"
                            inputMode="url"
                            placeholder="https://drive.google.com/..."
                            value={urls[s.id] ?? ''}
                            aria-label={`ลิงก์หลักฐาน ${s.code || c.no}`}
                            data-sub={s.id}
                            onChange={(e) => setUrls((u) => ({ ...u, [s.id]: e.target.value }))}
                          />
                          {errors[s.id] && <div className="mt-1 text-sm text-red-600">{errors[s.id]}</div>}
                        </div>
                        {urls[s.id] && !errors[s.id] && <OpenLink url={urls[s.id].trim()} />}
                      </div>
                    ) : (
                      <OpenLink url={s.evidenceUrl} />
                    )}
                    {showResults && (
                      <div className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-[15px]">
                        {s.l2 && (
                          <div>
                            <span className="text-slate-600">ผลการประเมิน: </span>
                            <MarkPill mark={s.l2.result} />
                            {s.l2.comment && <span className="ml-2">{s.l2.comment}</span>}
                          </div>
                        )}
                        {s.l1?.comment && <div className="text-sm text-slate-500">ข้อเสนอแนะกรรมการชุดที่ 1: {s.l1.comment}</div>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
            <div className="mr-auto text-sm text-slate-600">
              แนบลิงก์แล้ว <b>{linkCount}</b> / {total} ข้อ
              {dirty && <span className="ml-3 font-medium text-amber-700">● มีการแก้ไขที่ยังไม่บันทึก ({dirtyIds.length})</span>}
            </div>
            <Button variant="danger" size="sm" loading={busy === 'delete'} disabled={!!busy} onClick={() => run('delete')}>ลบสาขานี้</Button>
            <Button variant="secondary" loading={busy === 'save'} disabled={!!busy} onClick={() => run('save')}>บันทึกร่าง</Button>
            {canSubmit && (
              <Button loading={busy === 'submit'} disabled={!!busy || linkCount === 0} onClick={() => run('submit')}>
                {a.status === 'draft' ? 'ส่งข้อมูลให้กรรมการ' : 'บันทึกและส่งซ้ำ'}
              </Button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
