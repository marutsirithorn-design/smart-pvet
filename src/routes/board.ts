// กรรมการชุดที่ 3 (committee_3) และ admin: ภาพรวมทุกสถานศึกษา ผลชุดที่ 1/2 ข้อเสนอแนะชุดที่ 2 และบันทึกมติ Board
import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { approvalLogs, assessmentItems, assessments, auditLogs, eduLevels, levels, majors, users } from '../db/schema';
import { assessmentQuery, buildDetail, getAssessment, loadItems, nowSec, STATUS_LABEL, summarize } from '../lib/assessments';
import { loadCriteria } from '../lib/criteria';
import { getSettings, isOn } from '../lib/settings';
import { requireRole } from '../middleware/auth';
import type { AppEnv } from '../types';
import { BELOW_ALL_LEVELS } from '../utils/evaluator';

const board = new Hono<AppEnv>();
board.use('*', requireRole('committee_3', 'admin'));

type Db = AppEnv['Variables']['db'];
type Summary = { levelId: number; name: string; passed: number; total: number; complete: boolean }[];
const parse = (s: string | null): Summary | null => (s ? (JSON.parse(s) as Summary) : null);

async function levelList(db: Db) {
  return db.select({ id: levels.id, name: levels.name }).from(levels).orderBy(asc(levels.sortOrder), asc(levels.id));
}

/** Per-assessment progress counts for one round (one aggregate query). */
async function progress(db: Db, round: string) {
  const rows = await db
    .select({
      id: assessmentItems.assessmentId,
      links: sql<number>`sum(case when ${assessmentItems.evidenceUrl} <> '' then 1 else 0 end)`,
      l1: sql<number>`sum(case when ${assessmentItems.l1Result} is not null then 1 else 0 end)`,
      l2: sql<number>`sum(case when ${assessmentItems.l2Result} is not null then 1 else 0 end)`,
      l2c: sql<number>`sum(case when trim(${assessmentItems.l2Comment}) <> '' then 1 else 0 end)`,
    })
    .from(assessmentItems)
    .innerJoin(assessments, eq(assessments.id, assessmentItems.assessmentId))
    .where(eq(assessments.round, round))
    .groupBy(assessmentItems.assessmentId);
  return new Map(rows.map((r) => [r.id, { links: Number(r.links), l1: Number(r.l1), l2: Number(r.l2), l2c: Number(r.l2c) }]));
}

/** Every program of the round with set-1/set-2 results, progress and the Board decision. */
async function programRows(db: Db, round: string) {
  const [rows, extra, prog] = await Promise.all([
    assessmentQuery(db)
      .where(eq(assessments.round, round))
      .orderBy(asc(users.region), asc(users.province), asc(users.name), asc(eduLevels.sortOrder), asc(majors.name)),
    db
      .select({
        id: assessments.id,
        l1Name: assessments.l1LevelName,
        l1Sum: assessments.l1LevelSummary,
        l2Sum: assessments.levelSummary,
        boardLevelId: assessments.boardLevelId,
        boardLevelName: assessments.boardLevelName,
        boardNote: assessments.boardNote,
        boardAt: assessments.boardAt,
      })
      .from(assessments)
      .where(eq(assessments.round, round)),
    progress(db, round),
  ]);
  const ex = new Map(extra.map((r) => [r.id, r]));
  return rows.map((r) => {
    const x = ex.get(r.id)!;
    const p = prog.get(r.id) ?? { links: 0, l1: 0, l2: 0, l2c: 0 };
    const l1Done = r.status === 'approved_l1' || r.status === 'final_approved';
    return {
      id: r.id,
      schoolId: r.schoolId,
      schoolName: r.schoolName,
      province: r.province,
      region: r.region,
      eduLevelName: r.eduLevelName,
      categoryName: r.categoryName,
      occupationGroupName: r.occupationGroupName,
      majorCode: r.majorCode,
      majorName: r.majorName,
      status: r.status,
      statusLabel: STATUS_LABEL[r.status],
      submittedAt: r.submittedAt,
      l1At: r.l1At,
      l2At: r.l2At,
      links: p.links,
      l1Marked: p.l1,
      l2Marked: p.l2,
      l2Comments: p.l2c,
      // set-1 level once set 1 has confirmed; set-2 level while set 2 works and after the final approval
      l1LevelName: l1Done ? x.l1Name : null,
      l1Summary: l1Done ? parse(x.l1Sum) : null,
      l2LevelName: l1Done ? r.resultLevelName : null,
      l2Summary: l1Done ? parse(x.l2Sum) : null,
      boardLevelId: x.boardLevelId,
      boardLevelName: x.boardLevelName,
      boardNote: x.boardNote,
      boardAt: x.boardAt,
    };
  });
}

