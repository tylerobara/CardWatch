import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { serveStatic } from '@hono/node-server/serve-static'
import type { DatabaseSync } from 'node:sqlite'
import { COOKIE, requireAuth, safeEqual, sign, verify } from './auth.ts'
import { peopleRoutes } from './routes/people.ts'
import { cardRoutes } from './routes/cards.ts'
import { purchaseRoutes } from './routes/purchases.ts'
import { summaryRoutes } from './routes/summary.ts'

export interface AppConfig {
  db: DatabaseSync
  passcode: string
  secret: string
  photoDir: string
  webDir?: string
  secureCookie?: boolean
}

export function createApp(cfg: AppConfig) {
  const app = new Hono()
  const api = new Hono()

  api.get('/health', (c) => c.json({ ok: true }))
  api.post('/login', async (c) => {
    const body = await c.req.json().catch(() => ({}))
    if (typeof body.passcode !== 'string' || !safeEqual(body.passcode, cfg.passcode)) {
      return c.json({ error: 'invalid passcode' }, 401)
    }
    setCookie(c, COOKIE, sign(cfg.secret), {
      httpOnly: true, sameSite: 'Lax', secure: cfg.secureCookie ?? false,
      path: '/', maxAge: 60 * 60 * 24 * 90,
    })
    return c.json({ ok: true })
  })
  api.post('/logout', (c) => { deleteCookie(c, COOKIE, { path: '/' }); return c.json({ ok: true }) })
  api.get('/me', (c) =>
    verify(cfg.secret, getCookie(c, COOKIE)) ? c.json({ ok: true }) : c.json({ error: 'unauthorized' }, 401))

  api.use('*', async (c, next) => (c.req.path.endsWith('/login') || c.req.path.endsWith('/health') || c.req.path.endsWith('/logout') || c.req.path.endsWith('/me')) ? next() : requireAuth(cfg.secret)(c, next))
  api.route('/people', peopleRoutes(cfg.db))
  api.route('/cards', cardRoutes(cfg.db, cfg.photoDir))
  api.route('/purchases', purchaseRoutes(cfg.db))
  api.route('/summary', summaryRoutes(cfg.db))
  api.onError((e, c) => c.json({ error: e.message }, 400))

  app.route('/api', api)

  if (cfg.webDir) {
    app.use('/*', serveStatic({ root: cfg.webDir }))
    app.get('*', serveStatic({ path: 'index.html', root: cfg.webDir }))
  }
  return app
}
