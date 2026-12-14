// ผู้ดูแลระบบ: สวิตช์/ตั้งค่า, ภาพรวม, เกณฑ์, สถานศึกษา, ผู้ใช้/การมอบหมาย, สาขาวิชา, รายการประเมิน, รายงาน
import { and, asc, count, desc, eq, inArray, like, ne, or, sql, type SQL } from 'drizzle-orm';
import { type Context, Hono } from 'hono';
import { z } from 'zod';
import {
  approvalLogs,
  assessmentItems,
  assessments,
  assignments,
  auditLogs,
  categories,
  criteria,
  eduLevels,
  levels,
  majors,
  occupationGroups,
  sessions,
  settings,
  subCriteria,
  users,
} from '../db/schema';
import { assessmentQuery, getAssessment, loadItems, logTransitionStmt, nowSec, STATUS_LABEL, storeL1Stmt, summarize } from '../lib/assessments';
import { loadCriteria } from '../lib/criteria';
import { hashPassword, INITIAL_PASSWORD } from '../lib/password';
import { DEFAULT_SETTINGS, getSettings, type SettingKey } from '../lib/settings';
import { requireRole } from '../middleware/auth';
import type { AppEnv } from '../types';
import { parseCsv, toCsv } from '../utils/csv';

const admin = new Hono<AppEnv>();
admin.use('*', requireRole('admin'));

type C = Context<AppEnv>;
type Batch = Parameters<AppEnv['Variables']['db']['batch']>[0];
const batch = (c: C, stmts: unknown[]) => (stmts.length ? c.var.db.batch(stmts as unknown as Batch) : Promise.resolve([]));
const body = async <T extends z.ZodTypeAny>(c: C, schema: T): Promise<z.infer<T> | null> => {
  const p = schema.safeParse(await c.req.json().catch(() => null));
  return p.success ? p.data : null;
};
const bad = (c: C, message = 'ข้อมูลไม่ถูกต้อง') => c.json({ error: 'invalid_input', message }, 400);
const audit = (c: C, action: string, detail: unknown = '') =>
  c.var.db.insert(auditLogs).values({ actorId: c.var.user!.id, action, detail: typeof detail === 'string' ? detail : JSON.stringify(detail).slice(0, 2000) });
const idParam = (c: C) => Number(c.req.param('id'));
const Name = z.string().trim().min(1).max(300);
const Sort = z.number().int().min(0).max(100000).optional();

// ================================================================ settings & switches

admin.get('/settings', async (c) => c.json(await getSettings(c.var.db)));

const SettingsBody = z.record(z.string(), z.string().max(2000));
admin.post('/settings', async (c) => {
  const b = await body(c, SettingsBody);
  if (!b) return bad(c);
  const allowed = Object.keys(DEFAULT_SETTINGS) as SettingKey[];
  const entries = Object.entries(b).filter(([k]) => (allowed as string[]).includes(k));
  if (!entries.length) return bad(c, 'ไม่มีค่าที่แก้ไขได้');
  for (const [k, v] of entries) {
    if (k.endsWith('_open') || k === 'results_published' || k === 'show_l1_to_school') if (v !== '0' && v !== '1') return bad(c);
    if (k === 'round' && !v.trim()) return bad(c, 'ต้องระบุรอบการประเมิน');
    if (k.startsWith('logo_') && v.trim() && !/^https?:\/\/\S+$/i.test(v.trim())) return bad(c, 'ลิงก์รูปโลโก้ต้องขึ้นต้นด้วย http:// หรือ https://');
  }
  await batch(
    c,
    entries.map(([key, value]) =>
      c.var.db.insert(settings).values({ key, value: value.trim() }).onConflictDoUpdate({ target: settings.key, set: { value: value.trim() } }),
    ),
  );
  await audit(c, 'settings', Object.fromEntries(entries));
  return c.json(await getSettings(c.var.db));
});

// ================================================================ dashboard

admin.get('/dashboard', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const round = c.req.query('round') || s.round;
  const [schoolCount, activeSchools, byStatus, byResult, lv, rounds] = await db.batch([
    db.select({ n: count() }).from(users).where(eq(users.role, 'school')),
    db.select({ n: sql<number>`count(distinct ${assessments.schoolId})` }).from(assessments).where(eq(assessments.round, round)),
    db.select({ status: assessments.status, n: count() }).from(assessments).where(eq(assessments.round, round)).groupBy(assessments.status),
    db
      .select({ region: users.region, levelId: assessments.resultLevelId, n: count() })
      .from(assessments)
      .innerJoin(users, eq(users.id, assessments.schoolId))
      .where(and(eq(assessments.round, round), eq(assessments.status, 'final_approved')))
      .groupBy(users.region, assessments.resultLevelId),
    db.select({ id: levels.id, name: levels.name }).from(levels).orderBy(asc(levels.sortOrder), asc(levels.id)),
    db.selectDistinct({ round: assessments.round }).from(assessments).orderBy(desc(assessments.round)),
  ]);
  return c.json({
    round,
    rounds: [...new Set([s.round, ...rounds.map((r) => r.round)])],
    settings: s,
    schools: schoolCount[0].n,
    schoolsWithPrograms: Number(activeSchools[0].n),
    byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r.n])),
    levels: lv,
    resultsByRegion: byResult.map((r) => ({ region: r.region ?? '-', levelId: r.levelId, n: r.n })),
  });
});

// ================================================================ criteria

admin.get('/criteria', async (c) => {
  const db = c.var.db;
  const [lv, cr, sb] = await db.batch([
    db.select().from(levels).orderBy(asc(levels.sortOrder), asc(levels.id)),
    db.select().from(criteria).orderBy(asc(criteria.sortOrder), asc(criteria.id)),
    db.select().from(subCriteria).orderBy(asc(subCriteria.sortOrder), asc(subCriteria.id)),
  ]);
  return c.json({
    levels: lv.map((l, li) => ({
      ...l,
      no: li + 1,
      criteria: cr
        .filter((x) => x.levelId === l.id)
        .map((x, ci) => ({ ...x, no: `${li + 1}.${ci + 1}`, subs: sb.filter((s) => s.criterionId === x.id) })),
    })),
  });
});

