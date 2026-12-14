# Project Context: Smart Pvet Assessment System (ระบบประเมิน Smart Pvet)

Vocational schools (สถานศึกษา) submit evidence links for each of their programs (สาขาวิชา) against the
Smart Pvet criteria (4 levels). Committee set 1 reviews, committee set 2 reviews and gives the final result.
Admin controls everything. UI language: Thai.

## Scale
- ~450 schools, several programs each. Criteria: 4 levels, 27 items, ~33 sub-items (editable by admin).
- Evidence is link-only (no file uploads).
- Programs are chosen with a 4-level dropdown: หลักสูตร (`edu_levels`, e.g. หลักสูตร ปวช.67 / ปวส.67) →
  ประเภทวิชา (`categories`) → กลุ่มอาชีพ (`occupation_groups`) → สาขาวิชา (`majors`).
- UI: light purple theme (`brand-*` in web/src/index.css), font Prompt. Public pages: `/` (landing, texts/logos
  from settings) and `/guide`. Never use window.confirm/alert/prompt: use `confirmDialog` / `promptDialog`
  (web/src/components/dialog.tsx). Clickable elements show the pointer cursor (index.css).
- Drizzle renders column refs unqualified: in correlated sub-queries always qualify the outer table explicitly.

## Tech Stack (strict)
- Backend: Hono on Cloudflare Workers (TypeScript). Database: Cloudflare D1 via Drizzle ORM.
- Frontend (phase 3): React + Vite + TypeScript + Tailwind, served by Workers Assets on the same origin.
- Auth: D1-backed sessions, cookie `sid` with `HttpOnly; Secure; SameSite=Lax`. Only a SHA-256 hash of the
  session token is stored. Passwords: PBKDF2-SHA256 via Web Crypto, 100,000 iterations (Workers maximum).
  School accounts created by seed/import/reset store the marker `!initial` (= initial password is the
  10-digit code, `must_change_password` = 1) so bulk imports stay within Worker CPU limits; see `checkPassword`.
- Web Standard APIs only in `src/` (no `fs`, node `crypto`, `bcrypt`). Node APIs are allowed only in `scripts/`.

## Roles
| role | login | can do |
|---|---|---|
| `school` | 10-digit school code (initial password = the code, must change on first login) | manage own programs, edit evidence URLs, submit / re-submit, delete — whenever `school_open` is on |
| `reviewer_1` | username created by admin | review assigned schools' programs in `submitted`, approve → `approved_l1` |
| `approver_2` | username created by admin | review assigned schools' programs in `approved_l1`, approve → `final_approved` (final result) |
| `committee_3` | username created by admin | read-only view of **every** school (no assignments): set-1/set-2 results and comments, dashboard, printable Board reports; records the Board decision (`board_level_*`) on `final_approved` programs while `l3_open` is on |
| `admin` | `admin` | everything: open/close systems, criteria, users, assignments, majors, unlock/reset, export |

## Workflow & state rules (enforce on the backend, never only in the UI)
`draft` → (school submits) → `submitted` → (reviewer_1 approves) → `approved_l1` → (approver_2 approves) → `final_approved`
- There is **no return-to-school** step by committees. Only `admin` may move an assessment back to any
  earlier status (logged).
- The owning school may edit `evidence_url`, (re-)submit and delete **whenever `school_open` is on**
  (owner decision 2026-12-03). Submit/re-submit applies to `draft`/`submitted` only.
- **Committees (and admin acting as one) can write marks, copy or approve only while `school_open` is OFF.**
  The admin closes the school system before review starts, so links cannot change during review.
  No status-based school lock and no automatic clearing of marks (both rejected by the owner).
- `submitted`: only `reviewer_1` assigned to that school (or `admin`) writes `l1_result`/`l1_comment`.
- `approved_l1`: only `approver_2` assigned to that school (or `admin`) writes `l2_result`/`l2_comment`;
  approver_2 can see set-1 results and copy them.
