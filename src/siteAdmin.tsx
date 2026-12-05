import { useEffect, useState } from 'react'
import { fetchSiteInfo, saveSiteInfo, plansOf, type SiteInfo, type Plan } from './lib/cloud'
import { COURSES } from './site'
import { Icon } from './components/ui'

/** Admin → Institute info: what the public website shows (contact, timings, fees, about). */
export function SiteInfoPanel() {
  const [d, setD] = useState<SiteInfo | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { fetchSiteInfo().then(setD).catch(e => setMsg('✖ ' + (e as Error).message)) }, [])
  if (!d) return <div className="panel"><p className="muted">{msg || 'Loading…'}</p></div>
  const set = (k: keyof SiteInfo, v: string) => setD({ ...d, [k]: v })
  const setCourse = (key: string, k: 'show' | 'fee' | 'duration', v: string | boolean) =>
    setD({ ...d, courses: { ...d.courses, [key]: { ...d.courses?.[key], [k]: v } } })
  const setPlan = (key: Plan['key'], patch: Partial<Plan>) => setD({ ...d, plans: plansOf(d).map(p => p.key === key ? { ...p, ...patch } : p) })
  const save = async () => {
    setBusy(true); setMsg('')
    try { await saveSiteInfo(d); setMsg('✔ Saved. The public website shows it now.') } catch (e) { setMsg('✖ ' + (e as Error).message) }
    setBusy(false)
  }
  const F = ({ k, label, ph, area }: { k: keyof SiteInfo; label: string; ph?: string; area?: number }) => (
    <label className="field"><span className="field-label">{label}</span>
      {area ? <textarea className="inp area" rows={area} placeholder={ph} value={(d[k] as string) ?? ''} onChange={e => set(k, e.target.value)} />
        : <input className="inp" placeholder={ph} value={(d[k] as string) ?? ''} onChange={e => set(k, e.target.value)} />}</label>)
  return (
    <div className="panel setup site-admin">
      <h2 className="h-sub"><Icon name="building" size={16} />Institute info — shown on the public website</h2>
      <p className="muted small">Visitors see this on the Home and About pages before logging in. Leave a box empty to hide it. <a href="/#welcome" target="_blank" rel="noreferrer">Open the public website ↗</a> (opens logged out only in a private window)</p>
      <h3 className="h-sub sm">Contact</h3>
      <div className="grid2">
        {F({ k: 'phone', label: 'Phone number', ph: '98xxxxxxxx' })}
        {F({ k: 'whatsapp', label: 'WhatsApp number', ph: '98xxxxxxxx — shows a WhatsApp button' })}
        {F({ k: 'address', label: 'Address', ph: 'Shop no., street, Sector 6, Bhilai' })}
        {F({ k: 'mapUrl', label: 'Google Maps link', ph: 'https://maps.app.goo.gl/…' })}
        {F({ k: 'email', label: 'Email (optional)', ph: 'name@gmail.com' })}
        {F({ k: 'timings', label: 'Timings', ph: '9 AM – 8 PM (shown if left empty)', area: 2 })}
        {F({ k: 'instagram', label: 'Instagram link (optional)', ph: 'https://instagram.com/…' })}
        {F({ k: 'youtube', label: 'YouTube link (optional)', ph: 'https://youtube.com/@…' })}
      </div>
      {F({ k: 'notice', label: 'Top notice on Home page', ph: 'Admissions open · New batch from January 2027' })}
      <h3 className="h-sub sm">Monthly fees</h3>
      <p className="muted small">Used everywhere: the public website, new admissions and when you record a payment (fee × months fills in by itself).</p>
      <div className="plan-rows">
        {plansOf(d).map(pl => <div key={pl.key} className="plan-row">
          <b>{pl.name}</b>
          <label className="inp-pre"><span>₹</span><input className="inp plan-fee" inputMode="numeric" value={pl.fee || ''} onChange={e => setPlan(pl.key, { fee: +e.target.value.replace(/\D/g, '') || 0 })} /><span className="muted small">/ month</span></label>
          <input className="inp" value={pl.covers} onChange={e => setPlan(pl.key, { covers: e.target.value })} placeholder="What it includes" />
        </div>)}
      </div>
      <h3 className="h-sub sm">Course cards — duration (optional; the fee comes from Monthly fees unless you type one)</h3>
      <div className="site-courses">
        {COURSES.map(c => { const ci = d.courses?.[c.key]; return (
          <div key={c.key} className="site-course-row">
            <label className="chk"><input type="checkbox" checked={ci?.show !== false} onChange={e => setCourse(c.key, 'show', e.target.checked)} /> <b>{c.title}</b></label>
            <input className="inp" placeholder="Duration e.g. 3 months" value={ci?.duration ?? ''} onChange={e => setCourse(c.key, 'duration', e.target.value)} />
            <input className="inp" placeholder="Fee — leave empty to use Monthly fees" value={ci?.fee ?? ''} onChange={e => setCourse(c.key, 'fee', e.target.value)} />
          </div>) })}
      </div>
      <h3 className="h-sub sm">Online services (one per line)</h3>
      {F({ k: 'services', label: 'Services list', ph: 'Online forms for government jobs…\nAdmit card and result download…', area: 5 })}
      <h3 className="h-sub sm">About page</h3>
      {F({ k: 'about', label: 'About the institute (one or two lines)', ph: 'A small, focused institute for Hindi and English typing…', area: 3 })}
      {F({ k: 'aboutKaran', label: 'Message from Karan', ph: 'Why you started the institute, your experience…', area: 6 })}
      <div className="row gap wrap sticky-save">
        <button className="btn primary" disabled={busy} onClick={save}><Icon name="check" size={14} />{busy ? 'Saving…' : 'Save'}</button>
        {msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}
      </div>
    </div>
  )
}