const LevelBody = z.object({ name: Name, nameEn: z.string().trim().max(200).default(''), sortOrder: Sort });
admin.post('/levels', async (c) => {
  const b = await body(c, LevelBody);
  if (!b) return bad(c);
  const max = await c.var.db.select({ m: sql<number>`coalesce(max(${levels.sortOrder}), 0)` }).from(levels);
  const r = await c.var.db.insert(levels).values({ name: b.name, nameEn: b.nameEn, sortOrder: b.sortOrder ?? Number(max[0].m) + 1 }).returning();
  await audit(c, 'level_add', b.name);
  return c.json(r[0], 201);
});
admin.post('/levels/:id{[0-9]+}', async (c) => {
  const b = await body(c, LevelBody);
  if (!b) return bad(c);
  await c.var.db.update(levels).set({ name: b.name, nameEn: b.nameEn, ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}) }).where(eq(levels.id, idParam(c)));
  await audit(c, 'level_edit', { id: idParam(c), ...b });
  return c.json({ ok: true });
});

/** statements deleting sub-items matching `where` plus their evidence/marks */
const deleteSubs = (c: C, subIds: SQL) => [
  c.var.db.delete(assessmentItems).where(inArray(assessmentItems.subId, c.var.db.select({ id: subCriteria.id }).from(subCriteria).where(subIds))),
  c.var.db.delete(subCriteria).where(subIds),
];

admin.post('/levels/:id{[0-9]+}/delete', async (c) => {
  const id = idParam(c);
  const db = c.var.db;
  const critIds = db.select({ id: criteria.id }).from(criteria).where(eq(criteria.levelId, id));
  await batch(c, [
    ...deleteSubs(c, inArray(subCriteria.criterionId, critIds)),
    db.delete(criteria).where(eq(criteria.levelId, id)),
    db.delete(levels).where(eq(levels.id, id)),
  ]);
  await audit(c, 'level_delete', id);
  return c.json({ ok: true });
});

const CriterionBody = z.object({
  levelId: z.number().int().positive().optional(),
  title: z.string().trim().min(1).max(2000),
  logic: z.enum(['all', 'any']).default('all'),
  sortOrder: Sort,
});
admin.post('/criteria', async (c) => {
  const b = await body(c, CriterionBody);
  if (!b || !b.levelId) return bad(c);
  const db = c.var.db;
  const max = await db.select({ m: sql<number>`coalesce(max(${criteria.sortOrder}), 0)` }).from(criteria).where(eq(criteria.levelId, b.levelId));
  const r = await db.insert(criteria).values({ levelId: b.levelId, title: b.title, logic: b.logic, sortOrder: b.sortOrder ?? Number(max[0].m) + 1 }).returning();
  // every item needs at least one sub-item to receive a link
  await db.insert(subCriteria).values({ criterionId: r[0].id, code: '', text: '', sortOrder: 1 });
  await audit(c, 'criterion_add', b.title);
  return c.json(r[0], 201);
});
admin.post('/criteria/:id{[0-9]+}', async (c) => {
  const b = await body(c, CriterionBody);
  if (!b) return bad(c);
  await c.var.db
    .update(criteria)
    .set({ title: b.title, logic: b.logic, ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}), ...(b.levelId ? { levelId: b.levelId } : {}) })
    .where(eq(criteria.id, idParam(c)));
  await audit(c, 'criterion_edit', { id: idParam(c), ...b });
  return c.json({ ok: true });
});
admin.post('/criteria/:id{[0-9]+}/delete', async (c) => {
  const id = idParam(c);
  await batch(c, [...deleteSubs(c, eq(subCriteria.criterionId, id)), c.var.db.delete(criteria).where(eq(criteria.id, id))]);
  await audit(c, 'criterion_delete', id);
  return c.json({ ok: true });
});

const SubBody = z.object({
  criterionId: z.number().int().positive().optional(),
  code: z.string().trim().max(50).default(''),
  text: z.string().trim().max(2000).default(''),
  sortOrder: Sort,
});
admin.post('/subs', async (c) => {
  const b = await body(c, SubBody);
  if (!b || !b.criterionId) return bad(c);
  const db = c.var.db;
  const max = await db.select({ m: sql<number>`coalesce(max(${subCriteria.sortOrder}), 0)` }).from(subCriteria).where(eq(subCriteria.criterionId, b.criterionId));
  const r = await db.insert(subCriteria).values({ criterionId: b.criterionId, code: b.code, text: b.text, sortOrder: b.sortOrder ?? Number(max[0].m) + 1 }).returning();
  await audit(c, 'sub_add', b);
  return c.json(r[0], 201);
});
admin.post('/subs/:id{[0-9]+}', async (c) => {
  const b = await body(c, SubBody);
  if (!b) return bad(c);
  await c.var.db.update(subCriteria).set({ code: b.code, text: b.text, ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}) }).where(eq(subCriteria.id, idParam(c)));
  await audit(c, 'sub_edit', { id: idParam(c), ...b });
  return c.json({ ok: true });
});
admin.post('/subs/:id{[0-9]+}/delete', async (c) => {
  const id = idParam(c);
  const sub = (await c.var.db.select().from(subCriteria).where(eq(subCriteria.id, id)))[0];
  if (!sub) return c.json({ error: 'not_found' }, 404);
  const siblings = await c.var.db.select({ n: count() }).from(subCriteria).where(eq(subCriteria.criterionId, sub.criterionId));
  if (siblings[0].n <= 1) return c.json({ error: 'last_sub', message: 'ทุกข้อต้องมีข้อย่อยอย่างน้อย 1 รายการ (แก้ข้อความแทนได้)' }, 409);
  await batch(c, deleteSubs(c, eq(subCriteria.id, id)));
  await audit(c, 'sub_delete', id);
  return c.json({ ok: true });
});

