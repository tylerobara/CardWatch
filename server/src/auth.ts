import { createHmac, timingSafeEqual } from 'node:crypto'
import type { MiddlewareHandler } from 'hono'
import { getCookie } from 'hono/cookie'

export const COOKIE = 'cw_session'
const MAX_AGE_MS = 1000 * 60 * 60 * 24 * 90

export function sign(secret: string, issuedAt = Date.now()): string {
  const payload = String(issuedAt)
  const mac = createHmac('sha256', secret).update(payload).digest('hex')
  return `${payload}.${mac}`
}

export function verify(secret: string, token: string | undefined): boolean {
  if (!token) return false
  const [payload, mac] = token.split('.')
  if (!payload || !mac) return false
  const expected = createHmac('sha256', secret).update(payload).digest('hex')
  const a = Buffer.from(mac), b = Buffer.from(expected)
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false
  return Date.now() - Number(payload) < MAX_AGE_MS
}

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export const requireAuth = (secret: string): MiddlewareHandler => async (c, next) => {
  if (!verify(secret, getCookie(c, COOKIE))) return c.json({ error: 'unauthorized' }, 401)
  await next()
}