board.get('/overview', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const round = c.req.query('round') || s.round;
  const [rows, schools, lv, tree] = await Promise.all([
    programRows(db, round),
    db
      .select({ id: users.id, name: users.name, province: users.province, region: users.region })
      .from(users)
      .where(and(eq(users.role, 'school'), eq(users.isActive, true)))
      .orderBy(asc(users.region), asc(users.province), asc(users.name)),
    levelList(db),
    loadCriteria(db),
  ]);
  const totalSubs = tree.reduce((n, l) => n + l.criteria.reduce((m, cr) => m + cr.subs.length, 0), 0);
  const bySchool = new Map<string, typeof rows>();
  for (const r of rows) bySchool.set(r.schoolId, [...(bySchool.get(r.schoolId) ?? []), r]);
  // a school has finished entering data when it has at least one program and every program was submitted
  const schoolState = schools.map((sc) => {
    const ps = bySchool.get(sc.id) ?? [];
    const drafts = ps.filter((p) => p.status === 'draft').length;
    return { ...sc, programs: ps.length, drafts, done: ps.length > 0 && drafts === 0 };
  });
  const regions = new Map<string, { region: string; schools: number; done: number; programs: number; finals: number }>();
  for (const sc of schoolState) {
    const k = sc.region || '-';
    const g = regions.get(k) ?? { region: k, schools: 0, done: 0, programs: 0, finals: 0 };
    g.schools++;
    if (sc.done) g.done++;
    g.programs += sc.programs;
    g.finals += (bySchool.get(sc.id) ?? []).filter((p) => p.status === 'final_approved').length;
    regions.set(k, g);
  }
  const cnt = (f: (r: (typeof rows)[number]) => boolean) => rows.filter(f).length;
  const levelCounts = (key: 'l2LevelName' | 'boardLevelName', only: (r: (typeof rows)[number]) => boolean) =>
    [...lv.map((l) => l.name), BELOW_ALL_LEVELS].map((name) => ({ name, n: cnt((r) => only(r) && r[key] === name) }));
  return c.json({
    round,
    open: { school: isOn(s, 'school_open'), l1: isOn(s, 'l1_open'), l2: isOn(s, 'l2_open'), l3: isOn(s, 'l3_open') },
    totalSubs,
    schools: {
      total: schoolState.length,
      done: schoolState.filter((x) => x.done).length,
      partial: schoolState.filter((x) => x.programs > 0 && !x.done).length,
      none: schoolState.filter((x) => x.programs === 0).length,
    },
    programs: {
      total: rows.length,
      draft: cnt((r) => r.status === 'draft'),
      l1Waiting: cnt((r) => r.status === 'submitted' && r.l1Marked === 0),
      l1Working: cnt((r) => r.status === 'submitted' && r.l1Marked > 0),
      l2Waiting: cnt((r) => r.status === 'approved_l1' && r.l2Marked === 0),
      l2Working: cnt((r) => r.status === 'approved_l1' && r.l2Marked > 0),
      final: cnt((r) => r.status === 'final_approved'),
      withL2Comments: cnt((r) => r.l2Comments > 0),
      boardDecided: cnt((r) => r.status === 'final_approved' && r.boardLevelId !== null),
    },
    resultsL2: levelCounts('l2LevelName', (r) => r.status === 'final_approved'),
    resultsBoard: levelCounts('boardLevelName', (r) => r.status === 'final_approved' && r.boardLevelId !== null),
    regions: [...regions.values()],
    schoolsNotDone: schoolState.filter((x) => !x.done),
  });
});

board.get('/assessments', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const round = c.req.query('round') || s.round;
  const [rows, lv, tree] = await Promise.all([programRows(db, round), levelList(db), loadCriteria(db)]);
  return c.json({
    round,
    siteTitle: s.site_title,
    open: { l3: isOn(s, 'l3_open') },
    totalSubs: tree.reduce((n, l) => n + l.criteria.reduce((m, cr) => m + cr.subs.length, 0), 0),
    levels: lv,
    rows,
  });
});

/** Sub-items where committee set 2 wrote a comment (optionally one school / one program). */
board.get('/comments', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const round = c.req.query('round') || s.round;
  const schoolId = c.req.query('schoolId');
  const aid = Number(c.req.query('assessmentId') || 0);
  const conds = [eq(assessments.round, round), ne(assessments.status, 'draft'), sql`trim(${assessmentItems.l2Comment}) <> ''`];
  if (schoolId) conds.push(eq(assessments.schoolId, schoolId));
  if (aid) conds.push(eq(assessments.id, aid));
  const [items, tree] = await Promise.all([
    db
      .select({
        assessmentId: assessmentItems.assessmentId,
        subId: assessmentItems.subId,
        evidenceUrl: assessmentItems.evidenceUrl,
        l1Result: assessmentItems.l1Result,
        l1Comment: assessmentItems.l1Comment,
        l2Result: assessmentItems.l2Result,
        l2Comment: assessmentItems.l2Comment,
      })
      .from(assessmentItems)
      .innerJoin(assessments, eq(assessments.id, assessmentItems.assessmentId))
      .where(and(...conds)),
    loadCriteria(db),
  ]);
  const ids = new Set(items.map((i) => i.assessmentId));
  const rows = (await programRows(db, round)).filter((r) => ids.has(r.id));
  const where = new Map<number, { levelName: string; order: number; no: string; code: string; text: string }>();
  let order = 0;
  for (const l of tree)
    for (const cr of l.criteria)
      for (const sb of cr.subs) where.set(sb.id, { levelName: l.name, order: order++, no: cr.no, code: sb.code, text: sb.text || cr.title });
  return c.json({
    round,
    siteTitle: s.site_title,
    programs: rows.map((r) => ({
      ...r,
      items: items
        .filter((i) => i.assessmentId === r.id && where.has(i.subId))
        .map((i) => ({ ...where.get(i.subId)!, ...i }))
        .sort((a, b) => a.order - b.order),
    })),
  });
});

