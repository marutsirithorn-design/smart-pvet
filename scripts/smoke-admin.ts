/**
 * Phase 4 admin API smoke test (run after smoke.ts + smoke-phase2.ts against `wrangler dev`).
 *   ADMIN_PW='Admin#Pvet2569' npx tsx scripts/smoke-admin.ts
 */
const BASE = process.env.BASE ?? 'http://localhost:8787';
const ADMIN_PW = process.env.ADMIN_PW ?? 'Admin#Pvet2569'; // smoke.ts changes the admin password to this
let failed = 0;

class Client {
  cookie = '';
  async call(method: string, path: string, body?: unknown) {
    const h: Record<string, string> = { origin: BASE };
    if (this.cookie) h.cookie = this.cookie;
    if (method !== 'GET') h['content-type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: method === 'GET' ? undefined : JSON.stringify(body ?? {}) });
    const sc = r.headers.get('set-cookie');
    if (sc) this.cookie = sc.split(';')[0];
    const text = await r.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    return { status: r.status, json, text, headers: r.headers };
  }
  get = (p: string) => this.call('GET', p);
  post = (p: string, b: unknown = {}) => this.call('POST', p, b);
}
function check(cond: boolean, msg: string, extra?: unknown) {
  if (cond) console.log('  ✓', msg);
  else { console.log('  ✗', msg, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); failed++; }
}

const used0 = (md: any) => md.json.majors.find((m: any) => m.used > 0).id;

async function main() {
  const a = new Client();
  let r = await a.post('/api/login', { username: 'admin', password: ADMIN_PW });
  check(r.status === 200, 'admin login');
  const rev = new Client();
  await rev.post('/api/login', { username: 'rev1', password: 'Review#2569' });
  check((await rev.get('/api/admin/settings')).status === 403, 'non-admin blocked from admin API');

  console.log('settings & dashboard');
  r = await a.post('/api/admin/settings', { school_open: '0', l1_open: '1', announcement: 'ทดสอบประกาศ' });
  check(r.status === 200 && r.json.school_open === '0' && r.json.l1_open === '1', 'switches saved');
  check((await a.post('/api/admin/settings', { school_open: 'maybe' })).status === 400, 'invalid switch value rejected');
  check((await a.post('/api/admin/settings', { evil_key: '1' })).status === 400, 'unknown setting rejected');
  r = await a.get('/api/me');
  check(r.json.settings.announcement === 'ทดสอบประกาศ', 'announcement visible in /api/me');
  r = await a.get('/api/admin/dashboard');
  check(r.status === 200 && r.json.schools >= 115 && r.json.levels.length === 4, 'dashboard counts', r.json);

  console.log('schools');
  r = await a.post('/api/admin/schools', { id: '9999999999', name: 'วิทยาลัยทดสอบระบบ', province: 'ทดสอบ', region: 'กลาง' });
  check(r.status === 201, 'add school');
  check((await a.post('/api/admin/schools', { id: '9999999999', name: 'x' })).status === 409, 'duplicate school rejected');
  check((await a.post('/api/admin/schools', { id: '123', name: 'x' })).status === 400, 'invalid code rejected');
  const s = new Client();
  r = await s.post('/api/login', { username: '9999999999', password: '9999999999' });
  check(r.status === 200 && r.json.user.mustChangePassword, 'new school logs in with code');
  await s.post('/api/change-password', { currentPassword: '9999999999', newPassword: 'NewSchool#1' });
  r = await a.post('/api/admin/schools/9999999999/reset-password');
  check(r.status === 200, 'reset school password');
  check((await s.get('/api/me')).status === 401, 'reset revokes the school session');
  check((await new Client().post('/api/login', { username: '9999999999', password: '9999999999' })).status === 200, 'code works again after reset');
  r = await a.post('/api/admin/schools/import', { csv: 'schoolId,school,province,region\n9999999998,วิทยาลัยนำเข้า,เชียงใหม่,เหนือ\n9999999999,วิทยาลัยทดสอบระบบ (แก้ชื่อ),ทดสอบ,กลาง\nbad,row\n9999999998,ซ้ำ,,\n' });
  check(r.json.imported === 2 && r.json.skipped.length === 2, 'CSV import: 2 imported, 2 skipped', r.json);
  r = await a.get('/api/admin/schools?q=1316100039');
  check(r.json.schools[0]?.programs === 1 && r.json.schools[0]?.reviewers === 2, 'school list counts programs and reviewers correctly', r.json.schools[0]);
  r = await a.get('/api/admin/schools?q=9999999999');
  check(r.json.schools[0]?.programs === 0, 'school without programs shows 0');
  check(r.json.schools[0]?.name === 'วิทยาลัยทดสอบระบบ (แก้ชื่อ)' && r.json.schools[0].initialPassword === true, 'import updates name, keeps password state');
  r = await a.post('/api/admin/schools/9999999998', { name: 'วิทยาลัยนำเข้า', province: 'เชียงใหม่', region: 'เหนือ', isActive: false });
  check((await new Client().post('/api/login', { username: '9999999998', password: '9999999998' })).status === 401, 'deactivated school cannot log in');

  console.log('users & assignments');
  r = await a.post('/api/admin/users', { id: 'newrev', name: 'กรรมการใหม่', role: 'reviewer_1', password: 'Start#12345' });
  check(r.status === 201, 'add committee user');
  check((await a.post('/api/admin/users', { id: '1234567890', name: 'x', role: 'reviewer_1', password: 'Start#12345' })).status === 400, '10-digit username rejected');
  r = await a.post('/api/admin/users/newrev/assignments', { schoolIds: ['9999999999', '1335100015', '0000000000'] });
  check(r.json.assigned === 2 && r.json.unknown.includes('0000000000'), 'assign schools (unknown ignored)');
  r = await a.get('/api/admin/users');
  check(r.json.users.find((u: any) => u.id === 'newrev')?.schools === 2, 'user list shows assignment count');
  const nr = new Client();
  await nr.post('/api/login', { username: 'newrev', password: 'Start#12345' });
  check((await nr.get('/api/review/assessments')).status === 403, 'new user must change password first');
  r = await a.post('/api/admin/users/admin', { name: 'ผู้ดูแลระบบ', role: 'reviewer_1', isActive: true });
  check(r.status === 409, 'cannot demote own admin account');
  check((await a.post('/api/admin/users/admin/delete')).status === 409, 'cannot delete own admin account');
  r = await a.post('/api/admin/users/newrev/password', { password: 'Another#123' });
  check(r.status === 200, 'admin sets committee password');
  check((await a.post('/api/admin/users/newrev/delete')).status === 200, 'delete committee user');

  console.log('majors');
  r = await a.post('/api/admin/majors/import', { csv: 'ระดับชั้น,ประเภทวิชา,รหัสสาขาวิชา,สาขาวิชา\nปวส.,พาณิชยกรรม,30201,การบัญชี\nปวช.,อุตสาหกรรม,20101,ช่างยนต์\nปวช.,ศิลปกรรม,ช่างภาพ\nx,,\n' });
  check(r.json.imported === 3 && r.json.skipped.length === 1, 'majors import (3-column row without code accepted)', r.json);
  r = await a.post('/api/admin/majors/import', { csv: 'หลักสูตร,ประเภทวิชา,กลุ่มอาชีพ,รหัสสาขาวิชา,สาขาวิชา\nหลักสูตร ปวส.67,อุตสาหกรรม,อุตสาหกรรมไฟฟ้า,,ไฟฟ้ากำลัง\nหลักสูตร ปวส.67,อุตสาหกรรม,อุตสาหกรรมไฟฟ้า,31002,อิเล็กทรอนิกส์\n' });
  check(r.json.imported === 2 && r.json.skipped.length === 0, 'majors import new 5-column format (with occupation group)', r.json);
  // official per-curriculum files have no หลักสูตร column
  const fs = await import('node:fs');
  const pvc = fs.readFileSync('data/majors-pvc67.csv', 'utf8');
  const pvs = fs.readFileSync('data/majors-pvs67.csv', 'utf8');
  r = await a.post('/api/admin/majors/import', { csv: pvc });
  check(r.status === 400 && /หลักสูตร/.test(r.json.message), 'file without หลักสูตร column needs a chosen curriculum');
  let md = await a.get('/api/admin/majors');
  const pvcId = md.json.eduLevels.find((e: any) => e.name === 'หลักสูตร ปวช.67').id;
  const pvsId = md.json.eduLevels.find((e: any) => e.name === 'หลักสูตร ปวส.67').id;
  r = await a.post('/api/admin/majors/import', { csv: pvc, eduLevelId: pvcId });
  check(r.json.imported === 69 && r.json.skipped.length === 0, 'import ปวช.67 official list (69 majors)', r.json);
  r = await a.post('/api/admin/majors/import', { csv: pvs, eduLevelId: pvsId });
  check(r.json.imported === 107 && r.json.skipped.length === 0, 'import ปวส.67 official list (107 majors)', r.json);
  md = await a.get('/api/admin/majors');
  const m30101 = md.json.majors.find((m: any) => m.code === '30101');
  const g = md.json.occupationGroups.find((x: any) => x.id === m30101?.occupationGroupId);
  const mCat = md.json.categories.find((x: any) => x.id === m30101?.categoryId);
  check(m30101?.eduLevelId === pvsId && mCat?.name === 'อุตสาหกรรม' && g?.name === 'เครื่องกลและยานยนต์', 'columns mapped by header: 30101 → ปวส.67 / อุตสาหกรรม / เครื่องกลและยานยนต์');
  check(md.json.occupationGroups.some((x: any) => x.name === 'อุตสาหกรรมเทคนิควิทยาการนาฬิกา') && !md.json.occupationGroups.some((x: any) => x.name.startsWith('กลุ่มอาชีพ')), 'leading "กลุ่มอาชีพ" stripped from group names');
  // reproduce the wrong import (old positional reading) and clean it up in bulk
  r = await a.post('/api/admin/majors/import', { csv: 'x,y,z,w\nอุตสาหกรรม,เครื่องกลและยานยนต์,20101,ช่างยนต์ผิด\nอุตสาหกรรม,การผลิต,20102,ช่างกลผิด\n' });
  md = await a.get('/api/admin/majors');
  const wrongEdu = md.json.eduLevels.find((e: any) => e.name === 'อุตสาหกรรม');
  const wrongIds = md.json.majors.filter((m: any) => m.eduLevelId === wrongEdu?.id).map((m: any) => m.id);
  check(wrongIds.length === 2, 'positional fallback still works (wrong-file reproduction)');
  r = await a.post('/api/admin/majors/delete-many', { ids: [...wrongIds, used0(md)] });
  check(r.json.deleted === 2 && r.json.keptInUse === 1, 'bulk delete removes unused majors, keeps one in use', r.json);
  r = await a.post('/api/admin/edu-levels/delete-unused');
  md = await a.get('/api/admin/majors');
  check(r.json.deleted >= 1 && !md.json.eduLevels.some((e: any) => e.name === 'อุตสาหกรรม') && md.json.eduLevels.some((e: any) => e.name === 'หลักสูตร ปวช.67'), 'delete-unused removes only empty curricula');
  r = await a.post('/api/admin/categories/delete-unused');
  check(r.status === 200 && (await a.get('/api/admin/majors')).json.categories.every((x: any) => x.used > 0), 'delete-unused categories');
  r = await a.get('/api/admin/majors');
  const grp = r.json.occupationGroups.find((g: any) => g.name === 'อุตสาหกรรมไฟฟ้า');
  check(!!grp && grp.used === 2 && r.json.majors.find((m: any) => m.code === '31002')?.occupationGroupId === grp.id, 'occupation group created and linked');
  check(r.json.eduLevels.some((e: any) => e.name === 'หลักสูตร ปวช.67') && r.json.eduLevels.some((e: any) => e.name === 'หลักสูตร ปวส.67'), 'curricula ปวช.67 / ปวส.67 seeded by migration');
  check((await a.post(`/api/admin/occupation-groups/${grp.id}/delete`)).status === 409, 'cannot delete an occupation group with majors');
  const used = r.json.majors.find((m: any) => m.name === 'ช่างยนต์' && m.used > 0);
  check(r.json.majors.filter((m: any) => m.used > 0).length === 1 && used?.used === 1, 'major usage counts are exact (only ช่างยนต์ used once)', r.json.majors.map((m: any) => [m.name, m.used]));
  check(!!used && r.json.categories.some((c: any) => c.name === 'ศิลปกรรม'), 'majors list with usage');
  check((await a.post(`/api/admin/majors/${used.id}/delete`)).status === 409, 'cannot delete a major in use');
  const cat = r.json.categories.find((c: any) => c.name === 'ศิลปกรรม');
  check((await a.post(`/api/admin/categories/${cat.id}/delete`)).status === 409, 'cannot delete a category with majors');

  console.log('criteria');
  r = await a.post('/api/admin/levels', { name: 'ระดับทดสอบ', nameEn: 'Test' });
  const lid = r.json.id;
  r = await a.post('/api/admin/criteria', { levelId: lid, title: 'ข้อทดสอบ', logic: 'any' });
  const cid = r.json.id;
  r = await a.get('/api/admin/criteria');
  const lvl = r.json.levels.find((l: any) => l.id === lid);
  check(lvl?.criteria[0]?.subs.length === 1, 'new item gets one empty sub-item');
  check((await a.post(`/api/admin/subs/${lvl.criteria[0].subs[0].id}/delete`)).status === 409, 'cannot delete the last sub-item');
  r = await a.post('/api/admin/subs', { criterionId: cid, code: 'T.1', text: 'ข้อย่อยทดสอบ' });
  check(r.status === 201, 'add sub-item');
  check((await a.post(`/api/admin/levels/${lid}/delete`)).status === 200, 'delete level (cascades)');
  r = await a.get('/api/admin/criteria');
  check(r.json.levels.length === 4, 'back to 4 levels');
  r = await a.post('/api/admin/recalculate');
  check(r.status === 200 && r.json.recalculated >= 1, `recalculate ${r.json.recalculated} final results`);

  console.log('assessments');
  r = await a.get('/api/review/assessments?status=final_approved');
  const fin = r.json.assessments[0];
  r = await a.post(`/api/admin/assessments/${fin.id}/status`, { status: 'approved_l1', clear: 'none', remark: 'เปิดให้ชุด 2 แก้' });
  check(r.status === 200, 'admin moves final -> approved_l1');
  r = await a.get(`/api/admin/assessments/${fin.id}/logs`);
  check(r.json.logs.at(-1)?.action === 'admin_set_status', 'admin status change logged');
  r = await a.post(`/api/admin/assessments/${fin.id}/status`, { status: 'final_approved' });
  r = await a.get(`/api/review/assessments/${fin.id}`);
  check(r.json.assessment.status === 'final_approved' && !!r.json.assessment.resultLevelName, 'back to final with recalculated result');

  console.log('export & report');
  r = await a.get('/api/admin/export/summary.csv');
  const raw = new Uint8Array(await (await fetch(BASE + '/api/admin/export/summary.csv', { headers: { cookie: a.cookie } })).arrayBuffer());
  const hasBom = raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf;
  check(r.status === 200 && hasBom && r.text.includes('ระดับคุณภาพที่ได้รับ') && /attachment/.test(r.headers.get('content-disposition') ?? ''), 'summary CSV with BOM');
  r = await a.get('/api/admin/export/detail.csv');
  check(r.status === 200 && r.text.includes('ข้อเสนอแนะชุดที่ 2') && r.text.split('\r\n').length > 32, 'detail CSV');
  r = await a.get('/api/admin/report');
  check(r.status === 200 && Array.isArray(r.json.rows) && r.json.rows.length > 0, 'report data');
  r = await a.get('/api/admin/audit');
  check(r.json.logs.some((l: any) => l.action === 'school_import'), 'audit log records admin changes');

  await a.post('/api/admin/schools/9999999998/delete');
  r = await a.post('/api/admin/schools/9999999999/delete');
  check(r.status === 200 && (await a.get('/api/admin/schools?q=9999999999')).json.schools.length === 0, 'delete school');

  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
