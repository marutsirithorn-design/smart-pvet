import { useState } from 'react';
import { confirmDialog } from '../../components/dialog';
import { api } from '../../api';
import { useAction, useLoad } from '../../components/admin';
import { Alert, Button, Card, cx, inputCls, Loading, PageHeader } from '../../components/ui';

interface Sub { id: number; criterionId: number; code: string; text: string; sortOrder: number }
interface Crit { id: number; levelId: number; no: string; title: string; logic: 'all' | 'any'; sortOrder: number; subs: Sub[] }
interface Level { id: number; no: number; name: string; nameEn: string; sortOrder: number; criteria: Crit[] }

export default function AdminCriteria() {
  const { data, error, reload } = useLoad<{ levels: Level[] }>('/api/admin/criteria');
  const { run, busy, view } = useAction();
  const [newLevel, setNewLevel] = useState({ name: '', nameEn: '' });
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="เกณฑ์การประเมิน" subtitle="แก้ไข เพิ่ม ลบ ระดับ ข้อ และข้อย่อยได้ · ข้อที่ไม่มีข้อย่อยจะมีข้อย่อยว่าง 1 รายการไว้รับลิงก์" />
      <Alert tone="warning" className="mb-4">
        การลบข้อหรือข้อย่อยจะลบลิงก์และผลการตรวจของข้อนั้นทั้งหมด หลังแก้ไขเกณฑ์ ให้กด "คำนวณผลระดับใหม่ทั้งหมด" ที่หน้าภาพรวม
      </Alert>
      {view}
      {data.levels.map((l) => (
        <LevelBlock key={l.id} level={l} reload={reload} run={run} busy={busy} />
      ))}
      <Card className="p-5">
        <h3 className="mb-3 font-semibold">เพิ่มระดับใหม่</h3>
        <div className="flex flex-wrap gap-2">
          <input className={cx(inputCls, 'max-w-xs')} placeholder="ชื่อระดับ" value={newLevel.name} onChange={(e) => setNewLevel({ ...newLevel, name: e.target.value })} />
          <input className={cx(inputCls, 'max-w-xs')} placeholder="ชื่ออังกฤษ" value={newLevel.nameEn} onChange={(e) => setNewLevel({ ...newLevel, nameEn: e.target.value })} />
          <Button disabled={!newLevel.name.trim()} loading={busy === 'addl'} onClick={() => run('addl', () => api.post('/api/admin/levels', newLevel), 'เพิ่มระดับแล้ว', async () => { setNewLevel({ name: '', nameEn: '' }); await reload(); })}>+ เพิ่มระดับ</Button>
        </div>
      </Card>
    </>
  );
}

type Run = ReturnType<typeof useAction>['run'];

function LevelBlock({ level: l, reload, run, busy }: { level: Level; reload: () => Promise<void>; run: Run; busy: string | null }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: l.name, nameEn: l.nameEn, sortOrder: l.sortOrder });
  const [newTitle, setNewTitle] = useState('');
  return (
    <Card className="mb-5 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-brand-50 px-5 py-3">
        {edit ? (
          <div className="flex flex-wrap items-center gap-2">
            <input className={cx(inputCls, 'w-56')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} aria-label="ชื่อระดับ" />
            <input className={cx(inputCls, 'w-56')} value={f.nameEn} onChange={(e) => setF({ ...f, nameEn: e.target.value })} aria-label="ชื่ออังกฤษ" />
            <input type="number" className={cx(inputCls, 'w-24')} value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) })} aria-label="ลำดับ" title="ลำดับ (น้อย = ระดับต่ำ)" />
            <Button size="sm" loading={busy === `l${l.id}`} onClick={() => run(`l${l.id}`, () => api.post(`/api/admin/levels/${l.id}`, f), 'บันทึกแล้ว', async () => { setEdit(false); await reload(); })}>บันทึก</Button>
            <Button size="sm" variant="ghost" onClick={() => setEdit(false)}>ยกเลิก</Button>
          </div>
        ) : (
          <div className="font-semibold text-brand-800">{l.no}. {l.name} <span className="font-normal text-slate-500">({l.nameEn})</span></div>
        )}
        {!edit && (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" onClick={() => setEdit(true)}>แก้ไขระดับ</Button>
            <Button size="sm" variant="ghost" className="text-red-700" onClick={async () => (await confirmDialog({ title: `ลบ ${l.name}?`, text: 'ทุกข้อ ลิงก์ และผลการตรวจในระดับนี้จะถูกลบ ย้อนกลับไม่ได้', confirmText: 'ลบ', danger: true })) && run(`dl${l.id}`, () => api.post(`/api/admin/levels/${l.id}/delete`), 'ลบระดับแล้ว', reload)}>ลบระดับ</Button>
          </div>
        )}
      </div>
      <div className="divide-y divide-slate-100">
        {l.criteria.map((c) => <CritBlock key={c.id} c={c} reload={reload} run={run} busy={busy} />)}
      </div>
      <div className="flex gap-2 border-t border-slate-100 p-4">
        <input className={inputCls} placeholder={`เพิ่มข้อใหม่ใน${l.name}`} value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
        <Button variant="secondary" disabled={!newTitle.trim()} loading={busy === `ac${l.id}`} onClick={() => run(`ac${l.id}`, () => api.post('/api/admin/criteria', { levelId: l.id, title: newTitle, logic: 'all' }), 'เพิ่มข้อแล้ว', async () => { setNewTitle(''); await reload(); })}>+ เพิ่มข้อ</Button>
      </div>
    </Card>
  );
}

