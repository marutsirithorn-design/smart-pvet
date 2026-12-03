import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { ROLE_LABEL } from '../api';
import { useAuth } from '../auth';
import { cx } from './ui';

export default function Layout() {
  const { me, logout } = useAuth();
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const u = me.user;
  const links =
    u.role === 'school'
      ? [{ to: '/school', label: 'สาขาวิชาที่ยื่นประเมิน' }]
      : u.role === 'admin'
        ? [
            { to: '/admin', label: 'ภาพรวม', end: true },
            { to: '/review', label: 'รายการประเมิน' },
            { to: '/admin/schools', label: 'สถานศึกษา' },
            { to: '/admin/users', label: 'กรรมการ' },
            { to: '/admin/majors', label: 'สาขาวิชา' },
            { to: '/admin/criteria', label: 'เกณฑ์' },
            { to: '/admin/settings', label: 'ตั้งค่า' },
            { to: '/admin/logs', label: 'บันทึก' },
          ]
        : [{ to: '/review', label: 'รายการตรวจประเมิน' }];

  return (
    <div className="min-h-screen">
      <header className="bg-brand-700 text-white shadow">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link to="/" className="text-lg font-bold tracking-tight">
            {me.settings.siteTitle}
          </Link>
          <nav className="flex flex-1 flex-wrap gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={'end' in l && l.end}
                className={({ isActive }) =>
                  cx('rounded-md px-3 py-1.5 text-[15px]', isActive ? 'bg-white/15 text-white' : 'text-brand-100 hover:bg-white/10')
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <div className="text-right leading-tight">
              <div className="font-medium">{u.name}</div>
              <div className="text-brand-100">
                {ROLE_LABEL[u.role]} · รอบ {me.settings.round}
              </div>
            </div>
            <Link to="/change-password" className="rounded-md px-2 py-1 text-brand-100 hover:bg-white/10">
              เปลี่ยนรหัสผ่าน
            </Link>
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await logout();
                nav('/login', { replace: true });
              }}
              className="rounded-md bg-white px-3 py-1.5 font-medium text-brand-700 hover:bg-brand-50 disabled:opacity-60"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>
      </header>
      {me.settings.announcement && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-amber-900">{me.settings.announcement}</div>
      )}
      <main className="mx-auto max-w-7xl px-4 py-6 pb-28">
        <Outlet />
      </main>
    </div>
  );
}
