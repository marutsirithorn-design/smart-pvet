import { type FormEvent, useMemo, useState } from 'react';
import { confirmDialog } from '../../components/dialog';
import { api } from '../../api';
import { CsvImport, td, th, useAction, useLoad } from '../../components/admin';
import { Alert, Button, Card, cx, Field, inputCls, Loading, PageHeader } from '../../components/ui';

interface School {
  id: string;
  name: string;
  province: string | null;
  region: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  initialPassword: boolean;
  programs: number;
  reviewers: number;
}

export default function AdminSchools() {
  const { data, error, reload } = useLoad<{ schools: School[]; regions: string[] }>('/api/admin/schools');
  const { run, busy, view } = useAction();
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [editing, setEditing] = useState<School | null>(null);
  const [form, setForm] = useState({ id: '', name: '', province: '', region: '' });

  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (data?.schools ?? []).filter(
      (s) => (!region || s.region === region) && (!n || [s.id, s.name, s.province].some((x) => (x ?? '').toLowerCase().includes(n))),
    );
  }, [data, q, region]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;

  const add = (e: FormEvent) => {
    e.preventDefault();
    run('add', () => api.post('/api/admin/schools', form), `เพิ่ม ${form.name} แล้ว (รหัสผ่านเริ่มต้น = รหัสสถานศึกษา)`, async () => {
      setForm({ id: '', name: '', province: '', region: '' });
      await reload();
    });
  };

  return (
    <>
      <PageHeader title="สถานศึกษา" subtitle={`ทั้งหมด ${data.schools.length} แห่ง`} />
      {view}
      <div className="mb-4 flex flex-wrap gap-3">
        <input type="search" className={cx(inputCls, 'max-w-sm')} placeholder="ค้นหา รหัส / ชื่อ / จังหวัด" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={cx(inputCls, 'max-w-[220px]')} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="ภาค">
          <option value="">ทุกภาค</option>
          {data.regions.map((r) => <option key={r}>{r}</option>)}
        </select>
        <span className="self-center text-sm text-slate-500">แสดง {rows.length} แห่ง</span>
      </div>

      <Card className="mb-6 max-h-[60vh] overflow-auto">
        <table className="w-full text-[15px]">
          <thead className="sticky top-0 bg-slate-50">
            <tr><th className={th}>รหัส / ชื่อ</th><th className={th}>จังหวัด / ภาค</th><th className={th}>สาขาที่ยื่น</th><th className={th}>กรรมการ</th><th className={th}>รหัสผ่าน</th><th className={th} /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((s) =>
              editing?.id === s.id ? (
                <tr key={s.id} className="bg-brand-50/50">
                  <td className={td} colSpan={6}>
                    <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_auto_auto] md:items-end">
                      <Field label={`ชื่อ (${s.id})`}><input className={inputCls} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} /></Field>
                      <Field label="จังหวัด"><input className={inputCls} value={editing.province ?? ''} onChange={(e) => setEditing({ ...editing, province: e.target.value })} /></Field>
                      <Field label="ภาค"><input className={inputCls} value={editing.region ?? ''} onChange={(e) => setEditing({ ...editing, region: e.target.value })} /></Field>
                      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={editing.isActive} onChange={(e) => setEditing({ ...editing, isActive: e.target.checked })} /> เปิดใช้งาน</label>
                      <div className="flex gap-2">
                        <Button size="sm" loading={busy === 'save'} onClick={() => run('save', () => api.post(`/api/admin/schools/${s.id}`, { name: editing.name, province: editing.province ?? '', region: editing.region ?? '', isActive: editing.isActive }), 'บันทึกแล้ว', async () => { setEditing(null); await reload(); })}>บันทึก</Button>
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>ยกเลิก</Button>
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={s.id} className={cx('hover:bg-slate-50', !s.isActive && 'opacity-60')}>
                  <td className={td}><div className="font-medium">{s.name}</div><div className="text-sm text-slate-500">{s.id}{!s.isActive && ' · ปิดใช้งาน'}</div></td>
                  <td className={td}>{s.province}<div className="text-sm text-slate-500">{s.region}</div></td>
                  <td className={td}>{s.programs}</td>
                  <td className={td}>{s.reviewers}</td>
                  <td className={td}><span className="text-sm">{s.initialPassword ? 'ค่าเริ่มต้น (= รหัส)' : 'ตั้งเองแล้ว'}</span></td>
                  <td className={cx(td, 'whitespace-nowrap text-right')}>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(s)}>แก้ไข</Button>
                    <Button size="sm" variant="ghost" loading={busy === `reset-${s.id}`} onClick={async () => (await confirmDialog({ title: 'รีเซ็ตรหัสผ่าน?', text: `รหัสผ่านของ ${s.name} จะกลับเป็นรหัสสถานศึกษา ${s.id}`, confirmText: 'รีเซ็ต' })) && run(`reset-${s.id}`, () => api.post(`/api/admin/schools/${s.id}/reset-password`), `รีเซ็ตรหัสผ่าน ${s.name} แล้ว (รหัสผ่าน = ${s.id})`, reload)}>รีเซ็ตรหัสผ่าน</Button>
                    <Button size="sm" variant="ghost" className="text-red-700" loading={busy === `del-${s.id}`} onClick={async () => (await confirmDialog({ title: `ลบ ${s.name}?`, text: 'สาขา ลิงก์ และผลการตรวจทั้งหมดของสถานศึกษานี้จะถูกลบ ย้อนกลับไม่ได้', confirmText: 'ลบ', danger: true })) && run(`del-${s.id}`, () => api.post(`/api/admin/schools/${s.id}/delete`), `ลบ ${s.name} แล้ว`, reload)}>ลบ</Button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">เพิ่มสถานศึกษา</h3>
          <form onSubmit={add} className="grid gap-3 md:grid-cols-2">
            <Field label="รหัส 10 หลัก"><input className={inputCls} required pattern="\d{10}" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} /></Field>
            <Field label="ชื่อสถานศึกษา"><input className={inputCls} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="จังหวัด"><input className={inputCls} value={form.province} onChange={(e) => setForm({ ...form, province: e.target.value })} /></Field>
            <Field label="ภาค"><input className={inputCls} value={form.region} onChange={(e) => setForm({ ...form, region: e.target.value })} /></Field>
            <div><Button type="submit" loading={busy === 'add'}>เพิ่ม</Button></div>
          </form>
        </Card>
        <CsvImport
          title="นำเข้าสถานศึกษาจาก CSV"
          endpoint="/api/admin/schools/import"
          onDone={reload}
          help={<>คอลัมน์ <code>schoolId,school,province,region</code> (แถวแรกเป็นหัวตาราง) · รหัสใหม่ได้รหัสผ่านเริ่มต้น = รหัส · รหัสเดิมอัปเดตชื่อ/จังหวัด/ภาค โดยไม่เปลี่ยนรหัสผ่าน</>}
        />
      </div>
    </>
  );
}
