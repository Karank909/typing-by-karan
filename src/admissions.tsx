import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Pager, usePaged } from './components/ui'
import { useSiteInfo, todayIST, fmtDate, plansOf, rupees, type SiteInfo } from './lib/cloud'
import { batchesOf, batchLabel, readSecret } from './lib/safe'
import { BRAND } from './site'
import {
  EMPTY_ADMISSION, isMinor, CONSENT_TEXT, listAdmissions, listEnquiries, saveAdmission, saveEnquiry, deleteEnquiry, deleteAdmission, admissionOf,
  shrinkPhoto, uploadStudentPhoto, photoUrl, photoData, type Admission, type AdmissionInput, type Enquiry, type EnqStatus,
} from './lib/admit'
import { useVault } from './adminSafe'

export const SITE = 'https://typing-by-karan.vercel.app'
const ID_TYPES = ['Aadhaar card', 'School / college ID', 'Voter ID', 'PAN card', 'Driving licence', 'Other']
const SOURCES = ['Walk-in', 'Phone call', 'WhatsApp', 'Friend / student', 'Instagram / Facebook', 'Google', 'Poster / pamphlet', 'Other']
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const waNo = (p: string) => { const d = p.replace(/\D/g, ''); return d.length === 10 ? '91' + d : d }
const age = (dob: string | null | undefined) => { if (!dob) return ''; const d = new Date(dob), t = new Date(); let a = t.getFullYear() - d.getFullYear(); if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) a--; return a > 0 && a < 120 ? `${a} years` : '' }

/** Small photo from the private bucket (signed link, admin only). */
export function StudentPhoto({ path, size = 44, name = '' }: { path?: string | null; size?: number; name?: string }) {
  const [u, setU] = useState('')
  useEffect(() => { let live = true; photoUrl(path).then(x => live && setU(x)); return () => { live = false } }, [path])
  return u ? <img className="stu-photo" src={u} alt={name} style={{ width: size, height: size * 4 / 3 }} />
    : <span className="stu-photo none" style={{ width: size, height: size * 4 / 3 }}><Icon name="user" size={Math.round(size / 2.4)} /></span>
}

/** Photo chooser: camera on phones, file on computers. Shrinks to a 300 × 400 passport photo before upload. */
function PhotoPick({ blob, setBlob, current }: { blob: Blob | null; setBlob: (b: Blob | null) => void; current?: string | null }) {
  const [prev, setPrev] = useState('')
  const [err, setErr] = useState('')
  const cam = useRef<HTMLInputElement>(null), gal = useRef<HTMLInputElement>(null)
  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setErr('')
    try { setBlob(await shrinkPhoto(f)) } catch (x) { setErr((x as Error).message) }
  }
  useEffect(() => { if (!blob) { setPrev(''); return } const u = URL.createObjectURL(blob); setPrev(u); return () => URL.revokeObjectURL(u) }, [blob])
  return <div className="photo-pick">
    {prev ? <img className="stu-photo" src={prev} alt="" style={{ width: 90, height: 120 }} /> : <StudentPhoto path={current} size={90} />}
    <div className="col gap-s">
      <input ref={cam} type="file" accept="image/*" capture="user" hidden onChange={pick} />
      <input ref={gal} type="file" accept="image/*" hidden onChange={pick} className="photo-gallery" />
      <div className="row gap wrap">
        <button type="button" className="btn sm" onClick={() => cam.current?.click()}><Icon name="camera" size={12} />Take photo</button>
        <button type="button" className="btn sm" onClick={() => gal.current?.click()}><Icon name="image" size={12} />Choose from gallery</button>
      </div>
      {blob && <span className="muted small">{Math.round(blob.size / 1024)} KB — ready</span>}
      {blob && <button type="button" className="link small" onClick={() => setBlob(null)}>Remove</button>}
      <span className="muted small">Passport photo. It is made small (about 30 KB) and kept private — only you can see it.</span>
      {err && <span className="bad-txt small">{err}</span>}
    </div>
  </div>
}

