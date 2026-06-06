import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import type { Env } from './db';
import sales from './routes/sales';

const app = new Hono<{ Bindings: Env }>();

app.use('*', logger());
app.use('*', cors());

app.get('/api/info', (c) =>
  c.json({
    success: true,
    data: {
      name: 'sales-manager-template',
      status: 'ok',
      description: '営業管理ツール（配布用テンプレート）',
      timestamp: new Date().toISOString(),
    },
  }),
);

app.get('/api/health', (c) =>
  c.json({
    success: true,
    data: { status: 'ok', timestamp: new Date().toISOString() },
  }),
);

app.route('/api', sales);

app.notFound((c) => {
  if (c.req.path.startsWith('/api/')) {
    return c.json({ success: false, error: `Not found: ${c.req.method} ${c.req.path}` }, 404);
  }
  return c.env.ASSETS.fetch(c.req.raw);
});

app.onError((err, c) => {
  console.error('Unhandled error:', err.message);
  return c.json({ success: false, error: err.message }, 500);
});

export default {
  fetch: app.fetch,
};
