import { Hono } from 'hono'
import type { DatabaseSync } from 'node:sqlite'
import { mkdirSync, existsSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { CARD_SELECT } from '../db.ts'

const cardSchema = z.object({
  person_id: z.number().int(),
  merchant: z.string().min(1).max(80),
  card_number: z.string().max(100).default(''),
  pin: z.string().max(30).default(''),
  initial_amount_cents: z.number().int().min(0),
  expires_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  notes: z.string().max(1000).default(''),
  archived: z.boolean().optional(),
})

const MAX_PHOTO = 8 * 1024 * 1024

export function cardRoutes(db: DatabaseSync, photoDir: string) {
  const r = new Hono()
  const get = (id: number) => db.prepare(`${CARD_SELECT} WHERE c.id = ?`).get(id) as any

  r.get('/', (c) => {
    const person = c.req.query('person')
    const archived = c.req.query('include_archived') === 'true'
    const where: string[] = []; const args: number[] = []
    if (person) { where.push('c.person_id = ?'); args.push(Number(person)) }
    if (!archived) where.push('c.archived = 0')
    const sql = `${CARD_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.merchant COLLATE NOCASE`
    return c.json(db.prepare(sql).all(...args))
  })
  r.get('/:id', (c) => {
    const card = get(Number(c.req.param('id')))
    if (!card) return c.json({ error: 'not found' }, 404)
    const purchases = db.prepare('SELECT * FROM purchase WHERE card_id = ? ORDER BY date DESC, id DESC').all(card.id)
    return c.json({ ...card, purchases })
  })
  r.post('/', async (c) => {
    const b = cardSchema.parse(await c.req.json())
    if (!db.prepare('SELECT 1 FROM person WHERE id = ?').get(b.person_id)) return c.json({ error: 'unknown person' }, 400)
    const res = db.prepare(`INSERT INTO card (person_id, merchant, card_number, pin, initial_amount_cents, expires_on, notes)
      VALUES (?,?,?,?,?,?,?)`).run(b.person_id, b.merchant, b.card_number, b.pin, b.initial_amount_cents, b.expires_on ?? null, b.notes)
    return c.json(get(Number(res.lastInsertRowid)), 201)
  })
  r.patch('/:id', async (c) => {
    const id = Number(c.req.param('id'))
    const cur = get(id)
    if (!cur) return c.json({ error: 'not found' }, 404)
    const b = cardSchema.partial().parse(await c.req.json())
    const m = { ...cur, ...b }
    db.prepare(`UPDATE card SET person_id=?, merchant=?, card_number=?, pin=?, initial_amount_cents=?, expires_on=?, notes=?, archived=? WHERE id=?`)
      .run(m.person_id, m.merchant, m.card_number, m.pin, m.initial_amount_cents, m.expires_on ?? null, m.notes, m.archived ? 1 : 0, id)
    return c.json(get(id))
  })
  r.delete('/:id', (c) => {
    const id = Number(c.req.param('id'))
    db.prepare('DELETE FROM card WHERE id = ?').run(id)
    for (const side of ['front', 'back']) rmSync(join(photoDir, `${id}-${side}.jpg`), { force: true })
    return c.json({ ok: true })
  })

  r.get('/:id/purchases', (c) =>
    c.json(db.prepare('SELECT * FROM purchase WHERE card_id = ? ORDER BY date DESC, id DESC').all(Number(c.req.param('id')))))
  r.post('/:id/purchases', async (c) => {
    const id = Number(c.req.param('id'))
    const card = get(id)
    if (!card) return c.json({ error: 'not found' }, 404)
    const b = z.object({
      amount_cents: z.number().int().positive(),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      description: z.string().max(200).default(''),
    }).parse(await c.req.json())
    if (b.amount_cents > card.balance_cents) return c.json({ error: 'amount exceeds card balance', balance_cents: card.balance_cents }, 422)
    const res = db.prepare('INSERT INTO purchase (card_id, amount_cents, date, description) VALUES (?,?,?,?)')
      .run(id, b.amount_cents, b.date, b.description)
    return c.json(db.prepare('SELECT * FROM purchase WHERE id = ?').get(res.lastInsertRowid), 201)
  })

  // photos: POST /cards/:id/photo?side=front|back  (body = raw image bytes)
  r.post('/:id/photo', async (c) => {
    const id = Number(c.req.param('id'))
    const side = c.req.query('side') === 'back' ? 'back' : 'front'
    if (!get(id)) return c.json({ error: 'not found' }, 404)
    const buf = Buffer.from(await c.req.arrayBuffer())
    if (buf.length === 0 || buf.length > MAX_PHOTO) return c.json({ error: 'bad photo size' }, 413)
    if (!(buf[0] === 0xff && buf[1] === 0xd8)) return c.json({ error: 'photo must be JPEG' }, 415)
    mkdirSync(photoDir, { recursive: true })
    writeFileSync(join(photoDir, `${id}-${side}.jpg`), buf)
    db.prepare(`UPDATE card SET has_photo_${side} = 1 WHERE id = ?`).run(id)
    return c.json({ ok: true })
  })
  r.get('/:id/photo', (c) => {
    const id = Number(c.req.param('id'))
    const side = c.req.query('side') === 'back' ? 'back' : 'front'
    const p = join(photoDir, `${id}-${side}.jpg`)
    if (!existsSync(p)) return c.json({ error: 'not found' }, 404)
    return new Response(readFileSync(p), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400' } })
  })
  return r
}
