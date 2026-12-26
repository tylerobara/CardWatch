import { describe, it, expect, beforeEach } from 'vitest'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDb } from '../src/db.ts'
import { createApp } from '../src/app.ts'

function setup() {
  const db = openDb(':memory:')
  db.prepare("INSERT INTO person (name) VALUES ('Tyler'), ('Kid')").run()
  const app = createApp({ db, passcode: 'pw', secret: 's', photoDir: mkdtempSync(join(tmpdir(), 'cw-')) })
  return app
}
async function login(app: ReturnType<typeof setup>) {
  const res = await app.request('/api/login', { method: 'POST', body: JSON.stringify({ passcode: 'pw' }), headers: { 'content-type': 'application/json' } })
  return res.headers.get('set-cookie')!.split(';')[0]
}
const j = (cookie: string, method: string, body?: unknown) => ({ method, headers: { cookie, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })

describe('api', () => {
  let app: ReturnType<typeof setup>, cookie: string
  beforeEach(async () => { app = setup(); cookie = await login(app) })

  it('rejects unauthenticated and bad passcode', async () => {
    expect((await app.request('/api/cards')).status).toBe(401)
    const bad = await app.request('/api/login', { method: 'POST', body: JSON.stringify({ passcode: 'x' }) })
    expect(bad.status).toBe(401)
  })

  it('computes balance from purchases', async () => {
    const card = await (await app.request('/api/cards', j(cookie, 'POST', { person_id: 1, merchant: 'Target', initial_amount_cents: 5000 }))).json()
    await app.request(`/api/cards/${card.id}/purchases`, j(cookie, 'POST', { amount_cents: 1250, date: '2026-12-01' }))
    await app.request(`/api/cards/${card.id}/purchases`, j(cookie, 'POST', { amount_cents: 750, date: '2026-12-02' }))
    const detail = await (await app.request(`/api/cards/${card.id}`, j(cookie, 'GET'))).json()
    expect(detail.balance_cents).toBe(3000)
    expect(detail.purchases).toHaveLength(2)
  })

  it('rejects purchases exceeding balance', async () => {
    const card = await (await app.request('/api/cards', j(cookie, 'POST', { person_id: 1, merchant: 'Target', initial_amount_cents: 1000 }))).json()
    const res = await app.request(`/api/cards/${card.id}/purchases`, j(cookie, 'POST', { amount_cents: 1001, date: '2026-12-01' }))
    expect(res.status).toBe(422)
  })

  it('deleting a purchase restores balance; summary reports alerts', async () => {
    const card = await (await app.request('/api/cards', j(cookie, 'POST', { person_id: 2, merchant: 'Starbucks', initial_amount_cents: 1000, expires_on: '2026-12-31' }))).json()
    const p = await (await app.request(`/api/cards/${card.id}/purchases`, j(cookie, 'POST', { amount_cents: 700, date: '2026-12-01' }))).json()
    let s = await (await app.request('/api/summary', j(cookie, 'GET'))).json()
    expect(s.low_balance).toHaveLength(1)
    expect(s.expiring).toHaveLength(1)
    expect(s.people.find((x: any) => x.id === 2).total_cents).toBe(300)
    await app.request(`/api/purchases/${p.id}`, j(cookie, 'DELETE'))
    s = await (await app.request('/api/summary', j(cookie, 'GET'))).json()
    expect(s.people.find((x: any) => x.id === 2).total_cents).toBe(1000)
  })
})
