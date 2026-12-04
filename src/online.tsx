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

/** Who is online now (seen in the last 2½ minutes), last login of everyone, and the full login history. */
export function OnlinePanel({ onOpen }: { onOpen: (id: string) => void }) {
  const [list, setList] = useState<Presence[] | null>(null)
  const [err, setErr] = useState('')
  const [now, setNow] = useState(Date.now())
  const [who, setWho] = useState('')
  const [page, setPage] = useState(1)
  const [log, setLog] = useState<{ count: number; rows: (Presence & { id: string })[] } | null>(null)
  const [tick, setTick] = useState(0)
  const load = () => adminOnline().then(l => { setList(l); setErr(''); setNow(Date.now()) }).catch(e => setErr((e as Error).message))
  useEffect(() => { load(); const t = setInterval(() => { load(); setTick(x => x + 1) }, 30000); return () => clearInterval(t) }, [])
  useEffect(() => { setPage(1) }, [who])
  useEffect(() => { adminLoginLog({ user: who || null, limit: 50, offset: (page - 1) * 50 }).then(setLog).catch(e => setErr((e as Error).message)) }, [who, page, tick])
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
        <select className="inp log-who" style={{ width: 'auto' }} value={who} onChange={e => setWho(e.target.value)}>
          <option value="">Everyone</option>{[...list].sort((a, b) => a.full_name.localeCompare(b.full_name)).map(p => <option key={p.user_id} value={p.user_id}>{p.full_name} ({p.username})</option>)}</select></div>
      {!log ? <p className="muted">Loading…</p> : !log.rows.length ? <p className="muted">No logins yet.</p> : <>
        <table className="tbl log-tbl"><thead><tr><th>Student</th><th>Logged in</th><th>Last active</th><th>Device</th><th>Ended</th></tr></thead>
          <tbody>{log.rows.map(r => <tr key={r.id}>
            <td><b>{r.full_name ?? 'deleted student'}</b><div className="muted small">{r.username}</div></td>
            <td>{when(r.started_at)}</td><td>{ago(r.last_seen, now)}</td><td>{r.device || '—'}</td>
            <td className={r.online ? 'ok-txt' : 'muted'}>{r.online ? '● Online now' : `${howEnded(r)}${r.ended_at ? ' · ' + when(r.ended_at) : ''}`}</td></tr>)}</tbody></table>
        <Pager page={page} pages={Math.max(1, Math.ceil(log.count / 50))} total={log.count} onPage={setPage} label="logins" /></>}
      <p className="muted small">Kept for 180 days.</p>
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
