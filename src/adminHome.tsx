import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './components/ui'
import { adminFeeList, adminOnline, feeInfo, fmtDate, todayIST, useSiteInfo, rupees, type FeePage, type Presence, type StudentRow } from './lib/cloud'
import { listEnquiries, listAdmissions, type Enquiry, type Admission } from './lib/admit'
import { batchesOf, lastDownload, vaultInfo } from './lib/safe'
import { getState } from './lib/store'

/** Latest full backup: this device's download or the one saved for the class (downloads on another device count too). */
export function backupAt(): string | null {
  const a = lastDownload(), b = getState().cls?.lastBackup ?? null
  return !a ? b : !b ? a : (a > b ? a : b)
}

/** Yellow bar on every admin page when no backup was downloaded in the last 7 days. */
export function BackupNag({ go, students }: { go: () => void; students: number }) {
  const at = backupAt(), days = at ? Math.floor((Date.now() - Date.parse(at)) / 86400000) : null
  if (!students || (days !== null && days < 7)) return null
  return <div className="nag-bar"><Icon name="info" size={15} />
    <span>{days === null ? 'No backup has been downloaded yet.' : `Last backup was ${days} days ago.`} Download one every week and keep it on your PC and Google Drive.</span>
    <button className="btn sm" onClick={go}><Icon name="export" size={12} />Backup now</button></div>
}
import { FeeBadge } from './fees'
import { BRAND } from './site'

const monthStart = () => todayIST().slice(0, 8) + '01'
const waNo = (p?: string | null) => { const d = (p ?? '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d }
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening' }

/** Numbers shown as small badges in the admin menu (refreshed every minute). */
export interface AdminCounts { due: number; calls: number; online: number }
export function useAdminCounts(rows: StudentRow[] | null): AdminCounts {
  const [calls, setCalls] = useState(0), [online, setOnline] = useState(0)
  useEffect(() => {
    const load = () => {
      const t = todayIST()
      listEnquiries().then(l => setCalls(l.filter(e => (e.status === 'new' || e.status === 'follow-up') && !!e.follow_up && e.follow_up <= t).length)).catch(() => {})
      adminOnline().then(l => setOnline(l.filter(p => p.online && p.role !== 'admin').length)).catch(() => {})
    }
    load(); const id = setInterval(load, 60000); return () => clearInterval(id)
  }, [])
  const due = useMemo(() => (rows ?? []).filter(r => r.role === 'student' && r.active && feeInfo(r.fees_until ?? null).state !== 'ok').length, [rows])
  return { due, calls, online }
}

/** Search box at the top of the admin panel: type a name, username or phone → open the student. */
export function StudentFinder({ rows, onOpen }: { rows: StudentRow[] | null; onOpen: (id: string) => void }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [hi, setHi] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const hits = useMemo(() => {
    const s = q.trim().toLowerCase(); if (!s) return []
    return (rows ?? []).filter(r => [r.full_name, r.username, r.phone ?? '', r.batch ?? ''].join(' ').toLowerCase().includes(s)).slice(0, 8)
  }, [q, rows])
  useEffect(() => { const f = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }; document.addEventListener('mousedown', f); return () => document.removeEventListener('mousedown', f) }, [])
  const go = (id: string) => { onOpen(id); setQ(''); setOpen(false) }
  return <div className="finder" ref={box}>
    <Icon name="search" size={15} />
    <input className="finder-inp" placeholder="Find a student — name, username or phone" value={q} onFocus={() => setOpen(true)}
      onChange={e => { setQ(e.target.value); setOpen(true); setHi(0) }}
      onKeyDown={e => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, hits.length - 1)) }
        if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)) }
        if (e.key === 'Enter' && hits[hi]) go(hits[hi].id)
        if (e.key === 'Escape') setOpen(false)
      }} />
    {open && q.trim() && <div className="finder-list" role="listbox">
      {!hits.length ? <div className="finder-none muted small">No student matches “{q}”.</div> : hits.map((r, i) => {
        const f = feeInfo(r.fees_until ?? null)
        return <button key={r.id} role="option" aria-selected={i === hi} className={i === hi ? 'on' : ''} onMouseEnter={() => setHi(i)} onClick={() => go(r.id)}>
          <span className="stu-av sm">{r.full_name.trim()[0]?.toUpperCase()}</span>
          <span className="finder-main"><b>{r.full_name}</b><small>{r.username}{r.batch && ` · ${r.batch}`}{r.phone && ` · ${r.phone}`}</small></span>
          {r.role === 'admin' ? <span className="tag">admin</span> : !r.active ? <span className="tag">disabled</span> : <FeeBadge f={f} />}
        </button>
      })}
    </div>}
  </div>
}

