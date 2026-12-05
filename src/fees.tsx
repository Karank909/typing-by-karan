import { useEffect, useState } from 'react'
import { useCloud, logout, recheckAccess, feeInfo, planFor, rupees, fmtDate, todayIST, useSiteInfo, adminPayments, adminAddPayment, adminSetFeesUntil, adminDeletePayment, type Payment, type FeeInfo, type PayMode } from './lib/cloud'
import { printReceipt, type ReceiptStudent } from './bills'
import { admissionOf } from './lib/admit'
import { Icon } from './components/ui'

const wa = (n?: string, msg = '') => n ? `https://wa.me/${n.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(msg)}` : ''
const addDays = (d: string, n: number) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)

/** Shown to a student whose fees are not paid. Progress stays saved online. */
export function LockScreen() {
  const { me } = useCloud()
  const info = useSiteInfo()
  const f = feeInfo(me?.fees_until)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const again = async () => { setBusy(true); setMsg(''); await recheckAccess(); setBusy(false); setMsg('Still paused — Karan has not activated it yet.') }
  const text = `Hello Karan, I am ${me?.full_name} (username: ${me?.username}). I want to pay my typing class fees to continue.`
  return (
    <div className="lock-wrap">
      <div className="lock-card">
        <img src="/brand/key128.png" alt="" className="lock-logo" />
        <span className="lock-ic"><Icon name="lock" size={22} /></span>
        <h1>{f.state === 'none' ? 'Your account is not activated yet' : 'Your access is paused'}</h1>
        <p className="muted">
          Hi <b>{me?.full_name}</b>. {f.state === 'none'
            ? 'Your login is ready. It will start working as soon as your fees are paid.'
            : <>Your fees were paid till <b>{fmtDate(f.until!)}</b>. Please pay the fees for the next month to continue practising.</>}
        </p>
        <p className="lock-safe"><Icon name="tick" size={14} />All your practice, lessons and results are saved safely — nothing is lost.</p>
        <div className="lock-btns">
          {info.whatsapp && <a className="btn primary" href={wa(info.whatsapp, text)} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={15} />Message Karan</a>}
          {info.phone && <a className="btn" href={`tel:${info.phone.replace(/[^\d+]/g, '')}`}><Icon name="phone" size={14} />Call</a>}
          <button className="btn" disabled={busy} onClick={again}><Icon name="retry" size={14} />{busy ? 'Checking…' : 'I have paid — check again'}</button>
        </div>
        {msg && <p className="muted small">{msg}</p>}
        <button className="link lock-out" onClick={() => logout()}><Icon name="logout" size={13} />Log out</button>
      </div>
    </div>
  )
}

/** A small reminder at the top of the app 3 days before the fees end. */
export function FeeReminder() {
  const { me } = useCloud()
  const f = feeInfo(me?.fees_until)
  if (!me || me.role === 'admin' || f.state !== 'due') return null
  return (
    <div className="fee-remind"><Icon name="clock" size={14} />
      <span>{f.daysLeft === 0 ? <>Your access ends <b>today</b>.</> : <>Your access ends in <b>{f.daysLeft} day{f.daysLeft === 1 ? '' : 's'}</b> ({fmtDate(f.until!)}).</>} Please pay the next month's fees to Karan to keep practising.</span></div>
  )
}

export function FeeBadge({ f }: { f: FeeInfo }) {
  if (f.state === 'none') return <span className="fee-badge none">Not activated</span>
  if (f.state === 'expired') return <span className="fee-badge bad">Expired {fmtDate(f.until!)}</span>
  if (f.state === 'due') return <span className="fee-badge due">{f.daysLeft === 0 ? 'Ends today' : `Ends in ${f.daysLeft}d`}</span>
  if (f.state === 'ok') return <span className="fee-badge ok">Paid till {fmtDate(f.until!)}</span>
  return null
}

