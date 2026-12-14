/**
 * Committee set 3 (committee_3) smoke test. Runs after smoke.ts + smoke-phase2.ts (needs their final_approved program).
 *   ADMIN_PW='Admin#Pvet2569' npx tsx scripts/smoke-board.ts
 */
import { execFileSync } from 'node:child_process';

const BASE = process.env.BASE ?? 'http://localhost:8787';
const ADMIN_PW = process.env.ADMIN_PW ?? 'Admin#Pvet2569';
const PW = 'Review#2569';
const SCHOOL = '1316100039';
let failed = 0;

const sqlLocal = (command: string): any[] =>
  JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'smart-pvet-db', '--local', '--json', '--command', command], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0]?.results ?? [];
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
    let json: any = null;
    try { json = JSON.parse(await r.text()); } catch {}
    return { status: r.status, json };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
  async login(u: string, p: string) {
    const r = await this.post('/api/login', { username: u, password: p });
    if (r.status !== 200) throw new Error(`login ${u} failed: ${r.status}`);
  }
}
function check(cond: boolean, msg: string, extra?: unknown) {
  if (cond) console.log('  ✓', msg);
  else { console.log('  ✗', msg, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); failed++; }
}

async function main() {
  const b = new Client();
  await b.login('board3', PW);
  const rev = new Client();
  await rev.login('rev1', PW);
  const a = new Client();
  await a.login('admin', ADMIN_PW);

  console.log('access');
  check((await rev.get('/api/board/overview')).status === 403, 'reviewer_1 cannot use /api/board');
  check((await b.get('/api/review/assessments')).status === 403, 'committee_3 cannot use /api/review');
  check((await b.get('/api/admin/dashboard')).status === 403, 'committee_3 cannot use /api/admin');

  console.log('overview');
  let r = await b.get('/api/board/overview');
  check(r.status === 200 && r.json.schools.total > 0 && r.json.schools.done >= 1, 'overview: schools counted, fixture school done', r.json.schools);
  check(r.json.programs.final >= 1 && r.json.programs.withL2Comments >= 1, 'overview: final + set-2 comments counted', r.json.programs);
  check(r.json.schools.done + r.json.schools.partial + r.json.schools.none === r.json.schools.total, 'done + partial + none = total');
  check(r.json.resultsL2.find((x: any) => x.name === 'ระดับพัฒนา')?.n >= 1, 'result distribution has ระดับพัฒนา');
  check(!r.json.schoolsNotDone.some((x: any) => x.id === SCHOOL), 'fixture school not in not-done list');

  console.log('list');
  r = await b.get('/api/board/assessments');
  const fin = r.json.rows.find((x: any) => x.schoolId === SCHOOL && x.status === 'final_approved');
  check(!!fin && fin.l2LevelName === 'ระดับพัฒนา' && fin.l1LevelName === 'ระดับพัฒนา', 'list shows set-1 and set-2 levels', fin);
  check(fin.l2Comments >= 1 && fin.l1Marked > 0 && fin.l2Marked > 0 && fin.links > 0, 'list has progress counts');
  check(fin.boardLevelId === null, 'no Board decision yet');

  console.log('comments');
  r = await b.get(`/api/board/comments?schoolId=${SCHOOL}`);
  const p = r.json.programs.find((x: any) => x.id === fin.id);
  check(!!p && p.items.length >= 1 && p.items.every((i: any) => i.l2Comment.trim() !== '') && p.items.some((i: any) => i.l2Comment === 'แก้ไขแล้ว ใช้ได้'), 'only set-2 comment items', p?.items);
  check(p.items[0].levelName && p.items[0].no, 'items carry level and item number');

  console.log('detail + decision');
  r = await b.get(`/api/board/assessments/${fin.id}`);
  check(r.status === 200 && r.json.canDecide === true && r.json.summaryL1 && r.json.summaryL2 && 'l1' in r.json.levels[0].criteria[0].subs[0] && 'l2' in r.json.levels[0].criteria[0].subs[0], 'detail shows both sets, can decide');
  const opts = r.json.levelOptions;
  const top = opts.find((o: any) => o.name === 'ระดับความเป็นเลิศ') ?? opts[2];
  check((await b.post(`/api/board/assessments/${fin.id}/decision`, { levelId: 999999 })).status === 400, 'unknown level rejected');
  setSwitch('l3_open', false);
  check((await b.post(`/api/board/assessments/${fin.id}/decision`, { levelId: top.id })).status === 403, 'l3 closed -> 403');
  setSwitch('l3_open', true);
  r = await b.post(`/api/board/assessments/${fin.id}/decision`, { levelId: top.id, note: 'Board ปรับระดับตามหลักฐานเพิ่มเติม' });
  check(r.status === 200 && r.json.boardLevelName === top.name, 'Board decision saved');
  r = await b.post(`/api/board/assessments/${fin.id}/decision`, { levelId: 0, note: '' });
  check(r.json.boardLevelName === 'ไม่ผ่านเกณฑ์ระดับใด', 'decision 0 = ไม่ผ่านเกณฑ์ระดับใด');
  r = await b.post(`/api/board/assessments/${fin.id}/decision`, { levelId: top.id, note: 'มติที่ประชุม' });
  const logs = sqlLocal(`SELECT action, remark FROM approval_logs WHERE assessment_id = ${fin.id} AND action = 'board_decision'`);
  check(logs.length === 3 && logs[2].remark.includes('มติที่ประชุม'), 'decisions logged in approval_logs', logs);
  r = await b.get('/api/board/overview');
  check(r.json.programs.boardDecided >= 1 && r.json.resultsBoard.find((x: any) => x.name === top.name)?.n >= 1, 'overview counts Board decision');

  console.log('school + export');
  const csv = await fetch(`${BASE}/api/admin/export/summary.csv`, { headers: { cookie: a.cookie } }).then((x) => x.text());
  check(csv.includes('ระดับตามมติ Board') && csv.includes(top.name) && csv.includes('มติที่ประชุม'), 'summary CSV has Board decision');

  console.log('admin moves status back -> decision withdrawn');
  r = await a.post(`/api/admin/assessments/${fin.id}/status`, { status: 'approved_l1', clear: 'none', remark: 'ทดสอบ' });
  const row = sqlLocal(`SELECT board_level_id, board_level_name, l1_level_name FROM assessments WHERE id = ${fin.id}`)[0];
  check(r.status === 200 && row.board_level_id === null && row.l1_level_name === 'ระดับพัฒนา', 'board decision cleared, set-1 level kept', row);
  check((await b.post(`/api/board/assessments/${fin.id}/decision`, { levelId: top.id })).status === 409, 'cannot decide before final');
  r = await a.post(`/api/admin/assessments/${fin.id}/status`, { status: 'final_approved', clear: 'none', remark: 'คืนสถานะ' });
  r = await a.post('/api/admin/recalculate');
  check(r.status === 200 && r.json.recalculatedL1 >= 1, 'recalculate covers set 1', r.json);

  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
