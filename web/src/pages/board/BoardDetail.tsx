import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, ApiError, type BoardDetail as Data, fmtDate } from '../../api';
import { AssessmentHeader, LevelSummary, levelTabLabel, MarkPill, OpenLink, SubLabel } from '../../components/assessment';
import { confirmDialog } from '../../components/dialog';
import { Alert, Button, Card, cx, Field, inputCls, LevelBadge, Loading, Tabs } from '../../components/ui';

const ACTION_LABEL: Record<string, string> = {
  submit: 'สถานศึกษาส่งข้อมูล',
  approve_l1: 'กรรมการชุดที่ 1 อนุมัติ',
  approve_l2: 'กรรมการชุดที่ 2 อนุมัติผลขั้นสุดท้าย',
  admin_set_status: 'ผู้ดูแลระบบเปลี่ยนสถานะ',
  board_decision: 'บันทึกมติ Board',
};

/** Read-only view of both committee sets + the Board decision form (committee set 3 / admin). */
export default function BoardDetail() {
  const id = Number(useParams().id);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<number | null>(null);
  const [level, setLevel] = useState<string>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api.get<Data>(`/api/board/assessments/${id}`);
      setData(d);
      setLevel(d.board.boardLevelId === null ? '' : String(d.board.boardLevelId));
      setNote(d.board.boardNote);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;
  const a = data.assessment;
  const cur = data.levels.find((l) => l.id === tab) ?? data.levels[0];
  const decided = data.board.boardLevelId !== null;

  async function save(withdraw = false) {
    const opt = data!.levelOptions.find((o) => String(o.id) === level);
    if (!withdraw && !opt) return;
    const ok = await confirmDialog(
      withdraw
        ? { title: 'ยกเลิกมติ Board?', text: 'ระดับที่บันทึกไว้จะถูกลบ (ยังมีประวัติในบันทึก)', confirmText: 'ยกเลิกมติ', danger: true }
        : { title: 'บันทึกมติ Board?', text: `${a.schoolName}\nสาขาวิชา${a.majorName}\nระดับตามมติ: ${opt!.name}`, confirmText: 'บันทึกมติ' },
    );
    if (!ok) return;
    setBusy(true);
    setMsg(null);
    try {
      await api.post(`/api/board/assessments/${id}/decision`, withdraw ? { levelId: null } : { levelId: opt!.id, note });
      await load();
      setMsg({ tone: 'success', text: withdraw ? 'ยกเลิกมติแล้ว' : 'บันทึกมติ Board แล้ว' });
    } catch (e) {
      setMsg({ tone: 'error', text: e instanceof ApiError ? e.message : 'บันทึกไม่สำเร็จ' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="mb-3 text-sm"><Link to="/board/list" className="text-brand-700 hover:underline">← ผลการประเมินรายสาขา</Link></div>
      <AssessmentHeader a={a} showResult={a.status === 'final_approved'} />

      <Card className="mb-5 border-brand-200 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">มติคณะกรรมการ (Board)</h2>
          {decided && (
            <div className="flex items-center gap-2 text-sm text-slate-600">
              บันทึกแล้ว <LevelBadge name={data.board.boardLevelName} size="lg" />
              <span>โดย {data.board.boardBy} · {fmtDate(data.board.boardAt)}</span>
            </div>
          )}
        </div>
        {msg && <Alert tone={msg.tone} className="mb-3">{msg.text}</Alert>}
        {!data.canDecide ? (
          <Alert tone="warning">{data.lockedReason}</Alert>
        ) : (
          <div className="grid gap-3 md:grid-cols-[18rem_1fr_auto] md:items-end">
            <Field label="ระดับตามมติ Board">
              <select className={inputCls} value={level} onChange={(e) => setLevel(e.target.value)}>
                <option value="">— เลือกระดับ —</option>
                {data.levelOptions.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </Field>
            <Field label="หมายเหตุ / เหตุผล (ถ้ามี)">
              <input className={inputCls} value={note} maxLength={3000} onChange={(e) => setNote(e.target.value)} placeholder="เช่น ตามมติที่ประชุมครั้งที่ ..." />
            </Field>
            <div className="flex gap-2">
              <Button loading={busy} disabled={!level} onClick={() => save()}>บันทึกมติ</Button>
              {decided && <Button variant="danger" disabled={busy} onClick={() => save(true)}>ยกเลิกมติ</Button>}
            </div>
          </div>
        )}
        <p className="mt-3 text-sm text-slate-500">
          ผลคำนวณจากกรรมการชุดที่ 2: <b>{data.summaryL2.achievedLevelName}</b> · กรรมการชุดที่ 1: <b>{data.summaryL1.achievedLevelName}</b>
        </p>
      </Card>

      <div className="grid gap-0 lg:grid-cols-2 lg:gap-4">
        <LevelSummary summary={data.summaryL1} title="ผลการตรวจของกรรมการชุดที่ 1" />
        <LevelSummary summary={data.summaryL2} title="ผลการตรวจของกรรมการชุดที่ 2" />
      </div>

      <Card className="mb-5">
        <Tabs
          tabs={data.levels.map((l) => {
            const subs = l.criteria.flatMap((c) => c.subs);
            return { id: l.id, label: levelTabLabel(`${l.no}. ${l.name}`, subs.filter((s) => s.l2?.comment).length, subs.length) };
          })}
          value={cur.id}
          onChange={setTab}
        />
        <div className="px-5 pt-3 text-sm text-slate-500">ตัวเลขบนแท็บ = จำนวนข้อที่กรรมการชุดที่ 2 มีข้อเสนอแนะ / ข้อทั้งหมด</div>
        <div className="divide-y divide-slate-100">
          {cur.criteria.map((c) => (
            <div key={c.id} className="p-5">
              <div className="mb-3 font-semibold text-slate-900">
                {c.no} {c.title}
                {c.logic === 'any' && c.subs.length > 1 && <span className="ml-2 text-sm font-normal text-slate-500">(ผ่านเมื่อมีข้อย่อยใดข้อหนึ่ง)</span>}
              </div>
              <div className="space-y-3">
                {c.subs.map((s) => (
                  <div key={s.id} className={cx('rounded-lg border p-4', s.l2?.comment ? 'border-brand-200 bg-brand-50/40' : 'border-slate-200 bg-slate-50/60')}>
                    <SubLabel sub={s} />
                    <OpenLink url={s.evidenceUrl} />
                    <div className="mt-3 grid gap-2 md:grid-cols-2">
                      {(['l1', 'l2'] as const).map((k) => (
                        <div key={k} className={cx('rounded-md border-l-4 bg-white px-3 py-2 text-sm', k === 'l1' ? 'border-sky-300' : 'border-brand-400')}>
                          <span className="text-slate-500">กรรมการชุดที่ {k === 'l1' ? 1 : 2}: </span>
                          <MarkPill mark={s[k]?.result} />
                          {s[k]?.comment && <div className="mt-1 whitespace-pre-line text-[15px] text-slate-800">{s[k]!.comment}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card className="p-5">
        <h3 className="mb-3 font-semibold">ประวัติ</h3>
        <ol className="space-y-1.5 text-[15px]">
          {data.logs.map((l) => (
            <li key={l.id} className="flex flex-wrap gap-x-3">
              <span className="text-slate-500">{fmtDate(l.createdAt)}</span>
              <span className="font-medium">{ACTION_LABEL[l.action] ?? l.action}</span>
              <span className="text-slate-500">โดย {l.actorId}</span>
              {l.remark && <span className="text-slate-700">— {l.remark}</span>}
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}
