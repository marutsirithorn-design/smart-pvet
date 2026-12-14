import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { confirmDialog } from '../../components/dialog';
import { Link, useNavigate, useParams } from 'react-router';
import { api, ROLE_LABEL, type Role } from '../../api';
import { useAuth } from '../../auth';
import { td, th, useAction, useLoad } from '../../components/admin';
import { Alert, Button, Card, cx, Field, inputCls, Loading, PageHeader } from '../../components/ui';

interface StaffUser {
  id: string;
  name: string;
  role: Exclude<Role, 'school'>;
  isActive: boolean;
  mustChangePassword: boolean;
  schools: number;
}
const ROLES: StaffUser['role'][] = ['reviewer_1', 'approver_2', 'committee_3', 'admin'];

export function AdminUsers() {
  const { data, error, reload } = useLoad<{ users: StaffUser[] }>('/api/admin/users');
  const { run, busy, view } = useAction();
  const nav = useNavigate();
  const [form, setForm] = useState({ id: '', name: '', role: 'reviewer_1' as StaffUser['role'], password: '' });
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;

  const add = (e: FormEvent) => {
    e.preventDefault();
    run('add', () => api.post('/api/admin/users', form), undefined, () => nav(`/admin/users/${encodeURIComponent(form.id)}`));
  };

  return (
    <>
      <PageHeader title="กรรมการและผู้ใช้" subtitle="กรรมการเห็นเฉพาะสถานศึกษาที่ได้รับมอบหมาย · คลิกชื่อเพื่อแก้ไขและมอบหมายสถานศึกษา" />
      {view}
      <Card className="mb-6 overflow-x-auto">
        <table className="w-full text-[15px]">
          <thead className="bg-slate-50"><tr><th className={th}>ชื่อผู้ใช้</th><th className={th}>ชื่อ-สกุล</th><th className={th}>บทบาท</th><th className={th}>สถานศึกษาที่รับผิดชอบ</th><th className={th}>สถานะ</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.users.map((u) => (
              <tr key={u.id} className="hover:bg-slate-50">
                <td className={td}><Link className="font-medium text-brand-700 hover:underline" to={`/admin/users/${encodeURIComponent(u.id)}`}>{u.id}</Link></td>
                <td className={td}>{u.name}</td>
                <td className={td}>{ROLE_LABEL[u.role]}</td>
                <td className={td}>{u.role === 'admin' ? '-' : u.role === 'committee_3' ? 'ทุกแห่ง (ดูอย่างเดียว)' : `${u.schools} แห่ง`}</td>
                <td className={td}>{u.isActive ? (u.mustChangePassword ? 'ยังไม่เปลี่ยนรหัสผ่านแรก' : 'ใช้งาน') : <span className="text-red-700">ปิดใช้งาน</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card className="max-w-3xl p-5">
        <h3 className="mb-3 font-semibold">เพิ่มผู้ใช้</h3>
        <form onSubmit={add} className="grid gap-3 md:grid-cols-2">
          <Field label="ชื่อผู้ใช้ (a-z 0-9 . _ - ใช้ login)"><input className={inputCls} required pattern="[A-Za-z0-9._\-]{3,40}" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} /></Field>
          <Field label="ชื่อ-สกุล"><input className={inputCls} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="บทบาท">
            <select className={inputCls} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffUser['role'] })}>
              {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </select>
          </Field>
          <Field label="รหัสผ่านเริ่มต้น (อย่างน้อย 8 ตัว)" hint="ผู้ใช้ต้องเปลี่ยนเมื่อ login ครั้งแรก">
            <input className={inputCls} required minLength={8} autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <div><Button type="submit" loading={busy === 'add'}>เพิ่มผู้ใช้</Button></div>
        </form>
      </Card>
    </>
  );
}

interface SchoolLite { id: string; name: string; province: string | null; region: string | null }

