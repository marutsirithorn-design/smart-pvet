/**
 * Test-only data for the smoke test (NEVER run against the production database).
 *   npx tsx scripts/test-fixtures.ts && npx wrangler d1 execute smart-pvet-db --local --file seed/test-fixtures.sql
 *
 * Creates: majors from data/majors.example.csv, committee accounts (password "Review#2569", already changed),
 * and assignments to school 1316100039.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hashPassword } from '../src/lib/password';

const q = (v: string) => `'${v.replace(/'/g, "''")}'`;
export const FIXTURE_PASSWORD = 'Review#2569';
export const FIXTURE_SCHOOL = '1316100039';

async function main() {
  const out = ['-- test fixtures (local only)'];
  const rows = readFileSync('data/majors.example.csv', 'utf8').replace(/^﻿/, '').trim().split(/\r?\n/).slice(1);
  for (const line of rows) {
    const [edu, cat, group, code, name] = line.split(',').map((x) => x.trim());
    out.push(`INSERT OR IGNORE INTO edu_levels (name) VALUES (${q(edu)});`);
    out.push(`INSERT OR IGNORE INTO categories (name) VALUES (${q(cat)});`);
    out.push(`INSERT OR IGNORE INTO occupation_groups (name) VALUES (${q(group)});`);
    out.push(
      `INSERT OR IGNORE INTO majors (edu_level_id, category_id, occupation_group_id, code, name) SELECT e.id, c.id, g.id, ${q(code)}, ${q(name)} FROM edu_levels e, categories c, occupation_groups g WHERE e.name = ${q(edu)} AND c.name = ${q(cat)} AND g.name = ${q(group)};`,
    );
  }
  const users: [string, string, string][] = [
    ['rev1', 'reviewer_1', 'กรรมการชุดที่ 1 (ทดสอบ)'],
    ['rev1b', 'reviewer_1', 'กรรมการชุดที่ 1 อีกคน (ไม่ได้รับมอบหมาย)'],
    ['app2', 'approver_2', 'กรรมการชุดที่ 2 (ทดสอบ)'],
    ['board3', 'committee_3', 'กรรมการชุดที่ 3 (ทดสอบ)'],
  ];
  for (const [id, role, name] of users) {
    out.push(
      `INSERT OR IGNORE INTO users (id, role, name, password_hash, must_change_password) VALUES (${q(id)}, ${q(role)}, ${q(name)}, ${q(await hashPassword(FIXTURE_PASSWORD))}, 0);`,
    );
  }
  out.push(`INSERT OR IGNORE INTO assignments (user_id, school_id) VALUES ('rev1', ${q(FIXTURE_SCHOOL)}), ('app2', ${q(FIXTURE_SCHOOL)});`);
  mkdirSync('seed', { recursive: true });
  writeFileSync('seed/test-fixtures.sql', out.join('\n') + '\n');
  console.log('seed/test-fixtures.sql written');
}

main();
