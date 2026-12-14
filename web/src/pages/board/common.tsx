import type { BoardRow } from '../../api';

/** Where a program is in the workflow, as committee set 3 filters it. */
export const PHASES: { id: string; label: string; test: (r: BoardRow) => boolean }[] = [
  { id: 'all', label: 'ทุกสถานะ', test: () => true },
  { id: 'draft', label: 'สถานศึกษายังไม่ส่ง', test: (r) => r.status === 'draft' },
  { id: 'l1_wait', label: 'รอกรรมการชุดที่ 1', test: (r) => r.status === 'submitted' && r.l1Marked === 0 },
  { id: 'l1_work', label: 'กรรมการชุดที่ 1 กำลังประเมิน', test: (r) => r.status === 'submitted' && r.l1Marked > 0 },
  { id: 'l1_done', label: 'กรรมการชุดที่ 1 ประเมินเสร็จแล้ว', test: (r) => r.status === 'approved_l1' || r.status === 'final_approved' },
  { id: 'l2_wait', label: 'รอกรรมการชุดที่ 2', test: (r) => r.status === 'approved_l1' && r.l2Marked === 0 },
  { id: 'l2_work', label: 'กรรมการชุดที่ 2 กำลังประเมิน', test: (r) => r.status === 'approved_l1' && r.l2Marked > 0 },
  { id: 'l2_done', label: 'กรรมการชุดที่ 2 ประเมินเสร็จแล้ว', test: (r) => r.status === 'final_approved' },
  { id: 'board_wait', label: 'รอมติ Board', test: (r) => r.status === 'final_approved' && r.boardLevelId === null },
  { id: 'board_done', label: 'มีมติ Board แล้ว', test: (r) => r.boardLevelId !== null },
];

/** Short workflow label for one program. */
export function phaseOf(r: BoardRow): { label: string; tone: string } {
  if (r.status === 'draft') return { label: 'สถานศึกษายังไม่ส่ง', tone: 'bg-slate-100 text-slate-700' };
  if (r.status === 'submitted')
    return r.l1Marked > 0 ? { label: 'ชุดที่ 1 กำลังประเมิน', tone: 'bg-sky-100 text-sky-800' } : { label: 'รอกรรมการชุดที่ 1', tone: 'bg-sky-50 text-sky-700' };
  if (r.status === 'approved_l1')
    return r.l2Marked > 0 ? { label: 'ชุดที่ 2 กำลังประเมิน', tone: 'bg-amber-100 text-amber-800' } : { label: 'รอกรรมการชุดที่ 2', tone: 'bg-amber-50 text-amber-700' };
  return r.boardLevelId !== null
    ? { label: 'มีมติ Board แล้ว', tone: 'bg-brand-100 text-brand-800' }
    : { label: 'ประเมินเสร็จ รอมติ Board', tone: 'bg-emerald-100 text-emerald-800' };
}

export function PhasePill({ r }: { r: BoardRow }) {
  const p = phaseOf(r);
  return <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap ${p.tone}`}>{p.label}</span>;
}

/** A4 print rules shared by the set-3 reports. */
export function PrintStyle({ landscape = true }: { landscape?: boolean }) {
  return (
    <style>{`@media print {
      .no-print { display: none !important }
      body { background: #fff !important; font-size: 12px }
      table { font-size: 11.5px } thead { display: table-header-group } tr { break-inside: avoid }
      .page-break { break-before: page }
      a { color: inherit !important; text-decoration: none !important }
      @page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm }
    }`}</style>
  );
}

export const nowTh = () => new Date().toLocaleString('th-TH', { dateStyle: 'long', timeStyle: 'short' });
