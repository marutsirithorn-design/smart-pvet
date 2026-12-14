import type { EvaluationResult } from '@shared/evaluator';
import type { AssessmentInfo, Mark, SubDetail } from '../api';
import { fmtDate } from '../api';
import { Card, cx, LevelBadge, StatusBadge } from './ui';

export function AssessmentHeader({ a, showResult, extra }: { a: AssessmentInfo; showResult?: boolean; extra?: React.ReactNode }) {
  return (
    <Card className="mb-5 p-5">
      <div className="text-sm text-slate-500">
        {a.schoolId} · {a.schoolName}
        {a.province && ` · จ.${a.province}`}
        {a.region && ` · ภาค${a.region}`}
      </div>
      <h1 className="mt-1 text-xl font-bold text-slate-900 md:text-2xl">
        สาขาวิชา{a.majorName}
      </h1>
      <div className="mt-0.5 text-[15px] text-slate-600">
        {a.eduLevelName} · ประเภทวิชา{a.categoryName}
        {a.occupationGroupName && ` · กลุ่มอาชีพ${a.occupationGroupName}`}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600">
        <StatusBadge status={a.status} label={a.statusLabel} />
        <span>รอบ {a.round}</span>
        {a.submittedAt && <span>ส่งล่าสุด {fmtDate(a.submittedAt)}</span>}
        {showResult && a.resultLevelName && (
          <span className="flex items-center gap-2">
            {a.boardLevelName ? 'ผลจากกรรมการชุดที่ 2' : 'ผลการประเมิน'} <LevelBadge name={a.resultLevelName} />
          </span>
        )}
        {showResult && a.boardLevelName && (
          <span className="flex items-center gap-2">
            ระดับตามมติคณะกรรมการ <LevelBadge name={a.boardLevelName} />
          </span>
        )}
      </div>
      {extra}
    </Card>
  );
}

export function MarkPill({ mark }: { mark: Mark | undefined }) {
  if (mark === 'yes') return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[13px] font-semibold text-emerald-800">มี</span>;
  if (mark === 'no') return <span className="rounded-full bg-red-100 px-2 py-0.5 text-[13px] font-semibold text-red-700">ไม่มี</span>;
  return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[13px] text-slate-500">ยังไม่ตรวจ</span>;
}

export function SubLabel({ sub }: { sub: Pick<SubDetail, 'code' | 'text'> }) {
  if (!sub.code && !sub.text) return null;
  return (
    <div className="mb-2 text-[15px]">
      {sub.code && <span className="mr-1 font-semibold text-brand-700">{sub.code}</span>}
      {sub.text}
    </div>
  );
}

/** Per-level progress (passed items / total) + achieved level. */
export function LevelSummary({ summary, title, live }: { summary: EvaluationResult; title: string; live?: boolean }) {
  return (
    <Card className="mb-5 p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm font-medium text-slate-600">
          {title}
          {live && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs text-sky-700">อัปเดตทันทีตามที่ติ๊ก</span>}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600">ระดับที่ผ่านเกณฑ์</span>
          <LevelBadge name={summary.achievedLevelName} size="lg" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary.levels.map((l, i) => {
          const blockedBelow = summary.levels.slice(0, i).some((x) => !x.complete);
          return (
            <div
              key={l.levelId}
              className={cx(
                'rounded-lg border p-3',
                l.complete && !blockedBelow ? 'border-emerald-200 bg-emerald-50' : l.complete ? 'border-amber-200 bg-amber-50' : 'border-slate-200 bg-slate-50',
              )}
            >
              <div className="text-sm text-slate-600">{l.name}</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">
                {l.passed}
                <span className="text-base font-medium text-slate-500"> / {l.total} ข้อ</span>
              </div>
              <div className="mt-1 text-xs">
                {l.complete && !blockedBelow && <span className="text-emerald-700">ครบทุกข้อ</span>}
                {l.complete && blockedBelow && <span className="text-amber-700">ครบ แต่ระดับก่อนหน้ายังไม่ครบ</span>}
                {!l.complete && <span className="text-slate-500">ยังไม่ครบ</span>}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

export const levelTabLabel = (name: string, a: number, b: number) => (
  <span>
    {name} <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{a}/{b}</span>
  </span>
);

export const isSafeHttpUrl = (u: string) => /^https?:\/\//i.test(u);

export function OpenLink({ url }: { url: string }) {
  if (!url || !isSafeHttpUrl(url)) return <span className="text-sm text-slate-400">— ไม่ได้แนบลิงก์ —</span>;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex max-w-full items-center gap-1 rounded-lg border border-brand-600/40 bg-white px-3 py-1.5 text-sm font-medium text-brand-700 hover:bg-brand-50"
      title={url}
    >
      เปิดดูลิงก์หลักฐาน ↗<span className="hidden max-w-[22rem] truncate font-normal text-slate-500 md:inline">{url}</span>
    </a>
  );
}