/** The admission form fields (used in New admission and when editing). */
export function AdmissionFields({ v, set, photo, setPhoto, withBasics = false }: {
  v: AdmissionInput; set: (v: AdmissionInput) => void; photo: Blob | null; setPhoto: (b: Blob | null) => void; withBasics?: boolean
}) {
  const info = useSiteInfo()
  const batches = batchesOf(info)
  const f = (k: keyof AdmissionInput) => ({ value: (v[k] as string) ?? '', onChange: (e: { target: { value: string } }) => set({ ...v, [k]: e.target.value }) })
  return <div className="adm-fields">
    <PhotoPick blob={photo} setBlob={setPhoto} current={v.photo} />
    <div className="form-grid">
      {withBasics && <label><span>Full name</span><input className="inp" {...f('full_name')} /></label>}
      <label><span>Father's name</span><input className="inp" {...f('father_name')} /></label>
      <label><span>Mother's name <small className="muted">(optional)</small></span><input className="inp" {...f('mother_name')} /></label>
      <label><span>Date of birth</span><input className="inp" type="date" max={todayIST()} {...f('dob')} /></label>
      <label><span>Gender</span><select className="inp" {...f('gender')}><option value="">—</option><option>Female</option><option>Male</option><option>Other</option></select></label>
      {withBasics && <label><span>Mobile</span><input className="inp" inputMode="tel" {...f('phone')} /></label>}
      <label><span>Other phone <small className="muted">(optional)</small></span><input className="inp" inputMode="tel" {...f('alt_phone')} /></label>
      <label className="wide"><span>Address</span><input className="inp" {...f('address')} placeholder="House, area, city" /></label>
      <label><span>Education</span><input className="inp" list="adm-edu" {...f('education')} placeholder="e.g. 12th, B.A., B.Sc." /><datalist id="adm-edu">{['10th', '12th', 'B.A.', 'B.Com', 'B.Sc.', 'BCA', 'Graduate', 'Post graduate', 'ITI', 'Diploma'].map(x => <option key={x} value={x} />)}</datalist></label>
      <label><span>Course</span><select className="inp adm-course" {...f('course')}><option value="">—</option>{plansOf(info).map(c => <option key={c.key} value={c.name}>{c.name} — {rupees(c.fee)} / month</option>)}{v.course && !plansOf(info).some(c => c.name === v.course) && <option>{v.course}</option>}</select></label>
      {withBasics && <label><span>Batch</span>{batches.length ? <select className="inp" {...f('batch')}><option value="">—</option>{batches.map(b => <option key={b.id} value={b.name}>{b.name} · {batchLabel(b)}</option>)}</select> : <input className="inp" {...f('batch')} />}</label>}
      <label><span>Preparing for <small className="muted">(exam)</small></span><input className="inp" list="adm-exam" {...f('exam')} placeholder="e.g. CG Vyapam, CPCT, court" /><datalist id="adm-exam">{['CG Vyapam', 'CPCT', 'CTSP / court', 'SSC', 'Office job', 'Self'].map(x => <option key={x} value={x} />)}</datalist></label>
      <label><span>Admission date</span><input className="inp" type="date" max={todayIST()} value={v.admission_date ?? todayIST()} onChange={e => set({ ...v, admission_date: e.target.value })} /></label>
      <label><span>ID seen</span><select className="inp" {...f('id_type')}><option value="">—</option>{ID_TYPES.map(x => <option key={x}>{x}</option>)}</select></label>
      <label><span>ID — last 4 digits only</span><input className="inp" maxLength={4} inputMode="numeric" value={v.id_last4 ?? ''} onChange={e => set({ ...v, id_last4: e.target.value.replace(/[^0-9A-Za-z]/g, '').slice(0, 4) })} placeholder="e.g. 4821" /></label>
      <label className="wide"><span>Notes <small className="muted">(optional)</small></span><input className="inp" {...f('notes')} /></label>
    </div>
    <p className="muted small"><Icon name="lock" size={11} /> Keep the photocopy of the ID in your paper file. The website stores only the ID type and its last 4 digits — never the full Aadhaar number or a scan.</p>
    <Consent v={v} set={set} />
  </div>
}

