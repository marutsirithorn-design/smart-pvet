import { Link } from 'react-router';
import { api, type Status, STATUS_LABEL } from '../../api';
import { useAuth } from '../../auth';
import { Toggle, useAction, useLoad } from '../../components/admin';
import { Alert, Button, Card, Loading, PageHeader } from '../../components/ui';

interface Dash {
  round: string;
  rounds: string[];
  settings: Record<string, string>;
  schools: number;
  schoolsWithPrograms: number;
  byStatus: Partial<Record<Status, number>>;
  levels: { id: number; name: string }[];
  resultsByRegion: { region: string; levelId: number | null; n: number }[];
}

const SWITCHES = [
  { key: 'school_open', label: 'ระบบสถานศึกษา', desc: 'สถานศึกษาเพิ่มสาขา ใส่/แก้ลิงก์ ส่ง/ส่งซ้ำ ลบ (ต้องปิดก่อนกรรมการเริ่มตรวจ)' },
  { key: 'l1_open', label: 'ระบบกรรมการชุดที่ 1', desc: 'กรรมการชุดที่ 1 ตรวจและอนุมัติส่งต่อ' },
  { key: 'l2_open', label: 'ระบบกรรมการชุดที่ 2', desc: 'กรรมการชุดที่ 2 ตรวจและอนุมัติผลขั้นสุดท้าย' },
  { key: 'l3_open', label: 'ระบบกรรมการชุดที่ 3', desc: 'กรรมการชุดที่ 3 บันทึกระดับตามมติ Board (ดูผลและพิมพ์รายงานได้ตลอด)' },
  { key: 'results_published', label: 'เผยแพร่ผลให้สถานศึกษา', desc: 'สถานศึกษาเห็นผลและข้อเสนอแนะของรายการที่ประเมินเสร็จ' },
];

export default function AdminDashboard() {
  const { refresh } = useAuth();
  const { data, error, reload } = useLoad<Dash>('/api/admin/dashboard');
  const { run, busy, view } = useAction();
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;

  const s = data.settings;
  const total = Object.values(data.byStatus).reduce((a, b) => a + (b ?? 0), 0);
  const regions = [...new Set(data.resultsByRegion.map((r) => r.region))].sort();
  const cell = (region: string, levelId: number | null) => data.resultsByRegion.find((r) => r.region === region && r.levelId === levelId)?.n ?? 0;
  const toggle = (key: string, v: boolean) =>
    run(key, () => api.post('/api/admin/settings', { [key]: v ? '1' : '0' }), undefined, async () => {
      await reload();
      await refresh();
    });
  const reviewWhileOpen = s.school_open === '1' && (s.l1_open === '1' || s.l2_open === '1');

  return (
    <>
      <PageHeader title="ภาพรวมระบบ" subtitle={`รอบการประเมิน ${data.round}`} actions={<Link to="/admin/report" className="rounded-lg border border-brand-600/40 bg-white px-4 py-2 font-medium text-brand-700 hover:bg-brand-50">รายงานสำหรับพิมพ์ / PDF</Link>} />
      {view}
      <Card className="mb-6 divide-y divide-slate-100">
        <div className="px-5 py-3 font-semibold">เปิด/ปิดระบบ</div>
        {SWITCHES.map((w) => (
          <div key={w.key} className="flex items-center justify-between gap-4 px-5 py-3.5">
            <div>
              <div className="font-medium">
                {w.label}{' '}
                <span className={s[w.key] === '1' ? 'text-emerald-700' : 'text-slate-500'}>({s[w.key] === '1' ? 'เปิด' : 'ปิด'})</span>
              </div>
              <div className="text-sm text-slate-500">{w.desc}</div>
            </div>
            <Toggle label={w.label} on={s[w.key] === '1'} disabled={busy === w.key} onChange={(v) => toggle(w.key, v)} />
          </div>
        ))}
        {reviewWhileOpen && (
          <div className="px-5 py-3">
            <Alert tone="warning">ระบบสถานศึกษายังเปิดอยู่ กรรมการจะยังบันทึกผลไม่ได้จนกว่าจะปิดระบบสถานศึกษา</Alert>
          </div>
        )}
      </Card>

      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        <Stat n={data.schools} label="สถานศึกษาทั้งหมด" />
        <Stat n={data.schoolsWithPrograms} label="สถานศึกษาที่เพิ่มสาขาแล้ว" />
        <Stat n={total} label="สาขาที่ยื่นประเมิน" />
        {(['draft', 'submitted', 'approved_l1', 'final_approved'] as Status[]).map((k) => (
          <Link key={k} to={`/review?status=${k}`}>
            <Stat n={data.byStatus[k] ?? 0} label={STATUS_LABEL[k]} />
          </Link>
        ))}
      </div>

      <h2 className="mb-3 text-lg font-semibold">ผลการประเมินแยกตามภาค (เฉพาะที่ประเมินเสร็จ)</h2>
      {regions.length === 0 ? (
        <Card className="mb-6 p-6 text-center text-slate-500">ยังไม่มีผลการประเมินที่เสร็จสิ้น</Card>
      ) : (
        <Card className="mb-6 overflow-x-auto">
          <table className="w-full text-[15px]">
            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                <th className="px-4 py-2.5 text-left">ภาค</th>
                {data.levels.map((l) => <th key={l.id} className="px-4 py-2.5 text-right">{l.name}</th>)}
                <th className="px-4 py-2.5 text-right">ไม่ผ่านเกณฑ์ระดับใด</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {regions.map((r) => (
                <tr key={r}>
                  <td className="px-4 py-2.5">{r}</td>
                  {data.levels.map((l) => <td key={l.id} className="px-4 py-2.5 text-right">{cell(r, l.id)}</td>)}
                  <td className="px-4 py-2.5 text-right">{cell(r, null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <h2 className="mb-3 text-lg font-semibold">ส่งออกข้อมูล</h2>
      <Card className="flex flex-wrap items-center gap-3 p-5">
        <a className="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700" href={`/api/admin/export/summary.csv?round=${encodeURIComponent(data.round)}`}>
          ดาวน์โหลดรายงานสรุปผล (Excel/CSV)
        </a>
        <a className="rounded-lg border border-brand-600/40 px-4 py-2 font-medium text-brand-700 hover:bg-brand-50" href={`/api/admin/export/detail.csv?round=${encodeURIComponent(data.round)}`}>
          ดาวน์โหลดรายละเอียดทุกข้อ (Excel/CSV)
        </a>
        <Button
          variant="secondary"
          loading={busy === 'recalc'}
          onClick={() =>
            run('recalc', () => api.post<{ recalculated: number }>('/api/admin/recalculate').then((r) => r), 'คำนวณผลระดับใหม่เรียบร้อยแล้ว', reload)
          }
        >
          คำนวณผลระดับใหม่ทั้งหมด
        </Button>
        <p className="w-full text-sm text-slate-500">ไฟล์ CSV เปิดด้วย Excel ได้ทันที ภาษาไทยไม่เพี้ยน · กด "คำนวณผลระดับใหม่" หลังแก้ไขเกณฑ์</p>
      </Card>
    </>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="h-full rounded-xl border border-slate-200 bg-white p-4 shadow-sm hover:border-brand-600/40">
      <div className="text-2xl font-bold">{n}</div>
      <div className="text-sm text-slate-500">{label}</div>
    </div>
  );
}
