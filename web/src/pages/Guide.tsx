import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { CardIcon } from '../components/brand';
import { PublicHeader, usePublic } from './Landing';

function Section({ id, icon, title, children }: { id: string; icon: 'guide' | 'school' | 'committee' | 'admin'; title: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-2xl border border-brand-100 bg-white p-6 shadow-sm md:p-8">
      <div className="mb-4 flex items-center gap-3">
        <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><CardIcon kind={icon} /></span>
        <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      </div>
      <div className="space-y-3 text-[15px] leading-relaxed text-slate-700">{children}</div>
    </section>
  );
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="space-y-3">
      {items.map((it, i) => (
        <li key={i} className="flex gap-3">
          <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-medium text-white">{i + 1}</span>
          <div className="pt-0.5">{it}</div>
        </li>
      ))}
    </ol>
  );
}

const Tip = ({ children }: { children: ReactNode }) => (
  <div className="rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-brand-900">{children}</div>
);

export default function Guide() {
  const info = usePublic();
  return (
    <div className="min-h-screen bg-lavender">
      <PublicHeader info={info} />
      <main className="mx-auto max-w-5xl px-4 py-8 pb-20">
        <div className="mb-6">
          <Link to="/" className="text-sm text-brand-700 hover:underline">← หน้าแรก</Link>
          <h1 className="mt-2 text-3xl font-semibold text-brand-900">คู่มือการใช้งาน</h1>
          <p className="mt-2 text-slate-600">{info?.siteTitle} · ปีการศึกษา {info?.round}</p>
        </div>

        <nav className="mb-8 flex flex-wrap gap-2">
          {[
            ['#flow', 'ขั้นตอนภาพรวม'],
            ['#school', 'สถานศึกษา'],
            ['#committee', 'กรรมการ'],
            ['#admin', 'ผู้ดูแลระบบ'],
            ['#levels', 'การคิดระดับ'],
            ['#faq', 'คำถามที่พบบ่อย'],
          ].map(([href, label]) => (
            <a key={href} href={href} className="rounded-full border border-brand-200 bg-white px-4 py-1.5 text-sm text-brand-700 hover:bg-brand-50">{label}</a>
          ))}
        </nav>

        <div className="space-y-6">
          <Section id="flow" icon="guide" title="ขั้นตอนภาพรวม">
            <div className="grid gap-3 md:grid-cols-5">
              {[
                ['สถานศึกษา', 'เพิ่มสาขาวิชา แนบลิงก์หลักฐาน และส่งข้อมูล (ระหว่างระบบเปิด แก้ไขและส่งซ้ำได้)'],
                ['กรรมการชุดที่ 1', 'หลังปิดระบบสถานศึกษา ตรวจลิงก์ทีละข้อ ให้ มี/ไม่มี และข้อเสนอแนะ แล้วอนุมัติส่งต่อ'],
                ['กรรมการชุดที่ 2', 'ตรวจทานผลชุดที่ 1 ปรับแก้ได้ และอนุมัติผลขั้นสุดท้าย'],
                ['กรรมการชุดที่ 3 / Board', 'ดูผลชุดที่ 1 และ 2 ทุกสถานศึกษา พิมพ์สรุปให้ Board และบันทึกระดับตามมติ'],
                ['ประกาศผล', 'ผู้ดูแลระบบเผยแพร่ผล สถานศึกษาเห็นระดับที่ได้และข้อเสนอแนะ'],
              ].map(([t, d], i) => (
                <div key={t} className="rounded-xl border border-brand-100 bg-brand-50/50 p-4">
                  <div className="text-sm text-brand-600">ขั้นที่ {i + 1}</div>
                  <div className="font-semibold text-slate-900">{t}</div>
                  <div className="mt-1 text-sm text-slate-600">{d}</div>
                </div>
              ))}
            </div>
          </Section>

          <Section id="school" icon="school" title="สำหรับสถานศึกษา">
            <Steps
              items={[
                <>เข้าเมนู <b>สถานศึกษาเข้าระบบ</b> กรอก <b>รหัสสถานศึกษา 10 หลัก</b> รหัสผ่านครั้งแรกคือรหัสสถานศึกษาเดียวกัน แล้วระบบจะให้ตั้งรหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)</>,
                <>เพิ่มสาขาวิชาที่ยื่นประเมิน โดยเลือก <b>หลักสูตร → ประเภทวิชา → กลุ่มอาชีพ → สาขาวิชา</b> แล้วกด "เพิ่มสาขาวิชา" (เพิ่มได้หลายสาขา)</>,
                <>ในแต่ละสาขา เกณฑ์แบ่งเป็น 4 แท็บตามระดับ วาง <b>ลิงก์หลักฐานข้อละ 1 ลิงก์</b> ข้อที่ไม่มีให้เว้นว่าง ใส่ได้ทุกระดับที่ทำได้</>,
                <>กด <b>บันทึกร่าง</b> ได้ตลอด เมื่อพร้อมกด <b>ส่งข้อมูลให้กรรมการ</b> ระหว่างที่ระบบสถานศึกษายังเปิด สามารถแก้ไขลิงก์ ส่งซ้ำ หรือลบสาขาได้</>,
                <>เมื่อผู้ดูแลระบบเผยแพร่ผล จะเห็น <b>ระดับที่ได้</b> และ <b>ข้อเสนอแนะรายข้อ</b> ของกรรมการ</>,
              ]}
            />
            <Tip>ลิงก์ Google Drive ต้องตั้งค่าการแชร์เป็น <b>"ทุกคนที่มีลิงก์ดูได้"</b> มิฉะนั้นกรรมการจะเปิดหลักฐานไม่ได้ และข้อนั้นอาจถูกตรวจเป็น "ไม่มี"</Tip>
          </Section>

          <Section id="committee" icon="committee" title="สำหรับกรรมการ">
            <Steps
              items={[
                <>เข้าเมนู <b>กรรมการเข้าระบบ</b> ด้วยชื่อผู้ใช้และรหัสผ่านที่ผู้ดูแลระบบให้ เข้าครั้งแรกต้องเปลี่ยนรหัสผ่าน</>,
                <>หน้ารายการแสดงเฉพาะ <b>สถานศึกษาที่ได้รับมอบหมาย</b> กด "ตรวจประเมิน" ที่รายการสถานะของชุดคุณ (ชุดที่ 1: ส่งแล้ว, ชุดที่ 2: ชุดที่ 1 ยืนยันแล้ว)</>,
                <>เปิดลิงก์หลักฐานทีละข้อ กด <b>มี (ผ่าน)</b> หรือ <b>ไม่มี (ไม่ผ่าน)</b> และพิมพ์ข้อเสนอแนะ ระบบบันทึกให้อัตโนมัติ และสรุประดับที่ผ่านด้านบนทันที</>,
                <>กรรมการชุดที่ 2 กด <b>คัดลอกผลชุดที่ 1</b> เพื่อเริ่มจากผลเดิมได้ แล้วปรับแก้เฉพาะข้อที่เห็นต่าง</>,
                <>ตรวจครบทุกข้อที่มีลิงก์แล้ว กด <b>อนุมัติ</b> (ข้อที่ไม่มีลิงก์ระบบนับเป็น "ไม่มี" ให้อัตโนมัติ) หลังอนุมัติจะแก้ไขไม่ได้</>,
              ]}
            />
            <Tip>กรรมการบันทึกผลได้เมื่อผู้ดูแลระบบ <b>ปิดระบบสถานศึกษา</b> และ <b>เปิดระบบของกรรมการชุดนั้น</b> แล้ว หากเห็นข้อความ "ดูได้อย่างเดียว" ให้รอการเปิดระบบ</Tip>
            <h3 className="mt-5 mb-2 font-semibold text-slate-900">กรรมการชุดที่ 3</h3>
            <Steps
              items={[
                <>หน้า <b>ภาพรวม</b> สรุปจำนวนสถานศึกษาที่ป้อนข้อมูลเสร็จ/ไม่เสร็จ และจำนวนสาขาในแต่ละขั้นตอน คลิกตัวเลขเพื่อดูรายชื่อ</>,
                <>หน้า <b>ผลการประเมินรายสาขา</b> เลือกดูตามสถานะ (ชุดที่ 1 หรือ 2 กำลังประเมิน / ประเมินเสร็จ) หรือเฉพาะที่ชุดที่ 2 มีข้อเสนอแนะ แล้วกด <b>พิมพ์รายงานสำหรับ Board</b></>,
                <>หน้า <b>ข้อเสนอแนะชุดที่ 2</b> รวมเฉพาะข้อที่ชุดที่ 2 เขียนข้อเสนอแนะ แยกตามสถานศึกษา พิมพ์หรือบันทึกเป็น PDF ได้</>,
                <>เมื่อ Board ตัดสินแล้ว เปิดสาขานั้น เลือก <b>ระดับตามมติ Board</b> พร้อมหมายเหตุ แล้วกดบันทึกมติ (บันทึกได้เมื่อชุดที่ 2 อนุมัติผลขั้นสุดท้ายแล้ว)</>,
              ]}
            />
          </Section>

          <Section id="admin" icon="admin" title="สำหรับผู้ดูแลระบบ">
            <Steps
              items={[
                <><b>สาขาวิชา</b>: นำเข้า CSV คอลัมน์ <code className="rounded bg-slate-100 px-1">หลักสูตร,ประเภทวิชา,กลุ่มอาชีพ,รหัสสาขาวิชา,สาขาวิชา</code> หรือเพิ่มทีละรายการ</>,
                <><b>สถานศึกษา</b>: ตรวจรายชื่อ นำเข้า CSV เพิ่ม แก้ไข ปิดใช้งาน และรีเซ็ตรหัสผ่าน (กลับเป็นรหัส 10 หลัก)</>,
                <><b>กรรมการ</b>: เพิ่มกรรมการชุดที่ 1 / 2 แล้วมอบหมายสถานศึกษาที่รับผิดชอบ ส่วนกรรมการชุดที่ 3 เห็นทุกสถานศึกษาโดยไม่ต้องมอบหมาย</>,
                <><b>ภาพรวม</b>: เปิดระบบสถานศึกษา → ปิดระบบสถานศึกษาเมื่อครบกำหนด → เปิดระบบกรรมการชุดที่ 1 → ชุดที่ 2 → เผยแพร่ผล</>,
                <>ดาวน์โหลดรายงาน Excel/CSV และพิมพ์รายงานเป็น PDF ได้จากหน้าภาพรวม ปรับข้อความหน้าแรกและโลโก้ได้ที่ <b>ตั้งค่า</b></>,
              ]}
            />
          </Section>

          <Section id="levels" icon="guide" title="การคิดระดับคุณภาพ (ขั้นบันได)">
            <p>แต่ละข้อจะผ่านเมื่อกรรมการตรวจเป็น "มี" (ข้อที่มีข้อย่อย: ต้องผ่านทุกข้อย่อย หรือข้อย่อยใดข้อหนึ่ง ตามที่กำหนดในเกณฑ์) ระดับหนึ่งจะ "ครบ" เมื่อผ่านทุกข้อในระดับนั้น</p>
            <p>ระบบตรวจจาก <b>ระดับมาตรฐาน → พัฒนา → ความเป็นเลิศ → มาตรฐานสากล</b> ระดับที่ได้คือระดับสูงสุดที่ระดับนั้นและทุกระดับที่ต่ำกว่าครบทั้งหมด</p>
            <Tip>ตัวอย่าง: ระดับมาตรฐานครบ และระดับความเป็นเลิศครบ แต่ระดับพัฒนาขาด 1 ข้อ → ได้ <b>ระดับมาตรฐาน</b> · ผลสุดท้ายใช้ผลของกรรมการชุดที่ 2</Tip>
          </Section>

          <Section id="faq" icon="guide" title="คำถามที่พบบ่อย">
            <dl className="space-y-4">
              {[
                ['ลืมรหัสผ่าน', 'ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต สถานศึกษาจะกลับไปใช้รหัสสถานศึกษา 10 หลักเป็นรหัสผ่าน แล้วตั้งใหม่อีกครั้ง'],
                ['ส่งข้อมูลแล้วแก้ได้ไหม', 'ได้ ตราบใดที่ระบบสถานศึกษายังเปิด แก้ลิงก์แล้วกด "บันทึกและส่งซ้ำ"'],
                ['ทำไมยังไม่เห็นผลการประเมิน', 'ผลจะแสดงเมื่อกรรมการชุดที่ 2 อนุมัติแล้ว และผู้ดูแลระบบกดเผยแพร่ผล'],
                ['ไม่มีสาขาวิชาให้เลือก', 'แจ้งผู้ดูแลระบบให้เพิ่มสาขาวิชาในหลักสูตร/ประเภทวิชา/กลุ่มอาชีพที่ต้องการ'],
              ].map(([q, a]) => (
                <div key={q}>
                  <dt className="font-medium text-slate-900">{q}</dt>
                  <dd className="text-slate-600">{a}</dd>
                </div>
              ))}
            </dl>
          </Section>
        </div>
      </main>
    </div>
  );
}
