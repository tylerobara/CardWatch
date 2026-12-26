import { Hono } from 'hono'
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const personSchema = z.object({ name: z.string().min(1).max(60), avatar_color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional() })

export function peopleRoutes(db: DatabaseSync) {
  const r = new Hono()
  r.get('/', (c) => c.json(db.prepare('SELECT * FROM person ORDER BY id').all()))
  r.post('/', async (c) => {
    const b = personSchema.parse(await c.req.json())
    const res = db.prepare('INSERT INTO person (name, avatar_color) VALUES (?, ?)').run(b.name, b.avatar_color ?? '#6366f1')
    return c.json(db.prepare('SELECT * FROM person WHERE id = ?').get(res.lastInsertRowid), 201)
  })
  r.patch('/:id', async (c) => {
    const b = personSchema.partial().parse(await c.req.json())
    const id = Number(c.req.param('id'))
    const cur = db.prepare('SELECT * FROM person WHERE id = ?').get(id) as any
    if (!cur) return c.json({ error: 'not found' }, 404)
    db.prepare('UPDATE person SET name = ?, avatar_color = ? WHERE id = ?').run(b.name ?? cur.name, b.avatar_color ?? cur.avatar_color, id)
    return c.json(db.prepare('SELECT * FROM person WHERE id = ?').get(id))
  })
  return r
}