/** Consent: the student agrees (a parent, if the student is under 18). Needed before the form is saved. */
export function Consent({ v, set }: { v: AdmissionInput; set: (v: AdmissionInput) => void }) {
  const minor = isMinor(v.dob)
  const by = minor ? 'parent' : 'student'
  const on = !!v.consent_at && v.consent_by === by
  return <label className={'consent' + (on ? ' on' : '')}>
    <input type="checkbox" className="consent-ck" checked={on} onChange={e => set({ ...v, consent_at: e.target.checked ? new Date().toISOString() : null, consent_by: e.target.checked ? by : null })} />
    <span><b>{minor ? 'Parent / guardian agrees' : 'Student agrees'}</b> — {CONSENT_TEXT}
      {minor && <small className="warn-txt"> Student is under 18: a parent must agree and sign the printed form.</small>}
      {!on && v.consent_at && <small className="warn-txt"> Date of birth changed — please tick again.</small>}</span>
  </label>
}
export const consentOk = (v: AdmissionInput) => !!v.consent_at && v.consent_by === (isMinor(v.dob) ? 'parent' : 'student')

/** Save the admission form (and upload the photo) for a student. */
export async function storeAdmission(v: AdmissionInput & { id?: number }, photo: Blob | null): Promise<Admission> {
  let path = v.photo ?? null
  if (photo) path = await uploadStudentPhoto(photo, v.photo)
  return saveAdmission({ ...v, photo: path })
}