- Every action is also gated by the system switches in `settings`: `school_open`, `l1_open`, `l2_open`, `l3_open`.
  When a switch is off, that role is read-only. Review writes additionally require `school_open` = off.
- Reviewers only see schools assigned to them in `assignments` (many-to-many; one reviewer → many schools).
- Schools see results and comments only when status is `final_approved` **and the admin has published results**
  (`results_published` = '1'; set-1 comments additionally require `show_l1_to_school` = '1'). The Board level, when
  recorded, is shown to the school next to the set-2 result.
- Board decision (committee_3 / admin, owner decision 2026-12-14): only on `final_approved`; `board_level_id` 0 =
  ไม่ผ่านเกณฑ์ระดับใด, NULL = not decided; logged in `approval_logs` as `board_decision`. When the admin moves a program
  out of `final_approved`, the Board decision is withdrawn together with the set-2 result.
- "School finished entering data" (set-3 dashboard) = has ≥1 program and none in `draft`.

## Evidence & review rules
- The school only pastes links (one URL per sub-item). It does NOT choose มี/ไม่มี.
- Committees mark each sub-item `yes` (มี) / `no` (ไม่มี) and may comment per sub-item.
- A sub-item without a link counts as `no`. Before approving, every sub-item that has a link must be marked.
- Validate every URL with Zod (`http://` or `https://` only) on frontend and backend. Empty = delete link.

## Level calculation (`src/utils/evaluator.ts`, used by backend and frontend)
- An item passes if its sub-items pass: `logic = 'all'` → every sub-item `yes`; `logic = 'any'` → at least one.
- A level is complete when every item in it passes.
- **Strict step-up:** levels are checked from low to high; the result is the highest level such that it and
  every level below it are complete. The first incomplete level stops the climb
  (e.g. Standard + Excellent complete but Develop missing one item → ระดับมาตรฐาน; Standard incomplete →
  ไม่ผ่านเกณฑ์ระดับใด). Confirmed by the project owner on 2026-12-03; this replaces the earlier
  "highest complete level" rule. Per-level passed/total counts are still stored and shown.
- The final result uses set-2 (`l2_result`). Recalculate on every set-2 save/approve and on admin recalculation.
  The set-1 result is stored too (`l1_level_*`, on set-1 save/approve and admin recalculation) for set 3.

## Engineering rules (MUST FOLLOW)
1. **D1 batching:** saving many rows (evidence, reviews, imports) uses `db.batch([...])` / `env.DB.batch()`
   in one round-trip. Never run queries sequentially in a loop.
2. **RBAC + state check in every endpoint** (see above). Use the `requireRole` middleware plus explicit
   status/assignment/switch checks.
3. **CSRF:** mutating API calls must be JSON and pass the `Origin` check middleware.
4. **Audit:** every status change inserts into `approval_logs`; admin changes insert into `audit_logs`.
5. **Login throttling:** max 10 failed attempts per username per 15 minutes (`login_attempts`).
6. Schema changes: edit `src/db/schema.ts`, run `npm run db:generate`, commit the new migration in `migrations/`.
7. Keep tests green: `npm run typecheck`, `npm test`, `npm run smoke` (against `wrangler dev`).

## Work in phases (one phase per request, report and wait for approval)
1. Project setup, schema, migrations, auth (`/api/login`, `/api/logout`, `/api/me`, `/api/change-password`), middleware, seed.
2. Backend APIs: school programs + evidence + submit; committee lists, review save, approve, copy set-1; level calculation.
3. Frontend (React + Vite + Tailwind): login, change password, school pages, committee dashboard + review page (4 level tabs).
4. Admin (switches, criteria CRUD, schools/users/assignments, majors import, unlock/reset), Excel/CSV export,
   PDF-friendly report, cron cleanup of sessions, Workers Assets, GitHub Actions deploy.
All four phases are done (2026-12-03); committee set 3 added 2026-12-14. Deploy: `.github/workflows/deploy.yml`
(after CI on main). Admin password reset: `.github/workflows/reset-admin.yml` (manual, secret `ADMIN_NEW_PASSWORD`).