/** Recalculate the stored results: set 1 for every submitted assessment, set 2 for final results. */
admin.post('/recalculate', async (c) => {
  const db = c.var.db;
  const tree = await loadCriteria(db);
  const done = await db.select({ id: assessments.id, status: assessments.status }).from(assessments).where(ne(assessments.status, 'draft'));
  const ids = done.map((d) => d.id);
  const finals = new Set(done.filter((d) => d.status === 'final_approved').map((d) => d.id));
  const items = ids.length ? await db.select().from(assessmentItems).where(inArray(assessmentItems.assessmentId, ids)) : [];
  const byA = new Map<number, Map<number, (typeof items)[number]>>();
  for (const it of items) {
    const m = byA.get(it.assessmentId) ?? new Map();
    m.set(it.subId, it);
    byA.set(it.assessmentId, m);
  }
  const t = nowSec();
  const stmts = ids.flatMap((id) => {
    const its = byA.get(id) ?? new Map();
    const out: unknown[] = [storeL1Stmt(db, id, summarize(tree, its, 1))];
    if (finals.has(id)) {
      const r = summarize(tree, its, 2);
      out.push(
        db
          .update(assessments)
          .set({ resultLevelId: r.achievedLevelId, resultLevelName: r.achievedLevelName, levelSummary: JSON.stringify(r.levels), updatedAt: t })
          .where(eq(assessments.id, id)),
      );
    }
    return out;
  });
  for (let i = 0; i < stmts.length; i += 100) await batch(c, stmts.slice(i, i + 100));
  await audit(c, 'recalculate', `${ids.length}`);
  return c.json({ ok: true, recalculated: finals.size, recalculatedL1: ids.length });
});

// ================================================================ schools

admin.get('/schools', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const q = (c.req.query('q') ?? '').trim();
  const region = c.req.query('region');
  const conds: SQL[] = [eq(users.role, 'school')];
  if (q) conds.push(or(like(users.id, `%${q}%`), like(users.name, `%${q}%`), like(users.province, `%${q}%`))!);
  if (region) conds.push(eq(users.region, region));
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      province: users.province,
      region: users.region,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
      initialPassword: sql<number>`${users.passwordHash} = ${INITIAL_PASSWORD}`,
      programs: sql<number>`(select count(*) from assessments a where a.school_id = "users"."id" and a.round = ${s.round})`,
      reviewers: sql<number>`(select count(*) from assignments x where x.school_id = "users"."id")`,
    })
    .from(users)
    .where(and(...conds))
    .orderBy(asc(users.region), asc(users.province), asc(users.name));
  const regions = await db.selectDistinct({ region: users.region }).from(users).where(and(eq(users.role, 'school'), ne(users.region, ''))).orderBy(asc(users.region));
  return c.json({ schools: rows.map((r) => ({ ...r, initialPassword: !!r.initialPassword })), regions: regions.map((r) => r.region).filter(Boolean) });
});

const SchoolBody = z.object({
  id: z.string().regex(/^\d{10}$/, 'รหัสสถานศึกษาต้องเป็นตัวเลข 10 หลัก').optional(),
  name: Name,
  province: z.string().trim().max(100).default(''),
  region: z.string().trim().max(100).default(''),
  isActive: z.boolean().default(true),
});
admin.post('/schools', async (c) => {
  const b = await body(c, SchoolBody);
  if (!b || !b.id) return bad(c, 'ต้องระบุรหัส 10 หลักและชื่อสถานศึกษา');
  const r = await c.var.db
    .insert(users)
    .values({ id: b.id, role: 'school', name: b.name, province: b.province, region: b.region, passwordHash: INITIAL_PASSWORD, mustChangePassword: true })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (!r.length) return c.json({ error: 'duplicate', message: 'มีรหัสนี้อยู่แล้ว' }, 409);
  await audit(c, 'school_add', b.id);
  return c.json({ ok: true }, 201);
});

admin.post('/schools/:id{[0-9]{10}}', async (c) => {
  const b = await body(c, SchoolBody);
  if (!b) return bad(c);
  const id = c.req.param('id');
  await batch(c, [
    c.var.db.update(users).set({ name: b.name, province: b.province, region: b.region, isActive: b.isActive, updatedAt: nowSec() }).where(and(eq(users.id, id), eq(users.role, 'school'))),
    ...(b.isActive ? [] : [c.var.db.delete(sessions).where(eq(sessions.userId, id))]),
  ]);
  await audit(c, 'school_edit', { id, ...b });
  return c.json({ ok: true });
});

admin.post('/schools/:id{[0-9]{10}}/reset-password', async (c) => {
  const id = c.req.param('id');
  await batch(c, [
    c.var.db.update(users).set({ passwordHash: INITIAL_PASSWORD, mustChangePassword: true, updatedAt: nowSec() }).where(and(eq(users.id, id), eq(users.role, 'school'))),
    c.var.db.delete(sessions).where(eq(sessions.userId, id)),
  ]);
  await audit(c, 'school_reset_password', id);
  return c.json({ ok: true, message: 'รีเซ็ตแล้ว รหัสผ่านเริ่มต้น = รหัสสถานศึกษา' });
});

admin.post('/schools/:id{[0-9]{10}}/delete', async (c) => {
  const id = c.req.param('id');
  const db = c.var.db;
  const aIds = db.select({ id: assessments.id }).from(assessments).where(eq(assessments.schoolId, id));
  await batch(c, [
    db.delete(approvalLogs).where(inArray(approvalLogs.assessmentId, aIds)),
    db.delete(assessmentItems).where(inArray(assessmentItems.assessmentId, aIds)),
    db.delete(assessments).where(eq(assessments.schoolId, id)),
    db.delete(assignments).where(or(eq(assignments.schoolId, id), eq(assignments.userId, id))),
    db.delete(sessions).where(eq(sessions.userId, id)),
    db.delete(users).where(and(eq(users.id, id), eq(users.role, 'school'))),
  ]);
  await audit(c, 'school_delete', id);
  return c.json({ ok: true });
});

