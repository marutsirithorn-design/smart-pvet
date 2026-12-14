/**
 * Browser test of the admin pages (run after smoke.ts, smoke-phase2.ts and e2e-ui.ts on the same DB).
 *   CHROME_PATH=/usr/bin/google-chrome SHOTS=/tmp/ui npx tsx scripts/e2e-admin.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright-core';

const BASE = process.env.BASE ?? 'http://localhost:8787';
const SHOTS = process.env.SHOTS ?? '';
const ADMIN_PW = process.env.ADMIN_PW ?? 'Admin#Pvet2569';
let failed = 0;
const RUN = String(Date.now()).slice(-4); // unique per run so the test can be repeated
const CODE = `999999${RUN}`;
const UID = `uitester${RUN}`;

function check(cond: boolean, msg: string) {
  if (cond) console.log('  ✓', msg);
  else { console.log('  ✗', msg); failed++; }
}
const seen = (l: { first: () => { waitFor: (o: object) => Promise<void> } }) =>
  l.first().waitFor({ state: 'visible', timeout: 8000 }).then(() => true, () => false);
async function shot(page: Page, name: string, fullPage = false) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage });
}

/** Confirm the themed dialog (native confirm/prompt are no longer used). */
async function okDialog(page: Page, text?: string) {
  const d = page.getByRole('dialog');
  await d.waitFor({ state: 'visible', timeout: 8000 });
  if (text !== undefined) await d.getByRole('textbox').fill(text);
  await d.getByRole('button').last().click();
  await d.waitFor({ state: 'hidden', timeout: 8000 });
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const page = await (await browser.newContext({ viewport: { width: 1366, height: 900 }, locale: 'th-TH' })).newPage();
  page.on('dialog', (d) => { console.log('  ✗ native browser dialog:', d.message()); failed++; d.dismiss(); });
  page.on('pageerror', (e) => { console.log('  ✗ page error:', e.message); failed++; });

  await page.goto(BASE + '/login');
  await page.getByLabel('รหัสสถานศึกษา 10 หลัก หรือชื่อผู้ใช้').fill('admin');
  await page.getByLabel('รหัสผ่าน', { exact: true }).fill(ADMIN_PW);
  await page.getByRole('button', { name: 'เข้าสู่ระบบ' }).click();
  await page.waitForURL('**/admin');
  check(await seen(page.getByText('เปิด/ปิดระบบ')), 'admin lands on dashboard');

  console.log('switches');
  const sw = page.getByRole('switch', { name: 'ระบบกรรมการชุดที่ 1' });
  const before = await sw.getAttribute('aria-checked');
  await sw.click();
  await page.waitForFunction((b) => document.querySelector('[aria-label="ระบบกรรมการชุดที่ 1"]')?.getAttribute('aria-checked') !== b, before);
  check(true, 'toggle a system switch');
  await sw.click();
  await shot(page, '10-admin-dashboard', true);

  console.log('majors');
  await page.getByRole('link', { name: 'สาขาวิชา', exact: true }).click();
  await page.getByLabel('นำเข้าจาก CSV ข้อมูล').fill('หลักสูตร,ประเภทวิชา,กลุ่มอาชีพ,รหัสสาขาวิชา,สาขาวิชา\nหลักสูตร ปวส.67,อุตสาหกรรม,อุตสาหกรรมไฟฟ้า,,ไฟฟ้า\nหลักสูตร ปวส.67,เทคโนโลยีสารสนเทศและการสื่อสาร,เทคโนโลยีสารสนเทศ,,เทคโนโลยีสารสนเทศ\n');
  await page.getByRole('button', { name: 'นำเข้า', exact: true }).click();
  check(await seen(page.getByText('นำเข้า/อัปเดต 2 รายการ')), 'import majors CSV');
  check(await seen(page.getByRole('cell', { name: 'เทคโนโลยีสารสนเทศ' })), 'imported major listed (new category created)');

  console.log('schools');
  await page.getByRole('link', { name: 'สถานศึกษา', exact: true }).click();
  await page.getByLabel('รหัส 10 หลัก').fill(CODE);
  await page.getByLabel('ชื่อสถานศึกษา').fill('วิทยาลัยทดสอบหน้าเว็บ');
  await page.getByRole('button', { name: 'เพิ่ม', exact: true }).click();
  check(await seen(page.getByText('เพิ่ม วิทยาลัยทดสอบหน้าเว็บ แล้ว')), 'add school');
  await page.getByPlaceholder('ค้นหา รหัส / ชื่อ / จังหวัด').fill(CODE);
  const row = page.getByRole('row').filter({ hasText: CODE });
  await row.getByRole('button', { name: 'รีเซ็ตรหัสผ่าน' }).click();
  await okDialog(page);
  check(await seen(page.getByText(/รีเซ็ตรหัสผ่าน .* แล้ว/)), 'reset school password');
  await row.getByRole('button', { name: 'แก้ไข' }).click();
  await page.getByLabel(new RegExp(`^ชื่อ \\(${CODE}\\)`)).fill('วิทยาลัยทดสอบหน้าเว็บ (แก้ไข)');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).first().click();
  check(await seen(page.getByText('วิทยาลัยทดสอบหน้าเว็บ (แก้ไข)')), 'edit school name');
  await page.getByPlaceholder('ค้นหา รหัส / ชื่อ / จังหวัด').fill('');
  await shot(page, '11-admin-schools');

  console.log('users');
  await page.getByRole('link', { name: 'กรรมการ', exact: true }).click();
  await page.getByLabel(/^ชื่อผู้ใช้/).fill(UID);
  await page.getByLabel('ชื่อ-สกุล').fill('นายทดสอบ หน้าเว็บ');
  await page.getByLabel(/^รหัสผ่านเริ่มต้น/).fill('Start#12345');
  await page.getByRole('button', { name: 'เพิ่มผู้ใช้' }).click();
  await page.waitForURL(`**/admin/users/${UID}`);
  await page.getByPlaceholder('กรอง รหัส / ชื่อ / จังหวัด').fill(CODE);
  await page.locator('label').filter({ hasText: CODE }).getByRole('checkbox').check();
  await page.getByRole('button', { name: 'บันทึกการมอบหมาย' }).click();
  check(await seen(page.getByText('บันทึกการมอบหมาย 1 แห่งแล้ว')), 'assign a school to a committee user');
  await page.getByPlaceholder('กรอง รหัส / ชื่อ / จังหวัด').fill('');
  await shot(page, '12-admin-user-assign');

  console.log('criteria');
  await page.getByRole('link', { name: 'เกณฑ์', exact: true }).click();
  await page.locator('summary').first().click();
  const title = page.getByLabel('หัวข้อ').first();
  const orig = await title.inputValue();
  await title.fill(orig + ' (ทดสอบ)');
  await page.getByRole('button', { name: 'บันทึกข้อ' }).first().click();
  check(await seen(page.getByText(orig + ' (ทดสอบ)').first()), 'edit a criterion title');
  await page.getByLabel('หัวข้อ').first().fill(orig);
  await page.getByRole('button', { name: 'บันทึกข้อ' }).first().click();
  await shot(page, '13-admin-criteria');

  console.log('settings & report');
  await page.getByRole('link', { name: 'ตั้งค่า', exact: true }).click();
  await page.getByLabel(/^ประกาศ/).fill('ระบบจะปิดรับลิงก์วันที่ 31');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  check(await seen(page.getByText('ระบบจะปิดรับลิงก์วันที่ 31')), 'announcement banner shown');
  await page.getByLabel(/^ประกาศ/).fill('');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await seen(page.getByText('บันทึกแล้ว'));
  await page.goto(BASE + '/admin/report');
  check(await seen(page.getByText(/รายงานผลการประเมิน Smart Pvet รอบ/)), 'printable report');
  await shot(page, '14-admin-report');
  const csv = await page.request.get(BASE + '/api/admin/export/summary.csv');
  check(csv.status() === 200 && (await csv.text()).includes('ระดับคุณภาพที่ได้รับ'), 'summary CSV download');

  console.log('assessment tools');
  await page.goto(BASE + '/review?status=final_approved');
  await page.getByRole('link', { name: 'ดู', exact: true }).first().click();
  check(await seen(page.getByText('เครื่องมือผู้ดูแลระบบ')), 'admin tools on assessment page');
  await page.getByLabel('เปลี่ยนสถานะเป็น').selectOption('approved_l1');
  await page.getByLabel('เหตุผล (บันทึกในประวัติ)').fill('ทดสอบ');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await okDialog(page);
  check(await seen(page.getByText('admin_set_status (final_approved → approved_l1)')), 'admin changes status (logged)');
  await seen(page.getByText('ชุดที่ 1 ยืนยันแล้ว รอกรรมการชุดที่ 2'));
  await page.getByLabel('เปลี่ยนสถานะเป็น').selectOption('final_approved');
  await page.getByRole('button', { name: 'บันทึก', exact: true }).click();
  await okDialog(page);
  check(await seen(page.getByText('approved_l1 → final_approved')), 'status restored');

  await browser.close();
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exit(failed ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
