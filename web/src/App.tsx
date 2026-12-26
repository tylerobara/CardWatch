import { useEffect, useState } from 'react'
import { Link, Route, Routes } from 'react-router-dom'
import { api, flushQueue, queuedPurchases } from './lib/api'
import Login from './pages/Login'
import Home from './pages/Home'
import CardDetail from './pages/CardDetail'
import CardForm from './pages/CardForm'

export default function App() {
  const [authed, setAuthed] = useState<boolean | null>(null)
  const [pending, setPending] = useState(0)

  useEffect(() => { api('/me').then(() => setAuthed(true)).catch((e) => setAuthed(e.status === undefined ? true : false)) }, [])
  useEffect(() => {
    const sync = async () => { if (navigator.onLine) { await flushQueue(); setPending((await queuedPurchases()).length) } }
    sync(); window.addEventListener('online', sync)
    return () => window.removeEventListener('online', sync)
  }, [authed])

  if (authed === null) return <p className="muted center">Loading…</p>
  if (!authed) return <Login onDone={() => setAuthed(true)} />
  return (
    <>
      <header className="top">
        <Link to="/" className="brand">💳 CardWatch</Link>
        <Link to="/cards/new" className="btn small">+ Card</Link>
      </header>
      {pending > 0 && <div className="banner">{pending} purchase(s) waiting to sync</div>}
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/cards/new" element={<CardForm />} />
          <Route path="/cards/:id" element={<CardDetail />} />
          <Route path="/cards/:id/edit" element={<CardForm />} />
        </Routes>
      </main>
    </>
  )
}