/** CSV: schoolId,school,province,region — new codes get the initial password; existing ones keep theirs. */
admin.post('/schools/import', async (c) => {
  const b = await body(c, z.object({ csv: z.string().max(2_000_000) }));
  if (!b) return bad(c);
  let rows = parseCsv(b.csv);
  if (rows[0] && !/^\d{10}$/.test(rows[0][0] ?? '')) rows = rows.slice(1);
  const seen = new Set<string>();
  const skipped: string[] = [];
  const stmts = [];
  for (const [i, r] of rows.entries()) {
    const [id = '', name = '', province = '', region = ''] = r;
    if (!/^\d{10}$/.test(id) || !name) { skipped.push(`แถว ${i + 2}: ${r.join(', ').slice(0, 80)}`); continue; }
    if (seen.has(id)) { skipped.push(`แถว ${i + 2}: รหัสซ้ำในไฟล์ ${id} (${name})`); continue; }
    seen.add(id);
    stmts.push(
      c.var.db
        .insert(users)
        .values({ id, role: 'school', name, province, region, passwordHash: INITIAL_PASSWORD, mustChangePassword: true })
        .onConflictDoUpdate({ target: users.id, set: { name, province, region, updatedAt: nowSec() }, setWhere: eq(users.role, 'school') }),
    );
  }
  for (let i = 0; i < stmts.length; i += 100) await batch(c, stmts.slice(i, i + 100));
  await audit(c, 'school_import', `${stmts.length} rows, ${skipped.length} skipped`);
  return c.json({ ok: true, imported: stmts.length, skipped });
});

// NOTE: correlated sub-queries below use explicit table aliases ("users"."id" etc.): drizzle renders
// column refs unqualified, and an unqualified "id" inside the sub-query binds to the inner table.

// ================================================================ users (committees / admins) & assignments

const STAFF_ROLES = ['reviewer_1', 'approver_2', 'committee_3', 'admin'] as const;

admin.get('/users', async (c) => {
  const rows = await c.var.db
    .select({
      id: users.id,
      name: users.name,
      role: users.role,
      isActive: users.isActive,
      mustChangePassword: users.mustChangePassword,
      schools: sql<number>`(select count(*) from assignments x where x.user_id = "users"."id")`,
    })
    .from(users)
    .where(ne(users.role, 'school'))
    .orderBy(asc(users.role), asc(users.name));
  return c.json({ users: rows });
});

const UserBody = z.object({
  id: z.string().trim().regex(/^[A-Za-z0-9._-]{3,40}$/, 'ชื่อผู้ใช้ใช้ได้เฉพาะ a-z 0-9 . _ - ยาว 3-40 ตัว').refine((v) => !/^\d{10}$/.test(v), 'ห้ามเป็นตัวเลข 10 หลัก').optional(),
  name: Name,
  role: z.enum(STAFF_ROLES),
  isActive: z.boolean().default(true),
  password: z.string().min(8, 'รหัสผ่านอย่างน้อย 8 ตัวอักษร').max(200).optional(),
});

admin.post('/users', async (c) => {
  const p = UserBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c, p.error.issues[0]?.message);
  const b = p.data;
  if (!b.id || !b.password) return bad(c, 'ต้องระบุชื่อผู้ใช้และรหัสผ่านเริ่มต้น');
  const r = await c.var.db
    .insert(users)
    .values({ id: b.id, role: b.role, name: b.name, isActive: b.isActive, passwordHash: await hashPassword(b.password), mustChangePassword: true })
    .onConflictDoNothing()
    .returning({ id: users.id });
  if (!r.length) return c.json({ error: 'duplicate', message: 'มีชื่อผู้ใช้นี้อยู่แล้ว' }, 409);
  await audit(c, 'user_add', { id: b.id, role: b.role });
  return c.json({ ok: true }, 201);
});

async function otherActiveAdmins(c: C, exceptId: string) {
  const r = await c.var.db.select({ n: count() }).from(users).where(and(eq(users.role, 'admin'), eq(users.isActive, true), ne(users.id, exceptId)));
  return r[0].n;
}

admin.post('/users/:id', async (c) => {
  const id = c.req.param('id');
  const p = UserBody.safeParse(await c.req.json().catch(() => null));
  if (!p.success) return bad(c, p.error.issues[0]?.message);
  const b = p.data;
  const cur = (await c.var.db.select().from(users).where(eq(users.id, id)))[0];
  if (!cur || cur.role === 'school') return c.json({ error: 'not_found' }, 404);
  if (cur.role === 'admin' && (b.role !== 'admin' || !b.isActive) && (id === c.var.user!.id || (await otherActiveAdmins(c, id)) === 0)) {
    return c.json({ error: 'last_admin', message: 'ลดสิทธิ์หรือปิดบัญชีผู้ดูแลระบบของตนเอง/คนสุดท้ายไม่ได้' }, 409);
  }
  await batch(c, [
    c.var.db.update(users).set({ name: b.name, role: b.role, isActive: b.isActive, updatedAt: nowSec() }).where(eq(users.id, id)),
    ...(b.isActive ? [] : [c.var.db.delete(sessions).where(eq(sessions.userId, id))]),
  ]);
  await audit(c, 'user_edit', { id, role: b.role, isActive: b.isActive });
  return c.json({ ok: true });
});

admin.post('/users/:id/password', async (c) => {
  const id = c.req.param('id');
  const b = await body(c, z.object({ password: z.string().min(8).max(200) }));
  if (!b) return bad(c, 'รหัสผ่านอย่างน้อย 8 ตัวอักษร');
  const r = await c.var.db
    .update(users)
    .set({ passwordHash: await hashPassword(b.password), mustChangePassword: true, updatedAt: nowSec() })
    .where(and(eq(users.id, id), ne(users.role, 'school')))
    .returning({ id: users.id });
  if (!r.length) return c.json({ error: 'not_found' }, 404);
  await c.var.db.delete(sessions).where(eq(sessions.userId, id));
  await audit(c, 'user_set_password', id);
  return c.json({ ok: true });
});

