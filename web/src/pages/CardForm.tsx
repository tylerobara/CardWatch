import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, Card, money, Person, resizeToJpeg, toCents } from '../lib/api'

export default function CardForm() {
  const { id } = useParams(); const nav = useNavigate()
  const [people, setPeople] = useState<Person[]>([])
  const [f, setF] = useState({ person_id: 0, merchant: '', card_number: '', pin: '', amount: '', expires_on: '', notes: '' })
  const [files, setFiles] = useState<{ front?: File; back?: File }>({})
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)

  useEffect(() => {
    api<Person[]>('/people').then((p) => { setPeople(p); setF((x) => ({ ...x, person_id: x.person_id || p[0]?.id || 0 })) })
    if (id) api<Card>(`/cards/${id}`).then((c) => setF({
      person_id: c.person_id, merchant: c.merchant, card_number: c.card_number, pin: c.pin,
      amount: (c.initial_amount_cents / 100).toFixed(2), expires_on: c.expires_on ?? '', notes: c.notes,
    }))
  }, [id])

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: k === 'person_id' ? Number(e.target.value) : e.target.value })

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setErr(''); setBusy(true)
    try {
      const body = { person_id: f.person_id, merchant: f.merchant.trim(), card_number: f.card_number.trim(), pin: f.pin.trim(),
        initial_amount_cents: toCents(f.amount || '0'), expires_on: f.expires_on || null, notes: f.notes }
      if (Number.isNaN(body.initial_amount_cents)) throw new Error('Enter a valid amount')
      const card = await api<Card>(id ? `/cards/${id}` : '/cards', { method: id ? 'PATCH' : 'POST', json: body })
      for (const side of ['front', 'back'] as const) {
        const file = files[side]
        if (file) await api(`/cards/${card.id}/photo?side=${side}`, { method: 'POST', body: await resizeToJpeg(file), headers: { 'content-type': 'image/jpeg' } })
      }
      nav(`/cards/${card.id}`, { replace: true })
    } catch (e: any) { setErr(e.message); setBusy(false) }
  }

  return (
    <form className="form" onSubmit={submit}>
      <h2>{id ? 'Edit card' : 'Add card'}</h2>
      <label>For<select value={f.person_id} onChange={set('person_id')}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Merchant<input required value={f.merchant} onChange={set('merchant')} placeholder="Target, Starbucks…" /></label>
      <label>Starting balance ($)<input required inputMode="decimal" value={f.amount} onChange={set('amount')} placeholder="25.00" /></label>
      <label>Card number<input value={f.card_number} onChange={set('card_number')} inputMode="text" autoComplete="off" /></label>
      <label>PIN<input value={f.pin} onChange={set('pin')} autoComplete="off" /></label>
      <label>Expires<input type="date" value={f.expires_on} onChange={set('expires_on')} /></label>
      <label>Photo (front)<input type="file" accept="image/*" capture="environment" onChange={(e) => setFiles({ ...files, front: e.target.files?.[0] })} /></label>
      <label>Photo (back)<input type="file" accept="image/*" capture="environment" onChange={(e) => setFiles({ ...files, back: e.target.files?.[0] })} /></label>
      <label>Notes<textarea value={f.notes} onChange={set('notes')} rows={2} /></label>
      {f.amount && <p className="muted">Starting balance {money(toCents(f.amount) || 0)}</p>}
      {err && <p className="error">{err}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
    </form>
  )
}
