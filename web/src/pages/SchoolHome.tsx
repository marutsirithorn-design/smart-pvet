import { type FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, ApiError, fmtDate, type SchoolList, type SchoolOptions } from '../api';
import { useAuth } from '../auth';
import { Alert, Button, Card, Field, inputCls, LevelBadge, Loading, PageHeader, StatusBadge } from '../components/ui';

export default function SchoolHome() {
  const { me } = useAuth();
  const nav = useNavigate();
  const [list, setList] = useState<SchoolList | null>(null);
  const [opts, setOpts] = useState<SchoolOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edu, setEdu] = useState('');
  const [cat, setCat] = useState('');
  const [grp, setGrp] = useState('');
  const [major, setMajor] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [l, o] = await Promise.all([api.get<SchoolList>('/api/school/assessments'), api.get<SchoolOptions>('/api/school/options')]);
      setList(l);
      setOpts(o);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  // cascading dropdowns: หลักสูตร -> ประเภทวิชา -> กลุ่มอาชีพ -> สาขาวิชา
  const NO_GROUP = 'none';
  const inEdu = useMemo(() => (opts && edu ? opts.majors.filter((m) => String(m.eduLevelId) === edu) : []), [opts, edu]);
  const catOptions = useMemo(() => {
    const ids = new Set(inEdu.map((m) => m.categoryId));
    return (opts?.categories ?? []).filter((c) => ids.has(c.id));
  }, [opts, inEdu]);
  const inCat = useMemo(() => inEdu.filter((m) => String(m.categoryId) === cat), [inEdu, cat]);
  const grpOptions = useMemo(() => {
    const ids = new Set(inCat.map((m) => m.occupationGroupId));
    const list = (opts?.occupationGroups ?? []).filter((g) => ids.has(g.id)).map((g) => ({ id: String(g.id), name: g.name }));
    if (ids.has(null)) list.push({ id: NO_GROUP, name: '(ไม่ระบุกลุ่มอาชีพ)' });
    return list;
  }, [opts, inCat]);
  const majorOptions = useMemo(
    () => (grp ? inCat.filter((m) => (grp === NO_GROUP ? m.occupationGroupId === null : String(m.occupationGroupId) === grp)) : []),
    [inCat, grp],
  );

  async function add(e: FormEvent) {
    e.preventDefault();
    setAddError(null);
    setAdding(true);
    try {
      const r = await api.post<{ id: number }>('/api/school/assessments', { majorId: Number(major) });
      nav(`/school/${r.id}`);
    } catch (err) {
      setAddError(err instanceof ApiError ? err.message : 'เพิ่มไม่สำเร็จ');
    } finally {
      setAdding(false);
    }
  }

  if (error) return <Alert tone="error">{error} <button className="ml-2 underline" onClick={load}>ลองใหม่</button></Alert>;
  if (!list || !opts) return <Loading />;

  return (
    <>
      <PageHeader title={me?.user.name} subtitle={`รหัสสถานศึกษา ${me?.user.id} · รอบการประเมิน ${list.round}`} />
      {!list.open && <Alert tone="warning" className="mb-4">ระบบสถานศึกษาปิดอยู่ในขณะนี้ ดูข้อมูลได้อย่างเดียว</Alert>}

      {list.open && (
        <Card className="mb-6 p-5">
          <h2 className="mb-3 text-lg font-semibold">เพิ่มสาขาวิชาที่ยื่นประเมิน</h2>
          {opts.majors.length === 0 ? (
            <Alert tone="warning">ผู้ดูแลระบบยังไม่ได้นำเข้าข้อมูลสาขาวิชา</Alert>
          ) : (
            <form onSubmit={add} className="grid gap-3 md:grid-cols-2 lg:grid-cols-[1fr_1fr_1.2fr_1.4fr_auto] lg:items-end">
              <Field label="หลักสูตร">
                <select className={inputCls} value={edu} required onChange={(e) => { setEdu(e.target.value); setCat(''); setGrp(''); setMajor(''); }}>
                  <option value="">— เลือก —</option>
                  {opts.eduLevels.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="ประเภทวิชา">
                <select className={inputCls} value={cat} required disabled={!edu} onChange={(e) => { setCat(e.target.value); setGrp(''); setMajor(''); }}>
                  <option value="">— เลือก —</option>
                  {catOptions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="กลุ่มอาชีพ">
                <select className={inputCls} value={grp} required disabled={!cat} onChange={(e) => { setGrp(e.target.value); setMajor(''); }}>
                  <option value="">— เลือก —</option>
                  {grpOptions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </Field>
              <Field label="สาขาวิชา">
                <select className={inputCls} value={major} required disabled={!grp} onChange={(e) => setMajor(e.target.value)}>
                  <option value="">— เลือก —</option>
                  {majorOptions.map((x) => <option key={x.id} value={x.id}>{x.code ? `${x.code} ` : ''}{x.name}</option>)}
                </select>
              </Field>
              <Button type="submit" loading={adding} disabled={!major}>เพิ่มสาขาวิชา</Button>
            </form>
          )}
          {addError && <Alert tone="error" className="mt-3">{addError}</Alert>}
        </Card>
      )}

      <h2 className="mb-3 text-lg font-semibold">สาขาวิชาที่ยื่นประเมิน ({list.assessments.length})</h2>
      {list.assessments.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">ยังไม่ได้เพิ่มสาขาวิชา</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">หลักสูตร / ประเภทวิชา / กลุ่มอาชีพ</th>
                <th className="px-4 py-3 font-semibold">สาขาวิชา</th>
                <th className="px-4 py-3 font-semibold">ลิงก์หลักฐาน</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 font-semibold">ผลการประเมิน</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {list.assessments.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">{a.eduLevelName}<div className="text-sm text-slate-500">{a.categoryName}{a.occupationGroupName ? ` · ${a.occupationGroupName}` : ''}</div></td>
                  <td className="px-4 py-3 font-medium">{a.majorCode && <span className="text-slate-500">{a.majorCode} </span>}{a.majorName}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <div className="mb-1 h-1.5 w-28 rounded-full bg-slate-200">
                      <div className="h-1.5 rounded-full bg-brand-600" style={{ width: `${Math.round((a.links / Math.max(list.totalSubs, 1)) * 100)}%` }} />
                    </div>
                    <span className="text-sm text-slate-600">{a.links} / {list.totalSubs} ข้อ</span>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge status={a.status} label={a.statusLabel} />
                    {a.submittedAt && <div className="mt-1 text-xs text-slate-500">ส่งเมื่อ {fmtDate(a.submittedAt)}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <LevelBadge name={a.boardLevelName ?? a.resultLevelName} />
                    {a.boardLevelName && <div className="mt-1 text-xs text-slate-500">ตามมติคณะกรรมการ</div>}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/school/${a.id}`} className="inline-flex rounded-lg border border-brand-600/40 px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50">
                      {list.open ? 'ใส่ลิงก์ / แก้ไข' : 'ดูรายละเอียด'}
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-4 text-sm text-slate-500">
        ใส่ลิงก์หลักฐานได้ทุกระดับที่สถานศึกษาทำได้ ระหว่างที่ระบบเปิด แก้ไข ส่งซ้ำ หรือลบได้ตลอด
        ผลการประเมินจะแสดงเมื่อผู้ดูแลระบบเผยแพร่ผล
      </p>
    </>
  );
}
