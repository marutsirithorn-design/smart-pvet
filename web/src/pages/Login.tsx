import { type FormEvent, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { api, ApiError } from '../api';
import { homeFor, useAuth } from '../auth';
import { Alert, Button, Card, Field, inputCls, Loading } from '../components/ui';

export default function Login() {
  const { me, loading, refresh } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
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
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-brand-700 to-brand-800 px-4">
      <Card className="w-full max-w-md p-8">
        <h1 className="text-2xl font-bold text-slate-900">ระบบประเมิน Smart Pvet</h1>
        <p className="mt-1 mb-6 text-slate-500">เข้าสู่ระบบเพื่อใช้งาน</p>
        {error && <Alert tone="error" className="mb-4">{error}</Alert>}
        <form onSubmit={submit} className="space-y-4">
          <Field label="รหัสสถานศึกษา 10 หลัก หรือชื่อผู้ใช้">
            <input
              className={inputCls}
              name="username"
              autoComplete="username"
              autoFocus
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </Field>
          <Field label="รหัสผ่าน">
            <input
              className={inputCls}
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={busy} className="w-full">
            เข้าสู่ระบบ
          </Button>
        </form>
        <p className="mt-6 text-sm leading-relaxed text-slate-500">
          สถานศึกษาที่เข้าระบบครั้งแรก ใช้รหัสผ่านเป็นรหัสสถานศึกษา 10 หลัก แล้วระบบจะให้ตั้งรหัสผ่านใหม่
          หากลืมรหัสผ่าน กรุณาติดต่อผู้ดูแลระบบ
        </p>
      </Card>
    </div>
  );
}