admin.post('/users/:id/delete', async (c) => {
  const id = c.req.param('id');
  const cur = (await c.var.db.select().from(users).where(eq(users.id, id)))[0];
  if (!cur || cur.role === 'school') return c.json({ error: 'not_found' }, 404);
  if (id === c.var.user!.id || (cur.role === 'admin' && (await otherActiveAdmins(c, id)) === 0)) {
    return c.json({ error: 'last_admin', message: 'ลบบัญชีของตนเองหรือผู้ดูแลระบบคนสุดท้ายไม่ได้' }, 409);
  }
  await batch(c, [
    c.var.db.delete(assignments).where(eq(assignments.userId, id)),
    c.var.db.delete(sessions).where(eq(sessions.userId, id)),
    c.var.db.delete(users).where(eq(users.id, id)),
  ]);
  await audit(c, 'user_delete', id);
  return c.json({ ok: true });
});

admin.get('/users/:id/assignments', async (c) => {
  const rows = await c.var.db.select({ schoolId: assignments.schoolId }).from(assignments).where(eq(assignments.userId, c.req.param('id')));
  return c.json({ schoolIds: rows.map((r) => r.schoolId) });
});

/** Replace the user's assigned schools. */
admin.post('/users/:id/assignments', async (c) => {
  const id = c.req.param('id');
  const b = await body(c, z.object({ schoolIds: z.array(z.string().regex(/^\d{10}$/)).max(5000) }));
  if (!b) return bad(c);
  const cur = (await c.var.db.select({ role: users.role }).from(users).where(eq(users.id, id)))[0];
  if (!cur || (cur.role !== 'reviewer_1' && cur.role !== 'approver_2')) return bad(c, 'มอบหมายได้เฉพาะกรรมการชุดที่ 1 / 2');
  const ids = [...new Set(b.schoolIds)];
  const valid = ids.length
    ? new Set((await c.var.db.select({ id: users.id }).from(users).where(and(eq(users.role, 'school'), inArray(users.id, ids)))).map((r) => r.id))
    : new Set<string>();
  const keep = ids.filter((x) => valid.has(x));
  const stmts: unknown[] = [c.var.db.delete(assignments).where(eq(assignments.userId, id))];
  for (let i = 0; i < keep.length; i += 40) {
    stmts.push(c.var.db.insert(assignments).values(keep.slice(i, i + 40).map((schoolId) => ({ userId: id, schoolId }))).onConflictDoNothing());
  }
  await batch(c, stmts);
  await audit(c, 'assign', { user: id, n: keep.length });
  return c.json({ ok: true, assigned: keep.length, unknown: ids.filter((x) => !valid.has(x)) });
});

// ================================================================ edu levels / categories / majors

admin.get('/majors', async (c) => {
  const db = c.var.db;
  const [edu, cat, grp, maj] = await db.batch([
    db.select({ id: eduLevels.id, name: eduLevels.name, sortOrder: eduLevels.sortOrder, used: sql<number>`(select count(*) from majors m where m.edu_level_id = "edu_levels"."id")` }).from(eduLevels).orderBy(asc(eduLevels.sortOrder), asc(eduLevels.name)),
    db.select({ id: categories.id, name: categories.name, sortOrder: categories.sortOrder, used: sql<number>`(select count(*) from majors m where m.category_id = "categories"."id")` }).from(categories).orderBy(asc(categories.sortOrder), asc(categories.name)),
    db.select({ id: occupationGroups.id, name: occupationGroups.name, sortOrder: occupationGroups.sortOrder, used: sql<number>`(select count(*) from majors m where m.occupation_group_id = "occupation_groups"."id")` }).from(occupationGroups).orderBy(asc(occupationGroups.sortOrder), asc(occupationGroups.name)),
    db.select({ id: majors.id, eduLevelId: majors.eduLevelId, categoryId: majors.categoryId, occupationGroupId: majors.occupationGroupId, code: majors.code, name: majors.name, used: sql<number>`(select count(*) from assessments a where a.major_id = "majors"."id")` }).from(majors).orderBy(asc(majors.eduLevelId), asc(majors.categoryId), asc(majors.occupationGroupId), asc(majors.code), asc(majors.name)),
  ]);
  return c.json({ eduLevels: edu, categories: cat, occupationGroups: grp, majors: maj });
});

const SimpleBody = z.object({ name: Name, sortOrder: Sort });
const FK_COL = { 'edu-levels': 'edu_level_id', categories: 'category_id', 'occupation-groups': 'occupation_group_id' } as const;
const TABLE_NAME = { 'edu-levels': 'edu_levels', categories: 'categories', 'occupation-groups': 'occupation_groups' } as const;
for (const [path, table, col] of [
  ['edu-levels', eduLevels, majors.eduLevelId],
  ['categories', categories, majors.categoryId],
  ['occupation-groups', occupationGroups, majors.occupationGroupId],
] as const) {
  admin.post(`/${path}`, async (c) => {
    const b = await body(c, SimpleBody);
    if (!b) return bad(c);
    const r = await c.var.db.insert(table).values({ name: b.name, sortOrder: b.sortOrder ?? 0 }).onConflictDoNothing().returning();
    if (!r.length) return c.json({ error: 'duplicate', message: 'มีชื่อนี้อยู่แล้ว' }, 409);
    await audit(c, `${path}_add`, b.name);
    return c.json(r[0], 201);
  });
  admin.post(`/${path}/:id{[0-9]+}`, async (c) => {
    const b = await body(c, SimpleBody);
    if (!b) return bad(c);
    try {
      await c.var.db.update(table).set({ name: b.name, ...(b.sortOrder !== undefined ? { sortOrder: b.sortOrder } : {}) }).where(eq(table.id, idParam(c)));
    } catch {
      return c.json({ error: 'duplicate', message: 'มีชื่อนี้อยู่แล้ว' }, 409);
    }
    await audit(c, `${path}_edit`, { id: idParam(c), ...b });
    return c.json({ ok: true });
  });
  admin.post(`/${path}/delete-unused`, async (c) => {
    const r = await c.var.db
      .delete(table)
      // explicit outer-table qualification (see note above about unqualified "id")
      .where(sql.raw(`not exists (select 1 from majors m where m.${FK_COL[path]} = "${TABLE_NAME[path]}"."id")`))
      .returning({ id: table.id });
    await audit(c, `${path}_delete_unused`, `${r.length}`);
    return c.json({ ok: true, deleted: r.length });
  });
  admin.post(`/${path}/:id{[0-9]+}/delete`, async (c) => {
    const used = await c.var.db.select({ n: count() }).from(majors).where(eq(col, idParam(c)));
    if (used[0].n) return c.json({ error: 'in_use', message: 'ลบไม่ได้ เพราะมีสาขาวิชาใช้อยู่' }, 409);
    await c.var.db.delete(table).where(eq(table.id, idParam(c)));
    await audit(c, `${path}_delete`, idParam(c));
    return c.json({ ok: true });
  });
}

