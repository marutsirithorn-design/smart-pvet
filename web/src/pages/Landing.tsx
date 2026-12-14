import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { api } from '../api';
import { homeFor, useAuth } from '../auth';
import { BrandMark, CardIcon, HeroIllustration } from '../components/brand';
import { cx } from '../components/ui';

export interface PublicInfo {
  siteTitle: string;
  round: string;
  heroTitle: string;
  heroSubtitle: string;
  logos: string[];
  contact: string;
  open: { school: boolean; l1: boolean; l2: boolean; results: boolean };
}

export function usePublic() {
  const [info, setInfo] = useState<PublicInfo | null>(null);
  useEffect(() => {
    api.get<PublicInfo>('/api/public').then(setInfo).catch(() => setInfo(null));
  }, []);
  return info;
}

export function PublicHeader({ info }: { info: PublicInfo | null }) {
  const { me } = useAuth();
  return (
    <header className="sticky top-0 z-30 border-b border-brand-100 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center gap-4 px-4 py-3">
        <Link to="/" className="flex items-center gap-3">
          <BrandMark className="h-10 w-10" />
          <span className="leading-tight">
            <span className="block font-semibold text-brand-800">{info?.siteTitle ?? 'ระบบประเมิน Smart Pvet'}</span>
            <span className="block text-xs text-slate-500">รอบการประเมิน {info?.round ?? ''}</span>
          </span>
        </Link>
        <nav className="ml-auto flex items-center gap-1 text-[15px]">
          <Link to="/guide" className="rounded-lg px-3 py-2 text-slate-600 hover:bg-brand-50 hover:text-brand-700">คู่มือ</Link>
          {me ? (
            <Link to={homeFor(me.user.role)} className="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700">
              ไปหน้าทำงาน
            </Link>
          ) : (
            <Link to="/login" className="rounded-lg bg-brand-600 px-4 py-2 font-medium text-white hover:bg-brand-700">
              เข้าสู่ระบบ
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}

const LEVELS = [
  { n: 1, name: 'ระดับมาตรฐาน', en: 'Standard' },
  { n: 2, name: 'ระดับพัฒนา', en: 'Develop' },
  { n: 3, name: 'ระดับความเป็นเลิศ', en: 'Excellent' },
  { n: 4, name: 'ระดับมาตรฐานสากล', en: 'International Standards' },
];

export default function Landing() {
  const info = usePublic();
  const { me } = useAuth();
  const open = info?.open;

  const cards = [
    {
      kind: 'guide' as const,
      title: 'คู่มือการใช้งาน',
      desc: 'ขั้นตอนการใช้งานสำหรับสถานศึกษา กรรมการ และผู้ดูแลระบบ พร้อมเกณฑ์การประเมิน',
      to: '/guide',
      cta: 'อ่านคู่มือ',
      chip: null as string | null,
      featured: true,
    },
    {
      kind: 'school' as const,
      title: 'สถานศึกษาเข้าระบบ',
      desc: 'เข้าสู่ระบบด้วยรหัสสถานศึกษา 10 หลัก เพื่อเพิ่มสาขาวิชาและแนบลิงก์หลักฐาน',
      to: '/login?as=school',
      cta: 'เข้าสู่ระบบ',
      chip: open ? (open.school ? 'เปิดรับข้อมูล' : 'ปิดรับข้อมูล') : null,
      chipOn: open?.school,
    },
    {
      kind: 'committee' as const,
      title: 'กรรมการเข้าระบบ',
      desc: 'กรรมการชุดที่ 1 และ 2 ตรวจลิงก์หลักฐาน ชุดที่ 3 ดูผลภาพรวมและพิมพ์รายงานให้ Board',
      to: '/login?as=committee',
      cta: 'เข้าสู่ระบบ',
      chip: open ? `ชุดที่ 1 ${open.l1 ? 'เปิด' : 'ปิด'} · ชุดที่ 2 ${open.l2 ? 'เปิด' : 'ปิด'}` : null,
      chipOn: open ? open.l1 || open.l2 : false,
    },
    {
      kind: 'admin' as const,
      title: 'ผู้ดูแลระบบ',
      desc: 'จัดการเกณฑ์ สถานศึกษา กรรมการ เปิด/ปิดระบบ และรายงานผลการประเมิน',
      to: '/login?as=admin',
      cta: 'เข้าสู่ระบบ',
      chip: null,
    },
  ];

  return (
    <div className="min-h-screen bg-lavender">
      <PublicHeader info={info} />

      <main className="mx-auto max-w-7xl px-4 pb-16">
        {/* hero */}
        <section className="relative mt-6 overflow-hidden rounded-3xl border border-brand-100 bg-gradient-to-br from-white via-brand-50 to-brand-100 shadow-sm">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-brand-200/50 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-brand-100 blur-3xl" />
          <div className="relative grid items-center gap-6 p-6 md:grid-cols-[1.1fr_1fr] md:p-12">
            <div>
              {info && info.logos.length > 0 && (
                <div className="mb-6 inline-flex items-center gap-5 rounded-2xl bg-white/90 px-5 py-3 shadow-sm ring-1 ring-brand-100">
                  {info.logos.map((src, i) => (
                    <img key={i} src={src} alt={`โลโก้ ${i + 1}`} className="h-16 w-auto object-contain md:h-20" referrerPolicy="no-referrer" />
                  ))}
                </div>
              )}
              <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-sm text-brand-700 ring-1 ring-brand-200">
                <span className="h-2 w-2 rounded-full bg-brand-500" /> เกณฑ์ Smart Pvet 4 ระดับ
              </div>
              <h1 className="text-3xl leading-tight font-semibold text-brand-900 md:text-[2.6rem]">
                {info?.heroTitle ?? 'ระบบประเมินสาขาวิชา Smart Pvet'}
              </h1>
              <p className="mt-4 max-w-xl text-lg text-slate-600">{info?.heroSubtitle}</p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <span className="rounded-2xl bg-gradient-to-r from-brand-600 to-brand-500 px-5 py-2 text-xl font-semibold text-white shadow-md shadow-brand-500/30">
                  ปีการศึกษา {info?.round ?? ''}
                </span>
                {me ? (
                  <Link to={homeFor(me.user.role)} className="rounded-2xl border border-brand-300 bg-white px-5 py-2 font-medium text-brand-700 hover:bg-brand-50">
                    ไปหน้าทำงานของคุณ →
                  </Link>
                ) : (
                  <Link to="/guide" className="rounded-2xl border border-brand-300 bg-white px-5 py-2 font-medium text-brand-700 hover:bg-brand-50">
                    เริ่มต้นใช้งาน →
                  </Link>
                )}
              </div>
            </div>
            <HeroIllustration className="mx-auto w-full max-w-lg" />
          </div>
        </section>

        {/* cards */}
        <section className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <Link
              key={c.kind}
              to={c.to}
              className={cx(
                'group flex flex-col rounded-2xl border p-6 transition-all hover:-translate-y-1 hover:shadow-lg',
                c.featured
                  ? 'border-transparent bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-md shadow-brand-500/30'
                  : 'border-brand-100 bg-white shadow-sm hover:border-brand-300 hover:shadow-brand-200/60',
              )}
            >
              <span className={cx('mb-5 inline-flex h-12 w-12 items-center justify-center rounded-xl', c.featured ? 'bg-white/20 text-white' : 'bg-brand-50 text-brand-600')}>
                <CardIcon kind={c.kind} />
              </span>
              <h2 className={cx('text-lg font-semibold', c.featured ? 'text-white' : 'text-slate-900')}>{c.title}</h2>
              <p className={cx('mt-2 flex-1 text-[15px]', c.featured ? 'text-white/90' : 'text-slate-600')}>{c.desc}</p>
              {c.chip && (
                <span className={cx('mt-4 inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', c.chipOn ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500')}>
                  <span className={cx('h-1.5 w-1.5 rounded-full', c.chipOn ? 'bg-emerald-500' : 'bg-slate-400')} /> {c.chip}
                </span>
              )}
              <span className={cx('mt-4 font-medium', c.featured ? 'text-white' : 'text-brand-700')}>
                {c.cta} <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
              </span>
            </Link>
          ))}
        </section>

        {/* levels */}
        <section className="mt-12">
          <h2 className="mb-1 text-xl font-semibold text-slate-900">ระดับคุณภาพของสาขาวิชา</h2>
          <p className="mb-5 text-slate-600">ตรวจจากระดับล่างขึ้นบน ผ่านครบทุกข้อในระดับหนึ่งแล้วจึงไต่ไประดับถัดไป</p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {LEVELS.map((l) => (
              <div key={l.n} className="relative overflow-hidden rounded-2xl border border-brand-100 bg-white p-5">
                <div className="absolute -right-3 -bottom-6 text-8xl font-bold text-brand-50">{l.n}</div>
                <div className="relative">
                  <div className="mb-3 flex gap-1">
                    {LEVELS.map((x) => (
                      <span key={x.n} className={cx('h-1.5 flex-1 rounded-full', x.n <= l.n ? 'bg-brand-500' : 'bg-brand-100')} />
                    ))}
                  </div>
                  <div className="text-lg font-semibold text-brand-800">{l.name}</div>
                  <div className="text-sm text-slate-500">{l.en}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-brand-100 bg-white/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500">
          <span>{info?.siteTitle} · ปีการศึกษา {info?.round}</span>
          {info?.contact && <span className="whitespace-pre-line">{info.contact}</span>}
        </div>
      </footer>
    </div>
  );
}
