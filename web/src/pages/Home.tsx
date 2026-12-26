import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, Card, money, Summary } from '../lib/api'

export default function Home() {
  const [sum, setSum] = useState<Summary>()
  const [cards, setCards] = useState<Card[]>([])
  const [person, setPerson] = useState<number | 'all'>('all')

  useEffect(() => {
    api<Summary>('/summary').then(setSum)
    api<Card[]>('/cards').then(setCards)
  }, [])
  if (!sum) return <p className="muted center">Loading…</p>

  const shown = cards.filter((c) => person === 'all' || c.person_id === person)
  const total = shown.reduce((a, c) => a + c.balance_cents, 0)
  const alerts = new Set([...sum.low_balance, ...sum.expiring].map((c) => c.id))

  return (
    <>
      {(sum.low_balance.length > 0 || sum.expiring.length > 0) && (
        <section className="alerts">
          {sum.expiring.map((c) => <Link key={'e' + c.id} to={`/cards/${c.id}`}>⏰ {c.person_name}'s {c.merchant} {c.expires_on! < sum.today ? 'expired' : 'expires'} {c.expires_on} ({money(c.balance_cents)} left)</Link>)}
          {sum.low_balance.map((c) => <Link key={'l' + c.id} to={`/cards/${c.id}`}>🪫 {c.person_name}'s {c.merchant} is low: {money(c.balance_cents)}</Link>)}
        </section>
      )}
      <div className="tabs">
        <button className={person === 'all' ? 'on' : ''} onClick={() => setPerson('all')}>Everyone</button>
        {sum.people.map((p) => (
          <button key={p.id} className={person === p.id ? 'on' : ''} onClick={() => setPerson(p.id)} style={{ '--c': p.avatar_color } as any}>
            {p.name}<small>{money(p.total_cents)}</small>
          </button>
        ))}
      </div>
      <p className="total">Total available <strong>{money(total)}</strong></p>
      <ul className="cards">
        {shown.map((c) => (
          <li key={c.id}>
            <Link to={`/cards/${c.id}`}>
              <div><strong>{c.merchant}</strong>{alerts.has(c.id) && ' ⚠️'}<br /><small className="muted">{c.person_name}{c.expires_on ? ` · exp ${c.expires_on}` : ''}</small></div>
              <div className="bal">{money(c.balance_cents)}</div>
            </Link>
          </li>
        ))}
        {shown.length === 0 && <p className="muted center">No cards yet. Tap “+ Card” to add one.</p>}
      </ul>
    </>
  )
}
