/**
 * Smoke test against a running `wrangler dev` (local D1 migrated + seeded).
 *   BASE=http://localhost:8787 ADMIN_PW=... SCHOOL=1335100015 npx tsx scripts/smoke.ts
 */
const BASE = process.env.BASE ?? 'http://localhost:8787';
const ADMIN_PW = process.env.ADMIN_PW ?? '';
const SCHOOL = process.env.SCHOOL ?? '1335100015';
let failed = 0;

class Client {
  cookie = '';
  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const h: Record<string, string> = { origin: BASE, ...headers };
    if (this.cookie) h.cookie = this.cookie;
    if (body !== undefined && !h['content-type']) h['content-type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0].endsWith('=') ? '' : sc.split(';')[0];
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    return { status: r.status, json, setCookie: sc ?? '' };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}, h?: Record<string, string>) => this.call('POST', p, b, h);
}

function check(cond: boolean, msg: string) {
  if (cond) console.log('  ✓', msg);
  else { console.log('  ✗', msg); failed++; }
}

async function main() {
  const a = new Client();
  check((await a.get('/api/health')).status === 200, 'health');
  check((await a.get('/api/me')).status === 401, 'me without session -> 401');
  check((await a.post('/api/login', { username: 'admin', password: 'wrong' })).status === 401, 'wrong password -> 401');
  let r = await a.post('/api/login', { username: 'admin', password: ADMIN_PW });
  check(r.status === 200 && r.json.user.mustChangePassword === true, 'admin login, must change password');
  check(/HttpOnly/i.test(r.setCookie) && /Secure/i.test(r.setCookie) && /SameSite=Lax/i.test(r.setCookie), 'cookie HttpOnly; Secure; SameSite=Lax');
  r = await a.get('/api/me');
  check(r.status === 200 && r.json.user.role === 'admin' && r.json.settings.round === '2569', '/api/me works before password change');
  check((await a.get('/api/admin/health')).status === 403, 'admin route blocked until password changed');
  r = await a.post('/api/change-password', { currentPassword: ADMIN_PW, newPassword: 'short' });
  check(r.status === 400, 'short new password rejected');
  r = await a.post('/api/change-password', { currentPassword: ADMIN_PW, newPassword: 'Admin#Pvet2569' });
  check(r.status === 200, 'admin password changed');
  check((await a.get('/api/admin/health')).status === 200, 'admin route allowed after change');

  check((await a.post('/api/change-password', {}, { origin: 'https://evil.example' })).status === 403, 'cross-origin POST blocked');
  check((await a.call('POST', '/api/logout', 'x=1', { 'content-type': 'application/x-www-form-urlencoded' })).status === 415, 'form POST blocked (JSON only)');

  const s = new Client();
  r = await s.post('/api/login', { username: SCHOOL, password: SCHOOL });
  check(r.status === 200 && r.json.user.role === 'school', 'school login with code as initial password');
  r = await s.post('/api/change-password', { currentPassword: SCHOOL, newPassword: SCHOOL });
  check(r.status === 400, 'school cannot reuse code as new password');
  await s.post('/api/change-password', { currentPassword: SCHOOL, newPassword: 'School#2569x' });
  check((await s.get('/api/admin/health')).status === 403, 'school forbidden on admin route');
  check((await new Client().post('/api/login', { username: SCHOOL, password: SCHOOL })).status === 401, 'old school password no longer works');

  const t = new Client();
  for (let i = 0; i < 10; i++) await t.post('/api/login', { username: 'throttle-test', password: 'x' });
  check((await t.post('/api/login', { username: 'throttle-test', password: 'x' })).status === 429, 'login throttled after 10 failures');

  check((await a.post('/api/logout')).status === 200, 'logout');
  check((await a.get('/api/me')).status === 401, 'session gone after logout');

  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}
main();
