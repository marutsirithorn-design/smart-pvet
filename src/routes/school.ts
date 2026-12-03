// สถานศึกษา: จัดการสาขาวิชาที่ยื่นประเมิน ใส่ลิงก์หลักฐาน ส่งข้อมูล ดูผล
import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { approvalLogs, assessmentItems, assessments, categories, eduLevels, majors } from '../db/schema';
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
/** The school may edit links, (re)submit or delete while the school system is open and set 1 has not approved yet. */
const SCHOOL_EDITABLE = ['draft', 'submitted'] as const;
const isSchoolEditable = (status: string) => (SCHOOL_EDITABLE as readonly string[]).includes(status);
const locked = { error: 'locked', message: 'กรรมการยืนยันผลแล้ว แก้ไขไม่ได้' } as const;

/** Dropdown data: ระดับชั้น -> ประเภทวิชา -> สาขาวิชา */
school.get('/options', async (c) => {
  const db = c.var.db;
  const [edu, cat, maj] = await db.batch([
    db.select().from(eduLevels).orderBy(asc(eduLevels.sortOrder), asc(eduLevels.name)),
    db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select().from(majors).orderBy(asc(majors.sortOrder), asc(majors.name)),
  ]);
  return c.json({
    eduLevels: edu.map((e) => ({ id: e.id, name: e.name })),
    categories: cat.map((x) => ({ id: x.id, name: x.name })),
    majors: maj.map((m) => ({ id: m.id, eduLevelId: m.eduLevelId, categoryId: m.categoryId, code: m.code, name: m.name })),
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
      majorCode: r.majorCode,
      majorName: r.majorName,
      status: r.status,
      statusLabel: STATUS_LABEL[r.status],
      links: linkCount.get(r.id) ?? 0,
      submittedAt: r.submittedAt,
      resultLevelName: showResult && r.status === 'final_approved' ? r.resultLevelName : null,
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
  return c.json({
    assessment: { ...a, statusLabel: STATUS_LABEL[a.status], resultLevelName: showL2 ? a.resultLevelName : null },
    open,
    editable: open && isSchoolEditable(a.status),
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
  if (!isSchoolEditable(a.status)) return c.json(locked, 409);
  const p = SaveEvidenceBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) {
    const bad = p.error.issues.find((i) => i.path.includes('url'));
    return c.json({ error: 'invalid_input', message: bad?.message ?? 'ข้อมูลไม่ถูกต้อง', issues: p.error.issues }, 400);
  }
  const valid = new Set(allSubIds(await loadCriteria(db)));
  const existing = await loadItems(db, a.id);
  const t = nowSec();
  const seen = new Set<number>();
  const stmts = [];
  let cleared = 0;
  for (const it of p.data.items) {
    if (!valid.has(it.subId) || seen.has(it.subId)) continue;
    seen.add(it.subId);
    const old = existing.get(it.subId);
    // a changed link invalidates any set-1 mark already made on it
    const reset = old && old.evidenceUrl !== it.url && (old.l1Result !== null || old.l1Comment !== '');
    if (reset) cleared++;
    const set = reset
      ? { evidenceUrl: it.url, updatedAt: t, l1Result: null, l1Comment: '', l1By: null }
      : { evidenceUrl: it.url, updatedAt: t };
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
    db
      .update(assessments)
      .set({ updatedAt: t })
      .where(and(eq(assessments.id, a.id), inArray(assessments.status, [...SCHOOL_EDITABLE]))),
  ] as unknown as Parameters<typeof db.batch>[0]);
  return c.json({ ok: true, saved: stmts.length, clearedReviewMarks: cleared });
});

school.post('/assessments/:id{[0-9]+}/submit', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  if (!isOn(s, 'school_open')) return c.json(closed, 403);
  const a = await own(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  if (!isSchoolEditable(a.status)) return c.json(locked, 409);
  const items = await loadItems(db, a.id);
  const links = [...items.values()].filter((i) => i.evidenceUrl !== '').length;
  if (links === 0) return c.json({ error: 'no_evidence', message: 'ยังไม่ได้แนบลิงก์หลักฐาน' }, 400);
  const t = nowSec();
  const [upd] = await db.batch([
    db
      .update(assessments)
      .set({ status: 'submitted', submittedAt: t, updatedAt: t })
      .where(and(eq(assessments.id, a.id), inArray(assessments.status, [...SCHOOL_EDITABLE])))
      .returning({ id: assessments.id }),
    logTransitionStmt(db, { assessmentId: a.id, actorId: c.var.user!.id, action: 'submit', from: a.status, to: 'submitted', at: t }),
  ]);
  if (!upd.length) return c.json(locked, 409);
  return c.json({ ok: true, status: 'submitted', resubmitted: a.status === 'submitted' });
});

/** Delete a program (and its links) while the school may still edit it. */
school.post('/assessments/:id{[0-9]+}/delete', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  if (!isOn(s, 'school_open')) return c.json(closed, 403);
  const a = await own(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  if (!isSchoolEditable(a.status)) return c.json(locked, 409);
  await db.batch([
    db.delete(approvalLogs).where(eq(approvalLogs.assessmentId, a.id)),
    db.delete(assessmentItems).where(eq(assessmentItems.assessmentId, a.id)),
    db.delete(assessments).where(and(eq(assessments.id, a.id), inArray(assessments.status, [...SCHOOL_EDITABLE]))),
  ]);
  return c.json({ ok: true });
});

export default school;
