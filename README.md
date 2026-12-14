# ระบบประเมิน Smart Pvet

## 🔗 ลิงก์สำคัญ

| ใช้ทำอะไร | ลิงก์ |
|---|---|
| เว็บระบบประเมิน (สถานศึกษา / กรรมการ / Admin) | https://smart-pvet.vbis.workers.dev |
| คู่มือการใช้งาน | https://smart-pvet.vbis.workers.dev/guide |
| หน้านี้ (โค้ดและคู่มือติดตั้ง) | https://github.com/marutsirithorn-design/smart-pvet |
| สถานะการ deploy / รีเซ็ตรหัสผ่าน admin (Actions) | https://github.com/marutsirithorn-design/smart-pvet/actions |
| ตั้งค่า Secrets (เช่น `ADMIN_NEW_PASSWORD`) | https://github.com/marutsirithorn-design/smart-pvet/settings/secrets/actions |
| Cloudflare (เซิร์ฟเวอร์ Workers และฐานข้อมูล D1) | https://dash.cloudflare.com |

> ไม่จดรหัสผ่านไว้ในหน้านี้ เก็บรหัสผ่านในตัวจัดการรหัสผ่านเท่านั้น

ระบบประเมินสาขาวิชาของสถานศึกษาตามเกณฑ์ Smart Pvet 4 ระดับ
Cloudflare Workers (Hono + TypeScript) + D1 (Drizzle ORM) · หน้าเว็บ React + Vite + Tailwind (โดเมนเดียวกัน) · ธีมม่วงอ่อน ฟอนต์ Prompt · หน้าแรก `/` และคู่มือ `/guide`
กติกาทั้งหมดของโปรเจกต์อยู่ใน [CLAUDE.md](CLAUDE.md)

## สถานะ
- [x] **เฟส 1** โครงโปรเจกต์ ฐานข้อมูล login/logout/เปลี่ยนรหัสผ่าน สิทธิ์ seed
- [x] **เฟส 2** API สถานศึกษาและกรรมการ คำนวณระดับแบบขั้นบันได
- [x] **เฟส 3** หน้าเว็บสถานศึกษาและกรรมการ (4 แท็บ สรุปผลทันที บันทึกอัตโนมัติ)
- [x] **เฟส 4** หน้า Admin รายงาน Excel/CSV รายงานพิมพ์/PDF ลบ session อัตโนมัติ deploy อัตโนมัติ
- [x] **เพิ่มเติม** กรรมการชุดที่ 3 (ภาพรวม ตัวกรองตามขั้นตอน ข้อเสนอแนะชุดที่ 2 รายงานพิมพ์ให้ Board บันทึกมติ Board) · กล่องยืนยันแบบธีม

## ลำดับการใช้งานจริง
1. Admin **เปิดระบบสถานศึกษา** → สถานศึกษาเพิ่มสาขา ใส่ลิงก์ ส่ง/ส่งซ้ำ แก้ไขได้ตลอดที่เปิด
2. Admin **ปิดระบบสถานศึกษา** แล้ว **เปิดระบบกรรมการชุดที่ 1** → ชุดที่ 1 ตรวจและอนุมัติส่งต่อ
3. Admin **เปิดระบบกรรมการชุดที่ 2** → ชุดที่ 2 ตรวจ (คัดลอกผลชุด 1 ได้) และอนุมัติผลขั้นสุดท้าย
4. **กรรมการชุดที่ 3** ดูผลชุดที่ 1/2 ทุกสถานศึกษา พิมพ์สรุปให้ Board และบันทึกระดับตามมติ Board (สวิตช์ `l3_open`)
5. Admin **เผยแพร่ผล** → สถานศึกษาเห็นผลและข้อเสนอแนะ (และระดับตามมติ Board ถ้ามี)

**ลืมรหัสผ่าน admin:** ตั้ง secret `ADMIN_NEW_PASSWORD` ใน GitHub แล้วรัน workflow **Reset admin password** (พิมพ์ `RESET`) จากนั้นเข้าระบบด้วยรหัสนั้นและตั้งรหัสใหม่

