import { and, eq, gt, lt, ne } from 'drizzle-orm';
import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { loginAttempts, sessions, users } from '../db/schema';
import type { AppEnv, SessionUser } from '../types';
import { randomToken, sha256Hex } from './password';

export const SESSION_COOKIE = 'sid';
export const SESSION_TTL_SEC = 12 * 60 * 60;
const FAIL_WINDOW_SEC = 15 * 60;
const MAX_FAILS = 10;

const nowSec = () => Math.floor(Date.now() / 1000);

export async function createSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const token = randomToken();
  const id = await sha256Hex(token);
  await c.var.db.insert(sessions).values({ id, userId, expiresAt: nowSec() + SESSION_TTL_SEC });
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_SEC,
  });
}

export async function loadSessionUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const token = getCookie(c, SESSION_COOKIE);
  if (!token || token.length > 200) return null;
  const id = await sha256Hex(token);
  const rows = await c.var.db
    .select({
      sessionId: sessions.id,
      id: users.id,
      role: users.role,
      name: users.name,
      mustChangePassword: users.mustChangePassword,
      isActive: users.isActive,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, id), gt(sessions.expiresAt, nowSec())))
    .limit(1);
  const r = rows[0];
  if (!r || !r.isActive) return null;
  return { sessionId: r.sessionId, id: r.id, role: r.role, name: r.name, mustChangePassword: r.mustChangePassword };
}

export async function destroySession(c: Context<AppEnv>): Promise<void> {
  const u = c.var.user;
  if (u) await c.var.db.delete(sessions).where(eq(sessions.id, u.sessionId));
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: true });
}

/** Revoke every session of a user, optionally keeping one (e.g. the current one after a password change). */
export async function revokeUserSessions(c: Context<AppEnv>, userId: string, keepSessionId?: string) {
  const cond = keepSessionId
    ? and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId))
    : eq(sessions.userId, userId);
  await c.var.db.delete(sessions).where(cond);
}

export async function isThrottled(c: Context<AppEnv>, key: string): Promise<boolean> {
  const rows = await c.var.db
    .select({ id: loginAttempts.id })
    .from(loginAttempts)
    .where(and(eq(loginAttempts.key, key), gt(loginAttempts.at, nowSec() - FAIL_WINDOW_SEC)))
    .limit(MAX_FAILS);
  return rows.length >= MAX_FAILS;
}

export async function recordFailure(c: Context<AppEnv>, key: string) {
  await c.var.db.insert(loginAttempts).values({ key, at: nowSec() });
}

export async function clearFailures(c: Context<AppEnv>, key: string) {
  await c.var.db.delete(loginAttempts).where(eq(loginAttempts.key, key));
}

/** Housekeeping for the daily cron trigger. */
export async function purgeExpired(db: AppEnv['Variables']['db']) {
  const t = nowSec();
  await db.batch([
    db.delete(sessions).where(lt(sessions.expiresAt, t)),
    db.delete(loginAttempts).where(lt(loginAttempts.at, t - 24 * 60 * 60)),
  ]);
}
