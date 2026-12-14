/**
 * Browser end-to-end test of the React UI against `wrangler dev` (same setup as smoke-phase2:
 * fresh local D1 + seed + test fixtures). Uses an installed Chrome.
 *   CHROME_PATH=/usr/bin/google-chrome SHOTS=/tmp/ui npx tsx scripts/e2e-ui.ts
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { type Browser, chromium, type Page } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:8787';
const SHOTS = process.env.SHOTS ?? '';
const SCHOOL = '1335100012';
const PW = 'Review#2569';
let failed = 0;

const sqlLocal = (command: string) =>
  execFileSync('npx', ['wrangler', 'd1', 'execute', 'smart-pvet-db', '--local', '--command', command], { stdio: 'ignore' });
const setSwitch = (key: string, on: boolean) =>
  sqlLocal(`INSERT INTO settings (key, value) VALUES ('${key}', '${on ? 1 : 0}') ON CONFLICT(key) DO UPDATE SET value = excluded.value`);

function check(cond: boolean, msg: string) {
  if (cond) console.log('  ✓', msg);
  else { console.log('  ✗', msg); failed++; }
}
/** Wait (up to 8s) for a locator to become visible. */
const seen = (l: { first: () => { waitFor: (o: object) => Promise<void> } }) =>
  l.first().waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false);

async function shot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
}

async function newPage(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'th-TH' });
  const page = await ctx.newPage();
  page.on('dialog', (d) => { console.log('  ✗ native browser dialog:', d.message()); failed++; d.dismiss(); });
  page.on('pageerror', (e) => { console.log('  ✗ page error:', e.message); failed++; });
  return page;
}

/** Confirm the themed dialog (native confirm/prompt are no longer used). */
async function okDialog(page: Page, text?: string) {
  const d = page.getByRole('dialog');
  await d.waitFor({ state: 'visible', timeout: 8000 });
  if (text !== undefined) await d.getByRole('textbox').fill(text);
  await d.getByRole('button').last().click();
  await d.waitFor({ state: 'hidden', timeout: 8000 });
}

async function login(page: Page, u: string, p: string) {
  await page.goto(BASE + '/login');
  await page.getByLabel('รหัสสถานศึกษา 10 หลัก หรือชื่อผู้ใช้').fill(u);
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(p);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
}

/** Click "มี" on every sub-item that has a link, in every level tab. */
async function markAllLinked(page: Page) {
  const tabs = page.getByRole('tab');
  const n = await tabs.count();
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click();
    const cards = page.locator('[data-sub]').filter({ has: page.getByRole('link', { name: /เปิดดูลิงก์หลักฐาน/ }) });
    const k = await cards.count();
    for (let j = 0; j < k; j++) {
      const btn = cards.nth(j).getByRole('button', { name: 'มี (ผ่าน)' });
      if ((await btn.getAttribute('aria-pressed')) !== 'true') await btn.click();
    }
  }
  await page.waitForFunction(() => !document.body.innerText.includes('กำลังบันทึก...'));
}