/** The admin's home screen: today's numbers, who to call, whose fees are due, who is online, and what is left to set up. */
export function TodayPanel({ rows, go, openStudent, admit }: { rows: StudentRow[] | null; go: (v: string) => void; openStudent: (id: string) => void; admit: (e: Enquiry) => void }) {
  const info = useSiteInfo()
  const [month, setMonth] = useState<FeePage | null>(null)
  const [today, setToday] = useState<number | null>(null)
  const [enq, setEnq] = useState<Enquiry[]>([])
  const [adm, setAdm] = useState<Admission[]>([])
  const [online, setOnline] = useState<Presence[]>([])
  const [pin, setPin] = useState<boolean | null>(null)
  useEffect(() => {
    const t = todayIST()
    adminFeeList({ from: monthStart(), to: t, limit: 5 }).then(setMonth).catch(() => {})
    adminFeeList({ from: t, to: t, limit: 1 }).then(p => setToday(p.total)).catch(() => {})
    listEnquiries().then(setEnq).catch(() => {})
    listAdmissions().then(setAdm).catch(() => {})
    adminOnline().then(setOnline).catch(() => {})
    vaultInfo().then(v => setPin(!!v)).catch(() => setPin(null))
    const id = setInterval(() => adminOnline().then(setOnline).catch(() => {}), 30000); return () => clearInterval(id)
  }, [])
  const t = todayIST()
  const students = (rows ?? []).filter(r => r.role === 'student')
  const active = students.filter(r => r.active)
  const dues = active.map(r => ({ r, f: feeInfo(r.fees_until ?? null) })).filter(x => x.f.state !== 'ok').sort((a, b) => (a.f.daysLeft ?? -999) - (b.f.daysLeft ?? -999))
  const calls = enq.filter(e => (e.status === 'new' || e.status === 'follow-up') && !!e.follow_up && e.follow_up <= t)
  const openEnq = enq.filter(e => e.status === 'new' || e.status === 'follow-up')
  const newAdm = adm.filter(a => a.admission_date >= monthStart()).length
  const live = online.filter(p => p.online && p.role !== 'admin')
  const practisedToday = active.filter(r => (r.summary.last ?? '').slice(0, 10) === t).length
  const bk = backupAt(), bkDays = bk ? Math.floor((Date.now() - Date.parse(bk)) / 86400000) : null
  const setup: [boolean, string, string, string][] = [
    [!!info.phone && !/^9{1}0{9}$/.test(info.phone.replace(/\D/g, '')), 'Phone & WhatsApp number', 'Institute info', 'site'],
    [!!info.address, 'Address and map', 'Institute info', 'site'],
    [!!info.photos?.hero, 'Real photo of your institute', 'Photos', 'photos'],
    [batchesOf(info).length > 0, 'Batches and timings', 'Batches', 'batches'],
    [pin === true, 'Password PIN set', 'Backup → Security', 'backup'],
    [bkDays !== null && bkDays <= 7, bkDays === null ? 'First backup downloaded' : `Backup this week (last: ${bkDays === 0 ? 'today' : bkDays === 1 ? 'yesterday' : `${bkDays} days ago`})`, 'Backup', 'backup'],
  ]
  const left = setup.filter(s => !s[0]).length
  const remind = (r: StudentRow, f: ReturnType<typeof feeInfo>) => `https://wa.me/${waNo(r.phone)}?text=${encodeURIComponent(f.state === 'expired'
    ? `Namaste ${r.full_name}, your typing class fees were paid till ${fmtDate(f.until!)}. Please pay the next month's fees to continue. — ${BRAND}`
    : f.state === 'none' ? `Namaste ${r.full_name}, your typing class account is ready. Please pay the fees to start. — ${BRAND}`
      : `Namaste ${r.full_name}, a reminder: your typing class fees end on ${fmtDate(f.until!)}. — ${BRAND}`)}`
  const kpi = (icon: string, label: string, value: string | number, sub: string, view: string, tone = '') =>
    <button className={`kpi ${tone}`} onClick={() => go(view)}><span className="kpi-ic"><Icon name={icon} size={16} /></span><span className="kpi-v">{value}</span><span className="kpi-l">{label}</span><span className="kpi-s">{sub}</span></button>

  return <div className="today">
    <div className="today-head"><div><h2>{greet()}, Karan</h2><p className="muted">{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })} · {BRAND}</p></div>
      <div className="row gap wrap">
        <button className="btn" onClick={() => go('admissions')}><Icon name="phone" size={14} />New enquiry</button>
        <button className="btn" onClick={() => go('fees')}><Icon name="wallet" size={14} />Fees &amp; bills</button>
      </div></div>

    <div className="kpis">
      {kpi('users', 'Students', active.length, `${practisedToday} practised today`, 'students')}
      {kpi('online', 'Online now', live.length, live.length ? live.slice(0, 2).map(p => p.full_name.split(' ')[0]).join(', ') + (live.length > 2 ? '…' : '') : 'nobody right now', 'online', live.length ? 'good' : '')}
      {kpi('wallet', 'This month', month ? rupees(month.total) : '…', today ? `${rupees(today)} today` : `${month?.count ?? 0} receipts`, 'fees')}
      {kpi('clock', 'Fees due', dues.length, dues.length ? 'expired or ending soon' : 'all paid', 'fees', dues.length ? 'bad' : 'good')}
      {kpi('phone', 'Calls to make', calls.length, `${openEnq.length} open enquiries`, 'admissions', calls.length ? 'warn' : '')}
      {kpi('idcard', 'Admissions', newAdm, 'this month', 'admissions')}
    </div>

    {left > 0 && <div className="panel setup-card">
      <div className="row between wrap gap"><h3 className="h-sub sm"><Icon name="rules" size={15} />Getting ready to open · {setup.length - left} of {setup.length} done</h3>
        <div className="setup-bar"><i style={{ width: `${(setup.length - left) / setup.length * 100}%` }} /></div></div>
      <div className="setup-list">{setup.map(([ok, what, where, view]) => <button key={what} className={`setup-i ${ok ? 'ok' : ''}`} onClick={() => !ok && go(view)} disabled={ok}>
        <span className="setup-ck">{ok ? <Icon name="check" size={11} /> : null}</span><span><b>{what}</b>{!ok && <small>{where} →</small>}</span></button>)}</div>
    </div>}

    <div className="today-grid">
      <div className="panel">
        <div className="row between"><h3 className="h-sub sm"><Icon name="phone" size={15} />Call back today</h3><button className="link small" onClick={() => go('admissions')}>All enquiries →</button></div>
        {!calls.length ? <p className="muted small empty-line">No call-backs due. {openEnq.length ? `${openEnq.length} enquiries are open.` : ''}</p> :
          <ul className="mini-list">{calls.slice(0, 6).map(e => <li key={e.id}>
            <div><b>{e.name}</b><small>{e.course || 'Enquiry'}{e.phone && ` · ${e.phone}`}{e.follow_up && e.follow_up < t ? ` · since ${fmtDate(e.follow_up)}` : ''}</small></div>
            <div className="row gap">{e.phone && <a className="btn sm ghost icon-btn" href={`tel:${e.phone}`} title="Call"><Icon name="phone" size={13} /></a>}
              {e.phone && <a className="btn sm ghost icon-btn wa" href={`https://wa.me/${waNo(e.phone)}`} target="_blank" rel="noreferrer" title="WhatsApp"><Icon name="whatsapp" size={14} /></a>}
              <button className="btn sm" onClick={() => admit(e)}>Admit</button></div></li>)}</ul>}
      </div>

      <div className="panel">
        <div className="row between"><h3 className="h-sub sm"><Icon name="clock" size={15} />Fees due</h3><button className="link small" onClick={() => go('fees')}>Fees & bills →</button></div>
        {!dues.length ? <p className="muted small empty-line">Everyone's fees are paid. 🎉</p> :
          <ul className="mini-list">{dues.slice(0, 6).map(({ r, f }) => <li key={r.id}>
            <div><button className="link" onClick={() => openStudent(r.id)}><b>{r.full_name}</b></button><small>{r.batch || r.username}</small></div>
            <div className="row gap"><FeeBadge f={f} />{r.phone && <a className="btn sm ghost icon-btn wa" href={remind(r, f)} target="_blank" rel="noreferrer" title="WhatsApp reminder"><Icon name="whatsapp" size={14} /></a>}
              <button className="btn sm" onClick={() => openStudent(r.id)}>Record</button></div></li>)}</ul>}
        {dues.length > 6 && <button className="link small" onClick={() => go('fees')}>+ {dues.length - 6} more</button>}
      </div>

      <div className="panel">
        <div className="row between"><h3 className="h-sub sm"><span className="live-dot" />Practising now</h3><button className="link small" onClick={() => go('online')}>Online & logins →</button></div>
        {!live.length ? <p className="muted small empty-line">No student is online right now.</p> :
          <ul className="mini-list">{live.slice(0, 6).map(p => <li key={p.user_id}><div><button className="link" onClick={() => openStudent(p.user_id)}><b>{p.full_name}</b></button><small>{p.batch} · {p.device}</small></div></li>)}</ul>}
      </div>

      <div className="panel">
        <div className="row between"><h3 className="h-sub sm"><Icon name="wallet" size={15} />Latest payments</h3><button className="link small" onClick={() => go('fees')}>All →</button></div>
        {!month?.rows.length ? <p className="muted small empty-line">No payments this month yet.</p> :
          <ul className="mini-list">{month.rows.map(p => <li key={p.id}><div><b>{p.full_name ?? 'deleted student'}</b><small>{fmtDate(p.paid_on)} · {p.mode} · <code>{p.receipt_no}</code></small></div><b className="amt-sm">{rupees(p.amount)}</b></li>)}</ul>}
      </div>
    </div>
  </div>
}