function CritBlock({ c, reload, run, busy }: { c: Crit; reload: () => Promise<void>; run: Run; busy: string | null }) {
  const [f, setF] = useState({ title: c.title, logic: c.logic, sortOrder: c.sortOrder });
  const [subs, setSubs] = useState<Record<number, { code: string; text: string }>>({});
  const [ns, setNs] = useState({ code: '', text: '' });
  const changed = f.title !== c.title || f.logic !== c.logic || f.sortOrder !== c.sortOrder;
  return (
    <details className="group px-5 py-3">
      <summary className="cursor-pointer list-none">
        <span className="font-medium">{c.no} {c.title}</span>
        <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{c.subs.length > 1 ? (c.logic === 'any' ? 'ข้อย่อยใดข้อหนึ่งก็ผ่าน' : 'ต้องผ่านทุกข้อย่อย') : 'ไม่มีข้อย่อย'}</span>
        <span className="ml-2 text-sm text-brand-700 group-open:hidden">แก้ไข ▸</span>
      </summary>
      <div className="mt-3 space-y-3 rounded-lg bg-slate-50 p-4">
        <div className="grid gap-2 md:grid-cols-[1fr_220px_90px_auto] md:items-start">
          <textarea className={cx(inputCls, 'min-h-[60px]')} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} aria-label="หัวข้อ" />
          <select className={inputCls} value={f.logic} onChange={(e) => setF({ ...f, logic: e.target.value as 'all' | 'any' })} aria-label="เงื่อนไขผ่าน">
            <option value="all">ต้องผ่านทุกข้อย่อย</option>
            <option value="any">ข้อย่อยใดข้อหนึ่งก็ผ่าน</option>
          </select>
          <input type="number" className={inputCls} value={f.sortOrder} onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) })} aria-label="ลำดับ" title="ลำดับ" />
          <Button size="sm" disabled={!changed} loading={busy === `c${c.id}`} onClick={() => run(`c${c.id}`, () => api.post(`/api/admin/criteria/${c.id}`, f), 'บันทึกแล้ว', reload)}>บันทึกข้อ</Button>
        </div>
        <div className="text-sm font-medium text-slate-600">ข้อย่อย (แต่ละข้อย่อยรับลิงก์ 1 ลิงก์)</div>
        {c.subs.map((s) => {
          const v = subs[s.id] ?? { code: s.code, text: s.text };
          const dirty = v.code !== s.code || v.text !== s.text;
          return (
            <div key={s.id} className="grid gap-2 md:grid-cols-[110px_1fr_auto_auto] md:items-start">
              <input className={inputCls} placeholder="(ว่าง)" value={v.code} onChange={(e) => setSubs({ ...subs, [s.id]: { ...v, code: e.target.value } })} aria-label="รหัสข้อย่อย" />
              <input className={inputCls} placeholder="ข้อความ (เว้นว่างถ้าข้อนี้ไม่มีข้อย่อย)" value={v.text} onChange={(e) => setSubs({ ...subs, [s.id]: { ...v, text: e.target.value } })} aria-label="ข้อความข้อย่อย" />
              <Button size="sm" variant="secondary" disabled={!dirty} loading={busy === `s${s.id}`} onClick={() => run(`s${s.id}`, () => api.post(`/api/admin/subs/${s.id}`, v), 'บันทึกแล้ว', reload)}>บันทึก</Button>
              <Button size="sm" variant="ghost" className="text-red-700" disabled={c.subs.length <= 1} title={c.subs.length <= 1 ? 'ทุกข้อต้องมีข้อย่อยอย่างน้อย 1 รายการ' : ''} onClick={async () => (await confirmDialog({ title: 'ลบข้อย่อยนี้?', text: 'ลิงก์และผลการตรวจของข้อย่อยนี้จะถูกลบ ย้อนกลับไม่ได้', confirmText: 'ลบ', danger: true })) && run(`ds${s.id}`, () => api.post(`/api/admin/subs/${s.id}/delete`), 'ลบแล้ว', reload)}>ลบ</Button>
            </div>
          );
        })}
        <div className="grid gap-2 md:grid-cols-[110px_1fr_auto]">
          <input className={inputCls} placeholder="รหัสใหม่" value={ns.code} onChange={(e) => setNs({ ...ns, code: e.target.value })} aria-label="รหัสข้อย่อยใหม่" />
          <input className={inputCls} placeholder="ข้อความข้อย่อยใหม่" value={ns.text} onChange={(e) => setNs({ ...ns, text: e.target.value })} aria-label="ข้อความข้อย่อยใหม่" />
          <Button size="sm" variant="secondary" disabled={!ns.text.trim() && !ns.code.trim()} loading={busy === `as${c.id}`} onClick={() => run(`as${c.id}`, () => api.post('/api/admin/subs', { criterionId: c.id, ...ns }), 'เพิ่มข้อย่อยแล้ว', async () => { setNs({ code: '', text: '' }); await reload(); })}>+ เพิ่มข้อย่อย</Button>
        </div>
        <Button size="sm" variant="danger" onClick={async () => (await confirmDialog({ title: `ลบข้อ ${c.no} ทั้งข้อ?`, text: 'ข้อย่อย ลิงก์ และผลการตรวจของข้อนี้จะถูกลบ ย้อนกลับไม่ได้', confirmText: 'ลบ', danger: true })) && run(`dc${c.id}`, () => api.post(`/api/admin/criteria/${c.id}/delete`), 'ลบข้อแล้ว', reload)}>ลบข้อนี้</Button>
      </div>
    </details>
  );
}