board.get('/assessments/:id{[0-9]+}', async (c) => {
  const db = c.var.db;
  const a = await getAssessment(db, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const s = await getSettings(db);
  const [tree, items, lv, extra, logs] = await Promise.all([
    loadCriteria(db),
    loadItems(db, a.id),
    levelList(db),
    db
      .select({ boardLevelId: assessments.boardLevelId, boardLevelName: assessments.boardLevelName, boardNote: assessments.boardNote, boardBy: assessments.boardBy, boardAt: assessments.boardAt })
      .from(assessments)
      .where(eq(assessments.id, a.id)),
    db.select().from(approvalLogs).where(eq(approvalLogs.assessmentId, a.id)).orderBy(asc(approvalLogs.id)),
  ]);
  const u = c.var.user!;
  const canDecide = a.status === 'final_approved' && (u.role === 'admin' || isOn(s, 'l3_open'));
  return c.json({
    assessment: { ...a, statusLabel: STATUS_LABEL[a.status] },
    board: extra[0],
    levelOptions: [...lv, { id: 0, name: BELOW_ALL_LEVELS }],
    canDecide,
    lockedReason: canDecide ? null : a.status !== 'final_approved' ? 'บันทึกมติ Board ได้เมื่อกรรมการชุดที่ 2 อนุมัติผลขั้นสุดท้ายแล้ว' : 'ระบบกรรมการชุดที่ 3 ปิดอยู่',
    levels: buildDetail(tree, items, { showL1: true, showL2: true }),
    summaryL1: summarize(tree, items, 1),
    summaryL2: summarize(tree, items, 2),
    logs,
  });
});

const DecisionBody = z.object({
  levelId: z.number().int().min(0).nullable(), // 0 = ไม่ผ่านเกณฑ์ระดับใด, null = withdraw the decision
  note: z.string().trim().max(3000).default(''),
});

/** Record (or withdraw) the Board decision for a program with a final set-2 result. */
board.post('/assessments/:id{[0-9]+}/decision', async (c) => {
  const db = c.var.db;
  const u = c.var.user!;
  const a = await getAssessment(db, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const p = DecisionBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: 'invalid_input', message: 'ข้อมูลไม่ถูกต้อง' }, 400);
  const s = await getSettings(db);
  if (u.role !== 'admin' && !isOn(s, 'l3_open')) return c.json({ error: 'system_closed', message: 'ระบบกรรมการชุดที่ 3 ปิดอยู่' }, 403);
  if (a.status !== 'final_approved') {
    return c.json({ error: 'not_editable', message: 'บันทึกมติ Board ได้เมื่อกรรมการชุดที่ 2 อนุมัติผลขั้นสุดท้ายแล้ว' }, 409);
  }
  let name: string | null = null;
  if (p.data.levelId === 0) name = BELOW_ALL_LEVELS;
  else if (p.data.levelId !== null) {
    const l = (await db.select({ name: levels.name }).from(levels).where(eq(levels.id, p.data.levelId)).limit(1))[0];
    if (!l) return c.json({ error: 'invalid_input', message: 'ไม่พบระดับนี้' }, 400);
    name = l.name;
  }
  const t = nowSec();
  const withdraw = p.data.levelId === null;
  const stmts = [
    db
      .update(assessments)
      .set({
        boardLevelId: p.data.levelId,
        boardLevelName: name,
        boardNote: withdraw ? '' : p.data.note,
        boardBy: withdraw ? null : u.id,
        boardAt: withdraw ? null : t,
      })
      .where(and(eq(assessments.id, a.id), eq(assessments.status, 'final_approved'))),
    db.insert(approvalLogs).values({
      assessmentId: a.id,
      actorId: u.id,
      action: 'board_decision',
      fromStatus: a.status,
      toStatus: a.status,
      remark: withdraw ? 'ยกเลิกมติ Board' : `มติ Board: ${name}${p.data.note ? ` — ${p.data.note}` : ''}`,
      createdAt: t,
    }),
  ];
  if (u.role === 'admin') stmts.push(db.insert(auditLogs).values({ actorId: u.id, action: 'board_decision', detail: JSON.stringify({ id: a.id, levelId: p.data.levelId }) }) as never);
  await db.batch(stmts as unknown as Parameters<Db['batch']>[0]);
  return c.json({ ok: true, boardLevelId: p.data.levelId, boardLevelName: name });
});

export default board;
