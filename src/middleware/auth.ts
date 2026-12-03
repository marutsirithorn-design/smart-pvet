import { createMiddleware } from 'hono/factory';
import type { Role } from '../db/schema';
import { loadSessionUser } from '../lib/session';
import type { AppEnv } from '../types';

/** CSRF defence: mutating requests must be JSON and same-origin. */
export const sameOriginJson = createMiddleware<AppEnv>(async (c, next) => {
  const m = c.req.method;
  if (m === 'GET' || m === 'HEAD' || m === 'OPTIONS') return next();
  const origin = c.req.header('origin');
  if (origin && origin !== new URL(c.req.url).origin) {
    return c.json({ error: 'cross-origin request blocked' }, 403);
  }
  const ct = c.req.header('content-type') ?? '';
  if (!ct.toLowerCase().startsWith('application/json')) {
    return c.json({ error: 'content-type must be application/json' }, 415);
  }
  return next();
});

export const loadUser = createMiddleware<AppEnv>(async (c, next) => {
  c.set('user', await loadSessionUser(c));
  return next();
});

/** Require a logged-in user; by default also require that the initial password was changed. */
export const requireAuth = (opts: { allowMustChange?: boolean } = {}) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const u = c.var.user;
    if (!u) return c.json({ error: 'unauthorized' }, 401);
    if (u.mustChangePassword && !opts.allowMustChange) {
      return c.json({ error: 'must_change_password' }, 403);
    }
    return next();
  });

export const requireRole = (...roles: Role[]) =>
  createMiddleware<AppEnv>(async (c, next) => {
    const u = c.var.user;
    if (!u) return c.json({ error: 'unauthorized' }, 401);
    if (u.mustChangePassword) return c.json({ error: 'must_change_password' }, 403);
    if (!roles.includes(u.role)) return c.json({ error: 'forbidden' }, 403);
    return next();
  });
