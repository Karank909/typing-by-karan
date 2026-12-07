import { useEffect, useRef, useState } from 'react'
import { storageUsage, FREE_DB, FREE_FILES, mb, type Usage } from './lib/admit'
import { useSiteInfo, fetchSiteInfo, saveSiteInfo, adminSetPassword, saveClass, type SiteInfo } from './lib/cloud'
import {
  adminBackup, adminSnapshot, listSnapshots, snapshotData, adminRestore, lastHeartbeat, downloadJson, lastDownload, type Snapshot, type RestorePart,
  vaultInfo, vaultUnlocked, onVault, createVault, unlockVault, changePin, lockVault, storeSecret, readSecret,
  PHOTO_SLOTS, GALLERY_TIP, preparePhoto, uploadPhoto, removePhoto, type PhotoSlot,
  type Batch, OPEN, CLOSE, toMin, fmtTime, batchLabel, batchesOf, batchCounts,
} from './lib/safe'
import { Icon } from './components/ui'

const fmtDT = (d: string) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
const kb = (n: number) => n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`
const ago = (d: string | null) => { if (!d) return 'never'; const h = (Date.now() - Date.parse(d)) / 36e5; return h < 1 ? 'just now' : h < 24 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago` }
function useMsg() { const [m, setM] = useState(''); return [m, setM] as const }
const Msg = ({ m }: { m: string }) => m ? <p className={m.startsWith('✔') ? 'ok-txt' : m.startsWith('…') ? 'muted' : 'bad-txt'}>{m}</p> : null

// ====================================================================== password vault
export function useVault() { const [, f] = useState(0); useEffect(() => onVault(() => f(x => x + 1)), []); return vaultUnlocked() }

/** Unlock box: create the PIN the first time, then type it once per visit. */
export function PinGate({ compact, onOpen }: { compact?: boolean; onOpen?: () => void }) {
  const open = useVault()
  const [has, setHas] = useState<boolean | null>(null)
  const [pin, setPin] = useState(''), [pin2, setPin2] = useState('')
  const [m, setM] = useMsg(); const [busy, setBusy] = useState(false)
  useEffect(() => { vaultInfo().then(v => setHas(!!v)) }, [])
  if (open || has === null) return null
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setM('')
    try {
      if (has) await unlockVault(pin)
      else { if (pin !== pin2) throw new Error('The two PINs are not the same'); const n = await createVault(pin); setM(`✔ PIN set. ${n} saved password(s) are now locked.`) }
      setPin(''); setPin2(''); onOpen?.()
    } catch (x) { setM('✖ ' + (x as Error).message) }
    setBusy(false)
  }
  return (
    <form className={`pin-gate ${compact ? 'compact' : ''}`} onSubmit={go}>
      <span className="pin-ic"><Icon name="lock" size={15} /></span>
      <div className="pin-txt"><b>{has ? 'Passwords are locked' : 'Set a PIN to protect saved passwords'}</b>
        <span className="muted small">{has ? 'Type your admin PIN to see or save student passwords. It stays unlocked until you log out.' : 'Choose a 4–8 digit PIN only you know. Saved student passwords are scrambled with it — nobody can read them without the PIN, not even with your login.'}</span></div>
      <input className="inp pin-inp" type="password" inputMode="numeric" autoComplete="off" placeholder={has ? 'Admin PIN' : 'New PIN'} value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      {!has && <input className="inp pin-inp" type="password" inputMode="numeric" autoComplete="off" placeholder="Repeat PIN" value={pin2} onChange={e => setPin2(e.target.value.replace(/\D/g, '').slice(0, 8))} />}
      <button className="btn primary" disabled={busy || pin.length < 4}><Icon name="unlock" size={13} />{busy ? 'Please wait…' : has ? 'Unlock' : 'Set PIN'}</button>
      <Msg m={m} />
    </form>
  )
}

