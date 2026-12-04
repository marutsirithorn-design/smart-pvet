import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, ApiError, fmtDate, type ReviewList as RL, type Status, STATUS_LABEL } from '../api';
import { useAuth } from '../auth';
import { Alert, Card, cx, inputCls, LevelBadge, Loading, PageHeader, StatusBadge } from '../components/ui';

const ORDER: Status[] = ['submitted', 'approved_l1', 'final_approved', 'draft'];

export default function ReviewList() {
  const { me } = useAuth();
  const [data, setData] = useState<RL | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status');

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.get<RL>('/api/review/assessments'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'โหลดข้อมูลไม่สำเร็จ');
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const role = me!.user.role;
  // default filter: the status this role works on
  const activeStatus: Status | 'all' = (status as Status | 'all' | null) ?? (data?.todoStatus ?? 'all');

  const rows = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    return data.assessments.filter(
      (a) =>
        (activeStatus === 'all' || a.status === activeStatus) &&
        (!needle ||
          [a.schoolId, a.schoolName, a.province, a.region, a.majorName, a.majorCode].some((x) => (x ?? '').toLowerCase().includes(needle))),
    );
  }, [data, q, activeStatus]);

  if (error) return <Alert tone="error">{error} <button className="ml-2 underline" onClick={load}>ลองใหม่</button></Alert>;
  if (!data) return <Loading />;

  const set = (k: string, v: string | null) => {
    const p = new URLSearchParams(params);
    if (v === null || v === '') p.delete(k);
    else p.set(k, v);
    setParams(p, { replace: true });
  };
  const schoolOpen = me!.settings.schoolOpen;
  const myOpen = role === 'reviewer_1' ? data.open.l1 : role === 'approver_2' ? data.open.l2 : true;
  const statuses = ORDER.filter((s) => s !== 'draft' || role === 'admin');
  const total = data.assessments.length;

  return (
    <>
      <PageHeader
        title="รายการตรวจประเมิน"
        subtitle={`${me!.user.name} · รอบ ${data.round}${role !== 'admin' ? ' · แสดงเฉพาะสถานศึกษาที่ได้รับมอบหมาย' : ''}`}
      />
      {schoolOpen && (
        <Alert tone="warning" className="mb-4">ระบบสถานศึกษายังเปิดอยู่ (สถานศึกษายังแก้ไขลิงก์ได้) กรรมการจะบันทึกผลได้เมื่อผู้ดูแลระบบปิดระบบสถานศึกษาแล้ว</Alert>
      )}
      {!schoolOpen && !myOpen && <Alert tone="warning" className="mb-4">ระบบของกรรมการชุดนี้ปิดอยู่ ดูข้อมูลได้อย่างเดียว</Alert>}

      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-5">
        <button
          onClick={() => set('status', 'all')}
          className={cx('rounded-xl border bg-white p-4 text-left shadow-sm', activeStatus === 'all' ? 'border-brand-600 ring-2 ring-brand-600/20' : 'border-slate-200')}
        >
          <div className="text-2xl font-bold">{total}</div>
          <div className="text-sm text-slate-500">ทั้งหมด</div>
        </button>
        {statuses.map((s) => (
          <button
            key={s}
            onClick={() => set('status', s)}
            className={cx('rounded-xl border bg-white p-4 text-left shadow-sm', activeStatus === s ? 'border-brand-600 ring-2 ring-brand-600/20' : 'border-slate-200')}
          >
            <div className="text-2xl font-bold">{data.counts[s] ?? 0}</div>
            <div className="text-sm text-slate-500">
              {STATUS_LABEL[s]}
              {data.todoStatus === s && <span className="ml-1 font-semibold text-brand-700">(รอคุณตรวจ)</span>}
            </div>
          </button>
        ))}
      </div>

      <div className="mb-3 flex flex-wrap gap-3">
        <input
          type="search"
          className={cx(inputCls, 'max-w-md')}
          placeholder="ค้นหา รหัส / ชื่อสถานศึกษา / จังหวัด / สาขาวิชา"
          value={q}
          onChange={(e) => set('q', e.target.value)}
        />
      </div>

      {rows.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">ไม่มีรายการ</Card>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-left text-[15px]">
            <thead className="bg-slate-50 text-sm text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">สถานศึกษา</th>
                <th className="px-4 py-3 font-semibold">สาขาวิชา</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 font-semibold">ระดับคุณภาพที่ได้รับ</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((a) => {
                const mine = a.status === data.todoStatus || (role === 'admin' && (a.status === 'submitted' || a.status === 'approved_l1'));
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-medium">{a.schoolName}</div>
                      <div className="text-sm text-slate-500">{a.schoolId} · {a.province} · {a.region}</div>
                    </td>
                    <td className="px-4 py-3">
                      {a.majorCode && <span className="text-slate-500">{a.majorCode} </span>}{a.majorName}
                      <div className="text-sm text-slate-500">{a.eduLevelName} · {a.categoryName}{a.occupationGroupName ? ` · ${a.occupationGroupName}` : ''}</div>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={a.status} label={a.statusLabel} />
                      <div className="mt-1 text-xs text-slate-500">ส่งเมื่อ {fmtDate(a.submittedAt)}</div>
                    </td>
                    <td className="px-4 py-3"><LevelBadge name={a.resultLevelName} /></td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/review/${a.id}`}
                        className={cx(
                          'inline-flex rounded-lg border px-3 py-1.5 text-sm font-medium',
                          mine ? 'border-brand-600 bg-brand-600 text-white hover:bg-brand-700' : 'border-brand-600/40 text-brand-700 hover:bg-brand-50',
                        )}
                      >
                        {mine ? 'ตรวจประเมิน' : 'ดู'}
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
