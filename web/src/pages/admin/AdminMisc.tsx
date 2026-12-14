import { useEffect, useState } from 'react';
import { confirmDialog } from '../../components/dialog';
import { Link } from 'react-router';
import { api, fmtDate, type Status } from '../../api';
import { useAuth } from '../../auth';
import { td, th, useAction, useLoad } from '../../components/admin';
import { Alert, Button, Card, Field, inputCls, LevelBadge, Loading, PageHeader, StatusBadge } from '../../components/ui';

// ---------------------------------------------------------------- settings

export function AdminSettings() {
  const { refresh } = useAuth();
  const { data, error, reload } = useLoad<Record<string, string>>('/api/admin/settings');
  const [f, setF] = useState<Record<string, string> | null>(null);
  const { run, busy, view } = useAction();
  useEffect(() => {
    if (data) setF(data);
  }, [data]);
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!f) return <Loading />;
  const roundChanged = data && f.round !== data.round;
  return (
    <div className="max-w-2xl">
      <PageHeader title="ตั้งค่าระบบ" />
      {view}
      <Card className="space-y-4 p-6">
        <Field label="ชื่อระบบ"><input className={inputCls} value={f.site_title} onChange={(e) => setF({ ...f, site_title: e.target.value })} /></Field>
        <Field label="รอบการประเมิน / ปีการศึกษา" hint="เปลี่ยนเมื่อเริ่มรอบใหม่ ข้อมูลรอบเก่ายังอยู่และดู/ส่งออกได้">
          <input className={inputCls} value={f.round} onChange={(e) => setF({ ...f, round: e.target.value })} />
        </Field>
        {roundChanged && <Alert tone="warning">เปลี่ยนรอบแล้ว สถานศึกษาจะเริ่มเพิ่มสาขาใหม่ในรอบ {f.round} (รายการรอบ {data!.round} ยังอยู่)</Alert>}
        <Field label="ประกาศ (แสดงบนทุกหน้าหลัง login เว้นว่างได้)">
          <textarea className={inputCls} rows={3} value={f.announcement} onChange={(e) => setF({ ...f, announcement: e.target.value })} />
        </Field>
        <div className="rounded-xl border border-brand-100 bg-brand-50/40 p-4">
          <div className="mb-3 font-medium text-brand-800">หน้าแรก (สาธารณะ)</div>
          <div className="space-y-3">
            <Field label="หัวข้อใหญ่"><input className={inputCls} value={f.hero_title} onChange={(e) => setF({ ...f, hero_title: e.target.value })} /></Field>
            <Field label="คำอธิบายใต้หัวข้อ"><textarea className={inputCls} rows={2} value={f.hero_subtitle} onChange={(e) => setF({ ...f, hero_subtitle: e.target.value })} /></Field>
            <Field label="ลิงก์รูปโลโก้ซ้าย (https://... ไฟล์ .png/.jpg/.svg)" hint="เว้นว่างได้ · แนะนำพื้นหลังโปร่งใส สูงอย่างน้อย 160px">
              <input className={inputCls} value={f.logo_left_url} onChange={(e) => setF({ ...f, logo_left_url: e.target.value })} placeholder="https://" />
            </Field>
            <Field label="ลิงก์รูปโลโก้ขวา (https://...)">
              <input className={inputCls} value={f.logo_right_url} onChange={(e) => setF({ ...f, logo_right_url: e.target.value })} placeholder="https://" />
            </Field>
            <Field label="ข้อความติดต่อ (แสดงท้ายหน้าแรก)"><textarea className={inputCls} rows={2} value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} placeholder="เช่น ติดต่อสอบถาม 0x-xxx-xxxx" /></Field>
          </div>
        </div>
        <label className="flex items-start gap-2 text-[15px]">
          <input type="checkbox" className="mt-1" checked={f.show_l1_to_school === '1'} onChange={(e) => setF({ ...f, show_l1_to_school: e.target.checked ? '1' : '0' })} />
          <span>ให้สถานศึกษาเห็นข้อเสนอแนะของกรรมการชุดที่ 1 ด้วย (เมื่อเผยแพร่ผลแล้ว ผลของชุดที่ 2 แสดงเสมอ)</span>
        </label>
        <Button
          loading={busy === 'save'}
          onClick={() =>
            run('save', () => api.post('/api/admin/settings', { site_title: f.site_title, round: f.round, announcement: f.announcement, show_l1_to_school: f.show_l1_to_school, hero_title: f.hero_title, hero_subtitle: f.hero_subtitle, logo_left_url: f.logo_left_url, logo_right_url: f.logo_right_url, contact: f.contact }), 'บันทึกแล้ว', async () => {
              await reload();
              await refresh();
            })
          }
        >
          บันทึก
        </Button>
        <p className="text-sm text-slate-500">สวิตช์เปิด/ปิดระบบและการเผยแพร่ผลอยู่ที่หน้า <Link className="text-brand-700 underline" to="/admin">ภาพรวม</Link></p>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- audit log

