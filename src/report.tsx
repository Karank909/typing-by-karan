import { useMemo, useState } from 'react'
import { Icon } from './components/ui'
import { sealSvg } from './bills'
import { BRAND } from './site'
import { useSiteInfo, type SiteInfo } from './lib/cloud'
import { dayKey, countsForSpeed } from './lib/unlock'
import type { Lang, ProfileData } from './lib/store'

/** Monthly progress report for parents: speed, accuracy and practice of one month, as a picture for WhatsApp or a print. */
const LNAME: Record<Lang, string> = { hi: 'Hindi (Kruti Dev)', rg: 'Hindi (Remington)', en: 'English' }
const MON = (ym: string) => new Date(ym + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const prevMonth = (ym: string) => { const d = new Date(ym + '-01T00:00:00'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7) }
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!))

export interface LangMonth { lang: Lang; tests: number; minutes: number; avgWpm: number; bestWpm: number; acc: number; firstWpm: number; lastWpm: number; prevAvg: number }
export interface MonthReport { month: string; days: number; minutes: number; tests: number; langs: LangMonth[]; lessons: number }

/** Totals per day and language for a month, from full results and from archived day summaries. */
function dayRows(p: ProfileData, ym: string) {
  const rows: { d: string; l: Lang; t: number; s: number; sn: number; sa: number; b: number; x: number }[] = []
  for (const r of p.results) {
    const d = dayKey(r.date); if (!d.startsWith(ym)) continue
    { const f = countsForSpeed(r); rows.push({ d, l: r.lang, t: 1, s: r.stats.seconds, sn: f ? r.stats.netWpm : 0, sa: r.stats.accuracy, b: f ? r.stats.netWpm : 0, x: f ? 0 : 1 }) }
  }
  for (const a of p.archive ?? []) if (a.d.startsWith(ym)) rows.push({ d: a.d, l: a.l, t: a.t, s: a.s, sn: a.sn, sa: a.sa, b: a.b, x: 0 })
  return rows
}
export function monthReport(p: ProfileData, ym: string): MonthReport {
  const rows = dayRows(p, ym), prev = dayRows(p, prevMonth(ym))
  const langs: LangMonth[] = []
  for (const lang of ['hi', 'rg', 'en'] as Lang[]) {
    const rs = rows.filter(r => r.l === lang).sort((a, b) => a.d.localeCompare(b.d))
    const t = rs.reduce((n, r) => n + r.t, 0); if (!t) continue
    const avg = (xs: typeof rs) => { const n = xs.reduce((a, r) => a + r.t - r.x, 0); return n > 0 ? Math.round(xs.reduce((a, r) => a + r.sn, 0) / n) : 0 }
    const days = [...new Set(rs.map(r => r.d))], k = Math.max(1, Math.min(3, Math.floor(days.length / 3)))
    const pv = prev.filter(r => r.l === lang)
    langs.push({ lang, tests: t, minutes: Math.round(rs.reduce((n, r) => n + r.s, 0) / 60), avgWpm: avg(rs), bestWpm: Math.round(Math.max(...rs.map(r => r.b))),
      acc: Math.round(rs.reduce((n, r) => n + r.sa, 0) / t), firstWpm: avg(rs.filter(r => days.slice(0, k).includes(r.d))), lastWpm: avg(rs.filter(r => days.slice(-k).includes(r.d))), prevAvg: avg(pv) })
  }
  const lessons = (p.passed ?? []).length
  return { month: ym, days: new Set(rows.map(r => r.d)).size, minutes: langs.reduce((n, l) => n + l.minutes, 0), tests: langs.reduce((n, l) => n + l.tests, 0), langs, lessons }
}

function remark(r: MonthReport) {
  if (!r.tests) return 'No practice was recorded this month. Regular daily practice is the key to speed.'
  const up = r.langs.some(l => l.lastWpm > l.firstWpm + 1 || (l.prevAvg && l.avgWpm > l.prevAvg + 1))
  const reg = r.days >= 18 ? 'Very regular practice' : r.days >= 10 ? 'Good, regular practice' : 'Practice was irregular'
  return `${reg} (${r.days} days this month). ${up ? 'Speed is improving.' : 'Speed is steady — more daily practice will increase it.'} ${r.langs.some(l => l.acc < 90) ? 'Focus on accuracy: type carefully before typing fast.' : 'Accuracy is good.'}`
}