async function main() {
  setSwitch('school_open', true);
  setSwitch('l1_open', false);
  setSwitch('l2_open', false);
  setSwitch('results_published', false);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });

  console.log('landing');
  const s = await newPage(browser);
  await s.goto(BASE + '/');
  check(await seen(s.getByRole('link', { name: /คู่มือการใช้งาน/ })), 'landing page shows the guide card');
  check(await seen(s.getByRole('link', { name: /สถานศึกษาเข้าระบบ/ })) && await seen(s.getByRole('link', { name: /กรรมการเข้าระบบ/ })) && await seen(s.getByRole('link', { name: /ผู้ดูแลระบบ/ }).first()), 'landing has school / committee / admin cards');
  await shot(s, '00-landing', true);
  await s.getByRole('link', { name: /คู่มือการใช้งาน/ }).click();
  check(await seen(s.getByRole('heading', { name: 'คู่มือการใช้งาน' })), 'guide page');
  await shot(s, '00b-guide');
  await s.goto(BASE + '/');
  await s.getByRole('link', { name: /สถานศึกษาเข้าระบบ/ }).click();
  check(await seen(s.getByLabel('รหัสสถานศึกษา 10 หลัก', { exact: true })), 'school login mode');

  console.log('login + school');
  await s.goto(BASE + '/school');
  await s.waitForURL('**/login');
  check(true, 'unauthenticated -> /login');
  await shot(s, '01-login');
  await login(s, SCHOOL, 'wrong-password');
  check(await seen(s.getByText('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง')), 'wrong password message');
  await login(s, SCHOOL, SCHOOL);
  await s.waitForURL('**/change-password');
  check(await seen(s.getByText('เข้าระบบครั้งแรก')), 'forced to change password on first login');
  await s.getByLabel('รหัสผ่านปัจจุบัน').fill(SCHOOL);
  await s.getByLabel(/^รหัสผ่านใหม่/).fill('School#UI2569');
  await s.getByLabel('ยืนยันรหัสผ่านใหม่').fill('School#UI2569');
  await s.getByRole('button', { name: 'บันทึกรหัสผ่านใหม่' }).click();
  await s.waitForURL('**/school');
  check(await seen(s.getByText('ยังไม่ได้เพิ่มสาขาวิชา')), 'school home, no programs yet');
  await s.getByLabel('หลักสูตร').selectOption({ label: 'หลักสูตร ปวช.67' });
  await s.getByLabel('ประเภทวิชา').selectOption({ label: 'อุตสาหกรรม' });
  await s.getByLabel('กลุ่มอาชีพ').selectOption({ label: 'เครื่องกลและยานยนต์' });
  await s.getByLabel('สาขาวิชา').selectOption({ label: '20101 ช่างยนต์' });
  await shot(s, '02-school-home');
  await s.getByRole('button', { name: 'เพิ่มสาขาวิชา' }).click();
  await s.waitForURL(/\/school\/\d+$/);
  await s.getByRole('tab').first().waitFor();
  check(await s.getByRole('tab').count() === 4, 'evidence page has 4 level tabs');

  const fillTab = async (i: number, skipFirst = false) => {
    await s.getByRole('tab').nth(i).click();
    const inputs = s.locator('input[type=url]');
    const k = await inputs.count();
    for (let j = skipFirst ? 1 : 0; j < k; j++) await inputs.nth(j).fill(`https://drive.google.com/file/d/ui-${i}-${j}`);
  };
  await fillTab(0);
  await s.locator('input[type=url]').first().fill('javascript:alert(1)');
  check(await seen(s.getByText('ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://').first()), 'inline URL validation');
  await s.getByRole('button', { name: 'บันทึกร่าง' }).click();
  check(await seen(s.getByText('มีลิงก์ที่ไม่ถูกต้อง')), 'save blocked while a link is invalid');
  await s.locator('input[type=url]').first().fill('https://drive.google.com/file/d/ui-0-0');
  await fillTab(1);
  await fillTab(2, true);
  await shot(s, '03-school-evidence');
  await s.getByRole('button', { name: 'บันทึกร่าง' }).click();
  await s.getByText('บันทึกเรียบร้อยแล้ว').waitFor();
  check(true, 'draft saved');
  await s.getByRole('button', { name: 'ส่งข้อมูลให้กรรมการ' }).click();
  check(await seen(s.getByRole('dialog').getByText('แนบลิงก์ 22 จาก 32 ข้อ')), 'themed confirm dialog (not the browser one)');
  await shot(s, '03b-confirm-dialog');
  await okDialog(s);
  await s.getByText('ส่งข้อมูลเรียบร้อยแล้ว').waitFor();
  check(await seen(s.getByRole('button', { name: 'บันทึกและส่งซ้ำ' })), 'submitted; can still edit and re-submit while open');
  await s.goto(BASE + '/school');
  check(await seen(s.getByText('22 / 32 ข้อ')), 'list shows 22 / 32 links');

  console.log('committee set 1');
  setSwitch('school_open', false);
  setSwitch('l1_open', true);
  sqlLocal(`INSERT OR IGNORE INTO assignments (user_id, school_id) VALUES ('rev1', '${SCHOOL}'), ('app2', '${SCHOOL}')`);
  const r = await newPage(browser);
  await login(r, 'rev1', PW);
  await r.waitForURL('**/review');
  const row = r.getByRole('row').filter({ hasText: 'ช่างยนต์' }).filter({ hasText: SCHOOL });
  await seen(row);
  check(await row.count() === 1, 'reviewer dashboard lists the submitted program');
  await shot(r, '04-review-list');
  await row.getByRole('link', { name: 'ตรวจประเมิน' }).click();
  await r.waitForURL(/\/review\/\d+$/);
  check(await seen(r.getByText('ผลการตรวจของคุณ (กรรมการชุดที่ 1)')), 'review page, set 1 editable');
  await r.getByRole('button', { name: 'อนุมัติส่งต่อ (ชุดที่ 1)' }).click();
  check(await seen(r.getByText(/ยังไม่ได้ตรวจ 22 ข้อที่มีลิงก์/)), 'approve blocked until all linked items are marked');
  await markAllLinked(r);
  await r.getByRole('tab').first().click();
  await r.locator('[data-sub] textarea').first().fill('หลักฐานครบถ้วน');
  await r.waitForTimeout(1500);
  check((await r.getByText('ระดับพัฒนา').count()) > 0, 'live summary shows ระดับพัฒนา');
  await shot(r, '05-review-set1');
  await r.getByRole('button', { name: 'อนุมัติส่งต่อ (ชุดที่ 1)' }).click();
  await okDialog(r, 'ภาพรวมเรียบร้อย');
  await r.getByText('ยืนยันผลแล้ว ส่งต่อกรรมการชุดที่ 2').waitFor();
  check(await seen(r.getByText(/ดูได้อย่างเดียว/)), 'set 1 read-only after approve');

  console.log('committee set 2');
  setSwitch('l2_open', true);
  const p2 = await newPage(browser);
  await login(p2, 'app2', PW);
  await p2.waitForURL('**/review');
  await p2.getByRole('row').filter({ hasText: SCHOOL }).filter({ hasText: 'ช่างยนต์' }).getByRole('link', { name: 'ตรวจประเมิน' }).click();
  await p2.waitForURL(/\/review\/\d+$/);
  check(await seen(p2.getByText('หลักฐานครบถ้วน')), 'set 2 sees set-1 comment');
  await p2.getByRole('button', { name: 'คัดลอกผลชุดที่ 1' }).click();
  await okDialog(p2);
  await p2.getByText(/คัดลอกผลชุดที่ 1 แล้ว/).waitFor();
  check(true, 'copy set 1');
  const firstCard = p2.locator('[data-sub]').first();
  await firstCard.getByRole('button', { name: 'ไม่มี (ไม่ผ่าน)' }).click();
  await p2.waitForTimeout(300);
  check((await p2.getByText('ไม่ผ่านเกณฑ์ระดับใด').count()) > 0, 'step-up live: Standard incomplete -> ไม่ผ่านเกณฑ์ระดับใด');
  check(await seen(p2.getByText('ครบ แต่ระดับก่อนหน้ายังไม่ครบ')), 'Develop shown as complete but blocked');
  await shot(p2, '06-review-set2-stepup');
  await firstCard.getByRole('button', { name: 'มี (ผ่าน)' }).click();
  await p2.waitForFunction(() => !document.body.innerText.includes('กำลังบันทึก...'));
  await p2.getByRole('button', { name: 'อนุมัติผลขั้นสุดท้าย (ชุดที่ 2)' }).click();
  await okDialog(p2, 'ภาพรวมเรียบร้อย');
  await p2.getByText('อนุมัติผลการประเมินขั้นสุดท้ายแล้ว').waitFor();
  check(true, 'set 2 final approval');

  console.log('school sees result');
  await s.goto(BASE + '/school');
  await seen(s.getByText('สาขาวิชาที่ยื่นประเมิน (1)'));
  check((await s.getByText('ระดับพัฒนา').count()) === 0, 'result hidden before admin publishes');
  setSwitch('results_published', true);
  await s.reload();
  check(await seen(s.getByRole('cell', { name: 'ระดับพัฒนา' })), 'result visible after publish');
  await s.getByRole('link', { name: 'ดูรายละเอียด' }).click();
  check(await seen(s.getByText('ข้อเสนอแนะกรรมการชุดที่ 1: หลักฐานครบถ้วน')), 'school sees comments');
  await shot(s, '07-school-result');

  console.log('committee set 3');
  const b3 = await newPage(browser);
  await login(b3, 'board3', PW);
  await b3.waitForURL('**/board');
  check(await seen(b3.getByText('ภาพรวมการประเมิน (กรรมการชุดที่ 3)')), 'set 3 lands on its dashboard');
  check(await seen(b3.getByText('ป้อนข้อมูลเสร็จ (ส่งครบทุกสาขา)')), 'dashboard: schools done / not done');
  await shot(b3, '08-board-dashboard');
  await b3.getByRole('link', { name: /ชุดที่ 2 ประเมินเสร็จแล้ว/ }).click();
  await b3.waitForURL(/\/board\/list\?phase=l2_done/);
  const brow = b3.getByRole('row').filter({ hasText: SCHOOL }).filter({ hasText: 'ช่างยนต์' });
  check(await seen(brow), 'list filtered to set-2 done shows the program');
  await b3.getByLabel('เฉพาะสาขาที่กรรมการชุดที่ 2 มีข้อเสนอแนะ').check();
  check(await seen(brow), 'filter: set 2 has comments');
  await b3.getByLabel('สถานะ / ขั้นตอน').selectOption('l1_work');
  check(await seen(b3.getByText('ไม่มีรายการตามตัวกรองนี้')), 'filter: set 1 working -> none');
  await b3.getByLabel('สถานะ / ขั้นตอน').selectOption('l2_done');
  await shot(b3, '09-board-list');
  await brow.getByRole('link', { name: /ข้อ$/ }).click();
  await b3.waitForURL(/\/board\/comments\?assessmentId=/);
  check(await seen(b3.getByRole('cell', { name: 'หลักฐานครบถ้วน' })), 'comments page shows set-2 comment');
  await shot(b3, '10-board-comments');
  await b3.goBack();
  await brow.getByRole('link', { name: 'ดู / บันทึกมติ' }).click();
  await b3.waitForURL(/\/board\/\d+$/);
  check(await seen(b3.getByText('ผลการตรวจของกรรมการชุดที่ 1')) && await seen(b3.getByText('ผลการตรวจของกรรมการชุดที่ 2')), 'detail shows both sets');
  await b3.getByLabel('ระดับตามมติ Board').selectOption({ label: 'ระดับมาตรฐาน' });
  await b3.getByLabel('หมายเหตุ / เหตุผล (ถ้ามี)').fill('ตามมติที่ประชุม');
  await b3.getByRole('button', { name: 'บันทึกมติ' }).click();
  await okDialog(b3);
  check(await seen(b3.getByText('บันทึกมติ Board แล้ว')), 'Board decision saved from the page');
  check(await seen(b3.getByText(/มติ Board: ระดับมาตรฐาน — ตามมติที่ประชุม/)), 'decision in history');
  await shot(b3, '11-board-detail');
  await s.goto(BASE + '/school');
  check(await seen(s.getByText('ตามมติคณะกรรมการ')), 'school sees the Board level once results are published');

  await s.getByRole('button', { name: 'ออกจากระบบ' }).click();
  check(await seen(s.getByRole('link', { name: /สถานศึกษาเข้าระบบ/ })), 'logout returns to the landing page');
  await browser.close();
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
