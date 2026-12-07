import { useEffect, useState } from 'react'
import { Icon } from './components/ui'
import { listErrors, clearErrors, type ErrorRow } from './lib/errors'
import { when } from './online'

/** Admin → Error reports: problems that happened on students' computers. */
export function ErrorsPanel() {
  const [rows, setRows] = useState<ErrorRow[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<number | null>(null)
  const load = () => listErrors().then(r => { setRows(r); setErr('') }).catch(e => setErr((e as Error).message))
  useEffect(() => { load() }, [])
  const del = async (id?: number) => { if (!id && !confirm('Clear all error reports?')) return; try { await clearErrors(id); await load() } catch (e) { setErr((e as Error).message) } }
  return <div className="panel">
    <div className="row between wrap gap"><h2 className="h-sub"><Icon name="bug" size={16} />Error reports</h2>
      <div className="row gap"><button className="btn sm ghost" onClick={load}><Icon name="sync" size={12} />Refresh</button>
        {!!rows?.length && <button className="btn sm ghost danger" onClick={() => del()}><Icon name="trash" size={12} />Clear all</button>}</div></div>
    <p className="muted small">When something breaks on a student's computer or phone, it is saved here automatically. Send a screenshot of this page to Claude to get it fixed. Kept for 60 days.</p>
    {err && <p className="bad-txt">✖ {err}</p>}
    {!rows ? <p className="muted">Loading…</p> : !rows.length ? <p className="ok-txt"><Icon name="ok" size={13} /> No errors. Everything is working.</p> :
      <div className="err-list">{rows.map(r => <div key={r.id} className="err-row">
        <div className="err-top"><b className="err-msg">{r.message}</b>{r.times > 1 && <span className="tag">{r.times}×</span>}
          <button className="icon-btn" title="Remove" onClick={() => del(r.id)}><Icon name="close" size={12} /></button></div>
        <div className="muted small">{when(r.last_at)}{r.times > 1 && ` (first ${when(r.first_at)})`} · {r.username ?? 'visitor (not logged in)'} · page {r.page || '/'} · {r.device}{r.version && ` · build ${r.version}`}</div>
        {r.stack && <button className="link small" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Hide details' : 'Details'}</button>}
        {open === r.id && <pre className="err-stack">{r.stack}</pre>}
      </div>)}</div>}
  </div>
}