/** Student page: current password (from the locked vault) + reset. */
export function PasswordBox({ userId, gen }: { userId: string; gen: () => string }) {
  const open = useVault()
  const [cur, setCur] = useState<{ password: string | null; set_at: string } | null | undefined>(undefined)
  const [show, setShow] = useState(false)
  const [pw, setPw] = useState('')
  const [m, setM] = useMsg()
  const load = () => readSecret(userId).then(setCur)
  useEffect(() => { load() }, [userId, open]) // eslint-disable-line react-hooks/exhaustive-deps
  const reset = async () => {
    setM('')
    try {
      await adminSetPassword(userId, pw)
      const saved = await storeSecret(userId, pw)
      await load(); setShow(true)
      setM(`✔ Password changed to: ${pw}${saved ? '' : ' — not saved (passwords locked). Note it down now.'}`); setPw('')
    } catch (e) { setM('✖ ' + (e as Error).message) }
  }
  return <>
    <div className="pw-now row gap wrap">
      <Icon name="key" size={14} /><span>Current password:</span>
      {cur === undefined ? <span className="muted">loading…</span>
        : !cur ? <span className="muted small">Not saved — reset it below and the new one will be kept (locked with your PIN).</span>
          : !open ? <span className="muted small"><Icon name="lock" size={11} /> Locked — unlock with your PIN to see it.</span>
            : cur.password ? <><code className="pw-code">{show ? cur.password : '••••••••'}</code>
              <button className="btn ghost sm" onClick={() => setShow(!show)}><Icon name={show ? 'eyeoff' : 'eye'} size={13} />{show ? 'Hide' : 'Show'}</button>
              <button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(cur.password!); setM('✔ Password copied.') }}><Icon name="copy" size={13} />Copy</button>
              <span className="muted small">set {new Date(cur.set_at).toLocaleDateString('en-IN')}</span></>
              : <span className="muted small">Could not read the saved copy — reset it once.</span>}
    </div>
    {!open && <PinGate compact />}
    <div className="row gap wrap">
      <input className="inp" style={{ maxWidth: 220 }} placeholder="New password" value={pw} onChange={e => setPw(e.target.value)} />
      <button className="btn ghost sm" onClick={() => setPw(gen())}>Suggest</button>
      <button className="btn" disabled={pw.length < 6} onClick={reset}><Icon name="key" size={13} />Reset password</button>
    </div>
    <Msg m={m} />
  </>
}

