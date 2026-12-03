import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router';
import { api, ApiError } from '../api';
import { homeFor, useAuth } from '../auth';
import { Alert, Button, Card, Field, inputCls, PageHeader } from '../components/ui';

export default function ChangePassword() {
  const { me, refresh } = useAuth();
  const nav = useNavigate();
  const [cur, setCur] = useState('');
  const [n1, setN1] = useState('');
  const [n2, setN2] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const forced = me?.user.mustChangePassword;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (n1.length < 8) return setError('รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร');
    if (n1 !== n2) return setError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
    setBusy(true);
    try {
      await api.post('/api/change-password', { currentPassword: cur, newPassword: n1 });
      const m = await refresh();
      setDone(true);
      if (forced && m) nav(homeFor(m.user.role), { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'เปลี่ยนรหัสผ่านไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg">
      <PageHeader title="เปลี่ยนรหัสผ่าน" subtitle={me?.user.name} />
      {forced && <Alert tone="warning" className="mb-4">เข้าระบบครั้งแรก กรุณาตั้งรหัสผ่านใหม่ก่อนเริ่มใช้งาน</Alert>}
      {done && !forced && <Alert tone="success" className="mb-4">เปลี่ยนรหัสผ่านเรียบร้อยแล้ว</Alert>}
      {error && <Alert tone="error" className="mb-4">{error}</Alert>}
      <Card className="p-6">
        <form onSubmit={submit} className="space-y-4">
          <Field label="รหัสผ่านปัจจุบัน">
            <input className={inputCls} type="password" autoComplete="current-password" required value={cur} onChange={(e) => setCur(e.target.value)} />
          </Field>
          <Field label="รหัสผ่านใหม่" hint="อย่างน้อย 8 ตัวอักษร และต้องไม่ซ้ำกับรหัสสถานศึกษา/ชื่อผู้ใช้">
            <input className={inputCls} type="password" autoComplete="new-password" required minLength={8} value={n1} onChange={(e) => setN1(e.target.value)} />
          </Field>
          <Field label="ยืนยันรหัสผ่านใหม่">
            <input className={inputCls} type="password" autoComplete="new-password" required minLength={8} value={n2} onChange={(e) => setN2(e.target.value)} />
          </Field>
          <Button type="submit" loading={busy}>บันทึกรหัสผ่านใหม่</Button>
        </form>
      </Card>
    </div>
  );
}
