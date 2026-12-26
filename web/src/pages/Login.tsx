import { useState } from 'react'
import { api } from '../lib/api'

export default function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState(''); const [err, setErr] = useState('')
  return (
    <form className="login" onSubmit={async (e) => {
      e.preventDefault()
      try { await api('/login', { method: 'POST', json: { passcode: pw } }); onDone() } catch { setErr('Wrong passcode') }
    }}>
      <h1>💳 CardWatch</h1>
      <input type="password" placeholder="Family passcode" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      <button className="btn">Sign in</button>
      {err && <p className="error">{err}</p>}
    </form>
  )
}
