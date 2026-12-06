import { useEffect, useMemo, useState } from 'react'
import { adminOnline, adminLoginLog, adminEndSessions, type Presence } from './lib/cloud'
import { Icon, Pager, usePaged } from './components/ui'

/** "just now", "5 min ago", "2 h ago", "yesterday 6:40 PM", "28 Nov, 6:40 PM" */
export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—'
  const t = Date.parse(iso), s = Math.max(0, Math.round((now - t) / 1000))
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)} min ago`
  if (s < 6 * 3600) return `${Math.floor(s / 3600)} h ago`
  return when(iso)
}
export function when(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso), today = new Date(), y = new Date(); y.setDate(today.getDate() - 1)
  const time = d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `today ${time}`
  if (d.toDateString() === y.toDateString()) return `yesterday ${time}`
  return `${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}, ${time}`
}
const howEnded = (p: Presence) => p.online ? 'Online now'
  : p.end_reason === 'logout' ? 'Logged out'
  : p.end_reason === 'replaced' ? 'Opened on another device'
  : p.end_reason === 'admin' ? 'Logged out by you'
  : 'Browser closed / left'
const icFor = (device: string) => /phone|iPhone/.test(device) ? 'phone' : /tablet|iPad/.test(device) ? 'phone' : 'laptop'

const PER = 25
const clock = (iso: string | null | undefined) => iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '—'
function mins(a: string, b: string | null | undefined) {
  const m = Math.max(1, Math.round(((b ? Date.parse(b) : Date.now()) - Date.parse(a)) / 60000))
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim()
}
const shortDevice = (d: string) => (d || 'Unknown').replace(/ phone$/, '').replace('Chrome · ', 'Chrome, ').replace(/ · /g, ', ')
const endShort = (p: Presence) => p.end_reason === 'logout' ? 'Logged out' : p.end_reason === 'replaced' ? 'Other device' : p.end_reason === 'admin' ? 'You logged out' : 'Closed'
function byDay<T extends { started_at: string }>(rows: T[]): [string, T[]][] {
  const out: [string, T[]][] = [], t = new Date(), y = new Date(); y.setDate(t.getDate() - 1)
  for (const r of rows) {
    const d = new Date(r.started_at)
    const k = d.toDateString() === t.toDateString() ? 'Today' : d.toDateString() === y.toDateString() ? 'Yesterday' : d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
    const last = out[out.length - 1]; if (last && last[0] === k) last[1].push(r); else out.push([k, [r]])
  }
  return out
}

/** Who is online now (seen in the last 2½ minutes), last login of everyone, and the full login history. */
export function OnlinePanel({ onOpen }: { onOpen: (id: string) => void }) {
  const [list, setList] = useState<Presence[] | null>(null)
  const [err, setErr] = useState('')
  const [now, setNow] = useState(Date.now())
  const [who, setWho] = useState('')
  const [page, setPage] = useState(1)
  const [log, setLog] = useState<{ count: number; rows: (Presence & { id: string })[] } | null>(null)
  const [tick, setTick] = useState(0)
  const [mine, setMine] = useState(false)
  const load = () => adminOnline().then(l => { setList(l); setErr(''); setNow(Date.now()) }).catch(e => setErr((e as Error).message))
  useEffect(() => { load(); const t = setInterval(() => { load(); setTick(x => x + 1) }, 30000); return () => clearInterval(t) }, [])
  useEffect(() => { setPage(1) }, [who, mine])
  useEffect(() => { adminLoginLog({ user: who || null, limit: PER, offset: (page - 1) * PER, students: !who && !mine }).then(setLog).catch(e => setErr((e as Error).message)) }, [who, page, tick, mine])
  const online = (list ?? []).filter(p => p.online)
  const rest = useMemo(() => (list ?? []).filter(p => !p.online), [list])
  const restPg = usePaged(rest, 20)
  const kick = async (p: Presence) => {
    if (!confirm(`Log ${p.full_name} out now? They will have to log in again.`)) return
    try { await adminEndSessions(p.user_id); await load() } catch (e) { alert((e as Error).message) }
  }
  if (err && !list) return <div className="panel"><p className="bad-txt">✖ {err}</p></div>
  if (!list) return <div className="panel"><p className="muted">Loading…</p></div>
  return <>
    <div className="panel online-now">
      <div className="row between wrap gap"><h2 className="h-sub"><span className="live-dot" />Online now ({online.length})</h2>
        <button className="btn sm ghost" onClick={() => { load(); setTick(x => x + 1) }}><Icon name="sync" size={12} />Refresh</button></div>
      {!online.length ? <p className="muted">Nobody is using the website right now.</p> :
        <div className="on-grid">{online.map(p => (
          <div key={p.user_id} className="on-card">
            <span className="stu-av">{p.full_name.trim()[0]?.toUpperCase()}<i className="on-dot" /></span>
            <div className="on-info"><button className="link" onClick={() => onOpen(p.user_id)}><b>{p.full_name}</b></button>{p.role === 'admin' && <span className="tag">admin</span>}
              <span className="muted small">{p.username}{p.batch && ` · ${p.batch}`}</span>
              <span className="small"><Icon name={icFor(p.device)} size={11} /> {p.device || 'Unknown device'} · since {when(p.started_at)}</span></div>
            {p.role !== 'admin' && <button className="btn sm ghost" onClick={() => kick(p)} title="End this login"><Icon name="logout" size={12} />Log out</button>}
          </div>))}</div>}
      <p className="muted small"><Icon name="info" size={12} /> Updates every 30 seconds. Students can be logged in on only one computer or phone at a time — a new login ends the old one.</p>
    </div>

    <div className="panel">
      <h2 className="h-sub"><Icon name="clock" size={16} />Last seen</h2>
      {!rest.length ? <p className="muted">No one else has logged in yet.</p> : <>
        <table className="tbl"><thead><tr><th>Student</th><th>Last login</th><th>Last active</th><th>Device</th><th>How it ended</th></tr></thead>
          <tbody>{restPg.items.map(p => <tr key={p.user_id}>
            <td><button className="link" onClick={() => onOpen(p.user_id)}><b>{p.full_name}</b></button><div className="muted small">{p.username}{p.batch && ` · ${p.batch}`}</div></td>
            <td>{when(p.started_at)}</td><td>{ago(p.last_seen, now)}</td><td>{p.device || '—'}</td><td className="muted">{howEnded(p)}</td></tr>)}</tbody></table>
        <Pager page={restPg.page} pages={restPg.pages} total={restPg.total} onPage={restPg.setPage} label="students" /></>}
    </div>

    <div className="panel">
      <div className="row between wrap gap"><h2 className="h-sub"><Icon name="list" size={16} />Login history</h2>
        <div className="row gap wrap">
          {!who && <label className="chk small"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /> Show my own logins</label>}
          <select className="inp log-who" style={{ width: 'auto' }} value={who} onChange={e => setWho(e.target.value)}>
            <option value="">All students</option>{[...list].sort((a, b) => a.full_name.localeCompare(b.full_name)).map(p => <option key={p.user_id} value={p.user_id}>{p.full_name} ({p.username})</option>)}</select></div></div>
      {!log ? <p className="muted">Loading…</p> : !log.rows.length ? <p className="muted">No logins yet.</p> : <>
        {byDay(log.rows).map(([day, rows]) => <div key={day} className="log-day">
          <div className="log-date">{day}<span>{rows.length} login{rows.length > 1 ? 's' : ''}</span></div>
          {rows.map(r => <div key={r.id} className="log-row">
            <span className="stu-av sm">{(r.full_name ?? '?').trim()[0]?.toUpperCase()}</span>
            <div className="log-who-c"><b>{r.full_name ?? 'deleted student'}</b>{r.role === 'admin' && <span className="tag">you</span>}</div>
            <div className="log-time">{clock(r.started_at)} – {r.online ? 'now' : clock(r.ended_at ?? r.last_seen)}<span className="muted"> · {mins(r.started_at, r.online ? null : (r.ended_at ?? r.last_seen))}</span></div>
            <div className="log-dev muted"><Icon name={icFor(r.device)} size={12} /> {shortDevice(r.device)}</div>
            <div className={'log-end ' + (r.online ? 'on' : r.end_reason === 'replaced' ? 'warn' : '')}>{r.online ? '● Online' : endShort(r)}</div>
          </div>)}
        </div>)}
        <Pager page={page} pages={Math.max(1, Math.ceil(log.count / PER))} total={log.count} onPage={setPage} label="logins" /></>}
      <p className="muted small">Newest first, {PER} per page · kept for 180 days.{!who && !mine && ' Your own admin logins are hidden.'}</p>
    </div>
  </>
}

/** Small green dot for the student list. */
export function useOnlineIds(): Set<string> {
  const [ids, setIds] = useState<Set<string>>(new Set())
  useEffect(() => {
    const load = () => adminOnline().then(l => setIds(new Set(l.filter(p => p.online).map(p => p.user_id)))).catch(() => {})
    load(); const t = setInterval(load, 30000); return () => clearInterval(t)
  }, [])
  return ids
}
