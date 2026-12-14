// กรรมการชุดที่ 1 (reviewer_1), ชุดที่ 2 (approver_2) และ admin: รายการที่ต้องตรวจ บันทึกผลทีละข้อ ยืนยันผล
import { and, asc, eq, inArray, like, ne, or, sql, type SQL } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { assessmentItems, assessments, assignments, eduLevels, majors, users } from '../db/schema';
import {
  type AssessmentRow,
  assessmentQuery,
  buildDetail,
  canReview,
  getAssessment,
  loadItems,
  logTransitionStmt,
  nowSec,
  type Stage,
  STATUS_LABEL,
  storeL1Stmt,
  storeResultStmt,
  summarize,
} from '../lib/assessments';
import { allSubIds, loadCriteria } from '../lib/criteria';
import { getSettings, isOn, type Settings } from '../lib/settings';
import { requireRole } from '../middleware/auth';
import type { AppEnv, SessionUser } from '../types';
import { ApproveBody, SaveMarksBody } from '../utils/validation';

const review = new Hono<AppEnv>();
review.use('*', requireRole('reviewer_1', 'approver_2', 'admin'));

type Batch = Parameters<AppEnv['Variables']['db']['batch']>[0];
const STATUSES = ['draft', 'submitted', 'approved_l1', 'final_approved'] as const;

/** Which stage (1 = set 1, 2 = set 2) this user may write now, or the reason they cannot. */
function writableStage(u: SessionUser, a: AssessmentRow, s: Settings): { stage: Stage } | { error: string; message: string } {
  const admin = u.role === 'admin';
  // Owner rule: committees (and admin acting as one) score only after the school system is closed,
  // so evidence links cannot change during review.
  if (isOn(s, 'school_open')) {
    return { error: 'school_open', message: 'ต้องปิดระบบสถานศึกษาก่อน กรรมการจึงจะบันทึกผลได้' };
  }
  if (a.status === 'submitted' && (admin || u.role === 'reviewer_1')) {
    if (!admin && !isOn(s, 'l1_open')) return { error: 'system_closed', message: 'ระบบกรรมการชุดที่ 1 ปิดอยู่' };
    return { stage: 1 };
  }
  if (a.status === 'approved_l1' && (admin || u.role === 'approver_2')) {
    if (!admin && !isOn(s, 'l2_open')) return { error: 'system_closed', message: 'ระบบกรรมการชุดที่ 2 ปิดอยู่' };
    return { stage: 2 };
  }
  return { error: 'not_editable', message: 'รายการนี้ไม่อยู่ในขั้นที่คุณบันทึกผลได้' };
}

/** Load an assessment the current user may see (assignment check), or null. */
async function visible(c: Context<AppEnv>, id: number) {
  const a = await getAssessment(c.var.db, id);
  if (!a) return null;
  const u = c.var.user!;
  if (a.status === 'draft' && u.role !== 'admin') return null;
  return (await canReview(c.var.db, u, a.schoolId)) ? a : null;
}

review.get('/assessments', async (c) => {
  const db = c.var.db;
  const u = c.var.user!;
  const s = await getSettings(db);
  const round = c.req.query('round') || s.round;
  const status = c.req.query('status');
  const q = (c.req.query('q') ?? '').trim();
  const conds: SQL[] = [eq(assessments.round, round)];
  if (u.role !== 'admin') {
    conds.push(ne(assessments.status, 'draft'));
    conds.push(
      inArray(
        assessments.schoolId,
        db.select({ id: assignments.schoolId }).from(assignments).where(eq(assignments.userId, u.id)),
      ),
    );
  }
  if (status && (STATUSES as readonly string[]).includes(status)) conds.push(eq(assessments.status, status as (typeof STATUSES)[number]));
  if (q) {
    const pat = `%${q}%`;
    conds.push(or(like(users.id, pat), like(users.name, pat), like(users.province, pat), like(majors.name, pat))!);
  }
  const rows = await assessmentQuery(db)
    .where(and(...conds))
    .orderBy(asc(users.region), asc(users.province), asc(users.name), asc(eduLevels.sortOrder), asc(majors.name));
  const todoStatus = u.role === 'reviewer_1' ? 'submitted' : u.role === 'approver_2' ? 'approved_l1' : null;
  const counts: Record<string, number> = {};
  for (const r of rows) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return c.json({
    round,
    open: { l1: isOn(s, 'l1_open'), l2: isOn(s, 'l2_open') },
    todoStatus,
    counts,
    assessments: rows.map((r) => ({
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
      resultLevelName: r.status === 'final_approved' ? r.resultLevelName : null,
      submittedAt: r.submittedAt,
    })),
  });
});