export function AdminLogs() {
  const { data, error } = useLoad<{ logs: { id: number; actorId: string; action: string; detail: string; createdAt: number }[] }>('/api/admin/audit');
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;
  return (
    <>
      <PageHeader title="บันทึกการใช้งาน" subtitle="500 รายการล่าสุด (การเข้าระบบและการแก้ไขโดยผู้ดูแลระบบ)" />
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50"><tr><th className={th}>เวลา</th><th className={th}>ผู้ใช้</th><th className={th}>การกระทำ</th><th className={th}>รายละเอียด</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.logs.map((l) => (
              <tr key={l.id}><td className={`${td} whitespace-nowrap`}>{fmtDate(l.createdAt)}</td><td className={td}>{l.actorId}</td><td className={td}>{l.action}</td><td className={`${td} break-all text-slate-600`}>{l.detail}</td></tr>
            ))}
          </tbody>
        </table>
      </Card>
    </>
  );
}

// ---------------------------------------------------------------- printable report

interface ReportRow {
  id: number; schoolId: string; schoolName: string; province: string | null; region: string | null;
  eduLevelName: string; categoryName: string; majorName: string; status: Status; statusLabel: string;
  resultLevelName: string | null; levelSummary: { name: string; passed: number; total: number }[] | null;
}

