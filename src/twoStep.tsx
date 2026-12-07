import { useEffect, useState } from 'react'
import { Icon } from './components/ui'
import { twoStepStatus, startTwoStep, finishTwoStep, stopTwoStep } from './lib/cloud'

/** Admin → Two-step login: after the password, the admin also types a 6-digit code from an app on his phone. */
export function TwoStepPanel() {
  const [on, setOn] = useState<boolean | null>(null)
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null)
  const [code, setCode] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false)
  const load = () => twoStepStatus().then(s => setOn(s.on)).catch(e => setMsg('✖ ' + (e as Error).message))
  useEffect(() => { load() }, [])
  const act = async (f: () => Promise<void>, ok = '') => { setBusy(true); setMsg(''); try { await f(); if (ok) setMsg('✔ ' + ok) } catch (e) { setMsg('✖ ' + (e as Error).message) } finally { setBusy(false) } }
  return <div className="panel two-step">
    <h2 className="h-sub"><Icon name="lock" size={16} />Two-step login</h2>
    <p className="muted">The admin account controls everything — students, fees, backups. With two-step login, someone who learns your password still cannot get in without your phone.</p>
    {on === null ? <p className="muted">Checking…</p> : on ? <>
      <p className="ok-txt"><Icon name="ok" size={14} /> <b>On.</b> After your password, the website asks for the 6-digit code from your authenticator app.</p>
      <p className="muted small">New phone? Turn it off here (while logged in) and set it up again on the new phone. Lost your phone and logged out? Ask Claude to turn it off from the database.</p>
      <button className="btn ghost danger" disabled={busy} onClick={() => confirm('Turn off two-step login? Only your password will protect the admin account.') && act(async () => { await stopTwoStep(); await load() }, 'Two-step login is off.')}>Turn off</button>
    </> : !setup ? <>
      <ol className="ts-steps"><li>Install <b>Google Authenticator</b> (or Microsoft Authenticator) on your phone from the Play Store.</li>
        <li>Press <b>Set up</b> below, then scan the square code with the app.</li><li>Type the 6-digit code the app shows. Done.</li></ol>
      <button className="btn primary" disabled={busy} onClick={() => act(async () => setSetup(await startTwoStep()))}><Icon name="lock" size={13} />Set up</button>
    </> : <div className="ts-setup">
      <img className="ts-qr" src={setup.qr} alt="QR code to scan" />
      <div className="ts-right">
        <p>Scan this with the authenticator app: tap <b>+</b> → <b>Scan a QR code</b>.</p>
        <p className="muted small">Can't scan? Choose "Enter a setup key" and type: <code className="ts-secret">{setup.secret.replace(/(.{4})/g, '$1 ').trim()}</code></p>
        <label><span>Code from the app</span><input className="inp ts-code" inputMode="numeric" value={code} onChange={e => setCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} placeholder="123456" /></label>
        <div className="row gap"><button className="btn primary" disabled={busy || code.length !== 6} onClick={() => act(async () => { await finishTwoStep(setup.factorId, code); setSetup(null); setCode(''); await load() }, 'Two-step login is on. Next time you log in, keep your phone ready.')}><Icon name="check" size={13} />Turn on</button>
          <button className="btn ghost" onClick={() => { setSetup(null); setCode('') }}>Cancel</button></div>
      </div></div>}
    {msg && <p className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</p>}
  </div>
}