const CSS = `.rp{position:relative;width:820px;padding:26px 30px;background:#fff;color:#111;font-family:Arial,sans-serif;box-sizing:border-box;border:2px solid #312e81;border-radius:14px}
.rp .top{display:flex;gap:12px;align-items:center;border-bottom:2px solid #312e81;padding-bottom:10px}.rp .top img{width:50px;height:50px;border-radius:10px}
.rp .top b{display:block;font-size:21px;color:#1e1b4b}.rp .top small{color:#555;font-size:12px}
.rp h1{margin:14px 0 2px;font-size:19px;letter-spacing:2px;color:#312e81;text-align:center}.rp .sub{text-align:center;font-size:14px;color:#333;margin-bottom:14px}
.rp .who{display:flex;justify-content:space-between;font-size:14px;margin-bottom:12px}
.rp .tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}.rp .tile{border:1px solid #c7c9e8;border-radius:10px;padding:10px;text-align:center;background:#f6f7fd}
.rp .tile b{display:block;font-size:24px;color:#1e1b4b}.rp .tile span{font-size:12px;color:#444}
.rp table{width:100%;border-collapse:collapse;font-size:14px}.rp th,.rp td{border:1px solid #c9c9d6;padding:8px;text-align:center}.rp th{background:#eef0fb;color:#1e1b4b;font-size:12.5px}.rp td:first-child{text-align:left;font-weight:700}
.rp .up{color:#15803d;font-weight:700}.rp .down{color:#b91c1c;font-weight:700}
.rp .rem{margin-top:14px;padding:10px 12px;background:#fffbea;border:1px solid #f3d98b;border-radius:8px;font-size:14px;line-height:1.45}
.rp .foot{display:flex;justify-content:space-between;align-items:flex-end;margin-top:16px;font-size:12px;color:#555}.rp .sign{border-top:1px solid #333;padding-top:4px;width:200px;text-align:center;color:#111}
.rp .seal{margin:-30px 0 -14px auto;padding-right:24px;opacity:.9}`

export function reportHtml(r: MonthReport, s: { full_name: string; batch: string; username: string }, info: SiteInfo, logo = `${location.origin}/brand/key128.png`) {
  const trend = (a: number, b: number) => !a || !b ? '—' : b > a ? `<span class="up">▲ ${b - a}</span>` : b < a ? `<span class="down">▼ ${a - b}</span>` : '='
  const rows = r.langs.map(l => `<tr><td>${LNAME[l.lang]}</td><td>${l.tests}</td><td>${l.minutes} min</td><td><b>${l.avgWpm}</b></td><td>${l.bestWpm}</td><td>${l.acc}%</td><td>${l.firstWpm} → ${l.lastWpm} ${trend(l.firstWpm, l.lastWpm)}</td><td>${l.prevAvg ? `${l.prevAvg} → ${l.avgWpm} ${trend(l.prevAvg, l.avgWpm)}` : '—'}</td></tr>`).join('')
  return `<div class="rp"><style>${CSS}</style>
<div class="top"><img src="${logo}" alt=""><div><b>${esc(BRAND)}</b><small>${esc([info.address, info.phone && 'Ph: ' + info.phone].filter(Boolean).join(' · ') || 'Bhilai, Chhattisgarh')}</small></div></div>
<h1>MONTHLY PROGRESS REPORT</h1><div class="sub">${MON(r.month)}</div>
<div class="who"><span>Student: <b>${esc(s.full_name)}</b></span><span>Batch: <b>${esc(s.batch || '—')}</b></span><span>Username: ${esc(s.username)}</span></div>
<div class="tiles"><div class="tile"><b>${r.days}</b><span>days practised</span></div><div class="tile"><b>${Math.round(r.minutes / 6) / 10} h</b><span>typing time</span></div>
<div class="tile"><b>${r.tests}</b><span>tests &amp; lessons</span></div><div class="tile"><b>${r.lessons}</b><span>lessons passed (total)</span></div></div>
${r.langs.length ? `<table><tr><th>Course</th><th>Tests</th><th>Time</th><th>Avg speed (WPM)</th><th>Best</th><th>Accuracy</th><th>Start → end of month</th><th>Last month → this month</th></tr>${rows}</table>` : ''}
<div class="rem"><b>Teacher's remark:</b> ${esc(remark(r))}</div>
<div class="foot"><span>WPM = correct words per minute (net speed).<br>Generated ${new Date().toLocaleDateString('en-IN')}</span><span class="seal">${sealSvg(100)}</span><span class="sign">Karan (Teacher)</span></div></div>`
}

