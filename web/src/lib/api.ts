import { get, set } from 'idb-keyval'

export interface Person { id: number; name: string; avatar_color: string }
export interface Purchase { id: number; card_id: number; amount_cents: number; date: string; description: string }
export interface Card {
  id: number; person_id: number; person_name: string; merchant: string; card_number: string; pin: string
  initial_amount_cents: number; balance_cents: number; expires_on: string | null
  has_photo_front: number; has_photo_back: number; notes: string; archived: number
  purchases?: Purchase[]
}
export interface Summary {
  today: string
  people: (Person & { card_count: number; total_cents: number })[]
  low_balance: Card[]; expiring: Card[]
}

export class ApiError extends Error { constructor(public status: number, msg: string) { super(msg) } }

export async function api<T>(path: string, init: RequestInit & { json?: unknown } = {}): Promise<T> {
  const headers = new Headers(init.headers)
  let body = init.body
  if (init.json !== undefined) { headers.set('content-type', 'application/json'); body = JSON.stringify(init.json) }
  const res = await fetch('/api' + path, { ...init, headers, body, credentials: 'same-origin' })
  if (!res.ok) {
    const e = await res.json().catch(() => ({}))
    throw new ApiError(res.status, e.error ?? res.statusText)
  }
  return res.json()
}

export const money = (cents: number) => (cents / 100).toLocaleString(undefined, { style: 'currency', currency: 'USD' })
export const toCents = (s: string) => Math.round(parseFloat(s.replace(/[^0-9.]/g, '')) * 100)
export const today = () => new Date().toLocaleDateString('en-CA')

/* ---- offline write queue (purchases only; the most common offline action) ---- */
export interface QueuedPurchase { cardId: number; amount_cents: number; date: string; description: string }
const QKEY = 'queued-purchases'
export async function queuedPurchases(): Promise<QueuedPurchase[]> { return (await get(QKEY)) ?? [] }
export async function addPurchase(p: QueuedPurchase): Promise<'saved' | 'queued'> {
  try {
    await api(`/cards/${p.cardId}/purchases`, { method: 'POST', json: { amount_cents: p.amount_cents, date: p.date, description: p.description } })
    return 'saved'
  } catch (e) {
    if (e instanceof ApiError) throw e // real server rejection, don't queue
    await set(QKEY, [...(await queuedPurchases()), p])
    return 'queued'
  }
}
export async function flushQueue(): Promise<number> {
  const q = await queuedPurchases(); const keep: QueuedPurchase[] = []; let sent = 0
  for (const p of q) {
    try {
      await api(`/cards/${p.cardId}/purchases`, { method: 'POST', json: { amount_cents: p.amount_cents, date: p.date, description: p.description } })
      sent++
    } catch (e) { if (!(e instanceof ApiError)) keep.push(p) } // drop server-rejected, keep network failures
  }
  await set(QKEY, keep)
  return sent
}

/* ---- client-side photo downsizing to JPEG ---- */
export async function resizeToJpeg(file: File, max = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', 0.8))
}
