import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import JsBarcode from 'jsbarcode'
import { addPurchase, api, ApiError, Card, money, toCents, today } from '../lib/api'

function Barcode({ value, big }: { value: string; big: boolean }) {
  const ref = useRef<SVGSVGElement>(null)
  const [bad, setBad] = useState(false)
  useEffect(() => {
    if (!ref.current || !value) return
    try { JsBarcode(ref.current, value, { format: 'CODE128', height: big ? 140 : 60, displayValue: true, margin: 8 }); setBad(false) } catch { setBad(true) }
  }, [value, big])
  return bad ? <p className="muted">Can't render a barcode for this number.</p> : <svg ref={ref} className={big ? 'barcode big' : 'barcode'} />
}

export default function CardDetail() {
  const { id } = useParams(); const nav = useNavigate()
  const [card, setCard] = useState<Card>()
  const [reveal, setReveal] = useState(false)
  const [big, setBig] = useState(false)
  const [amt, setAmt] = useState(''); const [desc, setDesc] = useState(''); const [date, setDate] = useState(today())
  const [msg, setMsg] = useState('')

  const load = useCallback(() => api<Card>(`/cards/${id}`).then(setCard), [id])
  useEffect(() => { load() }, [load])
  if (!card) return <p className="muted center">Loading…</p>

  const cents = amt ? toCents(amt) : 0
  const after = card.balance_cents - (Number.isFinite(cents) ? cents : 0)

  async function add(e: React.FormEvent) {
    e.preventDefault(); setMsg('')
    if (!cents || cents <= 0) return setMsg('Enter an amount')
    if (cents > card!.balance_cents) return setMsg('That is more than the remaining balance')
    try {
      const r = await addPurchase({ cardId: card!.id, amount_cents: cents, date, description: desc })
      if (r === 'queued') {
        setCard({ ...card!, balance_cents: after, purchases: [{ id: -Date.now(), card_id: card!.id, amount_cents: cents, date, description: desc + ' (pending sync)' }, ...(card!.purchases ?? [])] })
        setMsg('Offline: saved on this device, will sync when back online')
      } else await load()
      setAmt(''); setDesc('')
    } catch (e) { setMsg(e instanceof ApiError ? e.message : 'Failed') }
  }
  async function del(pid: number) {
    if (pid < 0 || !confirm('Delete this purchase?')) return
    await api(`/purchases/${pid}`, { method: 'DELETE' }); load()
  }
  async function archive() { await api(`/cards/${card!.id}`, { method: 'PATCH', json: { archived: !card!.archived } }); nav('/') }
  async function remove() {
    if (!confirm(`Delete ${card!.merchant} card and all its purchases?`)) return
    await api(`/cards/${card!.id}`, { method: 'DELETE' }); nav('/')
  }

  return (
    <>
      <p><Link to="/">← Back</Link></p>
      <h2>{card.merchant} <small className="muted">· {card.person_name}</small></h2>
      <div className="balance">{money(card.balance_cents)}<small>of {money(card.initial_amount_cents)}</small></div>
      {card.expires_on && <p className="muted">Expires {card.expires_on}</p>}

      <section className="panel">
        {card.card_number ? (
          <>
            <div onClick={() => setBig(!big)}><Barcode value={card.card_number} big={big} /></div>
            <p className="mono">{card.card_number} <button className="link" onClick={() => navigator.clipboard?.writeText(card.card_number)}>copy</button></p>
          </>
        ) : <p className="muted">No card number saved.</p>}
        {card.pin && <p>PIN: <span className="mono">{reveal ? card.pin : '••••'}</span> <button className="link" onClick={() => setReveal(!reveal)}>{reveal ? 'hide' : 'show'}</button></p>}
        <div className="photos">
          {card.has_photo_front ? <img src={`/api/cards/${card.id}/photo?side=front`} alt="front" /> : null}
          {card.has_photo_back ? <img src={`/api/cards/${card.id}/photo?side=back`} alt="back" /> : null}
        </div>
        {card.notes && <p className="muted">{card.notes}</p>}
      </section>

      <form className="panel form" onSubmit={add}>
        <h3>Record purchase</h3>
        <div className="row">
          <input inputMode="decimal" placeholder="Amount" value={amt} onChange={(e) => setAmt(e.target.value)} />
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <input placeholder="What for? (optional)" value={desc} onChange={(e) => setDesc(e.target.value)} />
        {cents > 0 && <p className="muted">Balance after: {money(after)}</p>}
        {msg && <p className="error">{msg}</p>}
        <button className="btn">Add purchase</button>
      </form>

      <h3>History</h3>
      <ul className="history">
        {(card.purchases ?? []).map((p) => (
          <li key={p.id}><span>{p.date}<br /><small className="muted">{p.description}</small></span><span>−{money(p.amount_cents)} <button className="link" onClick={() => del(p.id)}>✕</button></span></li>
        ))}
        {!card.purchases?.length && <p className="muted">No purchases yet.</p>}
      </ul>
      <div className="row actions">
        <Link className="btn ghost" to={`/cards/${card.id}/edit`}>Edit</Link>
        <button className="btn ghost" onClick={archive}>{card.archived ? 'Unarchive' : 'Archive'}</button>
        <button className="btn danger" onClick={remove}>Delete</button>
      </div>
    </>
  )
}