const MajorBody = z.object({
  eduLevelId: z.number().int().positive(),
  categoryId: z.number().int().positive(),
  occupationGroupId: z.number().int().positive().nullable().default(null),
  code: z.string().trim().max(50).default(''),
  name: Name,
});
admin.post('/majors', async (c) => {
  const b = await body(c, MajorBody);
  if (!b) return bad(c);
  const r = await c.var.db.insert(majors).values(b).onConflictDoNothing().returning();
  if (!r.length) return c.json({ error: 'duplicate', message: 'มีสาขาวิชานี้อยู่แล้ว' }, 409);
  await audit(c, 'major_add', b);
  return c.json(r[0], 201);
});
admin.post('/majors/:id{[0-9]+}', async (c) => {
  const b = await body(c, MajorBody);
  if (!b) return bad(c);
  try {
    await c.var.db.update(majors).set(b).where(eq(majors.id, idParam(c)));
  } catch {
    return c.json({ error: 'duplicate', message: 'มีสาขาวิชานี้อยู่แล้ว' }, 409);
  }
  await audit(c, 'major_edit', { id: idParam(c), ...b });
  return c.json({ ok: true });
});
admin.post('/majors/:id{[0-9]+}/delete', async (c) => {
  const used = await c.var.db.select({ n: count() }).from(assessments).where(eq(assessments.majorId, idParam(c)));
  if (used[0].n) return c.json({ error: 'in_use', message: 'ลบไม่ได้ เพราะมีสถานศึกษาเลือกสาขานี้แล้ว' }, 409);
  await c.var.db.delete(majors).where(eq(majors.id, idParam(c)));
  await audit(c, 'major_delete', idParam(c));
  return c.json({ ok: true });
});

/**
 * CSV import of majors. Columns are matched by header name, so any order works:
 *   หลักสูตร | ประเภทวิชา | กลุ่มอาชีพ | รหัส(สาขาวิชา) | สาขาวิชา
 * The หลักสูตร column may be omitted when the request names one (eduLevelId) — e.g. the official
 * per-curriculum lists "ประเภทวิชา,กลุ่มอาชีพ,รหัส,สาขาวิชา".
 * Without a recognisable header the old positional formats are used:
 *   5 cols หลักสูตร,ประเภทวิชา,กลุ่มอาชีพ,รหัส,สาขาวิชา · 4 cols หลักสูตร,ประเภทวิชา,รหัส,สาขาวิชา · 3 cols หลักสูตร,ประเภทวิชา,สาขาวิชา
 */
type Col = 'edu' | 'cat' | 'group' | 'code' | 'name';
function headerMap(h: string[]): Partial<Record<Col, number>> | null {
  const m: Partial<Record<Col, number>> = {};
  h.forEach((raw, i) => {
    const t = raw.replace(/\s+/g, '').toLowerCase();
    if (/หลักสูตร|ระดับชั้น|^ระดับ|curriculum|level/.test(t)) m.edu ??= i;
    else if (/ประเภทวิชา|category/.test(t)) m.cat ??= i;
    else if (/กลุ่มอาชีพ|group/.test(t)) m.group ??= i;
    else if (/รหัส|code/.test(t)) m.code ??= i;
    else if (/สาขาวิชา|สาขา|major|name/.test(t)) m.name ??= i;
  });
  return m.cat !== undefined && m.name !== undefined ? m : null;
}
const cleanGroup = (g: string) => g.replace(/^กลุ่มอาชีพ\s*/, '').trim();

