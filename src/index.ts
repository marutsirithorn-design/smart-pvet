import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import * as schema from './db/schema';
import { purgeExpired } from './lib/session';
import { loadUser, requireRole, sameOriginJson } from './middleware/auth';
import adminRoutes from './routes/admin';
import authRoutes from './routes/auth';
import reviewRoutes from './routes/review';
import schoolRoutes from './routes/school';
import type { AppEnv, Env } from './types';

const app = new Hono<AppEnv>();

app.use('*', secureHeaders());
app.use('/api/*', async (c, next) => {
  c.set('db', drizzle(c.env.DB, { schema }));
  c.header('Cache-Control', 'no-store');
  return next();
});
app.use('/api/*', sameOriginJson);
app.use('/api/*', loadUser);

app.get('/api/health', (c) => c.json({ ok: true }));
app.route('/api', authRoutes);
app.route('/api/school', schoolRoutes);
app.route('/api/review', reviewRoutes);
app.route('/api/admin', adminRoutes);
app.get('/api/admin/health', requireRole('admin'), (c) => c.json({ ok: true, admin: c.var.user!.id }));

app.notFound((c) => (c.req.path.startsWith('/api/') ? c.json({ error: 'not_found' }, 404) : c.text('Not found', 404)));
app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'server_error' }, 500);
});

export default {
  fetch: app.fetch,
  // daily cleanup of expired sessions / old login attempts (cron in wrangler.jsonc)
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(purgeExpired(drizzle(env.DB, { schema })));
  },
} satisfies ExportedHandler<Env>;

export { app };
