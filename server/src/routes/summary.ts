import { Hono } from 'hono'
import type { DatabaseSync } from 'node:sqlite'
import { CARD_SELECT } from '../db.ts'

export function summaryRoutes(db: DatabaseSync) {
  const r = new Hono()
  r.get('/', (c) => {
    const lowCents = Number(c.req.query('low_cents') ?? 500)
    const days = Number(c.req.query('expiring_days') ?? 30)
    const today = new Date().toISOString().slice(0, 10)
    const horizon = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10)
    const people = db.prepare(`
      SELECT p.id, p.name, p.avatar_color, COUNT(x.id) AS card_count, COALESCE(SUM(x.balance_cents), 0) AS total_cents
      FROM person p LEFT JOIN (${CARD_SELECT} WHERE c.archived = 0) x ON x.person_id = p.id
      GROUP BY p.id ORDER BY p.id`).all()
    const active = `${CARD_SELECT} WHERE c.archived = 0`
    const low = db.prepare(`SELECT * FROM (${active}) WHERE balance_cents > 0 AND balance_cents <= ? ORDER BY balance_cents`).all(lowCents)
    const expiring = db.prepare(`SELECT * FROM (${active}) WHERE expires_on IS NOT NULL AND expires_on <= ? AND balance_cents > 0 ORDER BY expires_on`).all(horizon)
    return c.json({ today, people, low_balance: low, expiring })
  })
  return r
}
