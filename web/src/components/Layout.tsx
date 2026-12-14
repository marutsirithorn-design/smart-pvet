import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { ROLE_LABEL } from '../api';
import { useAuth } from '../auth';
import { BrandMark } from './brand';
import { cx } from './ui';

export default function Layout() {
  const { me, logout } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const u = me.user;
  const links: { to: string; label: string; end?: boolean }[] =
    u.role === 'school'
      ? [{ to: '/school', label: 'สาขาวิชาที่ยื่นประเมิน' }]
      : u.role === 'admin'
        ? [
            { to: '/admin', label: 'ภาพรวม', end: true },
            { to: '/review', label: 'รายการประเมิน' },
            { to: '/board', label: 'กรรมการชุดที่ 3' },
            { to: '/admin/schools', label: 'สถานศึกษา' },
            { to: '/admin/users', label: 'กรรมการ' },
            { to: '/admin/majors', label: 'สาขาวิชา' },
            { to: '/admin/criteria', label: 'เกณฑ์' },
            { to: '/admin/settings', label: 'ตั้งค่า' },
            { to: '/admin/logs', label: 'บันทึก' },
          ]
        : u.role === 'committee_3'
          ? [
              { to: '/board', label: 'ภาพรวม', end: true },
              { to: '/board/list', label: 'ผลการประเมินรายสาขา' },
              { to: '/board/comments', label: 'ข้อเสนอแนะชุดที่ 2' },
            ]
          : [{ to: '/review', label: 'รายการตรวจประเมิน' }];

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 print:hidden border-b border-brand-100 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
          <Link to="/" className="flex items-center gap-2.5">
            <BrandMark className="h-9 w-9" />
            <span className="leading-tight">
              <span className="block text-[15px] font-semibold text-brand-800">{me.settings.siteTitle}</span>
              <span className="block text-xs text-slate-500">รอบการประเมิน {me.settings.round}</span>
            </span>
          </Link>
          <nav className="flex flex-1 flex-wrap gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  cx('rounded-lg px-3 py-1.5 text-[15px] transition-colors', isActive ? 'bg-brand-100 font-medium text-brand-800' : 'text-slate-600 hover:bg-brand-50 hover:text-brand-700')
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <div className="text-right leading-tight">
              <div className="font-medium text-slate-800">{u.name}</div>
              <div className="text-slate-500">{ROLE_LABEL[u.role]}</div>
            </div>
            <Link to="/change-password" className="rounded-lg px-2 py-1 text-brand-700 hover:bg-brand-50">
              เปลี่ยนรหัสผ่าน
            </Link>
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                // leave the guarded page first, otherwise the route guard redirects to /login
                nav('/', { replace: true });
                await logout();
              }}
              className="rounded-lg bg-brand-600 px-3 py-1.5 font-medium text-white hover:bg-brand-700 disabled:opacity-60"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>
      {me.settings.announcement && (
        <div className="print:hidden border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-amber-900">{me.settings.announcement}</div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 pb-28 print:max-w-none print:p-0">
        <Outlet />
      </main>
    </div>
  );
}
