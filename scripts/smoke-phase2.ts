/**
 * Phase 2 smoke test: full school -> set 1 -> set 2 flow against a running `wrangler dev`.
 * Needs local D1 migrated + seeded + test fixtures (see README / CI).
 *   npx tsx scripts/smoke-phase2.ts
 */
import { execFileSync } from 'node:child_process';

const BASE = process.env.BASE ?? 'http://localhost:8787';
const SCHOOL = '1316100039';
const OTHER_SCHOOL = '1380100214';
const PW = 'Review#2569';
let failed = 0;

function sqlLocal(command: string): any[] {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'smart-pvet-db', '--local', '--json', '--command', command], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  return JSON.parse(out)[0]?.results ?? [];
}
const setSwitch = (key: string, on: boolean) => sqlLocal(`INSERT INTO settings (key, value) VALUES ('${key}', '${on ? 1 : 0}') ON CONFLICT(key) DO UPDATE SET value = excluded.value`);

class Client {
  cookie = '';
  async call(method: string, path: string, body?: unknown) {
    const h: Record<string, string> = { origin: BASE };
    if (this.cookie) h.cookie = this.cookie;
    if (body !== undefined) h['content-type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    return { status: r.status, json };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  async login(u: string, p: string) {
    const r = await this.post('/api/login', { username: u, password: p });
    if (r.status !== 200) throw new Error(`login ${u} failed: ${r.status}`);
    return r.json.user;
  }
}

function check(cond: boolean, msg: string, extra?: unknown) {
  if (cond) console.log('  ✓', msg);
  else { console.log('  ✗', msg, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); failed++; }
}

type Sub = { id: number; code: string; evidenceUrl: string; l1?: { result: string | null; comment: string }; l2?: { result: string | null; comment: string } };
const subsOf = (levels: any[], levelNo?: number): Sub[] =>
  levels.filter((l) => levelNo === undefined || l.no === levelNo).flatMap((l: any) => l.criteria.flatMap((c: any) => c.subs));

async function main() {
  setSwitch('school_open', true);
  setSwitch('l1_open', false);
  setSwitch('l2_open', false);
  setSwitch('results_published', false);

  console.log('school');
  const s = new Client();
  await s.login(SCHOOL, SCHOOL);
  check((await s.get('/api/school/assessments')).status === 403, 'school blocked until password changed');
  await s.post('/api/change-password', { currentPassword: SCHOOL, newPassword: 'School#2569y' });
  let r = await s.get('/api/school/options');
  check(r.status === 200 && r.json.majors.length >= 3 && r.json.eduLevels.length >= 2, 'dropdown options (edu levels, categories, majors)');
  const major = r.json.majors.find((m: any) => m.name === 'ช่างยนต์');
  const major2 = r.json.majors.find((m: any) => m.name === 'การบัญชี');
  r = await s.post('/api/school/assessments', { majorId: major.id });
  check(r.status === 201, 'add program', r.json);
  const id = r.json.id;
  check((await s.post('/api/school/assessments', { majorId: major.id })).status === 409, 'duplicate program rejected');
  check((await s.post('/api/school/assessments', { majorId: 999999 })).status === 400, 'unknown major rejected');
  r = await s.get(`/api/school/assessments/${id}`);
  const all = subsOf(r.json.levels);
  check(r.json.editable === true && r.json.levels.length === 4 && all.length === 32, `detail: 4 levels, ${all.length} sub-items, editable`);
  check(all.every((x) => !('l1' in x) && !('l2' in x)), 'school does not see review marks');
  check((await s.post(`/api/school/assessments/${id}/submit`)).status === 400, 'cannot submit without any link');

  r = await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: all[0].id, url: 'javascript:alert(1)' }] });
  check(r.status === 400, 'javascript: URL rejected');
  r = await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: all[0].id, url: 'ftp://x.y/z' }] });
  check(r.status === 400, 'ftp: URL rejected');
  // links for every sub-item of levels 1-3, except one in level 3; none for level 4
  const lv = (await s.get(`/api/school/assessments/${id}`)).json.levels;
  const withLink = [...subsOf(lv, 1), ...subsOf(lv, 2), ...subsOf(lv, 3).slice(1)];
  r = await s.post(`/api/school/assessments/${id}/evidence`, {
    items: withLink.map((x) => ({ subId: x.id, url: `https://drive.google.com/file/d/demo-${x.id}` })),
  });
  check(r.status === 200 && r.json.saved === withLink.length, `saved ${withLink.length} links in one batch`);
  r = await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: withLink[0].id, url: '' }, { subId: withLink[0].id, url: 'https://x.example/again' }] });
  check(r.status === 200 && r.json.saved === 1, 'duplicate subId in one request saved once');
  r = await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: withLink[0].id, url: `https://drive.google.com/file/d/demo-${withLink[0].id}` }] });
  r = await s.get('/api/school/assessments');
  check(r.json.assessments[0].links === withLink.length && r.json.totalSubs === 32, 'list shows link count');
  r = await s.post(`/api/school/assessments/${id}/submit`);
  check(r.status === 200 && r.json.status === 'submitted', 'submit');
  r = await s.get(`/api/school/assessments/${id}`);
  check(r.json.editable === true, 'still editable after submit while school system open');
  r = await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: withLink[1].id, url: 'https://drive.google.com/file/d/edited' }] });
  check(r.status === 200, 'edit link after submit');
  r = await s.post(`/api/school/assessments/${id}/submit`);
  check(r.status === 200 && r.json.resubmitted === true, 're-submit');
  r = await s.post('/api/school/assessments', { majorId: major2.id });
  const extra = r.json.id;
  await s.post(`/api/school/assessments/${extra}/evidence`, { items: [{ subId: all[0].id, url: 'https://x.example/a' }] });
  await s.post(`/api/school/assessments/${extra}/submit`);
  check((await s.post(`/api/school/assessments/${extra}/delete`)).status === 200, 'delete a submitted program');

  const other = new Client();
  await other.login(OTHER_SCHOOL, OTHER_SCHOOL);
  await other.post('/api/change-password', { currentPassword: OTHER_SCHOOL, newPassword: 'Other#2569z' });
  check((await other.get(`/api/school/assessments/${id}`)).status === 404, "other school cannot read this school's program");
  r = await other.post('/api/school/assessments', { majorId: major.id });
  check((await other.post(`/api/school/assessments/${r.json.id}/delete`)).status === 200, 'draft program can be deleted');

  console.log('committee set 1');
  const rev = new Client();
  await rev.login('rev1', PW);
  r = await rev.get('/api/review/assessments');
  check(r.status === 200 && r.json.assessments.some((x: any) => x.id === id) && r.json.todoStatus === 'submitted', 'reviewer_1 sees assigned program');
  check(r.json.assessments.every((x: any) => x.schoolId === SCHOOL), 'reviewer_1 sees only assigned schools');
  const revB = new Client();
  await revB.login('rev1b', PW);
  check((await revB.get(`/api/review/assessments/${id}`)).status === 404, 'unassigned reviewer: detail 404');
  check((await revB.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: all[0].id, result: 'yes' }] })).status === 404, 'unassigned reviewer: cannot mark');
  check((await s.get('/api/review/assessments')).status === 403, 'school cannot use review API');

  r = await rev.get(`/api/review/assessments/${id}`);
  check(r.json.editableStage === null && /ปิด/.test(r.json.lockedReason), 'l1 switch off -> read-only');
  check((await rev.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: all[0].id, result: 'yes' }] })).status === 403, 'l1 closed -> marks 403');
  setSwitch('l1_open', true);
  r = await rev.get(`/api/review/assessments/${id}`);
  check(r.json.editableStage === 1 && r.json.summaryL2 === null, 'l1 open -> editable stage 1, set-2 hidden');
  const app = new Client();
  await app.login('app2', PW);
  check((await app.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: all[0].id, result: 'yes' }] })).status === 409, 'approver_2 cannot mark at submitted');

  r = await rev.post(`/api/review/assessments/${id}/marks`, { items: withLink.slice(0, 5).map((x) => ({ subId: x.id, result: 'yes', comment: '' })) });
  check(r.status === 200 && r.json.stage === 1, 'set 1 saves some marks');
  r = await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: withLink[2].id, url: 'https://drive.google.com/file/d/changed' }] });
  check(r.status === 200 && r.json.clearedReviewMarks === 1, 'school changes a reviewed link -> set-1 mark cleared');
  r = await rev.get(`/api/review/assessments/${id}`);
  check(subsOf(r.json.levels).find((x) => x.id === withLink[2].id)!.l1!.result === null, 'reviewer sees the cleared mark');
  r = await rev.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: withLink[2].id, result: 'yes', comment: '' }] });
  setSwitch('school_open', false);
  check((await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: all[0].id, url: '' }] })).status === 403, 'school system closed -> cannot edit');
  check((await s.post(`/api/school/assessments/${id}/submit`)).status === 403, 'school system closed -> cannot submit');
  setSwitch('school_open', true);
  r = await rev.post(`/api/review/assessments/${id}/approve`, { remark: '' });
  check(r.status === 400 && r.json.error === 'incomplete' && r.json.missing.length === withLink.length - 5, 'approve blocked while linked items unmarked');
  r = await rev.post(`/api/review/assessments/${id}/marks`, {
    items: withLink.map((x, i) => ({ subId: x.id, result: 'yes', comment: i === 0 ? 'หลักฐานครบถ้วน' : '' })),
  });
  check(r.json.summary.achievedLevelName === 'ระดับพัฒนา', 'set 1 live summary = ระดับพัฒนา (level 3 has an item without link)', r.json.summary);
  r = await rev.post(`/api/review/assessments/${id}/approve`, { remark: 'ตรวจครบ' });
  check(r.status === 200 && r.json.status === 'approved_l1', 'set 1 approve -> approved_l1');
  check((await rev.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: all[0].id, result: 'no' }] })).status === 409, 'set 1 locked after approve');
  check((await rev.post(`/api/review/assessments/${id}/approve`)).status === 409, 'second approve rejected');
  check((await s.post(`/api/school/assessments/${id}/evidence`, { items: [{ subId: all[0].id, url: '' }] })).status === 409, 'school locked after set 1 approves');
  check((await s.post(`/api/school/assessments/${id}/delete`)).status === 409, 'school cannot delete after set 1 approves');

  console.log('committee set 2');
  check((await app.post(`/api/review/assessments/${id}/copy-l1`)).status === 403, 'l2 closed -> copy 403');
  setSwitch('l2_open', true);
  r = await app.get(`/api/review/assessments/${id}`);
  const sub0 = subsOf(r.json.levels).find((x) => x.id === withLink[0].id)!;
  check(r.json.editableStage === 2 && sub0.l1?.comment === 'หลักฐานครบถ้วน', 'approver_2 sees set-1 marks and comments');
  r = await app.post(`/api/review/assessments/${id}/copy-l1`);
  check(r.status === 200 && r.json.copied >= withLink.length && r.json.summary.achievedLevelName === 'ระดับพัฒนา', `copy set 1 -> ${r.json.copied} items`);
  const std0 = withLink[0];
  r = await app.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: std0.id, result: 'no', comment: 'ลิงก์เปิดไม่ได้' }] });
  check(r.json.summary.achievedLevelName === 'ไม่ผ่านเกณฑ์ระดับใด' && r.json.summary.levels[1].complete === true,
    'step-up: Standard incomplete -> no level even though Develop complete', r.json.summary);
  r = await app.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: std0.id, result: 'yes', comment: 'แก้ไขแล้ว ใช้ได้' }] });
  check(r.json.summary.achievedLevelName === 'ระดับพัฒนา', 'set 2 back to ระดับพัฒนา');
  r = await app.post(`/api/review/assessments/${id}/approve`, { remark: 'อนุมัติ' });
  check(r.status === 200 && r.json.status === 'final_approved' && r.json.summary.achievedLevelName === 'ระดับพัฒนา', 'set 2 approve -> final_approved, ระดับพัฒนา');
  check((await app.post(`/api/review/assessments/${id}/marks`, { items: [{ subId: std0.id, result: 'no' }] })).status === 409, 'locked after final approval');

  const logs = sqlLocal(`SELECT action, from_status, to_status FROM approval_logs WHERE assessment_id = ${id} ORDER BY id`);
  check(logs.map((l) => l.action).join(',') === 'submit,submit,approve_l1,approve_l2', 'approval_logs: submit, re-submit, approve_l1, approve_l2', logs);
  const row = sqlLocal(`SELECT result_level_name, status FROM assessments WHERE id = ${id}`)[0];
  check(row.result_level_name === 'ระดับพัฒนา' && row.status === 'final_approved', 'result stored on assessment');

  console.log('school sees result');
  r = await s.get(`/api/school/assessments/${id}`);
  check(r.json.assessment.resultLevelName === null && !('l2' in subsOf(r.json.levels)[0]), 'result hidden until admin publishes');
  check((await s.get('/api/school/assessments')).json.assessments.find((x: any) => x.id === id).resultLevelName === null, 'list hides result until published');
  setSwitch('results_published', true);
  r = await s.get(`/api/school/assessments/${id}`);
  const ss = subsOf(r.json.levels).find((x) => x.id === std0.id)!;
  check(r.json.assessment.resultLevelName === 'ระดับพัฒนา' && ss.l2?.comment === 'แก้ไขแล้ว ใช้ได้' && ss.l1?.comment === 'หลักฐานครบถ้วน', 'school sees result + set 2 and set 1 comments');
  setSwitch('school_open', false);
  r = await s.get(`/api/school/assessments/${id}`);
  check(r.json.assessment.resultLevelName === 'ระดับพัฒนา' && r.json.editable === false, 'school_open off: result still visible (published), read-only');
  check((await s.post('/api/school/assessments', { majorId: major.id })).status === 403, 'school_open off -> cannot add');
  setSwitch('results_published', false);
  r = await s.get(`/api/school/assessments/${id}`);
  check(r.json.assessment.resultLevelName === null, 'unpublish -> hidden again');
  setSwitch('school_open', true);

  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
