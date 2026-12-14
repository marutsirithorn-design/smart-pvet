// สถานศึกษา: จัดการสาขาวิชาที่ยื่นประเมิน ใส่ลิงก์หลักฐาน ส่งข้อมูล ดูผล
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { approvalLogs, assessmentItems, assessments, categories, eduLevels, majors, occupationGroups } from '../db/schema';
import {
  assessmentQuery,
  buildDetail,
  getAssessment,
  loadItems,
  logTransitionStmt,
  nowSec,
  STATUS_LABEL,
  summarize,
} from '../lib/assessments';
import { allSubIds, loadCriteria } from '../lib/criteria';
import { getSettings, isOn } from '../lib/settings';
import { requireRole } from '../middleware/auth';
import type { AppEnv } from '../types';
import { CreateAssessmentBody, SaveEvidenceBody } from '../utils/validation';

const school = new Hono<AppEnv>();
school.use('*', requireRole('school'));

const closed = { error: 'system_closed', message: 'ระบบสถานศึกษาปิดอยู่ในขณะนี้' } as const;
// Owner rule: the school may edit links, (re-)submit and delete whenever the school system is open.
// Committees can only score while the school system is closed (enforced in routes/review.ts),
// so links never change under a committee's feet.
const SUBMITTABLE = ['draft', 'submitted'] as const;
const locked = { error: 'locked', message: 'รายการนี้ผ่านการตรวจแล้ว ส่งซ้ำไม่ได้' } as const;

/** Dropdown data: หลักสูตร -> ประเภทวิชา -> กลุ่มอาชีพ -> สาขาวิชา */
school.get('/options', async (c) => {
  const db = c.var.db;
  const [edu, cat, grp, maj] = await db.batch([
    db.select().from(eduLevels).orderBy(asc(eduLevels.sortOrder), asc(eduLevels.name)),
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select().from(occupationGroups).orderBy(asc(occupationGroups.sortOrder), asc(occupationGroups.name)),
    db.select().from(majors).orderBy(asc(majors.sortOrder), asc(majors.name)),
  ]);
  return c.json({
    eduLevels: edu.map((e) => ({ id: e.id, name: e.name })),
    categories: cat.map((x) => ({ id: x.id, name: x.name })),
    occupationGroups: grp.map((x) => ({ id: x.id, name: x.name })),
    majors: maj.map((m) => ({ id: m.id, eduLevelId: m.eduLevelId, categoryId: m.categoryId, occupationGroupId: m.occupationGroupId, code: m.code, name: m.name })),
  });
});

/** My programs in the current round. */
school.get('/assessments', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const me = c.var.user!;
  const rows = await assessmentQuery(db)
    .where(and(eq(assessments.schoolId, me.id), eq(assessments.round, s.round)))
    .orderBy(asc(eduLevels.sortOrder), asc(categories.sortOrder), asc(majors.name));
  const counts = await db
    .select({ id: assessmentItems.assessmentId, n: sql<number>`count(*)` })
    .from(assessmentItems)
    .innerJoin(assessments, eq(assessments.id, assessmentItems.assessmentId))
    .where(and(eq(assessments.schoolId, me.id), ne(assessmentItems.evidenceUrl, '')))
    .groupBy(assessmentItems.assessmentId);
  const linkCount = new Map(counts.map((r) => [r.id, Number(r.n)]));
  const boardRows = await db
    .select({ id: assessments.id, name: assessments.boardLevelName })
    .from(assessments)
    .where(and(eq(assessments.schoolId, me.id), eq(assessments.round, s.round)));
  const boardBy = new Map(boardRows.map((r) => [r.id, r.name]));
  const totalSubs = (await loadCriteria(db)).reduce((n, l) => n + l.criteria.reduce((m, cr) => m + cr.subs.length, 0), 0);
  const showResult = isOn(s, 'results_published');
  return c.json({
    round: s.round,
    open: isOn(s, 'school_open'),
    totalSubs,
    assessments: rows.map((r) => ({
      id: r.id,
      eduLevelName: r.eduLevelName,
      categoryName: r.categoryName,
      occupationGroupName: r.occupationGroupName,
      majorCode: r.majorCode,
      majorName: r.majorName,
      status: r.status,
      statusLabel: STATUS_LABEL[r.status],
      links: linkCount.get(r.id) ?? 0,
      submittedAt: r.submittedAt,
      resultLevelName: showResult && r.status === 'final_approved' ? r.resultLevelName : null,
      boardLevelName: showResult && r.status === 'final_approved' ? (boardBy.get(r.id) ?? null) : null,
    })),
  });
});

