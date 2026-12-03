# ระบบประเมิน Smart Pvet

Cloudflare Workers (Hono + TypeScript) + D1 (Drizzle ORM) · หน้าเว็บ React (เฟส 3)
กติกาทั้งหมดของโปรเจกต์อยู่ใน [CLAUDE.md](CLAUDE.md)

## สถานะ
- [x] **เฟส 1** โครงโปรเจกต์, ฐานข้อมูล, migration, ระบบ login/logout/me/เปลี่ยนรหัสผ่าน, middleware สิทธิ์, seed, cron ลบ session
- [ ] เฟส 2 API สถานศึกษาและกรรมการ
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
ADMIN_PW='รหัสเดียวกัน' npm run smoke   # ทดสอบ API (อีกหน้าต่าง)
npm run typecheck && npm test
```

## ข้อมูลตั้งต้น (`data/`)
| ไฟล์ | คอลัมน์ |
|---|---|
| `schools.csv` | `schoolId,school,province,region` → บัญชีสถานศึกษา (รหัสผ่านแรก = รหัส 10 หลัก) |
| `criteria.csv` | `level,level_en,item_no,title,logic,sub_code,sub_text` (logic = `all` หรือ `any`) |
| `majors.csv` (ไม่บังคับ) | `ระดับชั้น,ประเภทวิชา,รหัสสาขาวิชา,สาขาวิชา` ดูตัวอย่าง `majors.example.csv` |

หมายเหตุ: `schools.csv` มีรหัส `1310100818` ซ้ำ 2 แห่ง ระบบนำเข้าแห่งแรก (ตั้งตรงจิตรบริหารธุรกิจ)

## API (เฟส 1)
| method | path | สิทธิ์ |
|---|---|---|
| POST | `/api/login` `{username,password}` | ทุกคน |
| POST | `/api/logout` | ทุกคน |
| GET | `/api/me` | login แล้ว |
| POST | `/api/change-password` `{currentPassword,newPassword}` | login แล้ว |
| GET | `/api/admin/health` | admin |
