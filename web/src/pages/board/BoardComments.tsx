import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { BoardComments as Data } from '../../api';
import { MarkPill } from '../../components/assessment';
import { useLoad } from '../../components/admin';
import { Alert, Button, Card, cx, inputCls, LevelBadge, Loading, PageHeader } from '../../components/ui';
import { nowTh, PhasePill, PrintStyle } from './common';

/** Sub-items where committee set 2 left a comment, grouped by school -> program. Printable. */
export default function BoardComments() {
  const [sp, setSp] = useSearchParams();
  const aid = sp.get('assessmentId') ?? '';
  const sid = sp.get('schoolId') ?? '';
  const qs = new URLSearchParams();
  if (aid) qs.set('assessmentId', aid);
  if (sid) qs.set('schoolId', sid);
  const { data, error } = useLoad<Data>(`/api/board/comments${qs.size ? `?${qs}` : ''}`);
  const [q, setQ] = useState('');
  const [onlyFinal, setOnlyFinal] = useState(false);
  const [breakPerSchool, setBreakPerSchool] = useState(true);
  const [showL1, setShowL1] = useState(false);

  const groups = useMemo(() => {
    const n = q.trim().toLowerCase();
    const progs = (data?.programs ?? []).filter(
      (p) => (!onlyFinal || p.status === 'final_approved') && (!n || [p.schoolId, p.schoolName, p.province, p.majorName].some((x) => (x ?? '').toLowerCase().includes(n))),
    );
    const m = new Map<string, typeof progs>();
    for (const p of progs) m.set(p.schoolId, [...(m.get(p.schoolId) ?? []), p]);
    return [...m.values()];
  }, [data, q, onlyFinal]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;
  const scoped = aid || sid;
  const items = groups.reduce((n, g) => n + g.reduce((m, p) => m + p.items.length, 0), 0);

  return (
    <div>
      <PrintStyle landscape={false} />
      <div className="no-print">
        <PageHeader
          title="ข้อเสนอแนะของกรรมการชุดที่ 2"
          subtitle={`รอบการประเมิน ${data.round} · เฉพาะข้อที่กรรมการชุดที่ 2 เขียนข้อเสนอแนะ แยกตามสถานศึกษา`}
          actions={<Button onClick={() => window.print()} disabled={!items}>พิมพ์ / บันทึกเป็น PDF</Button>}
        />
        {scoped && (
          <Alert tone="info" className="mb-4">
            แสดงเฉพาะ{aid ? 'สาขาที่เลือก' : 'สถานศึกษาที่เลือก'}{' '}
            <button className="font-medium underline" onClick={() => setSp({}, { replace: true })}>แสดงทุกสถานศึกษา</button>
          </Alert>
        )}
        <Card className="mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
          <input type="search" className={cx(inputCls, 'max-w-sm')} placeholder="ค้นหา รหัส / สถานศึกษา / จังหวัด / สาขา" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={onlyFinal} onChange={(e) => setOnlyFinal(e.target.checked)} /> เฉพาะสาขาที่ประเมินเสร็จแล้ว</label>
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={showL1} onChange={(e) => setShowL1(e.target.checked)} /> แสดงผลชุดที่ 1 ประกอบ</label>
          <label className="flex items-center gap-2 text-[15px]"><input type="checkbox" checked={breakPerSchool} onChange={(e) => setBreakPerSchool(e.target.checked)} /> พิมพ์ขึ้นหน้าใหม่ทุกสถานศึกษา</label>
          <span className="text-sm text-slate-500">{groups.length} สถานศึกษา · {items} ข้อ</span>
        </Card>
      </div>

      <div className="mb-3 hidden print:block">
        <h1 className="text-lg font-bold">ข้อเสนอแนะของกรรมการชุดที่ 2 · Smart Pvet รอบ {data.round}</h1>
        <p className="text-slate-600">{data.siteTitle} · ข้อมูล ณ {nowTh()}</p>
      </div>

      {groups.length === 0 && <Card className="p-8 text-center text-slate-500">ไม่มีข้อเสนอแนะของกรรมการชุดที่ 2 ตามตัวกรองนี้</Card>}

      <div className="space-y-6">
        {groups.map((progs, gi) => {
          const sc = progs[0];
          return (
            <section key={sc.schoolId} className={cx(breakPerSchool && gi > 0 && 'page-break')}>
              <h2 className="mb-2 text-lg font-semibold text-slate-900">
                {sc.schoolName} <span className="text-[15px] font-normal text-slate-500">({sc.schoolId}{sc.province ? ` · จ.${sc.province}` : ''}{sc.region ? ` · ภาค${sc.region}` : ''})</span>
              </h2>
              <div className="space-y-4">
                {progs.map((p) => (
                  <Card key={p.id} className="overflow-hidden print:break-inside-auto print:rounded-none print:shadow-none">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-200 bg-brand-50/60 px-4 py-2.5">
                      <div className="mr-auto font-medium">
                        สาขาวิชา{p.majorName} <span className="font-normal text-slate-500">· {p.eduLevelName}</span>
                      </div>
                      <span className="no-print"><PhasePill r={p} /></span>
                      <span className="text-sm">ชุดที่ 2: <LevelBadge name={p.l2LevelName} /></span>
                      {p.boardLevelName && <span className="text-sm">มติ Board: <LevelBadge name={p.boardLevelName} /></span>}
                      <Link to={`/board/${p.id}`} className="no-print text-sm font-medium text-brand-700 hover:underline">ดูทั้งหมด</Link>
                    </div>
                    <table className="w-full text-[14px]">
                      <thead className="text-left text-[13px] text-slate-500">
                        <tr className="border-b border-slate-200">
                          <th className="w-20 px-3 py-1.5 font-medium">ข้อ</th>
                          <th className="px-3 py-1.5 font-medium">ประเด็น</th>
                          {showL1 && <th className="w-48 px-3 py-1.5 font-medium">ชุดที่ 1</th>}
                          <th className="w-16 px-3 py-1.5 font-medium">ชุดที่ 2</th>
                          <th className="px-3 py-1.5 font-medium">ข้อเสนอแนะชุดที่ 2</th>
                        </tr>
                      </thead>
                      <tbody>
                        {p.items.map((it) => (
                          <tr key={it.subId} className="border-b border-slate-100 align-top last:border-0">
                            <td className="px-3 py-2 font-medium text-brand-700">{it.code || it.no}</td>
                            <td className="px-3 py-2">
                              <div className="text-[12px] text-slate-500">{it.levelName}</div>
                              {it.text}
                            </td>
                            {showL1 && (
                              <td className="px-3 py-2">
                                <MarkPill mark={it.l1Result} />
                                {it.l1Comment && <div className="mt-1 text-[13px] text-slate-600">{it.l1Comment}</div>}
                              </td>
                            )}
                            <td className="px-3 py-2"><MarkPill mark={it.l2Result} /></td>
                            <td className="px-3 py-2 whitespace-pre-line">{it.l2Comment}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Card>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