admin.post('/majors/import', async (c) => {
  const b = await body(c, z.object({ csv: z.string().max(2_000_000), eduLevelId: z.number().int().positive().nullable().optional() }));
  if (!b) return bad(c);
  const db = c.var.db;
  let rows = parseCsv(b.csv);
  const hm = rows[0] ? headerMap(rows[0]) : null;
  if (hm) rows = rows.slice(1);
  let fixedEdu = '';
  if (b.eduLevelId) {
    const e = (await db.select().from(eduLevels).where(eq(eduLevels.id, b.eduLevelId)))[0];
    if (!e) return bad(c, 'ไม่พบหลักสูตรที่เลือก');
    fixedEdu = e.name;
  }
  if (hm && hm.edu === undefined && !fixedEdu) {
    return bad(c, 'ไฟล์ไม่มีคอลัมน์ "หลักสูตร" กรุณาเลือกหลักสูตรของไฟล์นี้ก่อนนำเข้า');
  }
  const parsed: { edu: string; cat: string; group: string; code: string; name: string }[] = [];
  const skipped: string[] = [];
  for (const [i, r] of rows.entries()) {
    const at = (k: Col) => (hm && hm[k] !== undefined ? (r[hm[k]!] ?? '') : '');
    let edu = '', cat = '', group = '', code = '', name = '';
    if (hm) {
      edu = hm.edu !== undefined ? at('edu') : fixedEdu;
      cat = at('cat'); group = at('group'); code = at('code'); name = at('name');
      // short row without its code cell, e.g. "ปวช.,ศิลปกรรม,ช่างภาพ" under a 4-column header
      if (!name && hm.code !== undefined && hm.name === hm.code + 1 && r.length === hm.name) { name = code; code = ''; }
    } else if (r.length >= 5) [edu = '', cat = '', group = '', code = '', name = ''] = r;
    else if (r.length === 4) [edu = '', cat = '', code = '', name = ''] = r;
    else [edu = '', cat = '', name = ''] = r;
    if (fixedEdu && (!hm || hm.edu === undefined)) edu = fixedEdu;
    edu = edu.trim(); cat = cat.trim(); group = cleanGroup(group); code = code.trim(); name = name.trim();
    if (!edu || !cat || !name) { skipped.push(`แถว ${i + (hm ? 2 : 1)}: ${r.join(', ').slice(0, 80)}`); continue; }
    parsed.push({ edu, cat, group, code, name });
  }
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
  await batch(c, [
    ...uniq(parsed.map((p) => p.edu)).map((name, i) => db.insert(eduLevels).values({ name, sortOrder: i + 1 }).onConflictDoNothing()),
    ...uniq(parsed.map((p) => p.cat)).map((name, i) => db.insert(categories).values({ name, sortOrder: i + 1 }).onConflictDoNothing()),
    ...uniq(parsed.map((p) => p.group)).map((name, i) => db.insert(occupationGroups).values({ name, sortOrder: i + 1 }).onConflictDoNothing()),
  ]);
  const [eRows, cRows, gRows] = await db.batch([db.select().from(eduLevels), db.select().from(categories), db.select().from(occupationGroups)]);
  const eId = new Map(eRows.map((r) => [r.name, r.id]));
  const cId = new Map(cRows.map((r) => [r.name, r.id]));
  const gId = new Map(gRows.map((r) => [r.name, r.id]));
  const stmts = parsed.map((p, i) => {
    const occupationGroupId = p.group ? gId.get(p.group)! : null;
    return db
      .insert(majors)
      .values({ eduLevelId: eId.get(p.edu)!, categoryId: cId.get(p.cat)!, occupationGroupId, code: p.code, name: p.name, sortOrder: i })
      .onConflictDoUpdate({ target: [majors.eduLevelId, majors.categoryId, majors.name], set: { code: p.code, occupationGroupId, sortOrder: i } });
  });
  for (let i = 0; i < stmts.length; i += 100) await batch(c, stmts.slice(i, i + 100));
  await audit(c, 'majors_import', `${stmts.length} rows, ${skipped.length} skipped${fixedEdu ? `, หลักสูตร=${fixedEdu}` : ''}`);
  return c.json({ ok: true, imported: stmts.length, skipped });
});

/** Delete several majors at once; majors already chosen by a school are kept. */
admin.post('/majors/delete-many', async (c) => {
  const b = await body(c, z.object({ ids: z.array(z.number().int().positive()).min(1).max(5000) }));
  if (!b) return bad(c);
  const db = c.var.db;
  const used = new Set(
    (await db.selectDistinct({ id: assessments.majorId }).from(assessments).where(inArray(assessments.majorId, b.ids))).map((r) => r.id),
  );
  const del = b.ids.filter((id) => !used.has(id));
  const stmts = [];
  for (let i = 0; i < del.length; i += 90) stmts.push(db.delete(majors).where(inArray(majors.id, del.slice(i, i + 90))));
  await batch(c, stmts);
  await audit(c, 'majors_delete_many', `${del.length} deleted, ${used.size} kept (in use)`);
  return c.json({ ok: true, deleted: del.length, keptInUse: used.size });
});

// ================================================================ assessments (admin actions)

const StatusBody = z.object({
  status: z.enum(['draft', 'submitted', 'approved_l1', 'final_approved']),
  clear: z.enum(['none', 'l2', 'all']).default('none'),
  remark: z.string().max(2000).default(''),
});
admin.post('/assessments/:id{[0-9]+}/status', async (c) => {
  const b = await body(c, StatusBody);
  if (!b) return bad(c);
  const db = c.var.db;
  const a = await getAssessment(db, idParam(c));
  if (!a) return c.json({ error: 'not_found' }, 404);
  const t = nowSec();
  const stmts: unknown[] = [];
  if (b.clear === 'all') stmts.push(db.update(assessmentItems).set({ l1Result: null, l1Comment: '', l1By: null, l2Result: null, l2Comment: '', l2By: null }).where(eq(assessmentItems.assessmentId, a.id)));
  if (b.clear === 'l2') stmts.push(db.update(assessmentItems).set({ l2Result: null, l2Comment: '', l2By: null }).where(eq(assessmentItems.assessmentId, a.id)));
  // leaving final_approved also withdraws the Board decision (it was made on that final result)
  const reset =
    b.status === 'final_approved'
      ? {}
      : { resultLevelId: null, resultLevelName: null, levelSummary: null, l2At: null, l2By: null, boardLevelId: null, boardLevelName: null, boardNote: '', boardBy: null, boardAt: null };
  const resetL1 = b.status === 'draft' || b.status === 'submitted' ? { l1At: null, l1By: null } : {};
  stmts.push(db.update(assessments).set({ status: b.status, updatedAt: t, ...reset, ...resetL1 }).where(eq(assessments.id, a.id)));
  stmts.push(logTransitionStmt(db, { assessmentId: a.id, actorId: c.var.user!.id, action: 'admin_set_status', from: a.status, to: b.status, remark: b.remark, at: t }));
  await batch(c, stmts);
  const tree = await loadCriteria(db);
  const its = await loadItems(db, a.id);
  const after: unknown[] = [storeL1Stmt(db, a.id, summarize(tree, its, 1))];
  if (b.status === 'final_approved') {
    const r = summarize(tree, its, 2);
    after.push(db.update(assessments).set({ resultLevelId: r.achievedLevelId, resultLevelName: r.achievedLevelName, levelSummary: JSON.stringify(r.levels) }).where(eq(assessments.id, a.id)));
  }
  await batch(c, after);
  await audit(c, 'assessment_status', { id: a.id, from: a.status, to: b.status, clear: b.clear });
  return c.json({ ok: true });
});

