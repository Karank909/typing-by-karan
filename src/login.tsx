import { useState } from 'react'
import { login, chooseGuest, useCloud } from './lib/cloud'
import { LogoMark } from './components/Logo'

export function Login({ onDone, canSkip, corner }: { onDone: () => void; canSkip: boolean; corner?: React.ReactNode }) {
  const err0 = useCloud().error
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(err0)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { await login(u, p); onDone() } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <div className="login-wrap">
      {corner}
      <form className="login" onSubmit={submit}>
        <div className="login-brand"><LogoMark size={56} /><div><b>Typing by Karan</b><span>Hindi Kruti Dev · Remington Gail · English</span></div></div>
        <h1>Student login</h1>
        <p className="muted">Use the username and password Karan gave you. Your practice is saved online.</p>
        <label className="lf"><span>Username</span>
          <input className="inp" value={u} onChange={e => setU(e.target.value.toLowerCase().replace(/\s/g, ''))} autoComplete="username" autoCapitalize="off" autoFocus required placeholder="e.g. priya" /></label>
        <label className="lf"><span>Password</span>
          <div className="pw"><input className="inp" type={show ? 'text' : 'password'} value={p} onChange={e => setP(e.target.value)} autoComplete="current-password" required />
            <button type="button" className="link" onClick={() => setShow(s => !s)}>{show ? 'Hide' : 'Show'}</button></div></label>
        {err && <p className="bad-txt">✖ {err}</p>}
        <button className="btn primary lg" disabled={busy || !u || !p}>{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="muted small">Forgot your password? Ask Karan to reset it.</p>
        {canSkip && <button type="button" className="link guest-link" onClick={() => { chooseGuest(); onDone() }}>Practice without an account →</button>}
      </form>
    </div>
  )
}
