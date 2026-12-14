import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import type { BoardList as BoardListData, BoardRow } from '../../api';
import { useLoad } from '../../components/admin';
import { Alert, Button, Card, cx, inputCls, LevelBadge, Loading, PageHeader } from '../../components/ui';
import { nowTh, PHASES, PhasePill, PrintStyle } from './common';

const BELOW = 'ไม่ผ่านเกณฑ์ระดับใด';

export default function BoardList() {
  const { data, error } = useLoad<BoardListData>('/api/board/assessments');
  const [sp, setSp] = useSearchParams();
  // filters live in state (instant UI) and are mirrored to the URL (shareable, back button)
  const fromUrl = (p: URLSearchParams) => ({
    phase: p.get('phase') ?? 'all',
    comments: p.get('comments') === '1',
    q: p.get('q') ?? '',
    region: p.get('region') ?? '',
    edu: p.get('edu') ?? '',
  });
  const [f, setF] = useState(() => fromUrl(sp));
  const spKey = sp.toString();
  useEffect(() => {
    setF(fromUrl(new URLSearchParams(spKey)));
  }, [spKey]);
  const { phase, comments: onlyComments, q, region, edu } = f;
  const set = (k: 'phase' | 'comments' | 'q' | 'region' | 'edu', v: string) => {
    const next = { ...f, [k]: k === 'comments' ? v === '1' : v || (k === 'phase' ? 'all' : '') };
    setF(next);
    const n = new URLSearchParams();
    if (next.phase !== 'all') n.set('phase', next.phase);
    if (next.comments) n.set('comments', '1');
    for (const key of ['q', 'region', 'edu'] as const) if (next[key]) n.set(key, next[key]);
    setSp(n, { replace: true });
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const f = PHASES.find((p) => p.id === phase) ?? PHASES[0];
    const needle = q.trim().toLowerCase();
    return data.rows.filter(
      (r) =>
        f.test(r) &&
        (!onlyComments || r.l2Comments > 0) &&
        (!region || r.region === region) &&
        (!edu || r.eduLevelName === edu) &&
        (!needle || [r.schoolId, r.schoolName, r.province, r.majorName, r.majorCode].some((x) => (x ?? '').toLowerCase().includes(needle))),
    );
  }, [data, phase, onlyComments, q, region, edu]);

  // ?print=1 (from the dashboard button) opens the print dialog once the data is on screen
  const printed = useRef(false);
  useEffect(() => {
    if (data && sp.get('print') === '1' && !printed.current) {
      printed.current = true;
      setTimeout(() => window.print(), 300);
    }
  }, [data, sp]);

  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) return <Loading />;
  const regions = [...new Set(data.rows.map((r) => r.region ?? '').filter(Boolean))].sort();
  const edus = [...new Set(data.rows.map((r) => r.eduLevelName))];
  const phaseLabel = (PHASES.find((p) => p.id === phase) ?? PHASES[0]).label;
  const filterText = [phaseLabel, onlyComments && 'เฉพาะที่ชุดที่ 2 มีข้อเสนอแนะ', region && `ภาค${region}`, edu, q && `ค้นหา "${q}"`].filter(Boolean).join(' · ');
  const levelNames = [...data.levels.map((l) => l.name), BELOW];
  const count = (key: 'l2LevelName' | 'boardLevelName', name: string) => rows.filter((r) => r.status === 'final_approved' && r[key] === name).length;
  const schools = new Set(rows.map((r) => r.schoolId)).size;

  return (
    <div>
      <PrintStyle />
      <div className="no-print">
        <PageHeader
          title="ผลการประเมินรายสาขาวิชา"
          subtitle={`รอบการประเมิน ${data.round} · ผลของกรรมการชุดที่ 1 และชุดที่ 2`}
          actions={<Button onClick={() => window.print()}>พิมพ์รายงานสำหรับ Board / บันทึกเป็น PDF</Button>}
        />
        <Card className="mb-4 p-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
            <label className="block lg:col-span-2">
              <span className="mb-1 block text-sm font-medium text-slate-700">สถานะ / ขั้นตอน</span>
              <select className={inputCls} value={phase} onChange={(e) => set('phase', e.target.value)}>
                {PHASES.map((p) => <option key={p.id} value={p.id}>{p.label} ({data.rows.filter(p.test).length})</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">ภาค</span>
              <select className={inputCls} value={region} onChange={(e) => set('region', e.target.value)}>
                <option value="">ทุกภาค</option>
                {regions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">หลักสูตร</span>
              <select className={inputCls} value={edu} onChange={(e) => set('edu', e.target.value)}>
                <option value="">ทุกหลักสูตร</option>
                {edus.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-sm font-medium text-slate-700">ค้นหา</span>
              <input type="search" className={inputCls} placeholder="รหัส / ชื่อสถานศึกษา / จังหวัด / สาขา" value={q} onChange={(e) => set('q', e.target.value)} />
            </label>
          </div>
          <label className="mt-3 flex w-fit items-center gap-2 text-[15px]">
            <input type="checkbox" checked={onlyComments} onChange={(e) => set('comments', e.target.checked ? '1' : '')} />
            เฉพาะสาขาที่กรรมการชุดที่ 2 มีข้อเสนอแนะ
          </label>
        </Card>
      </div>

      {/* print header */}
      <div className="hidden print:block">
        <h1 className="text-xl font-bold">สรุปผลการประเมิน Smart Pvet รอบ {data.round} เพื่อพิจารณาของคณะกรรมการ (Board)</h1>
        <p className="mb-3 text-slate-600">{data.siteTitle} · ข้อมูล ณ {nowTh()} · {filterText}</p>
      </div>

      <div className="mb-4 grid gap-4 md:grid-cols-[auto_1fr] print:grid-cols-[auto_1fr]">
        <table className="border border-slate-300 bg-white text-[14px]">
          <thead className="bg-brand-50">
            <tr><th className="px-3 py-1.5 text-left">ระดับ (เฉพาะที่ประเมินเสร็จ)</th><th className="px-3 py-1.5 text-right">ผลชุดที่ 2</th><th className="px-3 py-1.5 text-right">มติ Board</th></tr>
          </thead>
          <tbody>
            {levelNames.map((n) => (
              <tr key={n} className="border-t border-slate-200"><td className="px-3 py-1">{n}</td><td className="px-3 py-1 text-right">{count('l2LevelName', n)}</td><td className="px-3 py-1 text-right">{count('boardLevelName', n)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="self-end text-[15px] text-slate-600">
          แสดง <b>{rows.length}</b> สาขา จาก <b>{schools}</b> สถานศึกษา
          <span className="no-print"> · ตัวกรอง: {filterText}</span>
        </div>
      </div>

      {rows.length === 0 ? (
        <Card className="p-8 text-center text-slate-500">ไม่มีรายการตามตัวกรองนี้</Card>
      ) : (
        <Card className="overflow-x-auto print:overflow-visible print:border-0 print:shadow-none">
          <table className="w-full text-[14px]">
            <thead className="bg-slate-50 text-left print:bg-slate-100">
              <tr className="border-b border-slate-300">
                <th className="px-2 py-2">#</th>
                <th className="min-w-48 px-2 py-2">สถานศึกษา</th>
                <th className="min-w-36 px-2 py-2">สาขาวิชา</th>
                <th className="px-2 py-2">ขั้นตอน</th>
                {data.levels.map((l) => <th key={l.id} className="px-2 py-2 text-center whitespace-nowrap">{l.name.replace('ระดับ', '')}<div className="text-[11px] font-normal text-slate-500">ชุด 2 ผ่าน/ข้อ</div></th>)}
                <th className="px-2 py-2 whitespace-nowrap">ระดับ ชุดที่ 1</th>
                <th className="px-2 py-2 whitespace-nowrap">ระดับ ชุดที่ 2</th>
                <th className="px-2 py-2 text-center whitespace-nowrap">ข้อเสนอแนะ<br />ชุดที่ 2</th>
                <th className="px-2 py-2 whitespace-nowrap">มติ Board</th>
                <th className="no-print px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => <Row key={r.id} r={r} i={i} levels={data.levels} />)}
            </tbody>
          </table>
        </Card>
      )}

    </div>
  );
}

function Row({ r, i, levels }: { r: BoardRow; i: number; levels: { id: number; name: string }[] }) {
  return (
    <tr className={cx('border-b border-slate-200 align-top', i % 2 === 1 && 'bg-slate-50/50')}>
      <td className="px-2 py-2 text-slate-500">{i + 1}</td>
      <td className="px-2 py-2">
        <div className="font-medium">{r.schoolName}</div>
        <div className="text-xs text-slate-500">{r.schoolId} · {r.province}</div>
      </td>
      <td className="px-2 py-2">
        {r.majorCode && <span className="text-slate-500">{r.majorCode} </span>}{r.majorName}
        <div className="text-xs text-slate-500">{r.eduLevelName}</div>
      </td>
      <td className="px-2 py-2"><PhasePill r={r} /></td>
      {levels.map((l) => {
        const x = r.l2Summary?.find((y) => y.levelId === l.id);
        return <td key={l.id} className={cx('px-2 py-2 text-center whitespace-nowrap', x?.complete && 'font-semibold text-emerald-700')}>{x ? `${x.passed}/${x.total}` : '-'}</td>;
      })}
      <td className="px-2 py-2">{r.l1LevelName ? <LevelBadge name={r.l1LevelName} /> : <span className="text-slate-400">-</span>}</td>
      <td className="px-2 py-2">{r.status === 'final_approved' ? <LevelBadge name={r.l2LevelName} /> : r.l2LevelName ? <span className="text-sm text-slate-500">{r.l2LevelName} (ยังไม่ยืนยัน)</span> : <span className="text-slate-400">-</span>}</td>
      <td className="px-2 py-2 text-center">
        {r.l2Comments > 0 ? (
          <Link to={`/board/comments?assessmentId=${r.id}`} className="font-medium text-brand-700 hover:underline">{r.l2Comments} ข้อ</Link>
        ) : (
          <span className="text-slate-400">-</span>
        )}
      </td>
      <td className="px-2 py-2">
        {r.boardLevelName ? (
          <>
            <LevelBadge name={r.boardLevelName} />
            {r.boardNote && <div className="mt-1 max-w-56 text-xs text-slate-600">{r.boardNote}</div>}
          </>
        ) : (
          <span className="hidden print:inline-block print:w-32 print:border-b print:border-dotted print:border-slate-500">&nbsp;</span>
        )}
      </td>
      <td className="no-print px-2 py-2 text-right">
        <Link to={`/board/${r.id}`} className="inline-flex rounded-lg border border-brand-600/40 px-3 py-1 text-sm font-medium whitespace-nowrap text-brand-700 hover:bg-brand-50">
          {r.status === 'final_approved' ? 'ดู / บันทึกมติ' : 'ดูผล'}
        </Link>
      </td>
    </tr>
  );
}
