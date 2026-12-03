import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import { auditLogs, users } from '../db/schema';
import { hashPassword, verifyPassword } from '../lib/password';
import {
  clearFailures,
  createSession,
  destroySession,
  isThrottled,
  recordFailure,
  revokeUserSessions,
} from '../lib/session';
import { getSettings } from '../lib/settings';
import { requireAuth } from '../middleware/auth';
import type { AppEnv } from '../types';

const auth = new Hono<AppEnv>();

const LoginBody = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

auth.post('/login', async (c) => {
  const parsed = LoginBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'invalid_input' }, 400);
  const { username, password } = parsed.data;
  const key = `u:${username.toLowerCase()}`;
  if (await isThrottled(c, key)) {
    return c.json({ error: 'too_many_attempts', message: 'พยายามเข้าสู่ระบบผิดหลายครั้ง กรุณารอ 15 นาที' }, 429);
  }
  const u = (await c.var.db.select().from(users).where(eq(users.id, username)).limit(1))[0];
  const ok = u && u.isActive && (await verifyPassword(password, u.passwordHash));
  if (!ok) {
    await recordFailure(c, key);
    return c.json({ error: 'invalid_credentials', message: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง' }, 401);
  }
  await clearFailures(c, key);
  await createSession(c, u.id);
  await c.var.db.insert(auditLogs).values({ actorId: u.id, action: 'login', detail: c.req.header('cf-connecting-ip') ?? '' });
  return c.json({ user: { id: u.id, role: u.role, name: u.name, mustChangePassword: u.mustChangePassword } });
});

auth.post('/logout', async (c) => {
  await destroySession(c);
  return c.json({ ok: true });
});

auth.get('/me', requireAuth({ allowMustChange: true }), async (c) => {
  const u = c.var.user!;
  const s = await getSettings(c.var.db);
  return c.json({
    user: { id: u.id, role: u.role, name: u.name, mustChangePassword: u.mustChangePassword },
    settings: {
      siteTitle: s.site_title,
      round: s.round,
      schoolOpen: s.school_open === '1',
      l1Open: s.l1_open === '1',
      l2Open: s.l2_open === '1',
      resultsPublished: s.results_published === '1',
      announcement: s.announcement,
    },
  });
});

const ChangePasswordBody = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร').max(200),
});

auth.post('/change-password', requireAuth({ allowMustChange: true }), async (c) => {
  const parsed = ChangePasswordBody.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: 'invalid_input', message: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' }, 400);
  }
  const me = c.var.user!;
  const { currentPassword, newPassword } = parsed.data;
  if (newPassword.trim() === me.id) {
    return c.json({ error: 'weak_password', message: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับชื่อผู้ใช้/รหัสสถานศึกษา' }, 400);
  }
  const u = (await c.var.db.select().from(users).where(eq(users.id, me.id)).limit(1))[0];
  if (!u || !(await verifyPassword(currentPassword, u.passwordHash))) {
    return c.json({ error: 'wrong_password', message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' }, 400);
  }
  await c.var.db
    .update(users)
    .set({ passwordHash: await hashPassword(newPassword), mustChangePassword: false, updatedAt: Math.floor(Date.now() / 1000) })
    .where(eq(users.id, me.id));
  await revokeUserSessions(c, me.id, me.sessionId);
  await c.var.db.insert(auditLogs).values({ actorId: me.id, action: 'change_password' });
  return c.json({ ok: true });
});

export default auth;
