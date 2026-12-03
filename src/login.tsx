import { useState } from 'react'
import { login, chooseGuest, useCloud } from './lib/cloud'
import { LogoMark } from './components/Logo'
import { Icon } from './components/ui'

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
        <div className="login-brand"><LogoMark size={56} /><div><b>Karan Typing &amp; Computer Institute</b><span>Hindi Kruti Dev · Remington Gail · English · CTSP</span></div></div>
        <h1>Welcome back</h1>
        <p className="muted">Use the username and password Karan gave you. Your practice is saved online.</p>
        <div className="login-feats"><span><Icon name="keyboard" size={11} />Kruti Dev</span><span><Icon name="keyboard" size={11} />Remington Gail</span><span><Icon name="font" size={11} />English</span><span><Icon name="book" size={11} />Book passages</span></div>
        <label className="lf"><span>Username</span>
          <span className="inp-ic"><Icon name="user" size={14} /><input className="inp" value={u} onChange={e => setU(e.target.value.toLowerCase().replace(/\s/g, ''))} autoComplete="username" autoCapitalize="off" autoFocus required placeholder="e.g. priya" /></span></label>
        <label className="lf"><span>Password</span>
          <div className="pw inp-ic"><Icon name="key" size={14} /><input className="inp" type={show ? 'text' : 'password'} value={p} onChange={e => setP(e.target.value)} autoComplete="current-password" required />
            <button type="button" className="link" onClick={() => setShow(s => !s)}><Icon name={show ? 'eyeoff' : 'eye'} size={14} /><span className="sr">{show ? 'Hide' : 'Show'}</span></button></div></label>
        {err && <p className="bad-txt"><Icon name="bad" size={14} /> {err}</p>}
        <button className="btn primary lg" disabled={busy || !u || !p}><Icon name="login" size={15} />{busy ? 'Logging in…' : 'Log in'}</button>
        <p className="muted small">Forgot your password? Ask Karan to reset it.</p>
        {canSkip && <button type="button" className="link guest-link" onClick={() => { chooseGuest(); onDone() }}>Practice without an account <Icon name="next" size={12} /></button>}
      </form>
    </div>
  )
}
