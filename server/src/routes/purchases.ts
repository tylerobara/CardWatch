import { Hono } from 'hono'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

export function purchaseRoutes(db: DatabaseSync) {
  const r = new Hono()
  r.patch('/:id', async (c) => {
    const id = Number(c.req.param('id'))
    const cur = db.prepare('SELECT * FROM purchase WHERE id = ?').get(id) as any
    if (!cur) return c.json({ error: 'not found' }, 404)
    const b = z.object({
      amount_cents: z.number().int().positive(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      description: z.string().max(200),
    }).partial().parse(await c.req.json())
    const m = { ...cur, ...b }
    const card = db.prepare(`SELECT initial_amount_cents - COALESCE((SELECT SUM(amount_cents) FROM purchase WHERE card_id = ? AND id != ?), 0) AS avail FROM card WHERE id = ?`)
      .get(cur.card_id, id, cur.card_id) as any
    if (m.amount_cents > card.avail) return c.json({ error: 'amount exceeds card balance' }, 422)
    db.prepare('UPDATE purchase SET amount_cents=?, date=?, description=? WHERE id=?').run(m.amount_cents, m.date, m.description, id)
    return c.json(db.prepare('SELECT * FROM purchase WHERE id = ?').get(id))
  })
  r.delete('/:id', (c) => {
    db.prepare('DELETE FROM purchase WHERE id = ?').run(Number(c.req.param('id')))
    return c.json({ ok: true })
  })
  return r
}