school.post('/assessments', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  if (!isOn(s, 'school_open')) return c.json(closed, 403);
  const p = CreateAssessmentBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: 'invalid_input' }, 400);
  const me = c.var.user!;
  const major = (await db.select({ id: majors.id }).from(majors).where(eq(majors.id, p.data.majorId)).limit(1))[0];
  if (!major) return c.json({ error: 'invalid_major', message: 'ไม่พบสาขาวิชานี้' }, 400);
  const res = await db
    .insert(assessments)
    .values({ schoolId: me.id, round: s.round, majorId: major.id, status: 'draft' })
    .onConflictDoNothing()
    .returning({ id: assessments.id });
  if (!res.length) return c.json({ error: 'duplicate', message: 'เพิ่มสาขาวิชานี้ไว้แล้ว' }, 409);
  return c.json({ id: res[0].id }, 201);
});

/** Load an assessment owned by the current school, or null. */
async function own(c: Context<AppEnv>, id: number) {
  const a = await getAssessment(c.var.db, id);
  return a && a.schoolId === c.var.user!.id ? a : null;
}

school.get('/assessments/:id{[0-9]+}', async (c) => {
  const db = c.var.db;
  const a = await own(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const s = await getSettings(db);
  const open = isOn(s, 'school_open');
  const done = a.status === 'final_approved';
  const tree = await loadCriteria(db);
  const items = await loadItems(db, a.id);
  // Results/comments are visible only after the final approval and once the admin publishes results.
  const showL2 = done && isOn(s, 'results_published');
  const showL1 = showL2 && s.show_l1_to_school === '1';
  const boardLevelName = showL2
    ? ((await db.select({ n: assessments.boardLevelName }).from(assessments).where(eq(assessments.id, a.id)))[0]?.n ?? null)
    : null;
  return c.json({
    assessment: { ...a, statusLabel: STATUS_LABEL[a.status], resultLevelName: showL2 ? a.resultLevelName : null, boardLevelName },
    open,
    editable: open,
    levels: buildDetail(tree, items, { showL1, showL2 }),
    summary: showL2 ? summarize(tree, items, 2) : null,
  });
});

school.post('/assessments/:id{[0-9]+}/evidence', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  if (!isOn(s, 'school_open')) return c.json(closed, 403);
  const a = await own(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const p = SaveEvidenceBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) {
    const bad = p.error.issues.find((i) => i.path.includes('url'));
    return c.json({ error: 'invalid_input', message: bad?.message ?? 'ข้อมูลไม่ถูกต้อง', issues: p.error.issues }, 400);
  }
  const valid = new Set(allSubIds(await loadCriteria(db)));
  const t = nowSec();
  const seen = new Set<number>();
  const stmts = [];
  for (const it of p.data.items) {
    if (!valid.has(it.subId) || seen.has(it.subId)) continue;
    seen.add(it.subId);
    const set = { evidenceUrl: it.url, updatedAt: t };
    stmts.push(
      db
        .insert(assessmentItems)
        .values({ assessmentId: a.id, subId: it.subId, evidenceUrl: it.url, updatedAt: t })
        .onConflictDoUpdate({ target: [assessmentItems.assessmentId, assessmentItems.subId], set }),
    );
  }
  // one round-trip
  await db.batch([
    ...stmts,
    db.update(assessments).set({ updatedAt: t }).where(eq(assessments.id, a.id)),
  ] as unknown as Parameters<typeof db.batch>[0]);
  return c.json({ ok: true, saved: stmts.length });
});

school.post('/assessments/:id{[0-9]+}/submit', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  if (!isOn(s, 'school_open')) return c.json(closed, 403);
  const a = await own(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  if (!(SUBMITTABLE as readonly string[]).includes(a.status)) return c.json(locked, 409);
  const items = await loadItems(db, a.id);
  const links = [...items.values()].filter((i) => i.evidenceUrl !== '').length;
  if (links === 0) return c.json({ error: 'no_evidence', message: 'ยังไม่ได้แนบลิงก์หลักฐาน' }, 400);
  const t = nowSec();
  const [upd] = await db.batch([
    db
      .update(assessments)
      .set({ status: 'submitted', submittedAt: t, updatedAt: t })
      .where(and(eq(assessments.id, a.id), inArray(assessments.status, [...SUBMITTABLE])))
      .returning({ id: assessments.id }),
    logTransitionStmt(db, { assessmentId: a.id, actorId: c.var.user!.id, action: 'submit', from: a.status, to: 'submitted', at: t }),
  ]);
  if (!upd.length) return c.json(locked, 409);
  return c.json({ ok: true, status: 'submitted', resubmitted: a.status === 'submitted' });
});

/** Delete a program (and its links) while the school system is open. */
school.post('/assessments/:id{[0-9]+}/delete', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  if (!isOn(s, 'school_open')) return c.json(closed, 403);
  const a = await own(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  await db.batch([
    db.delete(approvalLogs).where(eq(approvalLogs.assessmentId, a.id)),
    db.delete(assessmentItems).where(eq(assessmentItems.assessmentId, a.id)),
    db.delete(assessments).where(eq(assessments.id, a.id)),
  ]);
  return c.json({ ok: true });
});

export default school;