export function AdminReport() {
  const { data, error } = useLoad<{ round: string; generatedAt: number; levels: { id: number; name: string }[]; rows: ReportRow[] }>('/api/admin/report');
  const [onlyDone, setOnlyDone] = useState(true);
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;
  const rows = onlyDone ? data.rows.filter((r) => r.status === 'final_approved') : data.rows;
  const done = data.rows.filter((r) => r.status === 'final_approved');
  const countBy = (name: string | null) => done.filter((r) => r.resultLevelName === name).length;
  const none = done.filter((r) => !data.levels.some((l) => l.name === r.resultLevelName)).length;

  return (
    <div className="report">
      <style>{`@media print { header, .no-print { display: none !important } main { padding: 0 !important; max-width: none !important } body { background: #fff } table { font-size: 12px } tr { break-inside: avoid } @page { size: A4 landscape; margin: 12mm } }`}</style>
      <div className="no-print mb-4 flex flex-wrap items-center gap-3">
        <Button onClick={() => window.print()}>พิมพ์ / บันทึกเป็น PDF</Button>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyDone} onChange={(e) => setOnlyDone(e.target.checked)} /> เฉพาะรายการที่ประเมินเสร็จ</label>
        <Link to="/admin" className="text-sm text-brand-700 underline">กลับภาพรวม</Link>
      </div>
      <h1 className="text-2xl font-bold">รายงานผลการประเมิน Smart Pvet รอบ {data.round}</h1>
      <p className="mb-4 text-slate-500">ข้อมูล ณ {fmtDate(data.generatedAt)} · ประเมินเสร็จสิ้น {done.length} จาก {data.rows.length} สาขาวิชา</p>
      <h2 className="mb-2 font-semibold">จำนวนสาขาวิชาตามระดับคุณภาพ</h2>
      <table className="mb-6 w-full max-w-md border border-slate-300 text-[15px]">
        <tbody>
          {data.levels.map((l) => <tr key={l.id} className="border-b border-slate-200"><td className="px-3 py-1.5">{l.name}</td><td className="px-3 py-1.5 text-right">{countBy(l.name)}</td></tr>)}
          <tr><td className="px-3 py-1.5">ไม่ผ่านเกณฑ์ระดับใด</td><td className="px-3 py-1.5 text-right">{none}</td></tr>
        </tbody>
      </table>
      <h2 className="mb-2 font-semibold">รายชื่อ ({rows.length})</h2>
      <table className="w-full border border-slate-300 text-[14px]">
        <thead className="bg-slate-100">
          <tr>
            <th className="border-b border-slate-300 px-2 py-1.5 text-left">#</th>
            <th className="border-b border-slate-300 px-2 py-1.5 text-left">สถานศึกษา</th>
            <th className="border-b border-slate-300 px-2 py-1.5 text-left">จังหวัด</th>
            <th className="border-b border-slate-300 px-2 py-1.5 text-left">สาขาวิชา</th>
            {data.levels.map((l) => <th key={l.id} className="border-b border-slate-300 px-2 py-1.5 text-center">{l.name.replace('ระดับ', '')}</th>)}
            <th className="border-b border-slate-300 px-2 py-1.5 text-left">ผล / สถานะ</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.id} className="border-b border-slate-200">
              <td className="px-2 py-1.5">{i + 1}</td>
              <td className="px-2 py-1.5">{r.schoolName}</td>
              <td className="px-2 py-1.5">{r.province}</td>
              <td className="px-2 py-1.5">{r.majorName}<div className="text-xs text-slate-500">{r.eduLevelName}</div></td>
              {data.levels.map((l) => { const x = r.levelSummary?.find((y) => y.name === l.name); return <td key={l.id} className="px-2 py-1.5 text-center">{x ? `${x.passed}/${x.total}` : '-'}</td>; })}
              <td className="px-2 py-1.5">{r.status === 'final_approved' ? <LevelBadge name={r.resultLevelName} /> : <StatusBadge status={r.status} label={r.statusLabel} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------- admin tools on the review page

const STATUS_OPTIONS: { v: Status; label: string }[] = [
  { v: 'draft', label: 'ร่าง (ให้สถานศึกษาส่งใหม่)' },
  { v: 'submitted', label: 'ส่งแล้ว (ให้กรรมการชุดที่ 1 ตรวจใหม่)' },
  { v: 'approved_l1', label: 'ชุดที่ 1 ยืนยันแล้ว (ให้กรรมการชุดที่ 2 ตรวจใหม่)' },
  { v: 'final_approved', label: 'ประเมินเสร็จสิ้น' },
];

export function AdminAssessmentTools({ id, status, onChanged, onDeleted }: { id: number; status: Status; onChanged: () => void; onDeleted: () => void }) {
  const [st, setSt] = useState<Status>(status);
  const [clear, setClear] = useState<'none' | 'l2' | 'all'>('none');
  useEffect(() => {
    setSt(status);
    setClear('none');
  }, [status]);
  const [remark, setRemark] = useState('');
  const { run, busy, view } = useAction();
  const logs = useLoad<{ logs: { id: number; actorId: string; action: string; fromStatus: string; toStatus: string; remark: string; createdAt: number }[] }>(`/api/admin/assessments/${id}/logs`);
  return (
    <Card className="mb-5 border-amber-200 p-5">
      <h3 className="mb-3 font-semibold">เครื่องมือผู้ดูแลระบบ</h3>
      {view}
      <div className="grid gap-3 md:grid-cols-[1.2fr_1fr_1fr_auto] md:items-end">
        <Field label="เปลี่ยนสถานะเป็น">
          <select className={inputCls} value={st} onChange={(e) => setSt(e.target.value as Status)}>
            {STATUS_OPTIONS.map((o) => <option key={o.v} value={o.v}>{o.label}</option>)}
          </select>
        </Field>
        <Field label="ผลการตรวจเดิม">
          <select className={inputCls} value={clear} onChange={(e) => setClear(e.target.value as 'none' | 'l2' | 'all')}>
            <option value="none">เก็บไว้ทั้งหมด</option>
            <option value="l2">ล้างผลชุดที่ 2</option>
            <option value="all">ล้างผลทั้งชุดที่ 1 และ 2</option>
          </select>
        </Field>
        <Field label="เหตุผล (บันทึกในประวัติ)"><input className={inputCls} value={remark} onChange={(e) => setRemark(e.target.value)} /></Field>
        <Button loading={busy === 'st'} disabled={st === status && clear === 'none'} onClick={async () => (await confirmDialog({ title: 'ยืนยันเปลี่ยนสถานะ?', text: 'การเปลี่ยนสถานะจะถูกบันทึกในประวัติ' })) && run('st', () => api.post(`/api/admin/assessments/${id}/status`, { status: st, clear, remark }), 'เปลี่ยนสถานะแล้ว', async () => { await logs.reload(); onChanged(); })}>บันทึก</Button>
      </div>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div className="text-sm text-slate-600">
          <div className="mb-1 font-medium">ประวัติสถานะ</div>
          {(logs.data?.logs ?? []).map((l) => (
            <div key={l.id}>{fmtDate(l.createdAt)} · {l.actorId} · {l.action} ({l.fromStatus} → {l.toStatus}){l.remark && ` · ${l.remark}`}</div>
          ))}
          {logs.data?.logs.length === 0 && <div>-</div>}
        </div>
        <Button variant="danger" size="sm" loading={busy === 'del'} onClick={async () => (await confirmDialog({ title: 'ลบรายการนี้?', text: 'ลิงก์และผลการตรวจทั้งหมดจะถูกลบ ย้อนกลับไม่ได้', confirmText: 'ลบ', danger: true })) && run('del', () => api.post(`/api/admin/assessments/${id}/delete`), undefined, onDeleted)}>ลบรายการนี้</Button>
      </div>
    </Card>
  );
}
