# ระบบประเมิน Smart Pvet

Cloudflare Workers (Hono + TypeScript) + D1 (Drizzle ORM) · หน้าเว็บ React (เฟส 3)
กติกาทั้งหมดของโปรเจกต์อยู่ใน [CLAUDE.md](CLAUDE.md)

## สถานะ
- [x] **เฟส 1** โครงโปรเจกต์, ฐานข้อมูล, migration, ระบบ login/logout/me/เปลี่ยนรหัสผ่าน, middleware สิทธิ์, seed, cron ลบ session
- [x] **เฟส 2** API สถานศึกษา (สาขา ลิงก์ ส่งข้อมูล ดูผล) และกรรมการ (รายการ ตรวจทีละข้อ คัดลอกผลชุด 1 ยืนยันผล คำนวณระดับ)
- [ ] เฟส 3 หน้าเว็บ
- [ ] เฟส 4 Admin, รายงาน, deploy จริง

## การคิดระดับ (ขั้นบันได)
ตรวจจากระดับล่างขึ้นบน ระดับที่ได้คือระดับสูงสุดที่ระดับนั้นและทุกระดับที่ต่ำกว่าผ่านครบทุกข้อ ระดับแรกที่ไม่ครบจะหยุดการไต่ระดับ
เช่น มาตรฐานครบ + ความเป็นเลิศครบ แต่พัฒนาขาด 1 ข้อ → ได้ระดับมาตรฐาน

## รันในเครื่อง (ต้องมี Node.js 22+)
```bash
npm install
npm run db:migrate:local
INIT_ADMIN_PASSWORD='ตั้งรหัสผ่าน admin' npm run seed:local
npm run dev                      # http://localhost:8787
ADMIN_PW='รหัสเดียวกัน' npm run smoke   # ทดสอบเฟส 1 (อีกหน้าต่าง)
npm run fixtures:local && npm run smoke:phase2   # ทดสอบเฟส 2 (ข้อมูลทดสอบ: กรรมการ rev1/app2 รหัส Review#2569)
npm run typecheck && npm test
```

## ข้อมูลตั้งต้น (`data/`)
| ไฟล์ | คอลัมน์ |
|---|---|
| `schools.csv` | `schoolId,school,province,region` → บัญชีสถานศึกษา (รหัสผ่านแรก = รหัส 10 หลัก) |
| `criteria.csv` | `level,level_en,item_no,title,logic,sub_code,sub_text` (logic = `all` หรือ `any`) |
| `majors.csv` (ไม่บังคับ) | `ระดับชั้น,ประเภทวิชา,รหัสสาขาวิชา,สาขาวิชา` ดูตัวอย่าง `majors.example.csv` |

หมายเหตุ: `schools.csv` มีรหัส `1310100818` ซ้ำ 2 แห่ง ระบบนำเข้าแห่งแรก (ตั้งตรงจิตรบริหารธุรกิจ)

## API (เฟส 2)
ทุก POST ต้องส่ง `content-type: application/json`

**สถานศึกษา** (`/api/school`)
| method | path | หมายเหตุ |
|---|---|---|
| GET | `/options` | dropdown ระดับชั้น / ประเภทวิชา / สาขาวิชา |
| GET | `/assessments` | สาขาวิชาของฉันในรอบปัจจุบัน + จำนวนลิงก์ + ผล (เมื่อประเมินเสร็จและ Admin เผยแพร่ผลแล้ว) |
| POST | `/assessments` `{majorId}` | เพิ่มสาขาวิชา |
| GET | `/assessments/:id` | เกณฑ์ทั้งหมด + ลิงก์ (+ ผลและข้อเสนอแนะเมื่อประเมินเสร็จและ Admin เผยแพร่ผลแล้ว) |
| POST | `/assessments/:id/evidence` `{items:[{subId,url}]}` | บันทึกลิงก์ (url ว่าง = ลบ) ได้ตลอดที่ระบบสถานศึกษาเปิด |
| POST | `/assessments/:id/submit` | ส่งข้อมูล / ส่งซ้ำ |
| POST | `/assessments/:id/delete` | ลบสาขา ได้ตลอดที่ระบบสถานศึกษาเปิด |

**กรรมการ / admin** (`/api/review`) — บันทึกผล/คัดลอก/ยืนยัน ได้เมื่อ **ปิดระบบสถานศึกษาแล้ว** และเปิดระบบของกรรมการชุดนั้น
| method | path | หมายเหตุ |
|---|---|---|
| GET | `/assessments?status=&q=&round=` | เฉพาะสถานศึกษาที่ได้รับมอบหมาย (admin เห็นทั้งหมด) |
| GET | `/assessments/:id` | รายละเอียด + ผลชุด 1 (+ ผลชุด 2 สำหรับชุด 2/admin) + สรุปแต่ละระดับ + `editableStage` |
| POST | `/assessments/:id/marks` `{items:[{subId,result,comment}]}` | บันทึก มี/ไม่มี + ข้อเสนอแนะ (กี่ข้อก็ได้ในครั้งเดียว) ได้สรุประดับกลับมาทันที |
| POST | `/assessments/:id/copy-l1` | ชุด 2: คัดลอกผลชุด 1 มาข้อที่ยังไม่ได้ตรวจ |
| POST | `/assessments/:id/approve` `{remark}` | ยืนยันผล: ชุด 1 → `approved_l1`, ชุด 2 → `final_approved` (ต้องตรวจครบทุกข้อที่มีลิงก์) |

## API (เฟส 1)
| method | path | สิทธิ์ |
|---|---|---|
| POST | `/api/login` `{username,password}` | ทุกคน |
| POST | `/api/logout` | ทุกคน |
| GET | `/api/me` | login แล้ว |
| POST | `/api/change-password` `{currentPassword,newPassword}` | login แล้ว |
| GET | `/api/admin/health` | admin |