// ---------------------------------------------------------------- printing
function printHtml(html: string) {
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(f)
  const d = f.contentDocument!; d.open(); d.write(html); d.close()
  const imgs = Promise.all([...d.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r })))
  Promise.race([imgs, new Promise(r => setTimeout(r, 2500))]).then(() => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000) })
}
const head = (info: SiteInfo) => `<div class="top"><img src="${location.origin}/brand/key128.png" alt=""><div><b>${BRAND}</b><small>${esc([info.address, info.phone && 'Ph: ' + info.phone].filter(Boolean).join(' · ') || 'Bhilai, Chhattisgarh')}</small></div>`
export async function printAdmission(a: Admission, info: SiteInfo, login?: { username: string }) {
  const img = await photoData(a.photo)
  const row = (k: string, v: unknown) => `<tr><td class="k">${k}</td><td>${esc(v) || '&nbsp;'}</td></tr>`
  printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Admission ${esc(a.adm_no)}</title><style>
@page { size: A4; margin: 14mm; } * { box-sizing: border-box; } body { font-family: Arial, sans-serif; color: #111; margin: 0; font-size: 11pt; }
.top { display: flex; gap: 12px; align-items: center; border-bottom: 2px solid #312e81; padding-bottom: 10px; } .top img { width: 52px; height: 52px; border-radius: 10px; }
.top b { display: block; font-size: 17pt; color: #1e1b4b; } .top small { color: #444; font-size: 9.5pt; }
h1 { text-align: center; font-size: 14pt; letter-spacing: 3px; margin: 14px 0 4px; color: #312e81; } .no { text-align: center; font-size: 10.5pt; margin-bottom: 12px; }
.wrap { display: flex; gap: 16px; align-items: flex-start; } table { flex: 1; border-collapse: collapse; } td { border: 1px solid #bbb; padding: 7px 9px; vertical-align: top; } td.k { width: 34%; background: #f3f4fb; color: #333; }
.ph { width: 35mm; height: 45mm; border: 1px solid #999; display: grid; place-items: center; color: #999; font-size: 9pt; text-align: center; flex: none; overflow: hidden; } .ph img { width: 100%; height: 100%; object-fit: cover; }
.decl { margin-top: 16px; font-size: 10pt; line-height: 1.5; } .sign { display: flex; justify-content: space-between; margin-top: 46px; font-size: 10pt; } .sign div { border-top: 1px solid #333; width: 30%; text-align: center; padding-top: 4px; }
.office { margin-top: 22px; border: 1px dashed #999; padding: 8px 10px; font-size: 9.5pt; color: #333; }
</style></head><body>${head(info)}</div>
<h1>ADMISSION FORM</h1><div class="no">Admission no. <b>${esc(a.adm_no)}</b> · Date ${fmtDate(a.admission_date)}</div>
<div class="wrap"><table>
${row('Student name', a.full_name)}${row("Father's name", a.father_name)}${a.mother_name ? row("Mother's name", a.mother_name) : ''}
${row('Date of birth', a.dob ? `${fmtDate(a.dob)}${age(a.dob) ? ' (' + age(a.dob) + ')' : ''}` : '')}${row('Gender', a.gender)}
${row('Mobile', [a.phone, a.alt_phone].filter(Boolean).join(' · '))}${row('Address', a.address)}${row('Education', a.education)}
${row('Course', a.course)}${row('Batch', a.batch)}${row('Preparing for', a.exam)}${row('ID seen', a.id_type ? `${a.id_type}${a.id_last4 ? ' — ending ' + a.id_last4 : ''}` : '')}
${login ? row('Website username', login.username) : ''}${a.notes ? row('Notes', a.notes) : ''}
</table><div class="ph">${img ? `<img src="${img}" alt="">` : 'Paste<br>passport<br>photo'}</div></div>
<p class="decl">I will follow the rules of the institute, attend my batch on time and pay the fees on time. The details above are correct.</p>
<p class="decl"><b>Consent${isMinor(a.dob) ? ' (student under 18 — parent / guardian)' : ''}:</b> ${esc(CONSENT_TEXT)}${a.consent_at ? ` <i>Agreed by the ${a.consent_by === 'parent' ? 'parent' : 'student'} on ${fmtDate(a.consent_at.slice(0, 10))}.</i>` : ''}</p>
<div class="sign"><div>Student</div><div>${isMinor(a.dob) ? '<b>Parent / guardian (required)</b>' : 'Parent / guardian'}</div><div>For ${BRAND}</div></div>
<div class="office">For office use: ID photocopy kept ☐ &nbsp; Fees receipt no. ____________ &nbsp; Login given ☐</div>
</body></html>`)
}
export function printLoginSlip(s: { name: string; username: string; password: string; batch?: string; timing?: string }, info: SiteInfo) {
  const slip = `<div class="slip">${head(info)}</div>
<h2>Your typing practice login</h2>
<table><tr><td class="k">Name</td><td><b>${esc(s.name)}</b></td></tr><tr><td class="k">Website</td><td><b>${esc(SITE.replace('https://', ''))}</b></td></tr>
<tr><td class="k">Username</td><td class="big">${esc(s.username)}</td></tr><tr><td class="k">Password</td><td class="big">${esc(s.password)}</td></tr>
${s.batch ? `<tr><td class="k">Batch</td><td>${esc(s.batch)}${s.timing ? ' · ' + esc(s.timing) : ''}</td></tr>` : ''}</table>
<p class="tip">Open the website → <b>Login</b>. First read <b>How to start</b>. Keep this slip safe — do not share your password. You can change it in Settings.</p></div>`
  printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Login slip</title><style>
@page { size: A4; margin: 12mm; } * { box-sizing: border-box; } body { font-family: Arial, sans-serif; color: #111; margin: 0; }
.slip { border: 2px solid #312e81; border-radius: 12px; padding: 14px 18px; width: 125mm; margin-bottom: 14mm; }
.top { display: flex; gap: 10px; align-items: center; border-bottom: 1px solid #ccd; padding-bottom: 8px; } .top img { width: 38px; height: 38px; border-radius: 8px; }
.top b { display: block; font-size: 12.5pt; color: #1e1b4b; } .top small { font-size: 8pt; color: #555; }
h2 { font-size: 11pt; margin: 10px 0 6px; color: #312e81; } table { width: 100%; border-collapse: collapse; font-size: 10.5pt; } td { padding: 5px 6px; border-bottom: 1px solid #eee; } td.k { width: 30%; color: #555; }
td.big { font: 700 14pt 'Courier New', monospace; letter-spacing: 1px; } .tip { font-size: 8.5pt; color: #444; margin: 8px 0 0; line-height: 1.4; }
.cut { border-top: 1px dashed #999; width: 125mm; margin: -7mm 0 7mm; font-size: 8pt; color: #999; text-align: center; }
</style></head><body>${slip}<div class="cut">✂ cut here — copy for the office</div>${slip.replace('Your typing practice login', 'Login given (office copy)')}</body></html>`)
}

// ---------------------------------------------------------------- Admin → Admissions
export function AdmissionsPanel({ onOpen, onAdmit }: { onOpen: (userId: string, edit?: boolean) => void; onAdmit: (e: Enquiry) => void }) {
  const [view, setView] = useState<'enq' | 'adm'>('enq')
  return <>
    <div className="seg adm-seg" role="tablist">
      <button className={view === 'enq' ? 'on' : ''} onClick={() => setView('enq')}><Icon name="phone" size={13} />Enquiries</button>
      <button className={view === 'adm' ? 'on' : ''} onClick={() => setView('adm')}><Icon name="idcard" size={13} />Admission forms</button>
    </div>
    {view === 'enq' ? <Enquiries onAdmit={onAdmit} /> : <AdmissionList onOpen={onOpen} />}
  </>
}

const EMPTY_ENQ = { name: '', phone: '', course: '', batch_pref: '', source: 'Walk-in', note: '', follow_up: '' as string | null }
function Enquiries({ onAdmit }: { onAdmit: (e: Enquiry) => void }) {
  const info = useSiteInfo()
  const batches = batchesOf(info)
  const [list, setList] = useState<Enquiry[] | null>(null)
  const [f, setF] = useState({ ...EMPTY_ENQ })
  const [show, setShow] = useState<'open' | 'joined' | 'not-interested' | 'all'>('open')
  const [msg, setMsg] = useState('')
  const load = () => listEnquiries().then(setList).catch(e => setMsg('✖ ' + (e as Error).message))
  useEffect(() => { load() }, [])
  const today = todayIST()
  const rows = useMemo(() => (list ?? []).filter(e => show === 'all' || (show === 'open' ? e.status === 'new' || e.status === 'follow-up' : e.status === show))
    .sort((a, b) => show === 'open' ? (a.follow_up ?? '9999').localeCompare(b.follow_up ?? '9999') || b.created_at.localeCompare(a.created_at) : 0), [list, show])
  const pg = usePaged(rows, 20, show)
  const due = (list ?? []).filter(e => (e.status === 'new' || e.status === 'follow-up') && e.follow_up && e.follow_up <= today).length
  const add = async () => {
    try { await saveEnquiry({ ...f, status: f.follow_up ? 'follow-up' : 'new' }); setF({ ...EMPTY_ENQ }); setMsg(`✔ Enquiry saved — ${f.name}.`); load() } catch (e) { setMsg('✖ ' + (e as Error).message) }
  }
  const setStatus = async (e: Enquiry, status: EnqStatus, follow_up = e.follow_up) => { await saveEnquiry({ ...e, status, follow_up }); load() }
  const wa = (e: Enquiry) => `https://wa.me/${waNo(e.phone)}?text=${encodeURIComponent(`Namaste ${e.name}, this is Karan from ${BRAND}. You had asked about ${e.course || 'our typing classes'}. Fees: ${plansOf(info).map(p => `${p.name} ${rupees(p.fee)}`).join(', ')} a month. New batches are open — would you like to come for a free demo class?`)}`
  return <>
    <div className="panel">
      <h2 className="h-sub"><Icon name="phone" size={16} />New enquiry</h2>
      <div className="form-grid">
        <label><span>Name</span><input className="inp enq-name" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
        <label><span>Phone</span><input className="inp" inputMode="tel" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
        <label><span>Course</span><select className="inp" value={f.course} onChange={e => setF({ ...f, course: e.target.value })}><option value="">—</option>{plansOf(info).map(c => <option key={c.key} value={c.name}>{c.name} — {rupees(c.fee)} / month</option>)}</select></label>
        <label><span>Batch wanted</span><select className="inp" value={f.batch_pref} onChange={e => setF({ ...f, batch_pref: e.target.value })}><option value="">Any</option>{batches.map(b => <option key={b.id} value={b.name}>{b.name} · {batchLabel(b)}</option>)}<option>Morning</option><option>Afternoon</option><option>Evening</option></select></label>
        <label><span>Came from</span><select className="inp" value={f.source} onChange={e => setF({ ...f, source: e.target.value })}>{SOURCES.map(s => <option key={s}>{s}</option>)}</select></label>
        <label><span>Call back on</span><input className="inp" type="date" min={today} value={f.follow_up ?? ''} onChange={e => setF({ ...f, follow_up: e.target.value })} /></label>
        <label className="wide"><span>Note</span><input className="inp" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} placeholder="e.g. wants evening batch, asked about fees" /></label>
      </div>
      <div className="row gap wrap"><button className="btn primary" disabled={!f.name.trim()} onClick={add}><Icon name="check" size={13} />Save enquiry</button>{msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}</div>
    </div>
    <div className="panel">
      <div className="row between wrap gap"><h2 className="h-sub"><Icon name="list" size={16} />Enquiries {due > 0 && <span className="tag bad">{due} to call today</span>}</h2>
        <div className="seg">{([['open', 'Open'], ['joined', 'Joined'], ['not-interested', 'Not interested'], ['all', 'All']] as const).map(([k, l]) => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>)}</div></div>
      {!list ? <p className="muted">Loading…</p> : !rows.length ? <p className="muted">No enquiries here.</p> : <>
        <table className="tbl enq-tbl"><thead><tr><th>Name</th><th>Course</th><th>Came</th><th>Call back</th><th /></tr></thead>
          <tbody>{pg.items.map(e => { const late = (e.status === 'new' || e.status === 'follow-up') && !!e.follow_up && e.follow_up <= today
            return <tr key={e.id} className={late ? 'late' : ''}>
              <td><b>{e.name}</b><div className="muted small">{e.phone}{e.batch_pref && ` · ${e.batch_pref}`}</div>{e.note && <div className="small">{e.note}</div>}</td>
              <td>{e.course || '—'}<div className="muted small">{e.source}</div></td>
              <td className="small">{fmtDate(e.created_at.slice(0, 10))}</td>
              <td>{e.status === 'joined' ? <span className="tag ok">Joined</span> : e.status === 'not-interested' ? <span className="tag">Not interested</span>
                : <input className="inp inp-sm" type="date" value={e.follow_up ?? ''} onChange={x => setStatus(e, 'follow-up', x.target.value || null)} title="Call back on" />}{late && <div className="bad-txt small">Call today</div>}</td>
              <td className="row gap wrap enq-act" style={{ justifyContent: 'flex-end' }}>
                {e.phone && <a className="btn sm" href={wa(e)} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={13} />WhatsApp</a>}
                {e.phone && <a className="btn sm ghost" href={`tel:${e.phone}`}><Icon name="phone" size={12} />Call</a>}
                {e.status !== 'joined' && <button className="btn sm primary" onClick={() => onAdmit(e)}><Icon name="adduser" size={12} />Admit</button>}
                {(e.status === 'new' || e.status === 'follow-up') && <button className="btn sm ghost" onClick={() => setStatus(e, 'not-interested')}>Not interested</button>}
                {e.status === 'not-interested' && <button className="btn sm ghost" onClick={() => setStatus(e, 'follow-up')}>Re-open</button>}
                <button className="btn sm ghost icon-btn danger" title="Delete" onClick={async () => { if (confirm(`Delete the enquiry of ${e.name}?`)) { await deleteEnquiry(e.id); load() } }}><Icon name="trash" size={12} /></button>
              </td></tr> })}</tbody></table>
        <Pager page={pg.page} pages={pg.pages} total={pg.total} onPage={pg.setPage} label="enquiries" /></>}
    </div>
  </>
}

function AdmissionList({ onOpen }: { onOpen: (userId: string, edit?: boolean) => void }) {
  const info = useSiteInfo()
  const [list, setList] = useState<Admission[] | null>(null)
  const [editing, setEditing] = useState<Admission | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState('')
  const [q, setQ] = useState('')
  useEffect(() => { listAdmissions().then(setList).catch(() => setList([])) }, [])
  const rows = useMemo(() => (list ?? []).filter(a => !q || [a.full_name, a.adm_no, a.father_name, a.phone].join(' ').toLowerCase().includes(q.toLowerCase())), [list, q])
  const pg = usePaged(rows, 25, q)
  if (editing) return <div className="panel adm-card-panel">
    <div className="row between wrap gap"><h2 className="h-sub"><Icon name="idcard" size={16} />Edit admission form — {editing.adm_no}</h2>
      <button className="btn sm ghost" onClick={() => { setEditing(null); setPhoto(null) }}><Icon name="back" size={12} />Back to the list</button></div>
    <AdmissionFields v={editing} set={v => setEditing({ ...editing, ...v })} photo={photo} setPhoto={setPhoto} />
    {msg && <p className="bad-txt">{msg}</p>}
    <div className="row gap"><button className="btn primary" disabled={busy || !consentOk(editing)} onClick={async () => {
      setBusy(true); setMsg('')
      try { const saved = await storeAdmission(editing, photo); setList(l => l?.map(x => x.id === saved.id ? saved : x) ?? l); setEditing(null); setPhoto(null) }
      catch (e) { setMsg('✖ ' + (e as Error).message) } finally { setBusy(false) }
    }}><Icon name="check" size={13} />{busy ? 'Saving…' : 'Save admission form'}</button>
      <button className="btn ghost" onClick={() => { setEditing(null); setPhoto(null) }}>Cancel</button></div>
  </div>
  return <div className="panel">
    <div className="row between wrap gap"><h2 className="h-sub"><Icon name="idcard" size={16} />Admission forms ({list?.length ?? 0})</h2>
      <input className="inp search" placeholder="Search name, admission no., phone" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 260 }} /></div>
    <p className="muted small">New admissions are made from <b>Add student</b> (or <b>Admit</b> on an enquiry). Each one gets a number like KTCI-ADM-2027-001.</p>
    {!list ? <p className="muted">Loading…</p> : !rows.length ? <p className="muted">No admission forms yet.</p> : <>
      <table className="tbl adm-tbl"><thead><tr><th /><th>Student</th><th>Admission</th><th>Course · batch</th><th /></tr></thead>
        <tbody>{pg.items.map(a => <tr key={a.id}>
          <td style={{ width: 52 }}><StudentPhoto path={a.photo} size={38} name={a.full_name} /></td>
          <td>{a.user_id ? <button className="link" onClick={() => onOpen(a.user_id!)}><b>{a.full_name}</b></button> : <b>{a.full_name}</b>}<div className="muted small">{a.father_name && `S/D/o ${a.father_name} · `}{a.phone}</div>{!a.user_id && <span className="tag">no login</span>}</td>
          <td><code>{a.adm_no}</code><div className="muted small">{fmtDate(a.admission_date)}</div></td>
          <td>{a.course || '—'}<div className="muted small">{a.batch}</div></td>
          <td><div className="row gap adm-row-btns">
            <button className="btn sm primary" onClick={() => a.user_id ? onOpen(a.user_id, true) : setEditing({ ...a })}><Icon name="edit" size={12} />Edit</button>
            <button className="btn sm ghost" onClick={() => printAdmission(a, info)}><Icon name="print" size={12} />Print</button>
            {!a.user_id && <button className="btn sm ghost danger" onClick={async () => { if (confirm(`Delete the admission form of ${a.full_name}? (There is no login for this form.)`)) { await deleteAdmission(a); setList(l => l?.filter(x => x.id !== a.id) ?? l) } }}><Icon name="trash" size={12} /></button>}
          </div></td></tr>)}</tbody></table>
      <Pager page={pg.page} pages={pg.pages} total={pg.total} onPage={pg.setPage} label="admissions" /></>}
  </div>
}

/** On a student's page: their admission form — view, edit, print, and print the login slip. */
export function AdmissionCard({ userId, student, startEdit = false }: { userId: string; student: { full_name: string; username: string; batch: string; phone: string }; startEdit?: boolean }) {
  const info = useSiteInfo()
  const vaultOpen = useVault()
  const [a, setA] = useState<Admission | null | undefined>(undefined)
  const [edit, setEdit] = useState<AdmissionInput & { id?: number } | null>(null)
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { admissionOf(userId).then(x => {
    setA(x)
    if (startEdit) { setEdit(x ? { ...x } : { ...EMPTY_ADMISSION, full_name: student.full_name, phone: student.phone, batch: student.batch, admission_date: todayIST() }); setTimeout(() => document.getElementById('adm-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80) }
  }).catch(() => setA(null)) }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  const timing = (() => { const b = batchesOf(info).find(x => x.name === student.batch); return b ? batchLabel(b) : '' })()
  const slip = async () => {
    setMsg('')
    const s = await readSecret(userId).catch(() => null)
    if (!s?.password) { setMsg('✖ The password is not saved (or passwords are locked). Unlock passwords, or set a new password above, then print.'); return }
    printLoginSlip({ name: student.full_name, username: student.username, password: s.password, batch: student.batch, timing }, info)
  }
  const save = async () => {
    if (!edit) return
    setBusy(true); setMsg('')
    try {
      const saved = await storeAdmission({ ...edit, user_id: userId, full_name: edit.full_name || student.full_name, phone: edit.phone || student.phone, batch: edit.batch || student.batch }, photo)
      setA(saved); setEdit(null); setPhoto(null); setMsg(`✔ Admission form saved — ${saved.adm_no}.`)
    } catch (e) { setMsg('✖ ' + (e as Error).message) } finally { setBusy(false) }
  }
  if (a === undefined) return null
  return <div className="panel adm-card-panel" id="adm-card">
    <div className="row between wrap gap"><h2 className="h-sub"><Icon name="idcard" size={16} />Admission form</h2>
      <div className="row gap wrap">
        {a && !edit && <button className="btn sm" onClick={() => printAdmission(a, info, { username: student.username })}><Icon name="print" size={12} />Print form</button>}
        <button className="btn sm" onClick={slip} disabled={!vaultOpen} title={vaultOpen ? '' : 'Unlock passwords first'}><Icon name="print" size={12} />Print login slip</button>
        {!edit && <button className="btn sm primary" onClick={() => { setEdit(a ? { ...a } : { ...EMPTY_ADMISSION, full_name: student.full_name, phone: student.phone, batch: student.batch, admission_date: todayIST() }); setPhoto(null) }}><Icon name="edit" size={12} />{a ? 'Edit details & photo' : 'Fill admission form'}</button>}
      </div></div>
    {!vaultOpen && <p className="muted small"><Icon name="lock" size={11} /> To print the login slip, unlock passwords (PIN) in the Password box above.</p>}
    {edit ? <>
      <AdmissionFields v={edit} set={v => setEdit({ ...edit, ...v })} photo={photo} setPhoto={setPhoto} />
      <div className="row gap"><button className="btn primary" disabled={busy || !consentOk(edit)} title={consentOk(edit) ? '' : 'Tick the consent box first'} onClick={save}><Icon name="check" size={13} />{busy ? 'Saving…' : 'Save admission form'}</button><button className="btn ghost" onClick={() => { setEdit(null); setPhoto(null) }}>Cancel</button>
        {a && <button className="btn ghost danger" onClick={async () => { if (confirm('Delete this admission form and photo? The login stays.')) { await deleteAdmission(a); setA(null); setEdit(null); setMsg('✔ Admission form deleted.') } }}><Icon name="trash" size={12} />Delete form</button>}</div>
    </> : a ? <div className="adm-view">
      <StudentPhoto path={a.photo} size={84} name={a.full_name} />
      <dl>
        <dt>Admission no.</dt><dd><code>{a.adm_no}</code> · {fmtDate(a.admission_date)}</dd>
        {a.father_name && <><dt>Father</dt><dd>{a.father_name}</dd></>}
        {a.dob && <><dt>Date of birth</dt><dd>{fmtDate(a.dob)} {age(a.dob) && <span className="muted">({age(a.dob)})</span>}</dd></>}
        {(a.phone || a.alt_phone) && <><dt>Phone</dt><dd>{[a.phone, a.alt_phone].filter(Boolean).join(' · ')}</dd></>}
        {a.address && <><dt>Address</dt><dd>{a.address}</dd></>}
        {(a.course || a.exam) && <><dt>Course</dt><dd>{a.course}{a.exam && ` · for ${a.exam}`}</dd></>}
        {a.education && <><dt>Education</dt><dd>{a.education}</dd></>}
        {a.id_type && <><dt>ID seen</dt><dd>{a.id_type}{a.id_last4 && ` — ending ${a.id_last4}`}</dd></>}
        <dt>Consent</dt><dd>{a.consent_at ? <span className="ok-txt">✔ by the {a.consent_by} · {fmtDate(a.consent_at.slice(0, 10))}</span> : <span className="warn-txt">Not recorded — press Edit and tick it</span>}</dd>
      </dl>
    </div> : <p className="muted">No admission form yet for this student.</p>}
    {msg && <p className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</p>}
  </div>
}