**การคิดระดับ (ขั้นบันได):** ตรวจจากระดับล่างขึ้นบน ระดับที่ได้คือระดับสูงสุดที่ระดับนั้นและทุกระดับที่ต่ำกว่าผ่านครบทุกข้อ
เช่น มาตรฐานครบ + ความเป็นเลิศครบ แต่พัฒนาขาด 1 ข้อ → ได้ระดับมาตรฐาน

---

## ขึ้นระบบจริงบน Cloudflare (ทำครั้งเดียว ผ่านหน้าเว็บทั้งหมด)

### 1. เตรียมบัญชี Cloudflare
1. สมัคร/เข้าสู่ระบบ https://dash.cloudflare.com
2. เมนูซ้าย **Workers & Pages** → ถ้าระบบให้ตั้งชื่อ subdomain ของ `workers.dev` ให้ตั้งชื่อ (ครั้งเดียว)
3. คัดลอก **Account ID** (อยู่ที่แถบขวาของหน้า Workers & Pages หรือหน้า Overview)

### 2. สร้าง API Token
1. มุมขวาบน รูปโปรไฟล์ → **My Profile** → **API Tokens** → **Create Token**
2. เลือกเทมเพลต **Edit Cloudflare Workers** → **Use template**
3. ในส่วน Permissions กด **+ Add more** แล้วเพิ่ม **Account · D1 · Edit**
4. **Continue to summary** → **Create Token** → คัดลอก token เก็บไว้ (แสดงครั้งเดียว)

### 3. ใส่ Secrets ใน GitHub
repo `smart-pvet` → **Settings** → **Secrets and variables** → **Actions** → **New repository secret** สร้าง 3 รายการ

| Name | Secret |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token จากข้อ 2 |
| `CLOUDFLARE_ACCOUNT_ID` | Account ID จากข้อ 1 |
| `INIT_ADMIN_PASSWORD` | รหัสผ่านแรกของบัญชี `admin` (ตั้งให้เดายาก ระบบบังคับเปลี่ยนเมื่อเข้าครั้งแรก) |

> อย่าใส่ token หรือรหัสผ่านไว้ในไฟล์ใน repo หรือส่งในแชต

### 4. Deploy
แท็บ **Actions** → **Deploy to Cloudflare** → **Run workflow** → **Run workflow**
ระบบจะ: สร้างฐานข้อมูล D1 (ถ้ายังไม่มี) → สร้างตาราง → ใส่ข้อมูลตั้งต้น (admin, สถานศึกษา 115 แห่ง, เกณฑ์) เฉพาะครั้งแรก → build หน้าเว็บ → deploy
เมื่อเสร็จ ดู URL ในหน้าผลการรัน (กล่อง "เว็บไซต์") เช่น `https://smart-pvet.<ชื่อของคุณ>.workers.dev`

หลังจากนี้ ทุกครั้งที่มีการ push เข้า `main` และ CI ผ่าน ระบบจะ deploy ให้อัตโนมัติ (ข้อมูลเดิมไม่หาย)

### 5. ตั้งค่าเริ่มใช้งาน (เข้าเว็บด้วย `admin`)
1. **สาขาวิชา** → นำเข้า CSV `หลักสูตร,ประเภทวิชา,กลุ่มอาชีพ,รหัสสาขาวิชา,สาขาวิชา` (ตัวอย่างรูปแบบ `data/majors.example.csv` · หลักสูตร ปวช.67 / ปวส.67 มีให้แล้ว)
   และ **ตั้งค่า** → ข้อความหน้าแรก ลิงก์รูปโลโก้ ข้อความติดต่อ
2. **สถานศึกษา** → ตรวจรายชื่อ / นำเข้าเพิ่มจาก CSV `schoolId,school,province,region`
3. **กรรมการ** → เพิ่มกรรมการชุดที่ 1 / 2 → คลิกชื่อ → เลือกสถานศึกษาที่รับผิดชอบ → บันทึกการมอบหมาย
4. **ตั้งค่า** → ชื่อระบบ รอบการประเมิน ประกาศ
5. **ภาพรวม** → เปิดระบบสถานศึกษา แล้วแจ้งสถานศึกษาให้ login ด้วยรหัส 10 หลัก (รหัสผ่านแรก = รหัสเดียวกัน)

