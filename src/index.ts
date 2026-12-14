import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { secureHeaders } from 'hono/secure-headers';
import * as schema from './db/schema';
import { purgeExpired } from './lib/session';
import { getSettings } from './lib/settings';
import { loadUser, requireRole, sameOriginJson } from './middleware/auth';
import adminRoutes from './routes/admin';
import authRoutes from './routes/auth';
import boardRoutes from './routes/board';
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
/** Landing-page data (no login needed; nothing sensitive). */
app.get('/api/public', async (c) => {
  const s = await getSettings(c.var.db);
  return c.json({
    siteTitle: s.site_title,
    round: s.round,
    heroTitle: s.hero_title,
    heroSubtitle: s.hero_subtitle,
    logos: [s.logo_left_url, s.logo_right_url].filter((u) => /^https?:\/\//i.test(u)),
    contact: s.contact,
    open: { school: s.school_open === '1', l1: s.l1_open === '1', l2: s.l2_open === '1', results: s.results_published === '1' },
  });
});
app.route('/api', authRoutes);
app.route('/api/school', schoolRoutes);
app.route('/api/review', reviewRoutes);
app.route('/api/board', boardRoutes);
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
