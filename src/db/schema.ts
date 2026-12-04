import { sql } from 'drizzle-orm';
import { index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const now = sql`(unixepoch())`;

// ---------------------------------------------------------------- settings (system switches etc.)
export const settings = sqliteTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// ---------------------------------------------------------------- accounts
// id = login name: 10-digit school code for schools, username for committee/admin
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    role: text('role', { enum: ['school', 'reviewer_1', 'approver_2', 'admin'] }).notNull(),
    name: text('name').notNull(),
    province: text('province'),
    region: text('region'),
    passwordHash: text('password_hash').notNull(),
    mustChangePassword: integer('must_change_password', { mode: 'boolean' }).notNull().default(true),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: integer('created_at').notNull().default(now),
    updatedAt: integer('updated_at').notNull().default(now),
  },
  (t) => [index('idx_users_role').on(t.role)],
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(), // SHA-256 of the cookie token
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: integer('expires_at').notNull(),
    createdAt: integer('created_at').notNull().default(now),
  },
  (t) => [index('idx_sessions_user_id').on(t.userId), index('idx_sessions_expires').on(t.expiresAt)],
);

export const loginAttempts = sqliteTable(
  'login_attempts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    key: text('key').notNull(),
    at: integer('at').notNull(),
  },
  (t) => [index('idx_login_attempts_key_at').on(t.key, t.at)],
);

// reviewer_1 / approver_2  <->  school (many-to-many)
export const assignments = sqliteTable(
  'assignments',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    schoolId: text('school_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.userId, t.schoolId] }), index('idx_assignments_school').on(t.schoolId)],
);

// ---------------------------------------------------------------- dropdown master data
// หลักสูตร (table name kept from v1): e.g. "หลักสูตร ปวช.67", "หลักสูตร ปวส.67"
export const eduLevels = sqliteTable('edu_levels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(), // หลักสูตร ปวช.67 / หลักสูตร ปวส.67
  sortOrder: integer('sort_order').notNull().default(0),
});

export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(), // ประเภทวิชา
  sortOrder: integer('sort_order').notNull().default(0),
});

export const occupationGroups = sqliteTable('occupation_groups', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(), // กลุ่มอาชีพ
  sortOrder: integer('sort_order').notNull().default(0),
});

export const majors = sqliteTable(
  'majors',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    eduLevelId: integer('edu_level_id').notNull().references(() => eduLevels.id),
    categoryId: integer('category_id').notNull().references(() => categories.id),
    occupationGroupId: integer('occupation_group_id').references(() => occupationGroups.id), // กลุ่มอาชีพ
    code: text('code').notNull().default(''),
    name: text('name').notNull(), // สาขาวิชา
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [uniqueIndex('uq_majors').on(t.eduLevelId, t.categoryId, t.name)],
);

// ---------------------------------------------------------------- criteria (editable by admin)
export const levels = sqliteTable('levels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(), // ระดับมาตรฐาน
  nameEn: text('name_en').notNull().default(''), // Standard
  sortOrder: integer('sort_order').notNull().default(0), // low -> high
});

export const criteria = sqliteTable(
  'criteria',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    levelId: integer('level_id').notNull().references(() => levels.id),
    title: text('title').notNull(),
    logic: text('logic', { enum: ['all', 'any'] }).notNull().default('all'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('idx_criteria_level').on(t.levelId)],
);

// every criterion has >= 1 sub-item; a sub-item with empty code/text represents an item without sub-items
export const subCriteria = sqliteTable(
  'sub_criteria',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    criterionId: integer('criterion_id').notNull().references(() => criteria.id),
    code: text('code').notNull().default(''), // e.g. 2.2.1
    text: text('text').notNull().default(''),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (t) => [index('idx_sub_criteria_criterion').on(t.criterionId)],
);

// ---------------------------------------------------------------- assessments (one per school program per round)
export const assessments = sqliteTable(
  'assessments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    schoolId: text('school_id').notNull().references(() => users.id),
    round: text('round').notNull(),
    majorId: integer('major_id').notNull().references(() => majors.id),
    status: text('status', { enum: ['draft', 'submitted', 'approved_l1', 'final_approved'] }).notNull().default('draft'),
    resultLevelId: integer('result_level_id'),
    resultLevelName: text('result_level_name'),
    levelSummary: text('level_summary'), // JSON: [{levelId, passed, total, complete}]
    submittedAt: integer('submitted_at'),
    l1At: integer('l1_at'),
    l1By: text('l1_by'),
    l2At: integer('l2_at'),
    l2By: text('l2_by'),
    createdAt: integer('created_at').notNull().default(now),
    updatedAt: integer('updated_at').notNull().default(now),
  },
  (t) => [
    uniqueIndex('uq_assessments_school_round_major').on(t.schoolId, t.round, t.majorId),
    index('idx_assessments_status').on(t.round, t.status),
  ],
);

// one row per assessment x sub-item (created on first save)
export const assessmentItems = sqliteTable(
  'assessment_items',
  {
    assessmentId: integer('assessment_id').notNull().references(() => assessments.id, { onDelete: 'cascade' }),
    subId: integer('sub_id').notNull().references(() => subCriteria.id, { onDelete: 'cascade' }),
    evidenceUrl: text('evidence_url').notNull().default(''),
    l1Result: text('l1_result', { enum: ['yes', 'no'] }),
    l1Comment: text('l1_comment').notNull().default(''),
    l1By: text('l1_by'),
    l2Result: text('l2_result', { enum: ['yes', 'no'] }),
    l2Comment: text('l2_comment').notNull().default(''),
    l2By: text('l2_by'),
    updatedAt: integer('updated_at').notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.assessmentId, t.subId] })],
);

// ---------------------------------------------------------------- logs
export const approvalLogs = sqliteTable(
  'approval_logs',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    assessmentId: integer('assessment_id').notNull().references(() => assessments.id, { onDelete: 'cascade' }),
    actorId: text('actor_id').notNull(),
    action: text('action', { enum: ['submit', 'approve_l1', 'approve_l2', 'admin_set_status'] }).notNull(),
    fromStatus: text('from_status').notNull(),
    toStatus: text('to_status').notNull(),
    remark: text('remark').notNull().default(''),
    createdAt: integer('created_at').notNull().default(now),
  },
  (t) => [index('idx_logs_assessment_id').on(t.assessmentId)],
);

export const auditLogs = sqliteTable('audit_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  actorId: text('actor_id').notNull(),
  action: text('action').notNull(),
  detail: text('detail').notNull().default(''),
  createdAt: integer('created_at').notNull().default(now),
});

export type Role = (typeof users.$inferSelect)['role'];
export type AssessmentStatus = (typeof assessments.$inferSelect)['status'];