/** Admin → student page: fees status, record payment, activate / pause, history. */
export function FeesPanel({ userId, name, until, onChange, student }: { userId: string; name: string; until: string | null | undefined; onChange: () => void; student?: ReceiptStudent }) {
  const f = feeInfo(until ?? null)
  const info = useSiteInfo()
  const stu: ReceiptStudent = student ?? { full_name: name, username: '' }
  const [mode, setMode] = useState<PayMode>('Cash')
  const [last, setLast] = useState<Payment | null>(null)
  const [list, setList] = useState<Payment[] | null>(null)
  const [amount, setAmount] = useState('')
  const [months, setMonths] = useState(1)
  // the student's course (from the admission form) sets the monthly fee: Hindi ₹700, English ₹700, both ₹1,200
  const [course, setCourse] = useState<string | null>(null)
  const [typed, setTyped] = useState(false)
  useEffect(() => { admissionOf(userId).then(a => setCourse(a?.course ?? null)).catch(() => setCourse(null)) }, [userId])
  const plan = planFor(info, course)
  useEffect(() => { if (!typed) setAmount(plan && months ? String(plan.fee * months) : '') }, [plan?.fee, months, typed])
  const [paidOn, setPaidOn] = useState(todayIST())
  const [note, setNote] = useState('')
  const [manual, setManual] = useState(until ?? addDays(todayIST(), 30))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => adminPayments(userId).then(setList).catch(e => setMsg('✖ ' + (e as Error).message))
  useEffect(() => { load() }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true); setMsg('')
    try { await fn(); setMsg('✔ ' + ok); await load(); onChange() } catch (e) { setMsg('✖ ' + (e as Error).message) }
    setBusy(false)
  }
  const total = (list ?? []).reduce((a, p) => a + p.amount, 0)
  return (
    <div className="panel fees-panel">
      <div className="row between wrap gap">
        <h3 className="h-sub"><Icon name="wallet" size={16} />Fees &amp; access</h3>
        <FeeBadge f={f} />
      </div>
      <p className="muted small">{f.ok ? `${name} can use the website till ${fmtDate(f.until!)}.` : `${name} cannot use the website now — record a payment or activate below.`}</p>

      <div className="fee-form">
        <label className="field"><span className="field-label">Amount (₹)</span><input className="inp fee-amt" inputMode="numeric" placeholder="e.g. 700" value={amount} onChange={e => { setTyped(true); setAmount(e.target.value.replace(/\D/g, '')) }} />
          {plan && <small className="muted">{plan.name}: {rupees(plan.fee)} × {months} month{months === 1 ? '' : 's'}</small>}</label>
        <label className="field"><span className="field-label">Fee covers</span>
          <select className="inp" value={months} onChange={e => setMonths(+e.target.value)}>{[1, 2, 3, 4, 6, 12].map(m => <option key={m} value={m}>{m} month{m > 1 ? 's' : ''}</option>)}</select></label>
        <label className="field"><span className="field-label">Paid on</span><input className="inp" type="date" value={paidOn} max={todayIST()} onChange={e => setPaidOn(e.target.value)} /></label>
        <label className="field"><span className="field-label">Paid by</span>
          <select className="inp fee-mode" value={mode} onChange={e => setMode(e.target.value as PayMode)}>{(['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'] as PayMode[]).map(m => <option key={m}>{m}</option>)}</select></label>
        <label className="field"><span className="field-label">Note (optional)</span><input className="inp" placeholder="e.g. UPI ref no." value={note} onChange={e => setNote(e.target.value)} /></label>
        <button className="btn primary" disabled={busy || !(+amount > 0)} title={+amount > 0 ? '' : 'Enter the amount first'} onClick={() => act(async () => {
          const amt = +amount, pd = paidOn || todayIST()
          const u = await adminAddPayment(userId, { amount: amt, months, note, paidOn: pd, mode })
          setLast({ id: u.id, user_id: userId, amount: amt, months, paid_on: pd, until: u.until, note, created_at: new Date().toISOString(), mode, receipt_no: u.receipt_no })
          setTyped(false); setNote(''); setManual(u.until)
        }, `Payment saved — ${name} is active.`)}>
          <Icon name="check" size={14} />Record payment</button>
      </div>
      <p className="muted small">The months are added after the current end date (or from today if already expired), so paying early never loses days.</p>

      <div className="row gap wrap fee-manual">
        <span className="muted small"><Icon name="calendar" size={12} /> Set access by hand:</span>
        <input className="inp" type="date" value={manual} onChange={e => setManual(e.target.value)} style={{ maxWidth: 170 }} />
        <button className="btn sm" disabled={busy || !manual} onClick={() => act(() => adminSetFeesUntil(userId, manual), `Active till ${fmtDate(manual)}.`)}><Icon name="unlock" size={12} />Activate till this date</button>
        {f.ok && <button className="btn sm ghost danger" disabled={busy} onClick={() => confirm(`Pause ${name}'s access now?`) && act(() => adminSetFeesUntil(userId, addDays(todayIST(), -1)), 'Access paused.')}><Icon name="lock" size={12} />Pause access now</button>}
      </div>
      {msg && <p className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</p>}
      {last && <div className="receipt-ready"><Icon name="ok" size={15} /><span>Receipt <b>{last.receipt_no}</b> is ready — ₹{last.amount.toLocaleString('en-IN')} ({last.mode}).</span>
        <button className="btn sm primary" onClick={() => printReceipt(last, stu, info)}><Icon name="print" size={12} />Print receipt</button>
        <button className="link small" onClick={() => setLast(null)}>Close</button></div>}

      <h4 className="h-sub sm">Payment history {list && list.length > 0 && <span className="muted small">· total ₹{total.toLocaleString('en-IN')}</span>}</h4>
      {list === null ? <p className="muted small">Loading…</p> : list.length === 0 ? <p className="muted small">No payments recorded yet.</p> :
        <table className="tbl fee-tbl"><thead><tr><th>Receipt</th><th>Paid on</th><th>Amount</th><th>Covers</th><th>Valid till</th><th>Note</th><th /></tr></thead>
          <tbody>{list.map(p => <tr key={p.id}>
            <td><code>{p.receipt_no ?? '—'}</code></td><td>{fmtDate(p.paid_on)}</td><td><b>₹{p.amount.toLocaleString('en-IN')}</b> <span className="muted small">{p.mode}</span></td><td>{p.months ? `${p.months} month${p.months > 1 ? 's' : ''}` : '—'}</td>
            <td>{p.until ? fmtDate(p.until) : '—'}</td><td className="muted">{p.note}</td>
            <td className="nowrap"><button className="btn ghost sm" title="Print this receipt" onClick={() => printReceipt(p, stu, info)}><Icon name="print" size={12} /></button> <button className="link danger" title="Delete this entry (does not change the access date)" onClick={() => confirm('Delete this payment entry? The access date stays as it is — change it by hand if needed.') && act(() => adminDeletePayment(p.id), 'Entry deleted.')}><Icon name="trash" size={12} /></button></td>
          </tr>)}</tbody></table>}
    </div>
  )
}
