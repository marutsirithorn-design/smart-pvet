import { and, eq, sql } from 'drizzle-orm';
import { approvalLogs, assessmentItems, assessments, assignments, categories, eduLevels, majors, occupationGroups, users } from '../db/schema';
import type { AppEnv, SessionUser } from '../types';
import { calculateAssessmentResult, type EvaluationResult, type Mark } from '../utils/evaluator';
import { type LevelNode, toEvalLevels } from './criteria';

type Db = AppEnv['Variables']['db'];
export type Stage = 1 | 2;
type Item = typeof assessmentItems.$inferSelect;

export const nowSec = () => Math.floor(Date.now() / 1000);

export const assessmentFields = {
  id: assessments.id,
  schoolId: assessments.schoolId,
  schoolName: users.name,
  province: users.province,
  region: users.region,
  round: assessments.round,
  majorId: assessments.majorId,
  majorCode: majors.code,
  majorName: majors.name,
  categoryName: categories.name,
  occupationGroupName: occupationGroups.name,
  eduLevelName: eduLevels.name,
  status: assessments.status,
  resultLevelId: assessments.resultLevelId,
  resultLevelName: assessments.resultLevelName,
  submittedAt: assessments.submittedAt,
  l1At: assessments.l1At,
  l2At: assessments.l2At,
  updatedAt: assessments.updatedAt,
};

/** Base query: assessments joined with school + major names. */
export const assessmentQuery = (db: Db) =>
  db
    .select(assessmentFields)
    .from(assessments)
    .innerJoin(users, eq(users.id, assessments.schoolId))
    .innerJoin(majors, eq(majors.id, assessments.majorId))
    .innerJoin(categories, eq(categories.id, majors.categoryId))
    .innerJoin(eduLevels, eq(eduLevels.id, majors.eduLevelId))
    .leftJoin(occupationGroups, eq(occupationGroups.id, majors.occupationGroupId));

export type AssessmentRow = Awaited<ReturnType<ReturnType<typeof assessmentQuery>['execute']>>[number];

export async function getAssessment(db: Db, id: number): Promise<AssessmentRow | undefined> {
  return (await assessmentQuery(db).where(eq(assessments.id, id)).limit(1))[0];
}

export async function loadItems(db: Db, assessmentId: number): Promise<Map<number, Item>> {
  const rows = await db.select().from(assessmentItems).where(eq(assessmentItems.assessmentId, assessmentId));
  return new Map(rows.map((r) => [r.subId, r]));
}

/** reviewer_1 / approver_2 may only touch schools assigned to them; admin sees everything. */
export async function canReview(db: Db, user: SessionUser, schoolId: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (user.role !== 'reviewer_1' && user.role !== 'approver_2') return false;
  const r = await db
    .select({ x: assignments.userId })
    .from(assignments)
    .where(and(eq(assignments.userId, user.id), eq(assignments.schoolId, schoolId)))
    .limit(1);
  return r.length > 0;
}

export function marksFor(items: Map<number, Item>, stage: Stage): Map<number, Mark> {
  const m = new Map<number, Mark>();
  for (const [subId, it] of items) m.set(subId, stage === 1 ? it.l1Result : it.l2Result);
  return m;
}

export function summarize(tree: LevelNode[], items: Map<number, Item>, stage: Stage): EvaluationResult {
  return calculateAssessmentResult(toEvalLevels(tree), marksFor(items, stage));
}

/** Store the set-2 result on the assessment (statement for a batch). */
export function storeResultStmt(db: Db, assessmentId: number, r: EvaluationResult) {
  return db
    .update(assessments)
    .set({
      resultLevelId: r.achievedLevelId,
      resultLevelName: r.achievedLevelName,
      levelSummary: JSON.stringify(r.levels),
      updatedAt: nowSec(),
    })
    .where(eq(assessments.id, assessmentId));
}

/** Store the set-1 result on the assessment (for set 3 / Board comparison). */
export function storeL1Stmt(db: Db, assessmentId: number, r: EvaluationResult) {
  return db
    .update(assessments)
    .set({ l1LevelId: r.achievedLevelId, l1LevelName: r.achievedLevelName, l1LevelSummary: JSON.stringify(r.levels) })
    .where(eq(assessments.id, assessmentId));
}

export interface DetailOptions {
  showL1: boolean;
  showL2: boolean;
}

/** Criteria tree merged with this assessment's evidence and (optionally) review marks. */
export function buildDetail(tree: LevelNode[], items: Map<number, Item>, opt: DetailOptions) {
  return tree.map((l) => ({
    ...l,
    criteria: l.criteria.map((c) => ({
      ...c,
      subs: c.subs.map((s) => {
        const it = items.get(s.id);
        return {
          ...s,
          evidenceUrl: it?.evidenceUrl ?? '',
          ...(opt.showL1 ? { l1: { result: it?.l1Result ?? null, comment: it?.l1Comment ?? '' } } : {}),
          ...(opt.showL2 ? { l2: { result: it?.l2Result ?? null, comment: it?.l2Comment ?? '' } } : {}),
        };
      }),
    })),
  }));
}

export const STATUS_LABEL: Record<AssessmentRow['status'], string> = {
  draft: 'ร่าง',
  submitted: 'ส่งแล้ว รอกรรมการชุดที่ 1',
  approved_l1: 'ชุดที่ 1 ยืนยันแล้ว รอกรรมการชุดที่ 2',
  final_approved: 'ประเมินเสร็จสิ้น',
};

/**
 * approval_logs insert for a batch, placed after the guarded status UPDATE (which must set
 * status = `to` and updated_at = `at`). It copies from the assessment row only when that UPDATE
 * took effect, so a lost race writes no log. Atomic with the UPDATE inside db.batch().
 */
export function logTransitionStmt(
  db: Db,
  l: { assessmentId: number; actorId: string; action: 'submit' | 'approve_l1' | 'approve_l2' | 'admin_set_status' | 'board_decision'; from: string; to: AssessmentRow['status']; remark?: string; at: number },
) {
  return db.insert(approvalLogs).select(
    db
      .select({
        // all columns, in table order (drizzle insert-select requirement); NULL id = new rowid
        id: sql<number>`NULL`.as('id'),
        assessmentId: assessments.id,
        actorId: sql<string>`${l.actorId}`.as('actor_id'),
        action: sql<typeof l.action>`${l.action}`.as('action'),
        fromStatus: sql<string>`${l.from}`.as('from_status'),
        toStatus: sql<string>`${l.to}`.as('to_status'),
        remark: sql<string>`${l.remark ?? ''}`.as('remark'),
        createdAt: sql<number>`${l.at}`.as('created_at'),
      })
      .from(assessments)
      .where(and(eq(assessments.id, l.assessmentId), eq(assessments.status, l.to), eq(assessments.updatedAt, l.at))),
  );
}