export function AdminUserDetail() {
  const { id = '' } = useParams();
  const { me } = useAuth();
  const nav = useNavigate();
  const users = useLoad<{ users: StaffUser[] }>('/api/admin/users');
  const schools = useLoad<{ schools: SchoolLite[]; regions: string[] }>('/api/admin/schools');
  const [selected, setSelected] = useState<Set<string> | null>(null);
  const [edit, setEdit] = useState<StaffUser | null>(null);
  const [pw, setPw] = useState('');
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [onlySelected, setOnlySelected] = useState(false);
  const { run, busy, view } = useAction();
  const u = users.data?.users.find((x) => x.id === id) ?? null;

  useEffect(() => {
    if (u) setEdit(u);
  }, [u?.id, u?.name, u?.role, u?.isActive]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    api.get<{ schoolIds: string[] }>(`/api/admin/users/${encodeURIComponent(id)}/assignments`).then((r) => setSelected(new Set(r.schoolIds)));
  }, [id]);

  const visible = useMemo(() => {
    const n = q.trim().toLowerCase();
    return (schools.data?.schools ?? []).filter(
      (s) =>
        (!region || s.region === region) &&
        (!onlySelected || selected?.has(s.id)) &&
        (!n || [s.id, s.name, s.province].some((x) => (x ?? '').toLowerCase().includes(n))),
    );
  }, [schools.data, q, region, onlySelected, selected]);

  if (users.error) return <Alert tone="error">{users.error}</Alert>;
  if (!users.data || !schools.data || !selected) return <Loading />;
  if (!u || !edit) return <Alert tone="error">ไม่พบผู้ใช้ <Link className="underline" to="/admin/users">กลับ</Link></Alert>;
  const isCommittee = edit.role === 'reviewer_1' || edit.role === 'approver_2';
  const setAll = (v: boolean) => setSelected((cur) => { const n = new Set(cur); for (const s of visible) v ? n.add(s.id) : n.delete(s.id); return n; });

  return (
    <>
      <div className="mb-3 text-sm"><Link to="/admin/users" className="text-brand-700 hover:underline">← กรรมการและผู้ใช้</Link></div>
      <PageHeader title={u.name} subtitle={`ชื่อผู้ใช้ ${u.id} · ${ROLE_LABEL[u.role]}`} />
      {view}
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">ข้อมูลผู้ใช้</h3>
          <div className="space-y-3">
            <Field label="ชื่อ-สกุล"><input className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="บทบาท">
              <select className={inputCls} value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as StaffUser['role'] })}>
                {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isActive} onChange={(e) => setEdit({ ...edit, isActive: e.target.checked })} /> เปิดใช้งาน</label>
            <Button loading={busy === 'save'} onClick={() => run('save', () => api.post(`/api/admin/users/${encodeURIComponent(id)}`, { name: edit.name, role: edit.role, isActive: edit.isActive }), 'บันทึกแล้ว', users.reload)}>บันทึก</Button>
          </div>
        </Card>
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">ตั้งรหัสผ่านใหม่</h3>
          <div className="flex gap-2">
            <input className={inputCls} minLength={8} autoComplete="new-password" placeholder="อย่างน้อย 8 ตัวอักษร" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="รหัสผ่านใหม่" />
            <Button variant="secondary" disabled={pw.length < 8} loading={busy === 'pw'} onClick={() => run('pw', () => api.post(`/api/admin/users/${encodeURIComponent(id)}/password`, { password: pw }), 'ตั้งรหัสผ่านแล้ว ผู้ใช้ต้องเปลี่ยนเมื่อ login ครั้งถัดไป', () => setPw(''))}>ตั้งรหัสผ่าน</Button>
          </div>
          {u.id !== me?.user.id && (
            <Button className="mt-6" variant="danger" loading={busy === 'del'} onClick={async () => (await confirmDialog({ title: `ลบผู้ใช้ ${u.id}?`, text: 'ผลการตรวจที่บันทึกไว้ยังอยู่', confirmText: 'ลบ', danger: true })) && run('del', () => api.post(`/api/admin/users/${encodeURIComponent(id)}/delete`), undefined, () => nav('/admin/users'))}>ลบผู้ใช้นี้</Button>
          )}
        </Card>
      </div>

      {isCommittee && (
        <Card className="p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">สถานศึกษาที่รับผิดชอบ <span className="font-normal text-slate-500">(เลือกแล้ว {selected.size} แห่ง)</span></h3>
            <Button loading={busy === 'assign'} onClick={() => run('assign', () => api.post(`/api/admin/users/${encodeURIComponent(id)}/assignments`, { schoolIds: [...selected] }), `บันทึกการมอบหมาย ${selected.size} แห่งแล้ว`, users.reload)}>บันทึกการมอบหมาย</Button>
          </div>
          <div className="mb-3 flex flex-wrap gap-3">
            <input type="search" className={cx(inputCls, 'max-w-sm')} placeholder="กรอง รหัส / ชื่อ / จังหวัด" value={q} onChange={(e) => setQ(e.target.value)} />
            <select className={cx(inputCls, 'max-w-[200px]')} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="ภาค">
              <option value="">ทุกภาค</option>
              {schools.data.regions.map((r) => <option key={r}>{r}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlySelected} onChange={(e) => setOnlySelected(e.target.checked)} /> แสดงเฉพาะที่เลือก</label>
            <Button size="sm" variant="secondary" onClick={() => setAll(true)}>เลือกที่แสดงทั้งหมด ({visible.length})</Button>
            <Button size="sm" variant="ghost" onClick={() => setAll(false)}>ยกเลิกที่แสดง</Button>
          </div>
          <div className="max-h-[50vh] overflow-auto rounded-lg border border-slate-200">
            {visible.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-center gap-3 border-b border-slate-100 px-3 py-2 hover:bg-slate-50">
                <input type="checkbox" checked={selected.has(s.id)} onChange={(e) => setSelected((cur) => { const n = new Set(cur); e.target.checked ? n.add(s.id) : n.delete(s.id); return n; })} />
                <span className="w-28 text-sm text-slate-500">{s.id}</span>
                <span className="flex-1">{s.name}</span>
                <span className="text-sm text-slate-500">{s.province} · {s.region}</span>
              </label>
            ))}
            {visible.length === 0 && <div className="p-6 text-center text-slate-500">ไม่มีรายการ</div>}
          </div>
        </Card>
      )}
    </>
  );
}