// ====================================================================== backup
export function BackupPanel() {
  const [snaps, setSnaps] = useState<Snapshot[] | null>(null)
  const [hb, setHb] = useState<{ last_at: string | null; pings: number } | null>(null)
  const [m, setM] = useMsg(); const [busy, setBusy] = useState(false)
  const [file, setFile] = useState<{ name: string; data: Record<string, unknown> } | null>(null)
  const [parts, setParts] = useState<RestorePart[]>(['progress', 'fees', 'settings', 'admissions'])
  const [confirmTxt, setConfirmTxt] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const load = () => { listSnapshots().then(setSnaps).catch(e => setM('✖ ' + (e as Error).message)); lastHeartbeat().then(setHb) }
  useEffect(() => { load() }, [])
  const stamp = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', '_').replace(':', '-')
  const act = async (fn: () => Promise<unknown>, ok: string) => { setBusy(true); setM('…'); try { await fn(); setM('✔ ' + ok); load() } catch (e) { setM('✖ ' + (e as Error).message) } setBusy(false) }
  const dl = lastDownload()
  const old = !dl || Date.now() - Date.parse(dl) > 7 * 864e5
  const summary = (d: Record<string, unknown>) => {
    const ps = (d.profiles as { role: string }[] | undefined) ?? []
    return `${ps.filter(p => p.role === 'student').length} students · ${(d.fee_payments as unknown[] | undefined)?.length ?? 0} payments · made ${d.created_at ? fmtDT(String(d.created_at)) : '?'}`
  }
  const pick = async (f?: File) => {
    if (!f) return; setM('')
    try { const d = JSON.parse(await f.text()); if (d?.app !== 'karan-typing') throw new Error('This is not a backup file from this website.'); setFile({ name: f.name, data: d }); setConfirmTxt('') }
    catch (e) { setM('✖ ' + ((e as Error).message.startsWith('Unexpected') ? 'This file is not a backup (not valid JSON).' : (e as Error).message)) }
  }
  const togglePart = (p: RestorePart) => setParts(ps => ps.includes(p) ? ps.filter(x => x !== p) : [...ps, p])
  return (
    <div className="panel setup backup-panel">
      <h2 className="h-sub"><Icon name="export" size={16} />Backup &amp; restore</h2>
      <div className="bk-cards">
        <div className="bk-card"><Icon name="calendar" size={16} /><div><b>Automatic snapshot every night</b><span className="muted small">2:00 AM, kept for 14 days. Also one before every Reset and Restore.</span></div></div>
        <div className={`bk-card ${old ? 'warn' : ''}`}><Icon name="export" size={16} /><div><b>Copy on your computer</b><span className="muted small">{dl ? `Last downloaded ${ago(dl)} on this computer.` : 'Never downloaded on this computer.'} {old && 'Download one every week and keep it in Google Drive or a pen drive.'}</span></div></div>
        <div className="bk-card"><Icon name="heart" size={16} /><div><b>Database kept awake</b><span className="muted small">{hb?.last_at ? `Daily check-in — last ${ago(hb.last_at)}.` : 'Daily check-in starts after the next update is live.'} Free databases sleep after 7 quiet days; this stops it.</span></div></div>
      </div>
      <StorageMeter />

      <div className="row gap wrap">
        <button className="btn primary" disabled={busy} onClick={() => act(async () => { downloadJson(await adminBackup(), `karan-typing-backup_${stamp()}.json`); await saveClass({ lastBackup: new Date().toISOString() }).catch(() => {}) }, 'Backup downloaded — keep the file safe (it has student names, phones and fees).')}><Icon name="export" size={14} />Download full backup</button>
        <button className="btn" disabled={busy} onClick={() => act(() => adminSnapshot(), 'Snapshot saved online.')}><Icon name="check" size={13} />Save a snapshot now</button>
        <button className="btn ghost" disabled={busy} onClick={() => fileRef.current?.click()}><Icon name="import" size={13} />Restore from a file…</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <p className="muted small">The backup has everything: students, progress, fees, class rules, institute info and the Test Series data. Saved passwords are not in it — they stay locked in the database.</p>
      <Msg m={m} />

      {file && <div className="confirm-box restore-box">
        <h3 className="h-sub sm"><Icon name="import" size={14} />Restore from “{file.name}”</h3>
        <p className="muted small">{summary(file.data)}</p>
        <div className="row gap wrap">
          <label className="chk"><input type="checkbox" checked={parts.includes('progress')} onChange={() => togglePart('progress')} /> Students' practice &amp; progress</label>
          <label className="chk"><input type="checkbox" checked={parts.includes('fees')} onChange={() => togglePart('fees')} /> Fees &amp; payment history</label>
          <label className="chk"><input type="checkbox" checked={parts.includes('settings')} onChange={() => togglePart('settings')} /> Class rules, passages &amp; institute info</label>
          <label className="chk"><input type="checkbox" checked={parts.includes('admissions')} onChange={() => togglePart('admissions')} /> Admission forms &amp; enquiries <span className="muted small">(photos stay where they are)</span></label>
        </div>
        <p className="small">Current data is replaced by the file for the ticked parts. A snapshot is saved first, so you can undo. Student logins are not re-created — progress is restored only for students who still exist. Test Series data is never changed.</p>
        <div className="row gap wrap">
          <input className="inp" style={{ maxWidth: 200 }} placeholder="Type RESTORE" value={confirmTxt} onChange={e => setConfirmTxt(e.target.value)} />
          <button className="btn danger" disabled={busy || confirmTxt !== 'RESTORE' || !parts.length} onClick={() => act(async () => { const r = await adminRestore(file.data, parts); setFile(null); setM(`✔ Restored — progress of ${r.progress} student(s), ${r.fees} payment(s)${r.admissions ? `, ${r.admissions} admission form(s)` : ''}.${r.skipped ? ` ${r.skipped} student(s) in the file no longer exist and were skipped.` : ''}`) }, 'Restored.')}><Icon name="import" size={13} />Restore now</button>
          <button className="btn ghost" onClick={() => setFile(null)}>Cancel</button>
        </div>
      </div>}

      <h3 className="h-sub sm">Snapshots saved online</h3>
      {!snaps ? <p className="muted small">Loading…</p> : !snaps.length ? <p className="muted small">None yet — the first one is made tonight at 2 AM.</p> :
        <table className="tbl"><thead><tr><th>When</th><th>Type</th><th>Size</th><th /></tr></thead>
          <tbody>{snaps.map(s => <tr key={s.id}>
            <td>{fmtDT(s.created_at)}</td>
            <td><span className={`fee-badge ${s.kind === 'auto' ? 'ok' : s.kind === 'manual' ? 'none' : 'due'}`}>{s.kind === 'auto' ? 'Nightly' : s.kind === 'manual' ? 'Manual' : s.kind === 'before-reset' ? 'Before reset' : 'Before restore'}</span></td>
            <td className="muted">{s.size ? kb(s.size) : '—'}</td>
            <td className="row gap" style={{ justifyContent: 'flex-end' }}>
              <button className="btn ghost sm" disabled={busy} onClick={() => act(async () => downloadJson(await snapshotData(s.id), `karan-typing-snapshot_${s.created_at.slice(0, 10)}_${s.id}.json`), 'Snapshot downloaded.')}><Icon name="export" size={12} />Download</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => act(async () => { const d = await snapshotData(s.id); setFile({ name: `snapshot of ${fmtDT(s.created_at)}`, data: d }); setConfirmTxt('') }, 'Choose what to restore below.')}><Icon name="import" size={12} />Restore…</button>
            </td></tr>)}</tbody></table>}

      <SecurityBox />
    </div>
  )
}