review.get('/assessments/:id{[0-9]+}', async (c) => {
  const db = c.var.db;
  const u = c.var.user!;
  const a = await visible(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const s = await getSettings(db);
  const tree = await loadCriteria(db);
  const items = await loadItems(db, a.id);
  const w = writableStage(u, a, s);
  const showL2 = u.role !== 'reviewer_1' || a.status === 'final_approved';
  return c.json({
    assessment: { ...a, statusLabel: STATUS_LABEL[a.status] },
    editableStage: 'stage' in w ? w.stage : null,
    lockedReason: 'stage' in w ? null : w.message,
    levels: buildDetail(tree, items, { showL1: true, showL2 }),
    summaryL1: summarize(tree, items, 1),
    summaryL2: showL2 ? summarize(tree, items, 2) : null,
  });
});

/** Save marks/comments for some sub-items (any number, one batch). */
review.post('/assessments/:id{[0-9]+}/marks', async (c) => {
  const db = c.var.db;
  const u = c.var.user!;
  const a = await visible(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const w = writableStage(u, a, await getSettings(db));
  if (!('stage' in w)) return c.json(w, w.error === 'not_editable' ? 409 : 403);
  const p = SaveMarksBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return c.json({ error: 'invalid_input', message: 'ข้อมูลไม่ถูกต้อง', issues: p.error.issues }, 400);
  const tree = await loadCriteria(db);
  const valid = new Set(allSubIds(tree));
  const t = nowSec();
  const fields = (r: 'yes' | 'no' | null, cm: string) =>
    w.stage === 1
      ? { l1Result: r, l1Comment: cm, l1By: u.id, updatedAt: t }
      : { l2Result: r, l2Comment: cm, l2By: u.id, updatedAt: t };
  const seen = new Set<number>();
  const stmts = [];
  for (const it of p.data.items) {
    if (!valid.has(it.subId) || seen.has(it.subId)) continue;
    seen.add(it.subId);
    stmts.push(
      db
        .insert(assessmentItems)
        .values({ assessmentId: a.id, subId: it.subId, ...fields(it.result, it.comment) })
        .onConflictDoUpdate({ target: [assessmentItems.assessmentId, assessmentItems.subId], set: fields(it.result, it.comment) }),
    );
  }
  if (!stmts.length) return c.json({ error: 'invalid_input', message: 'ไม่พบข้อย่อยที่ระบุ' }, 400);
  await db.batch(stmts as unknown as Batch);
  const items = await loadItems(db, a.id);
  const summary = summarize(tree, items, w.stage);
  await (w.stage === 2 ? storeResultStmt(db, a.id, summary) : storeL1Stmt(db, a.id, summary));
  return c.json({ ok: true, saved: stmts.length, stage: w.stage, summary });
});

/** approver_2: copy set-1 marks/comments into set-2 for sub-items set 2 has not marked yet. */
review.post('/assessments/:id{[0-9]+}/copy-l1', async (c) => {
  const db = c.var.db;
  const u = c.var.user!;
  const a = await visible(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const w = writableStage(u, a, await getSettings(db));
  if (!('stage' in w)) return c.json(w, w.error === 'not_editable' ? 409 : 403);
  if (w.stage !== 2) return c.json({ error: 'not_editable', message: 'คัดลอกได้เฉพาะขั้นกรรมการชุดที่ 2' }, 409);
  const t = nowSec();
  const res = await db
    .update(assessmentItems)
    .set({ l2Result: sql`${assessmentItems.l1Result}`, l2Comment: sql`${assessmentItems.l1Comment}`, l2By: u.id, updatedAt: t })
    .where(and(eq(assessmentItems.assessmentId, a.id), sql`${assessmentItems.l2Result} IS NULL`, sql`${assessmentItems.l1Result} IS NOT NULL`))
    .returning({ subId: assessmentItems.subId });
  const tree = await loadCriteria(db);
  const summary = summarize(tree, await loadItems(db, a.id), 2);
  await storeResultStmt(db, a.id, summary);
  return c.json({ ok: true, copied: res.length, summary });
});

/**
 * Confirm the current stage: set 1 -> approved_l1, set 2 -> final_approved.
 * Every sub-item that has a link must be marked; unmarked sub-items without a link become 'no'.
 */
review.post('/assessments/:id{[0-9]+}/approve', async (c) => {
  const db = c.var.db;
  const u = c.var.user!;
  const a = await visible(c, Number(c.req.param('id')));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const w = writableStage(u, a, await getSettings(db));
  if (!('stage' in w)) return c.json(w, w.error === 'not_editable' ? 409 : 403);
  const p = ApproveBody.safeParse(await c.req.json().catch(() => ({})));
  if (!p.success) return c.json({ error: 'invalid_input' }, 400);
  const stage = w.stage;
  const tree = await loadCriteria(db);
  const items = await loadItems(db, a.id);
  const t = nowSec();
  const missing: { subId: number; no: string; code: string }[] = [];
  const fill = [];
  for (const l of tree)
    for (const cr of l.criteria)
      for (const sb of cr.subs) {
        const it = items.get(sb.id);
        const mark = stage === 1 ? it?.l1Result : it?.l2Result;
        if (mark) continue;
        if (it?.evidenceUrl) {
          missing.push({ subId: sb.id, no: cr.no, code: sb.code });
          continue;
        }
        const set = stage === 1 ? { l1Result: 'no' as const, l1By: u.id, updatedAt: t } : { l2Result: 'no' as const, l2By: u.id, updatedAt: t };
        fill.push(
          db
            .insert(assessmentItems)
            .values({ assessmentId: a.id, subId: sb.id, ...set })
            .onConflictDoUpdate({ target: [assessmentItems.assessmentId, assessmentItems.subId], set }),
        );
        // keep the in-memory copy in sync for the result calculation below
        const base = it ?? ({ assessmentId: a.id, subId: sb.id, evidenceUrl: '', l1Result: null, l1Comment: '', l1By: null, l2Result: null, l2Comment: '', l2By: null, updatedAt: t } as const);
        items.set(sb.id, { ...base, ...set });
      }
  if (missing.length) {
    return c.json(
      { error: 'incomplete', message: `ยังไม่ได้ตรวจ ${missing.length} ข้อที่มีลิงก์`, missing },
      400,
    );
  }
  const from = stage === 1 ? 'submitted' : 'approved_l1';
  const to = stage === 1 ? 'approved_l1' : 'final_approved';
  const summary = summarize(tree, items, stage);
  const transition =
    stage === 1
      ? db
          .update(assessments)
          .set({ status: to, l1At: t, l1By: u.id, updatedAt: t, l1LevelId: summary.achievedLevelId, l1LevelName: summary.achievedLevelName, l1LevelSummary: JSON.stringify(summary.levels) })
          .where(and(eq(assessments.id, a.id), eq(assessments.status, from)))
      : db
          .update(assessments)
          .set({
            status: to,
            l2At: t,
            l2By: u.id,
            updatedAt: t,
            resultLevelId: summary.achievedLevelId,
            resultLevelName: summary.achievedLevelName,
            levelSummary: JSON.stringify(summary.levels),
          })
          .where(and(eq(assessments.id, a.id), eq(assessments.status, from)));
  await db.batch([
    ...fill,
    transition,
    logTransitionStmt(db, { assessmentId: a.id, actorId: u.id, action: stage === 1 ? 'approve_l1' : 'approve_l2', from, to, remark: p.data.remark, at: t }),
  ] as unknown as Batch);
  const after = await getAssessment(db, a.id);
  if (after?.status !== to) return c.json({ error: 'conflict', message: 'สถานะถูกเปลี่ยนโดยผู้อื่น กรุณาโหลดใหม่' }, 409);
  return c.json({ ok: true, status: to, summary });
});

export default review;