async function toPng(html: string): Promise<Blob> {
  const logo = await fetch('/brand/key128.png').then(r => r.blob()).then(b => new Promise<string>(res => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.readAsDataURL(b) })).catch(() => '')
  const box = document.createElement('div'); box.style.cssText = 'position:fixed;left:-10000px;top:0'; box.innerHTML = html.replace(`${location.origin}/brand/key128.png`, logo); document.body.appendChild(box)
  const W = 820, H = Math.ceil((box.firstElementChild as HTMLElement).getBoundingClientRect().height) + 2, SCALE = 2
  const xhtml = new XMLSerializer().serializeToString(box.firstElementChild!); box.remove()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xhtml}</foreignObject></svg>`
  const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode()
  const c = document.createElement('canvas'); c.width = W * SCALE; c.height = H * SCALE
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
  // trim the white space under the card (text can render a little shorter inside the picture)
  const px = g.getImageData(0, 0, c.width, c.height).data
  let bottom = c.height - 1
  for (; bottom > 0; bottom--) { let white = true; for (let x = 0; x < c.width; x += 4) { const i = (bottom * c.width + x) * 4; if (px[i] < 245 || px[i + 1] < 245 || px[i + 2] < 245) { white = false; break } } if (!white) break }
  const out = document.createElement('canvas'); out.width = c.width; out.height = Math.min(c.height, bottom + 12)
  out.getContext('2d')!.drawImage(c, 0, 0); return await new Promise((res, rej) => out.toBlob(b => b ? res(b) : rej(new Error('Could not make the picture')), 'image/png'))
}
const waNum = (ph?: string) => { const d = (ph ?? '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d }

export function MonthlyReport({ data, s }: { data: ProfileData; s: { full_name: string; batch: string; username: string; phone: string } }) {
  const info = useSiteInfo()
  const months = useMemo(() => {
    const set = new Set<string>([new Date().toISOString().slice(0, 7)])
    for (const r of data.results) set.add(dayKey(r.date).slice(0, 7)); for (const a of data.archive ?? []) set.add(a.d.slice(0, 7))
    return [...set].sort().reverse()
  }, [data])
  const [ym, setYm] = useState(months[0])
  const [msg, setMsg] = useState(''); const [busy, setBusy] = useState(false)
  const r = useMemo(() => monthReport(data, ym), [data, ym])
  const html = reportHtml(r, s, info)
  const name = `Progress ${s.full_name} ${ym}.png`
  const text = [`*${BRAND}*`, `Monthly progress — ${s.full_name}, ${MON(ym)}`, `Practised ${r.days} days, ${r.tests} tests.`,
    ...r.langs.map(l => `${LNAME[l.lang]}: ${l.avgWpm} WPM (best ${l.bestWpm}), accuracy ${l.acc}%`)].join('\n')
  const pic = async (send: boolean) => {
    setBusy(true); setMsg('')
    try {
      const b = await toPng(html), file = new File([b], name, { type: 'image/png' })
      if (send && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }).catch(() => {}); return }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
      if (send) { window.open(`https://wa.me/${waNum(s.phone)}?text=${encodeURIComponent(text)}`, '_blank'); setMsg('Picture saved — attach it in WhatsApp.') }
    } catch (e) { setMsg('✖ ' + (e as Error).message) } finally { setBusy(false) }
  }
  const print = () => {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f)
    const d = f.contentDocument!; d.open(); d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:A4;margin:12mm}body{margin:0}</style></head><body>${html}</body></html>`); d.close()
    setTimeout(() => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000) }, 600)
  }
  return <div className="panel report-panel">
    <div className="row between wrap gap"><h2 className="h-sub"><Icon name="award" size={16} />Monthly report for parents</h2>
      <div className="row gap wrap">
        <select className="inp report-month" style={{ width: 'auto' }} value={ym} onChange={e => setYm(e.target.value)}>{months.map(m => <option key={m} value={m}>{MON(m)}</option>)}</select>
        <button className="btn sm ghost" onClick={print}><Icon name="print" size={12} />Print</button>
        <button className="btn sm ghost" disabled={busy} onClick={() => pic(false)}><Icon name="image" size={12} />Picture</button>
        <button className="btn sm ghost rc-wa" disabled={busy} onClick={() => pic(true)}><Icon name="whatsapp" size={13} />Send</button></div></div>
    {msg && <p className={msg.startsWith('✖') ? 'bad-txt small' : 'muted small'}>{msg}</p>}
    <div className="report-prev"><div dangerouslySetInnerHTML={{ __html: html }} /></div>
  </div>
}