หมายเหตุ: ข้อมูลตั้งต้น `data/schools.csv` มีรหัส `1310100818` ซ้ำ 2 แห่ง ระบบนำเข้าแห่งแรก (ตั้งตรงจิตรบริหารธุรกิจ) ให้เพิ่มวิทยาลัยเทคโนโลยีพระนครพณิชยการด้วยรหัสที่ถูกต้องในหน้า สถานศึกษา

---

## หน้าที่ของ Admin
| เมนู | ทำอะไรได้ |
|---|---|
| ภาพรวม | สวิตช์เปิด/ปิด 3 ระบบ + เผยแพร่ผล, สถิติ, ผลแยกตามภาค, ดาวน์โหลด Excel/CSV, คำนวณผลใหม่, รายงานพิมพ์/PDF |
| รายการประเมิน | ทุกรายการทุกสถานะ · เปิดรายการ → เปลี่ยนสถานะ (ปลดล็อก/ย้อนขั้น) ล้างผลการตรวจ ลบ ดูประวัติ |
| สถานศึกษา | ค้นหา เพิ่ม แก้ไข ปิดใช้งาน รีเซ็ตรหัสผ่าน (= รหัส 10 หลัก) ลบ นำเข้า CSV |
| กรรมการ | เพิ่ม แก้ไข บทบาท ปิดใช้งาน ตั้งรหัสผ่าน ลบ มอบหมายสถานศึกษา |
| สาขาวิชา | นำเข้า CSV, จัดการหลักสูตร / ประเภทวิชา / กลุ่มอาชีพ / สาขาวิชา (dropdown 4 ชั้นของสถานศึกษา) |
| เกณฑ์ | เพิ่ม แก้ไข ลบ ระดับ ข้อ ข้อย่อย และเงื่อนไข "ทุกข้อย่อย / ข้อใดข้อหนึ่ง" |
| ตั้งค่า | ชื่อระบบ รอบการประเมิน ประกาศ ข้อความ/โลโก้หน้าแรก ข้อความติดต่อ ให้สถานศึกษาเห็นข้อเสนอแนะชุดที่ 1 |
| บันทึก | ประวัติการเข้าระบบและการแก้ไขของผู้ดูแล |

---

## สำหรับนักพัฒนา (ไม่บังคับ ต้องมี Node.js 22+)
```bash
npm install
npm run db:migrate:local
INIT_ADMIN_PASSWORD='test-admin-pw' npm run seed:local    # Windows: $env:INIT_ADMIN_PASSWORD="test-admin-pw"; npm run seed:local
npm run fixtures:local      # ข้อมูลทดสอบ: สาขาตัวอย่าง + กรรมการ rev1/app2 (รหัส Review#2569) ดูแลสถานศึกษา 1316100039
npm run dev                 # build หน้าเว็บ + http://localhost:8787
npm run web:dev             # (ไม่บังคับ) แก้หน้าเว็บแบบเห็นผลทันที http://localhost:5173 (เปิด wrangler dev ค้างไว้)
```
ทดสอบ (เปิด `npm run dev` ไว้ในอีกหน้าต่าง บนฐานข้อมูลที่เพิ่ง seed):
```bash
npm run typecheck && npm test
ADMIN_PW='test-admin-pw' npm run smoke       # เฟส 1 (เปลี่ยนรหัส admin เป็น Admin#Pvet2569)
npm run smoke:phase2                          # เฟส 2
npm run smoke:admin                           # เฟส 4 API
CHROME_PATH=/path/to/chrome npm run e2e       # หน้าเว็บสถานศึกษา/กรรมการ
CHROME_PATH=/path/to/chrome npm run e2e:admin # หน้าเว็บ Admin
```
GitHub Actions (**CI**) รันทั้งหมดนี้บน Workers runtime ทุกครั้งที่ push

### โครงสร้าง
```
src/index.ts            Worker: API + cron ลบ session หมดอายุ (02:00 น.)
src/routes/             auth, school, review (กรรมการ), admin
src/lib/                session, password, settings, criteria, assessments
src/utils/              evaluator (คิดระดับ ใช้ร่วมกับหน้าเว็บ), validation (Zod), csv
src/db/schema.ts        Drizzle schema → migrations/
web/src/                React app (pages/, pages/admin/, components/)
scripts/                seed, test fixtures, smoke/e2e tests
data/                   ข้อมูลตั้งต้น (schools.csv, criteria.csv, majors.example.csv)
```