admin.post('/assessments/:id{[0-9]+}/delete', async (c) => {
  const id = idParam(c);
  await batch(c, [
    c.var.db.delete(approvalLogs).where(eq(approvalLogs.assessmentId, id)),
    c.var.db.delete(assessmentItems).where(eq(assessmentItems.assessmentId, id)),
    c.var.db.delete(assessments).where(eq(assessments.id, id)),
  ]);
  await audit(c, 'assessment_delete', id);
  return c.json({ ok: true });
});

admin.get('/assessments/:id{[0-9]+}/logs', async (c) => {
  const rows = await c.var.db.select().from(approvalLogs).where(eq(approvalLogs.assessmentId, idParam(c))).orderBy(asc(approvalLogs.id));
  return c.json({ logs: rows });
});

// ================================================================ reports & export

async function reportRows(c: C, round: string) {
  const db = c.var.db;
  const rows = await assessmentQuery(db)
    .where(eq(assessments.round, round))
    .orderBy(asc(users.region), asc(users.province), asc(users.name), asc(eduLevels.sortOrder), asc(majors.name));
  const sums = await db
    .select({ id: assessments.id, s: assessments.levelSummary, l1: assessments.l1LevelName, board: assessments.boardLevelName, note: assessments.boardNote })
    .from(assessments)
    .where(eq(assessments.round, round));
  const sumBy = new Map(sums.map((r) => [r.id, r]));
  return rows.map((r) => {
    const x = sumBy.get(r.id);
    return {
      ...r,
      statusLabel: STATUS_LABEL[r.status],
      levelSummary: x?.s ? (JSON.parse(x.s) as { name: string; passed: number; total: number }[]) : null,
      l1LevelName: r.status === 'approved_l1' || r.status === 'final_approved' ? (x?.l1 ?? null) : null,
      boardLevelName: x?.board ?? null,
      boardNote: x?.note ?? '',
    };
  });
}

admin.get('/report', async (c) => {
  const s = await getSettings(c.var.db);
  const round = c.req.query('round') || s.round;
  const [rows, lv] = await Promise.all([reportRows(c, round), c.var.db.select({ id: levels.id, name: levels.name }).from(levels).orderBy(asc(levels.sortOrder), asc(levels.id))]);
  return c.json({ round, generatedAt: nowSec(), levels: lv, rows });
});

const csvResponse = (csv: string, filename: string) =>
  new Response(csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      'cache-control': 'no-store',
    },
  });

admin.get('/export/summary.csv', async (c) => {
  const s = await getSettings(c.var.db);
  const round = c.req.query('round') || s.round;
  const rows = await reportRows(c, round);
  const lv = await c.var.db.select({ name: levels.name }).from(levels).orderBy(asc(levels.sortOrder), asc(levels.id));
  const head = ['รหัสสถานศึกษา', 'สถานศึกษา', 'จังหวัด', 'ภาค', 'หลักสูตร', 'ประเภทวิชา', 'กลุ่มอาชีพ', 'รหัสสาขา', 'สาขาวิชา', 'สถานะ',
    ...lv.map((l) => `ผ่าน ${l.name}`), 'ระดับ (กรรมการชุดที่ 1)', 'ระดับคุณภาพที่ได้รับ (ชุดที่ 2)', 'ระดับตามมติ Board', 'หมายเหตุ Board', 'ส่งเมื่อ'];
  const fmt = (t: number | null) => (t ? new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 16) : '');
  const out = rows.map((r) => [
    r.schoolId, r.schoolName, r.province, r.region, r.eduLevelName, r.categoryName, r.occupationGroupName ?? '', r.majorCode, r.majorName, r.statusLabel,
    ...lv.map((l) => { const x = r.levelSummary?.find((y) => y.name === l.name); return x ? `${x.passed}/${x.total}` : ''; }),
    r.l1LevelName ?? '', r.status === 'final_approved' ? r.resultLevelName : '', r.boardLevelName ?? '', r.boardNote, fmt(r.submittedAt),
  ]);
  await audit(c, 'export_summary', round);
  return csvResponse(toCsv([head, ...out]), `smart-pvet-summary-${round}.csv`);
});

admin.get('/export/detail.csv', async (c) => {
  const db = c.var.db;
  const s = await getSettings(db);
  const round = c.req.query('round') || s.round;
  const [rows, tree] = await Promise.all([reportRows(c, round), loadCriteria(db)]);
  const ids = rows.map((r) => r.id);
  const items = ids.length
    ? await db.select().from(assessmentItems).innerJoin(assessments, eq(assessments.id, assessmentItems.assessmentId)).where(eq(assessments.round, round))
    : [];
  const by = new Map(items.map((x) => [`${x.assessment_items.assessmentId}:${x.assessment_items.subId}`, x.assessment_items]));
  const yn = (v: string | null | undefined) => (v === 'yes' ? 'มี' : v === 'no' ? 'ไม่มี' : '');
  const out: (string | number | null)[][] = [['รหัสสถานศึกษา', 'สถานศึกษา', 'หลักสูตร', 'สาขาวิชา', 'ระดับเกณฑ์', 'ข้อ', 'ข้อย่อย', 'หัวข้อ', 'ลิงก์', 'ชุดที่ 1', 'ข้อเสนอแนะชุดที่ 1', 'ชุดที่ 2', 'ข้อเสนอแนะชุดที่ 2']];
  for (const r of rows)
    for (const l of tree)
      for (const cr of l.criteria)
        for (const sb of cr.subs) {
          const it = by.get(`${r.id}:${sb.id}`);
          out.push([r.schoolId, r.schoolName, r.eduLevelName, r.majorName, l.name, cr.no, sb.code, sb.text || cr.title, it?.evidenceUrl ?? '',
            yn(it?.l1Result), it?.l1Comment ?? '', yn(it?.l2Result), it?.l2Comment ?? '']);
        }
  await audit(c, 'export_detail', round);
  return csvResponse(toCsv(out), `smart-pvet-detail-${round}.csv`);
});

admin.get('/audit', async (c) => {
  const rows = await c.var.db.select().from(auditLogs).orderBy(desc(auditLogs.id)).limit(500);
  return c.json({ logs: rows });
});

export default admin;