function SecurityBox() {
  const open = useVault()
  const [pin, setPin] = useState('')
  const [m, setM] = useMsg()
  return <div className="sec-box">
    <h3 className="h-sub sm"><Icon name="lock" size={14} />Password PIN</h3>
    <PinGate compact />
    {open && <div className="row gap wrap">
      <span className="ok-txt small"><Icon name="unlock" size={12} /> Unlocked for this visit.</span>
      <input className="inp" style={{ maxWidth: 160 }} type="password" inputMode="numeric" placeholder="New PIN" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 8))} />
      <button className="btn sm" disabled={pin.length < 4} onClick={async () => { try { await changePin(pin); setPin(''); setM('✔ PIN changed.') } catch (e) { setM('✖ ' + (e as Error).message) } }}>Change PIN</button>
      <button className="btn ghost sm" onClick={() => lockVault()}><Icon name="lock" size={12} />Lock now</button>
    </div>}
    <Msg m={m} />
    <p className="muted small">If you forget the PIN, saved passwords cannot be shown — just reset a student's password to give a new one.</p>
  </div>
}

// ====================================================================== photos
export function PhotosPanel() {
  const info = useSiteInfo()
  const [m, setM] = useMsg()
  const [busy, setBusy] = useState<string>('')
  const save = async (patch: Partial<SiteInfo>) => { const cur = await fetchSiteInfo(); await saveSiteInfo({ ...cur, ...patch }) }
  const upSlot = async (slot: PhotoSlot, f: File | undefined) => {
    if (!f) return; const S = PHOTO_SLOTS.find(x => x.slot === slot)!
    setBusy(slot); setM('…')
    try {
      const p = await preparePhoto(f, S.w, S.h)
      const url = await uploadPhoto(slot, p.blob)
      const old = info.photos?.[slot]
      await save({ photos: { ...info.photos, [slot]: url } })
      if (old) removePhoto(old).catch(() => {})
      setM(`✔ ${S.title} updated (${p.width} × ${p.height}, ${kb(p.blob.size)}).${p.warn ? ' ⚠ ' + p.warn : ''}`)
    } catch (e) { setM('✖ ' + (e as Error).message) }
    setBusy('')
  }
  const resetSlot = async (slot: PhotoSlot) => {
    const old = info.photos?.[slot]; const ph = { ...info.photos }; delete ph[slot]
    await save({ photos: ph }); if (old) removePhoto(old).catch(() => {}); setM('✔ Back to the default photo.')
  }
  const addGallery = async (files: FileList | null) => {
    if (!files?.length) return; const room = GALLERY_TIP.max - (info.gallery?.length ?? 0)
    if (room <= 0) { setM(`✖ The gallery is full (${GALLERY_TIP.max}). Remove one first.`); return }
    setBusy('gallery'); setM('…'); const urls: string[] = []; const warns: string[] = []
    try {
      for (const f of Array.from(files).slice(0, room)) { const p = await preparePhoto(f, GALLERY_TIP.w, GALLERY_TIP.h); urls.push(await uploadPhoto('gallery', p.blob)); if (p.warn) warns.push(`${f.name}: ${p.warn}`) }
      await save({ gallery: [...(info.gallery ?? []), ...urls] })
      setM(`✔ Added ${urls.length} photo(s).${warns.length ? ' ⚠ ' + warns.join(' ') : ''}`)
    } catch (e) { setM('✖ ' + (e as Error).message) }
    setBusy('')
  }
  const delGallery = async (u: string) => { await save({ gallery: (info.gallery ?? []).filter(x => x !== u) }); removePhoto(u).catch(() => {}); setM('✔ Removed.') }
  const move = async (i: number, d: number) => { const g = [...(info.gallery ?? [])]; const j = i + d; if (j < 0 || j >= g.length) return; [g[i], g[j]] = [g[j], g[i]]; await save({ gallery: g }) }
  return (
    <div className="panel setup photos-panel">
      <h2 className="h-sub"><Icon name="image" size={16} />Website photos</h2>
      <div className="photo-tips">
        <b><Icon name="info" size={13} /> Tips for good photos</b>
        <ul>
          <li>Use <b>real photos of your institute</b> — the lab, students typing, the signboard. They build far more trust than stock photos.</li>
          <li>Shoot in <b>landscape</b> (phone sideways) in good daylight; avoid blur and clutter.</li>
          <li>Any size works — the website <b>shrinks and compresses</b> each photo for you (JPG/PNG/WebP, up to 25 MB). Recommended sizes are shown on each slot.</li>
          <li>Photos are shown <b>under a dark purple layer</b> so white text stays readable — bright photos are fine.</li>
          <li>Ask students or parents before putting their face on the website.</li>
        </ul>
      </div>
      <Msg m={m} />
      <div className="photo-grid">
        {PHOTO_SLOTS.map(S => { const url = info.photos?.[S.slot]; return (
          <div key={S.slot} className="photo-slot">
            <div className="photo-prev" style={{ aspectRatio: `${S.w} / ${S.h}`, backgroundImage: url ? `url("${url}")` : undefined }}>
              {!url && <span className="muted small">Default photo</span>}
              <span className="photo-size">{S.w} × {S.h}</span>
            </div>
            <b>{S.title}</b>
            <span className="muted small">{S.where}</span>
            <span className="small photo-tip">{S.tip}</span>
            <div className="row gap wrap">
              <label className={`btn sm ${busy === S.slot ? 'disabled' : 'primary'}`}><Icon name="import" size={12} />{busy === S.slot ? 'Uploading…' : url ? 'Replace' : 'Upload'}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden disabled={!!busy} onChange={e => { upSlot(S.slot, e.target.files?.[0]); e.target.value = '' }} /></label>
              {url && <button className="btn ghost sm" onClick={() => resetSlot(S.slot)}>Use default</button>}
            </div>
          </div>) })}
      </div>
      <h3 className="h-sub sm"><Icon name="image" size={14} />Gallery — “Our institute” ({info.gallery?.length ?? 0}/{GALLERY_TIP.max})</h3>
      <p className="muted small">{GALLERY_TIP.tip} The gallery appears on the Home and About pages once you add a photo.</p>
      <div className="gal-admin">
        {(info.gallery ?? []).map((u, i) => <div key={u} className="gal-item" style={{ backgroundImage: `url("${u}")` }}>
          <div className="gal-btns">
            <button className="btn sm ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move left"><Icon name="back" size={11} /></button>
            <button className="btn sm ghost" onClick={() => move(i, 1)} disabled={i === (info.gallery?.length ?? 0) - 1} aria-label="Move right"><Icon name="next" size={11} /></button>
            <button className="btn sm ghost danger" onClick={() => confirm('Remove this photo?') && delGallery(u)} aria-label="Remove"><Icon name="trash" size={11} /></button>
          </div></div>)}
        {(info.gallery?.length ?? 0) < GALLERY_TIP.max && <label className={`gal-add ${busy === 'gallery' ? 'disabled' : ''}`}>
          <Icon name="add" size={18} /><span>{busy === 'gallery' ? 'Uploading…' : 'Add photos'}</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={!!busy} onChange={e => { addGallery(e.target.files); e.target.value = '' }} /></label>}
      </div>
    </div>
  )
}

