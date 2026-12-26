import { serve } from '@hono/node-server'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openDb } from './db.ts'
import { createApp } from './app.ts'

const dataDir = process.env.DATA_DIR ?? './data'
const passcode = process.env.FAMILY_PASSCODE
if (!passcode) { console.error('FAMILY_PASSCODE is required'); process.exit(1) }
const secret = process.env.SESSION_SECRET ?? randomBytes(32).toString('hex')
if (!process.env.SESSION_SECRET) console.warn('SESSION_SECRET not set; sessions reset on restart')

const db = openDb(join(dataDir, 'cardwatch.db'))
if ((db.prepare('SELECT COUNT(*) AS n FROM person').get() as any).n === 0) {
  const names = (process.env.FAMILY_NAMES ?? 'Parent 1,Parent 2,Kid 1,Kid 2').split(',')
  const colors = ['#6366f1', '#ec4899', '#10b981', '#f59e0b']
  names.forEach((n, i) => db.prepare('INSERT INTO person (name, avatar_color) VALUES (?, ?)').run(n.trim(), colors[i % colors.length]))
}

const webDir = process.env.WEB_DIR ?? '../web/dist'
const app = createApp({
  db, passcode, secret, photoDir: join(dataDir, 'photos'),
  webDir: existsSync(resolve(webDir)) ? webDir : undefined,
  secureCookie: process.env.SECURE_COOKIE === 'true',
})
const port = Number(process.env.PORT ?? 3000)
serve({ fetch: app.fetch, port }, () => console.log(`CardWatch listening on :${port}`))
