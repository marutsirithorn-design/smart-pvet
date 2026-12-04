import { type FormEvent, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router';
import { api, ApiError } from '../api';
import { homeFor, useAuth } from '../auth';
import { BrandMark, CardIcon } from '../components/brand';
import { Alert, Button, Field, inputCls, Loading } from '../components/ui';

const MODES = {
  school: {
    icon: 'school' as const,
    title: 'สถานศึกษาเข้าสู่ระบบ',
    label: 'รหัสสถานศึกษา 10 หลัก',
    hint: 'เข้าระบบครั้งแรก ใช้รหัสผ่านเป็นรหัสสถานศึกษา 10 หลัก แล้วระบบจะให้ตั้งรหัสผ่านใหม่',
    inputMode: 'numeric' as const,
  },
  committee: {
    icon: 'committee' as const,
    title: 'กรรมการเข้าสู่ระบบ',
    label: 'ชื่อผู้ใช้กรรมการ',
    hint: 'ใช้ชื่อผู้ใช้และรหัสผ่านที่ได้รับจากผู้ดูแลระบบ',
    inputMode: 'text' as const,
  },
  admin: {
    icon: 'admin' as const,
    title: 'ผู้ดูแลระบบเข้าสู่ระบบ',
    label: 'ชื่อผู้ใช้ผู้ดูแลระบบ',
    hint: '',
    inputMode: 'text' as const,
  },
  any: {
    icon: 'guide' as const,
    title: 'เข้าสู่ระบบ',
    label: 'รหัสสถานศึกษา 10 หลัก หรือชื่อผู้ใช้',
    hint: 'สถานศึกษาที่เข้าระบบครั้งแรก ใช้รหัสผ่านเป็นรหัสสถานศึกษา 10 หลัก แล้วระบบจะให้ตั้งรหัสผ่านใหม่',
    inputMode: 'text' as const,
  },
};

export default function Login() {
  const { me, loading, refresh } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const loc = useLocation() as { state?: { from?: string } };
  const mode = MODES[(params.get('as') as keyof typeof MODES) ?? 'any'] ?? MODES.any;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading) return <Loading />;
  if (me) return <Navigate to={me.user.mustChangePassword ? '/change-password' : homeFor(me.user.role)} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await api.post('/api/login', { username: username.trim(), password });
      const m = await refresh();
      if (!m) throw new ApiError(401, 'unauthorized', 'เข้าสู่ระบบไม่สำเร็จ');
      if (m.user.mustChangePassword) nav('/change-password', { replace: true });
      else nav(loc.state?.from && loc.state.from !== '/login' ? loc.state.from : homeFor(m.user.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-brand-50 via-lavender to-brand-100 px-4 py-10">
      <div className="pointer-events-none absolute -top-32 -left-32 h-96 w-96 rounded-full bg-brand-200/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-24 -bottom-32 h-96 w-96 rounded-full bg-brand-100 blur-3xl" />
      <div className="relative w-full max-w-md">
        <Link to="/" className="mb-5 flex items-center justify-center gap-3">
          <BrandMark className="h-11 w-11" />
          <span className="text-lg font-semibold text-brand-800">ระบบประเมิน Smart Pvet</span>
        </Link>
        <div className="rounded-3xl border border-brand-100 bg-white/90 p-8 shadow-xl shadow-brand-200/40 backdrop-blur">
          <div className="mb-6 flex items-center gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><CardIcon kind={mode.icon} /></span>
            <div>
              <h1 className="text-xl font-semibold text-slate-900">{mode.title}</h1>
              <p className="text-sm text-slate-500">กรอกข้อมูลเพื่อเข้าใช้งาน</p>
            </div>
          </div>
          {error && <Alert tone="error" className="mb-4">{error}</Alert>}
          <form onSubmit={submit} className="space-y-4">
            <Field label={mode.label}>
              <input
                className={inputCls}
                name="username"
                autoComplete="username"
                inputMode={mode.inputMode}
                autoFocus
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </Field>
            <Field label="รหัสผ่าน">
              <input className={inputCls} type="password" name="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button type="submit" loading={busy} className="w-full py-2.5">
              เข้าสู่ระบบ
            </Button>
          </form>
          {mode.hint && <p className="mt-5 text-sm leading-relaxed text-slate-500">{mode.hint}</p>}
          <p className="mt-3 text-sm text-slate-500">ลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบ</p>
        </div>
        <div className="mt-5 flex justify-center gap-4 text-sm">
          <Link to="/" className="text-brand-700 hover:underline">← หน้าแรก</Link>
          <Link to="/guide" className="text-brand-700 hover:underline">คู่มือการใช้งาน</Link>
        </div>
      </div>
    </div>
  );
}