// ====================================================================== batches
const STARTS = (() => { const a: string[] = []; for (let m = toMin(OPEN); m <= toMin(CLOSE) - 60; m += 30) a.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`); return a })()
const DAYS = ['Mon–Sat', 'Mon–Fri', 'Mon, Wed, Fri', 'Tue, Thu, Sat', 'Sunday only', 'Every day']
const COURSE_OPTS = ['All courses', 'Hindi typing (Kruti Dev)', 'Hindi typing (Remington Gail)', 'English typing', 'CTSP preparation', 'Basic computer']
const newId = () => Math.random().toString(36).slice(2, 9)

export function BatchesPanel({ counts: countsIn }: { counts?: Record<string, number> }) {
  const info = useSiteInfo()
  const list = batchesOf(info)
  const [counts, setCounts] = useState<Record<string, number>>(countsIn ?? {})
  const blank = (): Batch => ({ id: newId(), name: '', start: '09:00', minutes: 60, days: 'Mon–Sat', course: 'All courses', seats: 10 })
  const [f, setF] = useState<Batch>(blank())
  const [editing, setEditing] = useState(false)
  const [m, setM] = useMsg()
  useEffect(() => { batchCounts().then(setCounts).catch(() => {}) }, [info.batches])
  const end = toMin(f.start) + f.minutes
  const autoName = `${fmtTime(f.start)} batch`
  const err = end > toMin(CLOSE) ? `Ends at ${fmtTime(end)} — after closing time (8 PM).` : toMin(f.start) < toMin(OPEN) ? 'Starts before 9 AM.' : f.seats < 1 ? 'Seats must be at least 1.' : ''
  const save = async (bs: Batch[], ok: string) => { try { const cur = await fetchSiteInfo(); await saveSiteInfo({ ...cur, batches: bs }); setM('✔ ' + ok) } catch (e) { setM('✖ ' + (e as Error).message) } }
  const submit = async () => {
    const b = { ...f, name: f.name.trim() || autoName }
    if (list.some(x => x.name.toLowerCase() === b.name.toLowerCase() && x.id !== b.id)) { setM('✖ Another batch already has this name.'); return }
    await save(editing ? list.map(x => x.id === b.id ? b : x) : [...list, b], editing ? 'Batch updated.' : `Batch “${b.name}” added.`)
    setF(blank()); setEditing(false)
  }
  const span = toMin(CLOSE) - toMin(OPEN)
  return (
    <div className="panel setup batches-panel">
      <h2 className="h-sub"><Icon name="clock" size={16} />Batches · 9 AM – 8 PM</h2>
      <p className="muted small">Each batch is 1 to 2 hours. Students are put into a batch from their page or when you add them. The public website shows the timings and how many seats are left.</p>

      <div className="bt-timeline" aria-label="Day timeline">
        <div className="bt-hours">{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ left: `${(i * 60) / span * 100}%` }}>{fmtTime(toMin(OPEN) + i * 60).replace(':00', '')}</span>)}</div>
        <div className="bt-lanes">
          {list.length === 0 && <span className="muted small bt-empty">No batches yet — add the first one below.</span>}
          {list.map((b, i) => { const n = counts[b.name] ?? 0; const full = n >= b.seats; return (
            <button key={b.id} className={`bt-bar ${full ? 'full' : ''}`} title={`${b.name}: ${batchLabel(b)} · ${b.days}`} onClick={() => { setF(b); setEditing(true) }}
              style={{ left: `${(toMin(b.start) - toMin(OPEN)) / span * 100}%`, width: `${b.minutes / span * 100}%`, top: `${(i % 4) * 34}px` }}>
              <b>{b.name}</b><span>{n}/{b.seats}</span></button>) })}
        </div>
      </div>

      <div className="bt-form">
        <label className="field"><span className="field-label">Starts at</span><select className="inp" value={f.start} onChange={e => setF({ ...f, start: e.target.value })}>{STARTS.map(s => <option key={s} value={s}>{fmtTime(s)}</option>)}</select></label>
        <label className="field"><span className="field-label">Length</span><select className="inp" value={f.minutes} onChange={e => setF({ ...f, minutes: +e.target.value })}><option value={60}>1 hour</option><option value={90}>1½ hours</option><option value={120}>2 hours</option></select></label>
        <label className="field"><span className="field-label">Days</span><select className="inp" value={f.days} onChange={e => setF({ ...f, days: e.target.value })}>{DAYS.map(d => <option key={d}>{d}</option>)}</select></label>
        <label className="field"><span className="field-label">Course</span><select className="inp" value={f.course} onChange={e => setF({ ...f, course: e.target.value })}>{COURSE_OPTS.map(d => <option key={d}>{d}</option>)}</select></label>
        <label className="field"><span className="field-label">Seats (computers)</span><input className="inp" inputMode="numeric" value={f.seats} onChange={e => setF({ ...f, seats: +e.target.value.replace(/\D/g, '') || 0 })} /></label>
        <label className="field"><span className="field-label">Name (optional)</span><input className="inp" placeholder={autoName} value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      </div>
      <div className="row gap wrap">
        <span className={err ? 'bad-txt small' : 'muted small'}>{err || <>Time: <b>{fmtTime(f.start)} – {fmtTime(end)}</b> · {f.days}</>}</span>
        <button className="btn primary" disabled={!!err} onClick={submit}><Icon name={editing ? 'check' : 'add'} size={13} />{editing ? 'Save batch' : 'Add batch'}</button>
        {editing && <>
          <button className="btn ghost" onClick={() => { setF(blank()); setEditing(false) }}>Cancel</button>
          <button className="btn ghost danger" onClick={() => confirm(`Delete batch “${f.name}”? Students in it keep the batch name on their profile.`) && save(list.filter(x => x.id !== f.id), 'Batch deleted.').then(() => { setF(blank()); setEditing(false) })}><Icon name="trash" size={12} />Delete</button>
        </>}
      </div>
      <Msg m={m} />

      {list.length > 0 && <table className="tbl bt-tbl"><thead><tr><th>Batch</th><th>Time</th><th>Days</th><th>Course</th><th>Students</th><th /></tr></thead>
        <tbody>{list.map(b => { const n = counts[b.name] ?? 0; return <tr key={b.id}>
          <td><b>{b.name}</b></td><td>{batchLabel(b)}</td><td>{b.days}</td><td className="muted">{b.course}</td>
          <td><span className={`fee-badge ${n >= b.seats ? 'bad' : n >= b.seats * 0.8 ? 'due' : 'ok'}`}>{n} / {b.seats}{n >= b.seats ? ' · full' : ''}</span></td>
          <td><button className="btn ghost sm" onClick={() => { setF(b); setEditing(true); window.scrollTo({ top: 0, behavior: 'smooth' }) }}><Icon name="edit" size={11} />Edit</button></td></tr> })}</tbody></table>}
    </div>
  )
}

/** How full the free plan is (database 500 MB, files 1 GB — shared with the Test Series website). */
function StorageMeter() {
  const [u, setU] = useState<Usage | null>(null)
  useEffect(() => { storageUsage().then(setU).catch(() => {}) }, [])
  if (!u) return null
  const files = Object.values(u.files).reduce((a, x) => a + x.bytes, 0)
  const photos = u.files['student-photos']
  const bar = (used: number, max: number, label: string, note: string) => { const pc = Math.min(100, used / max * 100)
    return <div className="meter"><div className="row between"><b>{label}</b><span className="small">{mb(used)} of {mb(max).replace('1024 MB', '1 GB')} · {pc < 1 ? '<1' : Math.round(pc)}%</span></div>
      <div className="meter-bar"><i style={{ width: `${Math.max(1, pc)}%` }} className={pc > 80 ? 'bad' : pc > 60 ? 'warn' : ''} /></div><span className="muted small">{note}</span></div> }
  return <div className="storage-meter">
    {bar(u.db_bytes, FREE_DB, 'Database (free plan)', 'Students, results, fees, admission forms — and the Test Series website.')}
    {bar(files, FREE_FILES, 'Photos & files (free plan)', `Student photos: ${photos?.count ?? 0} (${mb(photos?.bytes ?? 0)}) · website photos and Test Series files make up the rest.`)}
  </div>
}
