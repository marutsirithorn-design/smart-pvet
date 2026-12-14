import { useMemo, useState } from 'react';
import { confirmDialog } from '../../components/dialog';
import { api } from '../../api';
import { CsvImport, td, th, useAction, useLoad } from '../../components/admin';
import { Alert, Button, Card, cx, inputCls, Loading, PageHeader } from '../../components/ui';

interface Named { id: number; name: string; sortOrder: number; used: number }
interface Major { id: number; eduLevelId: number; categoryId: number; occupationGroupId: number | null; code: string; name: string; used: number }
interface Data { eduLevels: Named[]; categories: Named[]; occupationGroups: Named[]; majors: Major[] }

export default function AdminMajors() {
  const { data, error, reload } = useLoad<Data>('/api/admin/majors');
  const { run, busy, view } = useAction();
  const [q, setQ] = useState('');
  const [fEdu, setFEdu] = useState(0); // filter: curriculum
  const [impEdu, setImpEdu] = useState(0); // curriculum for files without a หลักสูตร column
  const [edit, setEdit] = useState<Major | null>(null);
  const [nm, setNm] = useState({ eduLevelId: 0, categoryId: 0, occupationGroupId: 0, code: '', name: '' });

  const majors = useMemo(() => {
    if (!data) return [];
    const n = q.trim().toLowerCase();
    const e = new Map(data.eduLevels.map((x) => [x.id, x.name]));
    const c = new Map(data.categories.map((x) => [x.id, x.name]));
    const g = new Map(data.occupationGroups.map((x) => [x.id, x.name]));
    return data.majors
      .map((m) => ({ ...m, edu: e.get(m.eduLevelId) ?? '', cat: c.get(m.categoryId) ?? '', grp: m.occupationGroupId ? (g.get(m.occupationGroupId) ?? '') : '' }))
      .filter((m) => (!fEdu || m.eduLevelId === fEdu) && (!n || [m.edu, m.cat, m.grp, m.code, m.name].some((x) => x.toLowerCase().includes(n))));
  }, [data, q, fEdu]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;

  return (
    <>
      <PageHeader title="หลักสูตร ประเภทวิชา กลุ่มอาชีพ และสาขาวิชา" subtitle="ใช้เป็น dropdown 4 ชั้นให้สถานศึกษาเลือกสาขาวิชาที่ยื่นประเมิน" />
      {view}
      <div className="mb-6">
        <CsvImport
          title="นำเข้าจาก CSV"
          endpoint="/api/admin/majors/import"
          onDone={reload}
          extraBody={{ eduLevelId: impEdu || null }}
          extra={
            <div className="mb-3 max-w-md">
              <label className="mb-1 block text-sm font-medium text-slate-700">หลักสูตรของไฟล์นี้ (ใช้เมื่อไฟล์ไม่มีคอลัมน์ "หลักสูตร")</label>
              <select className={inputCls} value={impEdu} onChange={(e) => setImpEdu(Number(e.target.value))} aria-label="หลักสูตรของไฟล์ที่นำเข้า">
                <option value={0}>— ไฟล์มีคอลัมน์หลักสูตรอยู่แล้ว —</option>
                {data.eduLevels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </div>
          }
          help={
            <>
              ระบบอ่านคอลัมน์ตามหัวตาราง (แถวแรก): <code>หลักสูตร</code> <code>ประเภทวิชา</code> <code>กลุ่มอาชีพ</code> <code>รหัส</code> <code>สาขาวิชา</code> เรียงลำดับใดก็ได้ ·
              ถ้าไฟล์ไม่มีคอลัมน์หลักสูตร (เช่น <code>ประเภทวิชา,กลุ่มอาชีพ,รหัส,สาขาวิชา</code>) ให้เลือกหลักสูตรด้านล่างก่อน ·
              ประเภทวิชา/กลุ่มอาชีพที่ยังไม่มีจะถูกสร้างให้อัตโนมัติ · สาขาที่มีอยู่แล้วจะอัปเดตรหัสและกลุ่มอาชีพ
            </>
          }
        />
      </div>
      <div className="mb-6 grid gap-4 lg:grid-cols-3">
        <NamedList title="หลักสูตร" path="edu-levels" rows={data.eduLevels} reload={reload} />
        <NamedList title="ประเภทวิชา" path="categories" rows={data.categories} reload={reload} />
        <NamedList title="กลุ่มอาชีพ" path="occupation-groups" rows={data.occupationGroups} reload={reload} />
      </div>

      <h2 className="mb-3 text-lg font-semibold">สาขาวิชา ({data.majors.length})</h2>
      <Card className="mb-4 p-4">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_100px_1.5fr_auto] md:items-end">
          <select className={inputCls} value={nm.eduLevelId} onChange={(e) => setNm({ ...nm, eduLevelId: Number(e.target.value) })} aria-label="หลักสูตรของสาขาใหม่">
            <option value={0}>— หลักสูตร —</option>
            {data.eduLevels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <select className={inputCls} value={nm.categoryId} onChange={(e) => setNm({ ...nm, categoryId: Number(e.target.value) })} aria-label="ประเภทวิชาของสาขาใหม่">
            <option value={0}>— ประเภทวิชา —</option>
            {data.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <select className={inputCls} value={nm.occupationGroupId} onChange={(e) => setNm({ ...nm, occupationGroupId: Number(e.target.value) })} aria-label="กลุ่มอาชีพของสาขาใหม่">
            <option value={0}>— กลุ่มอาชีพ —</option>
            {data.occupationGroups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
          <input className={inputCls} placeholder="รหัส" value={nm.code} onChange={(e) => setNm({ ...nm, code: e.target.value })} />
          <input className={inputCls} placeholder="ชื่อสาขาวิชา" value={nm.name} onChange={(e) => setNm({ ...nm, name: e.target.value })} />
          <Button disabled={!nm.eduLevelId || !nm.categoryId || !nm.name.trim()} loading={busy === 'addm'} onClick={() => run('addm', () => api.post('/api/admin/majors', { ...nm, occupationGroupId: nm.occupationGroupId || null }), 'เพิ่มสาขาวิชาแล้ว', async () => { setNm({ ...nm, code: '', name: '' }); await reload(); })}>+ เพิ่มสาขา</Button>
        </div>
      </Card>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <select className={cx(inputCls, 'max-w-[220px]')} value={fEdu} onChange={(e) => setFEdu(Number(e.target.value))} aria-label="กรองตามหลักสูตร">
          <option value={0}>ทุกหลักสูตร</option>
          {data.eduLevels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
        <input type="search" className={cx(inputCls, 'max-w-sm')} placeholder="กรองสาขาวิชา..." value={q} onChange={(e) => setQ(e.target.value)} />
        <span className="text-sm text-slate-500">แสดง {majors.length} รายการ</span>
        <Button
          variant="danger"
          size="sm"
          className="ml-auto"
          disabled={majors.length === 0}
          loading={busy === 'delmany'}
          onClick={async () => {
            const ids = majors.map((m) => m.id);
            const inUse = majors.filter((m) => m.used > 0).length;
            if (!(await confirmDialog({ title: `ลบสาขาวิชาที่แสดงอยู่ ${ids.length - inUse} รายการ?`, text: `${inUse ? `${inUse} รายการที่มีสถานศึกษาเลือกแล้วจะไม่ถูกลบ\n` : ''}ย้อนกลับไม่ได้`, confirmText: 'ลบ', danger: true }))) return;
            run('delmany', () => api.post<{ deleted: number; keptInUse: number }>('/api/admin/majors/delete-many', { ids }).then((r) => r), 'ลบสาขาวิชาที่แสดงแล้ว', reload);
          }}
        >
          ลบสาขาที่แสดงทั้งหมด
        </Button>
      </div>
      <Card className="max-h-[60vh] overflow-auto">
        <table className="w-full text-[15px]">
          <thead className="sticky top-0 bg-slate-50"><tr><th className={th}>หลักสูตร</th><th className={th}>ประเภทวิชา</th><th className={th}>กลุ่มอาชีพ</th><th className={th}>รหัส</th><th className={th}>สาขาวิชา</th><th className={th}>ใช้อยู่</th><th className={th} /></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {majors.map((m) =>
              edit?.id === m.id ? (
                <tr key={m.id} className="bg-brand-50/50">
                  <td className={td}><select className={inputCls} value={edit.eduLevelId} onChange={(e) => setEdit({ ...edit, eduLevelId: Number(e.target.value) })}>{data.eduLevels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
                  <td className={td}><select className={inputCls} value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: Number(e.target.value) })}>{data.categories.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
                  <td className={td}><select className={inputCls} value={edit.occupationGroupId ?? 0} onChange={(e) => setEdit({ ...edit, occupationGroupId: Number(e.target.value) || null })}><option value={0}>—</option>{data.occupationGroups.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></td>
                  <td className={td}><input className={inputCls} value={edit.code} onChange={(e) => setEdit({ ...edit, code: e.target.value })} /></td>
                  <td className={td}><input className={inputCls} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></td>
                  <td className={td}>{m.used}</td>
                  <td className={cx(td, 'whitespace-nowrap')}>
                    <Button size="sm" loading={busy === 'savem'} onClick={() => run('savem', () => api.post(`/api/admin/majors/${m.id}`, { eduLevelId: edit.eduLevelId, categoryId: edit.categoryId, occupationGroupId: edit.occupationGroupId, code: edit.code, name: edit.name }), 'บันทึกแล้ว', async () => { setEdit(null); await reload(); })}>บันทึก</Button>
                    <Button size="sm" variant="ghost" onClick={() => setEdit(null)}>ยกเลิก</Button>
                  </td>
                </tr>
              ) : (
                <tr key={m.id} className="hover:bg-slate-50">
                  <td className={td}>{m.edu}</td><td className={td}>{m.cat}</td><td className={td}>{m.grp || <span className="text-slate-400">-</span>}</td><td className={td}>{m.code}</td><td className={td}>{m.name}</td><td className={td}>{m.used}</td>
                  <td className={cx(td, 'whitespace-nowrap text-right')}>
                    <Button size="sm" variant="ghost" onClick={() => setEdit(m)}>แก้ไข</Button>
                    <Button size="sm" variant="ghost" className="text-red-700" disabled={m.used > 0} title={m.used ? 'มีสถานศึกษาเลือกสาขานี้แล้ว' : ''} onClick={async () => (await confirmDialog({ title: `ลบสาขา ${m.name}?`, confirmText: 'ลบ', danger: true })) && run(`delm`, () => api.post(`/api/admin/majors/${m.id}/delete`), 'ลบแล้ว', reload)}>ลบ</Button>
                  </td>
                </tr>
              ),
            )}
            {majors.length === 0 && <tr><td className="p-6 text-center text-slate-500" colSpan={7}>ยังไม่มีสาขาวิชา</td></tr>}
          </tbody>
        </table>
      </Card>
    </>
  );
}

function NamedList({ title, path, rows, reload }: { title: string; path: string; rows: Named[]; reload: () => Promise<void> }) {
  const { run, busy, view } = useAction();
  const [names, setNames] = useState<Record<number, string>>({});
  const [newName, setNewName] = useState('');
  return (
    <Card className="p-5">
      <h3 className="mb-3 font-semibold">{title}</h3>
      {view}
      <div className="space-y-2">
        {rows.map((r) => (
          <div key={r.id} className="flex items-center gap-2">
            <input className={inputCls} value={names[r.id] ?? r.name} onChange={(e) => setNames({ ...names, [r.id]: e.target.value })} aria-label={`${title} ${r.name}`} />
            <span className="w-16 shrink-0 text-right text-sm text-slate-500">{r.used} สาขา</span>
            <Button size="sm" variant="secondary" disabled={(names[r.id] ?? r.name) === r.name} loading={busy === `s${r.id}`} onClick={() => run(`s${r.id}`, () => api.post(`/api/admin/${path}/${r.id}`, { name: names[r.id] }), 'บันทึกแล้ว', reload)}>บันทึก</Button>
            <Button size="sm" variant="ghost" className="text-red-700" disabled={r.used > 0} onClick={async () => (await confirmDialog({ title: `ลบ ${r.name}?`, confirmText: 'ลบ', danger: true })) && run(`d${r.id}`, () => api.post(`/api/admin/${path}/${r.id}/delete`), 'ลบแล้ว', reload)}>ลบ</Button>
          </div>
        ))}
        {rows.some((r) => r.used === 0) && (
          <Button
            size="sm"
            variant="ghost"
            className="text-red-700"
            loading={busy === 'unused'}
            onClick={async () => (await confirmDialog({ title: `ลบ${title}ที่ไม่มีสาขาวิชาใช้?`, text: `${rows.filter((r) => r.used === 0).length} รายการ`, confirmText: 'ลบ', danger: true })) && run('unused', () => api.post(`/api/admin/${path}/delete-unused`), 'ลบรายการที่ไม่ได้ใช้แล้ว', reload)}
          >
            ลบ{title}ที่ไม่ได้ใช้ทั้งหมด
          </Button>
        )}
        <div className="flex gap-2 pt-2">
          <input className={inputCls} placeholder={`เพิ่ม${title}`} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <Button size="sm" disabled={!newName.trim()} loading={busy === 'add'} onClick={() => run('add', () => api.post(`/api/admin/${path}`, { name: newName }), 'เพิ่มแล้ว', async () => { setNewName(''); await reload(); })}>+ เพิ่ม</Button>
        </div>
      </div>
    </Card>
  );
}
