import { Link } from 'react-router';
import type { BoardOverview } from '../../api';
import { useLoad } from '../../components/admin';
import { Alert, Card, cx, Loading, PageHeader } from '../../components/ui';

function Stat({ n, label, to, tone = 'text-slate-900', sub }: { n: number; label: string; to?: string; tone?: string; sub?: string }) {
  const body = (
    <Card className={cx('h-full p-4 transition-colors', to && 'hover:border-brand-300 hover:bg-brand-50/50')}>
      <div className={cx('text-3xl font-bold', tone)}>{n.toLocaleString('th-TH')}</div>
      <div className="mt-1 text-sm text-slate-600">{label}</div>
      {sub && <div className="mt-0.5 text-xs text-slate-400">{sub}</div>}
    </Card>
  );
  if (!to) return body;
  return to.startsWith('#') ? <a href={to} className="block">{body}</a> : <Link to={to} className="block">{body}</Link>;
}

function Bar({ value, total }: { value: number; total: number }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-28 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-brand-600" style={{ width: `${pct}%` }} /></div>
      <span className="text-sm text-slate-600">{pct}%</span>
    </div>
  );
}

export default function BoardDashboard() {
  const { data, error } = useLoad<BoardOverview>('/api/board/overview');
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;
  const s = data.schools;
  const p = data.programs;
  const L = (phase: string, extra = '') => `/board/list?phase=${phase}${extra}`;

  return (
    <>
      <PageHeader
        title="ภาพรวมการประเมิน (กรรมการชุดที่ 3)"
        subtitle={`รอบการประเมิน ${data.round}`}
        actions={
          <>
            <Link to="/board/list?phase=l2_done&print=1" className="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700">พิมพ์สรุปผลให้ Board</Link>
            <Link to="/board/comments" className="rounded-lg border border-brand-600/40 bg-white px-4 py-2 font-medium text-brand-700 hover:bg-brand-50">ข้อเสนอแนะชุดที่ 2</Link>
          </>
        }
      />
      {!data.open.l3 && <Alert tone="info" className="mb-4">ระบบกรรมการชุดที่ 3 ปิดอยู่: ดูผลและพิมพ์รายงานได้ แต่ยังบันทึกมติ Board ไม่ได้</Alert>}

      <h2 className="mb-3 text-lg font-semibold">สถานศึกษาป้อนข้อมูล</h2>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat n={s.total} label="สถานศึกษาทั้งหมด" />
        <Stat n={s.done} label="ป้อนข้อมูลเสร็จ (ส่งครบทุกสาขา)" tone="text-emerald-700" />
        <Stat n={s.partial} label="ยังส่งไม่ครบทุกสาขา" tone="text-amber-700" to="#not-done" />
        <Stat n={s.none} label="ยังไม่ได้เพิ่มสาขา" tone="text-red-700" to="#not-done" />
      </div>

      <h2 className="mb-3 text-lg font-semibold">สาขาวิชาตามขั้นตอนการประเมิน <span className="text-base font-normal text-slate-500">(ทั้งหมด {p.total} สาขา · คลิกเพื่อดูรายชื่อ)</span></h2>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-5">
        <Stat n={p.draft} label="สถานศึกษายังไม่ส่ง" to={L('draft')} />
        <Stat n={p.l1Waiting} label="รอกรรมการชุดที่ 1" to={L('l1_wait')} tone="text-sky-700" />
        <Stat n={p.l1Working} label="ชุดที่ 1 กำลังประเมิน" to={L('l1_work')} tone="text-sky-700" />
        <Stat n={p.l2Waiting} label="รอกรรมการชุดที่ 2" to={L('l2_wait')} tone="text-amber-700" />
        <Stat n={p.l2Working} label="ชุดที่ 2 กำลังประเมิน" to={L('l2_work')} tone="text-amber-700" />
        <Stat n={p.final} label="ชุดที่ 2 ประเมินเสร็จแล้ว" to={L('l2_done')} tone="text-emerald-700" />
        <Stat n={p.withL2Comments} label="มีข้อเสนอแนะจากชุดที่ 2" to={L('all', '&comments=1')} tone="text-brand-700" />
        <Stat n={p.final - p.boardDecided} label="รอมติ Board" to={L('board_wait')} tone="text-brand-700" />
        <Stat n={p.boardDecided} label="มีมติ Board แล้ว" to={L('board_done')} tone="text-brand-700" />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h3 className="mb-3 font-semibold">ระดับที่ได้ (เฉพาะสาขาที่ประเมินเสร็จ)</h3>
          <table className="w-full text-[15px]">
            <thead className="text-left text-sm text-slate-500">
              <tr><th className="py-1.5 font-medium">ระดับ</th><th className="py-1.5 text-right font-medium">ผลชุดที่ 2</th><th className="py-1.5 text-right font-medium">มติ Board</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.resultsL2.map((r, i) => (
                <tr key={r.name}><td className="py-1.5">{r.name}</td><td className="py-1.5 text-right">{r.n}</td><td className="py-1.5 text-right">{data.resultsBoard[i]?.n ?? 0}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card className="overflow-x-auto p-5">
          <h3 className="mb-3 font-semibold">แยกตามภาค</h3>
          <table className="w-full text-[15px]">
            <thead className="text-left text-sm text-slate-500">
              <tr><th className="py-1.5 font-medium">ภาค</th><th className="py-1.5 text-right font-medium">สถานศึกษา</th><th className="py-1.5 font-medium">ป้อนข้อมูลเสร็จ</th><th className="py-1.5 text-right font-medium">สาขา / เสร็จ</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.regions.map((g) => (
                <tr key={g.region}>
                  <td className="py-1.5">{g.region}</td>
                  <td className="py-1.5 text-right">{g.schools}</td>
                  <td className="py-1.5"><Bar value={g.done} total={g.schools} /></td>
                  <td className="py-1.5 text-right">{g.programs} / {g.finals}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <Card className="p-5">
        <h3 id="not-done" className="mb-3 scroll-mt-24 font-semibold">สถานศึกษาที่ยังป้อนข้อมูลไม่เสร็จ ({data.schoolsNotDone.length})</h3>
        {data.schoolsNotDone.length === 0 ? (
          <p className="text-slate-500">ทุกสถานศึกษาส่งข้อมูลครบแล้ว</p>
        ) : (
          <div className="max-h-[28rem] overflow-auto">
            <table className="w-full text-[15px]">
              <thead className="sticky top-0 bg-white text-left text-sm text-slate-500">
                <tr><th className="py-1.5 font-medium">รหัส</th><th className="py-1.5 font-medium">สถานศึกษา</th><th className="py-1.5 font-medium">จังหวัด</th><th className="py-1.5 font-medium">ภาค</th><th className="py-1.5 font-medium">สถานะ</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.schoolsNotDone.map((x) => (
                  <tr key={x.id}>
                    <td className="py-1.5 text-slate-500">{x.id}</td>
                    <td className="py-1.5">{x.name}</td>
                    <td className="py-1.5">{x.province}</td>
                    <td className="py-1.5">{x.region}</td>
                    <td className="py-1.5">{x.programs === 0 ? <span className="text-red-700">ยังไม่เพิ่มสาขา</span> : <span className="text-amber-700">ยังไม่ส่ง {x.drafts} จาก {x.programs} สาขา</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
