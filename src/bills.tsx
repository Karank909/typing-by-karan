import { useEffect, useMemo, useState } from 'react'
import { adminList, adminFeeList, adminFeeMonths, adminFeeAll, feeInfo, fmtDate, todayIST, useSiteInfo, myPayments, useCloud, type Payment, type StudentRow, type SiteInfo, type FeePage } from './lib/cloud'
import { FeeBadge } from './fees'
import { Icon, Pager, usePaged } from './components/ui'
import { downloadJson } from './lib/safe'

const BRAND = 'Karan Typing & Computer Institute'
const inr = (n: number) => '₹' + n.toLocaleString('en-IN')

/** 1234 → "One Thousand Two Hundred Thirty-Four" (Indian system: thousand, lakh, crore) */
export function inWords(n: number): string {
  n = Math.floor(Math.abs(n))
  if (n === 0) return 'Zero'
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
  const t = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
  const two = (x: number) => x < 20 ? a[x] : t[Math.floor(x / 10)] + (x % 10 ? '-' + a[x % 10] : '')
  const three = (x: number) => (x >= 100 ? a[Math.floor(x / 100)] + ' Hundred' + (x % 100 ? ' ' : '') : '') + (x % 100 ? two(x % 100) : '')
  const parts: string[] = []
  const crore = Math.floor(n / 1e7), lakh = Math.floor(n / 1e5) % 100, thou = Math.floor(n / 1000) % 100, rest = n % 1000
  if (crore) parts.push(three(crore) + ' Crore')
  if (lakh) parts.push(two(lakh) + ' Lakh')
  if (thou) parts.push(two(thou) + ' Thousand')
  if (rest) parts.push(three(rest))
  return parts.join(' ')
}

export interface ReceiptStudent { full_name: string; username: string; batch?: string; phone?: string }
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function printHtml(html: string) {
  const f = document.createElement('iframe')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(f)
  const d = f.contentDocument!; d.open(); d.write(html); d.close()
  const imgs = Promise.all([...d.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r })))
  Promise.race([imgs, new Promise(r => setTimeout(r, 2500))]).then(() => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000) })
}

/** Round institute seal (rubber-stamp look, blue ink), drawn in SVG so it prints sharp at any size. */
export function sealSvg(size = 118) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" style="transform:rotate(-11deg)">
<defs><path id="sT" d="M 17,64 a 43,43 0 1,1 86,0"/><path id="sB" d="M 19,66 a 41,41 0 0,0 82,0"/></defs>
<g fill="none" stroke="#1e40af" opacity=".88"><circle cx="60" cy="60" r="57" stroke-width="2.6"/><circle cx="60" cy="60" r="52.5" stroke-width="1"/><circle cx="60" cy="60" r="31" stroke-width="1.4"/></g>
<g fill="#1e40af" opacity=".88" font-family="Arial, sans-serif" font-weight="700">
<text font-size="8" letter-spacing=".35"><textPath href="#sT" startOffset="50%" text-anchor="middle">KARAN TYPING &amp; COMPUTER</textPath></text>
<text font-size="8" letter-spacing=".9"><textPath href="#sB" startOffset="50%" text-anchor="middle" dominant-baseline="hanging">INSTITUTE · BHILAI</textPath></text>
<text x="7.6" y="64.5" font-size="7.5">★</text><text x="104.6" y="64.5" font-size="7.5">★</text>
<text x="60" y="58" font-size="17" text-anchor="middle">K क</text><text x="60" y="71" font-size="6.4" text-anchor="middle" letter-spacing=".8">(C.G.)</text></g></svg>`
}

/** Printable fee receipt: two copies on one A4 (student copy + office copy, cut along the line), each half a page —
 *  big enough to read, no wasted paper. Print it, or "Save as PDF" to send on WhatsApp. */
const RECEIPT_CSS = `@page { size: A4 portrait; margin: 9mm 11mm; }
* { box-sizing: border-box; } body { font-family: Arial, sans-serif; color: #111; margin: 0; }
.r { height: 134mm; border: 2.2px solid #312e81; border-radius: 12px; padding: 14px 20px 12px; position: relative; overflow: hidden; display: flex; flex-direction: column; }
.r::before { content: 'PAID'; position: absolute; left: 50%; top: 46%; transform: translate(-50%, -50%) rotate(-14deg); font: 800 78px Arial; color: rgba(22,163,74,.10); letter-spacing: 10px; }
.copy { position: absolute; top: 0; left: 50%; transform: translateX(-50%); background: #312e81; color: #fff; font-size: 8pt; font-weight: 700; letter-spacing: 2px; padding: 2px 12px; border-radius: 0 0 8px 8px; }
.top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #312e81; padding: 8px 0 10px; }
.brand { display: flex; gap: 12px; align-items: center; } .brand img { width: 54px; height: 54px; border-radius: 11px; }
.brand b { display: block; font-size: 17pt; color: #1e1b4b; } .brand small { font-size: 9.5pt; color: #444; }
.title { text-align: right; } .title > b { display: block; font-size: 15pt; letter-spacing: 3px; color: #312e81; } .title span { font-size: 11pt; line-height: 1.5; } .no { font-size: 12pt; }
table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12.5pt; }
td { padding: 8px 10px; border-bottom: 1px solid #ddd; vertical-align: top; } td.k { width: 27%; color: #555; } .m { color: #555; font-size: 10.5pt; }
.amt { margin-top: 12px; display: flex; justify-content: space-between; align-items: center; gap: 14px; background: #eef2ff; border-radius: 10px; padding: 12px 16px; }
.amt > b { font-size: 24pt; color: #1e1b4b; white-space: nowrap; } .amt span { font-size: 11.5pt; } .w { color: #1e1b4b; }
.foot { display: flex; justify-content: space-between; align-items: flex-end; margin-top: auto; font-size: 9pt; color: #555; }
.sign { position: relative; text-align: center; width: 230px; } .seal { position: absolute; left: 50%; bottom: 30px; transform: translateX(-60%); }
.sign .line { border-top: 1px solid #333; padding-top: 4px; color: #111; font-size: 10pt; margin-top: 112px; } .sign small { color: #555; font-size: 8pt; }
.cut { height: 10mm; display: flex; align-items: center; gap: 8px; color: #999; font-size: 8pt; } .cut::before, .cut::after { content: ''; flex: 1; border-top: 1px dashed #aaa; }
`
function receiptCopy(p: Payment, s: ReceiptStudent, info: SiteInfo, label: string, logo = `${location.origin}/brand/key128.png`) {
  const period = p.until ? (p.months ? `${p.months} month${p.months > 1 ? 's' : ''} — valid till ${fmtDate(p.until)}` : `Access till ${fmtDate(p.until)}`) : '—'
  const contact = [info.address, info.phone && `Ph: ${info.phone}`].filter(Boolean).join(' · ') || 'Bhilai, Chhattisgarh'
  return `<div class="r">
<div class="copy">${label}</div>
<div class="top"><div class="brand"><img src="${logo}" alt=""><div><b>${BRAND}</b><small>${esc(contact)}</small></div></div>
<div class="title"><b>FEE RECEIPT</b><span>No. <b class="no">${esc(p.receipt_no ?? '—')}</b><br>Date: ${fmtDate(p.paid_on)}</span></div></div>
<table>
<tr><td class="k">Received from</td><td><b>${esc(s.full_name)}</b>${s.username ? ` <span class="m">(username: ${esc(s.username)})</span>` : ''}${s.phone ? ' · ' + esc(s.phone) : ''}</td></tr>
${s.batch ? `<tr><td class="k">Batch</td><td>${esc(s.batch)}</td></tr>` : ''}
<tr><td class="k">For</td><td>Typing class fees — ${esc(period)}</td></tr>
<tr><td class="k">Paid by</td><td>${esc(p.mode || 'Cash')}${p.note ? ' — ' + esc(p.note) : ''}</td></tr>
</table>
<div class="amt"><span>Rupees <b class="w">${inWords(p.amount)}</b> Only</span><b>${inr(p.amount)}</b></div>
<div class="foot"><span>Please keep this receipt safe.<br>Computer-generated receipt · typing-by-karan.vercel.app</span>
<div class="sign"><div class="seal">${sealSvg()}</div><div class="line">Authorised signatory<br><small>${BRAND}</small></div></div></div>
</div>`
}
export function receiptHtml(p: Payment, s: ReceiptStudent, info: SiteInfo) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(p.receipt_no ?? '')}</title><style>
@page { size: A4 portrait; margin: 9mm 11mm; }${RECEIPT_CSS}</style></head><body>${receiptCopy(p, s, info, 'STUDENT COPY')}<div class="cut">✂ cut here</div>${receiptCopy(p, s, info, 'OFFICE COPY')}</body></html>`
}

/** The receipt (one copy) as a PNG picture — to send on WhatsApp when there is no printer. Same design as the printed one. */
export async function receiptPng(p: Payment, s: ReceiptStudent, info: SiteInfo): Promise<Blob> {
  const logo = await fetch('/brand/key128.png').then(r => r.blob()).then(b => new Promise<string>(res => { const f = new FileReader(); f.onload = () => res(String(f.result)); f.readAsDataURL(b) })).catch(() => '')
  const W = 1000, H = 560, SCALE = 2
  const doc = new DOMParser().parseFromString(`<div class="pngwrap" style="width:${W}px;height:${H}px;padding:14px;background:#fff;font-family:Arial,sans-serif;color:#111;box-sizing:border-box"><style>${RECEIPT_CSS} .r { height: ${H - 28}px; }</style>${receiptCopy(p, s, info, 'RECEIPT', logo)}</div>`, 'text/html')
  const xhtml = new XMLSerializer().serializeToString(doc.body.firstElementChild!)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${H * SCALE}" viewBox="0 0 ${W} ${H}"><foreignObject x="0" y="0" width="${W}" height="${H}">${xhtml}</foreignObject></svg>`
  const img = new Image()
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
  await img.decode()
  const c = document.createElement('canvas'); c.width = W * SCALE; c.height = H * SCALE
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height)
  return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not make the picture')), 'image/png'))
}

/** WhatsApp text for a receipt. */
export function receiptText(p: Payment, s: ReceiptStudent) {
  return [`*${BRAND}*`, `Fee receipt ${p.receipt_no ?? ''} — ${fmtDate(p.paid_on)}`, `Received from ${s.full_name}: *${inr(p.amount)}* (${p.mode || 'Cash'})`,
    p.until ? `For ${p.months ? `${p.months} month${p.months > 1 ? 's' : ''}, ` : ''}valid till ${fmtDate(p.until)}` : '', 'Thank you!'].filter(Boolean).join('\n')
}
const waNum = (ph?: string) => { const d = (ph ?? '').replace(/\D/g, ''); return d.length === 10 ? '91' + d : d }

/** Print · Picture · WhatsApp for one receipt. On a phone "Send" opens the share sheet with the picture (choose WhatsApp);
 *  on a computer it saves the picture and opens WhatsApp with the receipt text, so the picture can be attached. */
export function ReceiptActions({ p, s, info, compact = false, admin = true }: { p: Payment; s: ReceiptStudent; info: SiteInfo; compact?: boolean; admin?: boolean }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const name = `Receipt ${p.receipt_no ?? p.id}.png`
  const save = (b: Blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }
  const picture = async (send: boolean) => {
    setBusy(true); setMsg('')
    try {
      const b = await receiptPng(p, s, info)
      const file = new File([b], name, { type: 'image/png' })
      if (send && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: receiptText(p, s) }).catch(() => {}); return }
      save(b)
      if (send) { window.open(`https://wa.me/${waNum(s.phone)}?text=${encodeURIComponent(receiptText(p, s))}`, '_blank'); setMsg('Picture saved — attach it in WhatsApp.') }
    } catch (e) { setMsg('✖ ' + (e as Error).message) } finally { setBusy(false) }
  }
  return <span className={`rc-act ${compact ? 'compact' : ''}`}>
    <button className="btn sm ghost" title="Print (two copies on A4)" onClick={() => printReceipt(p, s, info)}><Icon name="print" size={12} />{!compact && 'Print'}</button>
    <button className="btn sm ghost rc-img" title="Save as picture" disabled={busy} onClick={() => picture(false)}><Icon name="image" size={12} />{!compact && 'Picture'}</button>
    {admin && <button className="btn sm ghost rc-wa" title={s.phone ? `Send to ${s.phone} on WhatsApp` : 'Send on WhatsApp'} disabled={busy} onClick={() => picture(true)}><Icon name="whatsapp" size={13} />{!compact && 'Send'}</button>}
    {msg && <span className={msg.startsWith('✖') ? 'bad-txt small' : 'muted small'}>{msg}</span>}
  </span>
}
export const printReceipt = (p: Payment, s: ReceiptStudent, info: SiteInfo) => printHtml(receiptHtml(p, s, info))

const monthKey = (d: string) => d.slice(0, 7)
const monthName = (k: string) => new Date(k + '-15T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, "'")}"`

const monthRange = (k: string) => k === 'all' ? { from: null, to: null } : { from: k + '-01', to: new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0)).toISOString().slice(0, 10) }
const PER_PAGE = 50

/** Admin → Fees: payments month by month (50 per page, loaded from the database page by page), totals worked out by the
 *  database over ALL matching payments, export, and the dues list with WhatsApp reminders. */
export function FeesOverview({ onOpen }: { onOpen: (id: string) => void }) {
  const info = useSiteInfo()
  const [rows, setRows] = useState<StudentRow[]>([])
  const [months, setMonths] = useState<string[]>([])
  const [month, setMonth] = useState(monthKey(todayIST()))
  const [q, setQ] = useState('')
  const [qq, setQq] = useState('')          // search text after the user stops typing
  const [page, setPage] = useState(1)
  const [data, setData] = useState<FeePage | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => { adminList().then(setRows).catch(e => setErr((e as Error).message)); adminFeeMonths().then(setMonths).catch(() => {}) }, [])
  useEffect(() => { const t = setTimeout(() => setQq(q.trim()), 300); return () => clearTimeout(t) }, [q])
  useEffect(() => { setPage(1) }, [month, qq])
  useEffect(() => {
    let live = true; setBusy(true)
    adminFeeList({ ...monthRange(month), q: qq, limit: PER_PAGE, offset: (page - 1) * PER_PAGE })
      .then(d => { if (live) { setData(d); setErr('') } }).catch(e => live && setErr((e as Error).message)).finally(() => live && setBusy(false))
    return () => { live = false }
  }, [month, qq, page])
  const monthList = useMemo(() => [...new Set([monthKey(todayIST()), ...months])].sort().reverse(), [months])
  const pages = Math.max(1, Math.ceil((data?.count ?? 0) / PER_PAGE))
  const dues = useMemo(() => rows.filter(r => r.role === 'student' && r.active).map(r => ({ r, f: feeInfo(r.fees_until ?? null) }))
    .filter(x => x.f.state !== 'ok').sort((a, b) => (a.f.daysLeft ?? -999) - (b.f.daysLeft ?? -999)), [rows])
  const duePg = usePaged(dues, 20)
  const label = month === 'all' ? 'All months' : monthName(month)
  const everything = async () => { setBusy(true); try { return await adminFeeAll({ ...monthRange(month), q: qq }) } finally { setBusy(false) } }
  const exportCsv = async () => {
    const list = await everything()
    const head = ['receipt_no', 'paid_on', 'student', 'username', 'batch', 'amount', 'mode', 'months', 'valid_till', 'note']
    const body = list.map(p => [p.receipt_no, p.paid_on, p.full_name ?? 'deleted student', p.username, p.batch, p.amount, p.mode, p.months, p.until, p.note].map(csvCell).join(','))
    const blob = new Blob(['\ufeff' + [head.join(','), ...body].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `fees_${month}${qq ? '_' + qq.replace(/\W+/g, '-') : ''}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  const printReport = async () => {
    const list = await everything(), total = list.reduce((a, p) => a + p.amount, 0)
    const modes = list.reduce<Record<string, number>>((m, p) => { m[p.mode] = (m[p.mode] ?? 0) + p.amount; return m }, {})
    const rowsHtml = list.slice().reverse().map(p => `<tr><td>${esc(p.receipt_no ?? '')}</td><td>${fmtDate(p.paid_on)}</td><td>${esc(p.full_name ?? 'deleted student')}</td><td>${esc(p.batch ?? '')}</td><td>${esc(p.mode)}</td><td style="text-align:right">${inr(p.amount)}</td></tr>`).join('')
    printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Fees ${month}</title><style>@page{size:A4;margin:14mm}body{font-family:Arial,sans-serif;color:#111}h1{font-size:15pt;margin:0}small{color:#555}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:10pt}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left}th{background:#eef2ff}thead{display:table-header-group}tr{page-break-inside:avoid}.t{margin-top:10px;font-size:11pt}</style></head><body>
<h1>${BRAND} — Fee collection</h1><small>${label}${qq ? ` · search "${esc(qq)}"` : ''} · printed ${fmtDate(todayIST())}</small>
<table><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Batch</th><th>Mode</th><th style="text-align:right">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table>
<p class="t"><b>Total: ${inr(total)}</b> · ${list.length} receipts · ${Object.entries(modes).map(([m, v]) => `${m} ${inr(v)}`).join(' · ')}</p></body></html>`)
  }
  const remind = (r: StudentRow, f: ReturnType<typeof feeInfo>) => {
    const msg = f.state === 'none' ? `Namaste ${r.full_name}, your typing class account is ready. Please pay the fees to start. — ${BRAND}`
      : f.state === 'expired' ? `Namaste ${r.full_name}, your typing class fees were paid till ${fmtDate(f.until!)}. Please pay the next month's fees to continue. — ${BRAND}`
        : `Namaste ${r.full_name}, a reminder: your typing class fees end on ${fmtDate(f.until!)}. Please pay the next month's fees. — ${BRAND}`
    const ph = (r.phone ?? '').replace(/\D/g, '')
    return `https://wa.me/${ph.length === 10 ? '91' + ph : ph}?text=${encodeURIComponent(msg)}`
  }
  if (err && !data) return <div className="panel"><p className="bad-txt">✖ {err}</p></div>
  if (!data) return <div className="panel"><p className="muted">Loading…</p></div>
  const m = data.modes
  return <>
    <div className="cards">
      <div className="card big"><div className="lbl"><Icon name="wallet" size={13} />{label}{qq && ' · search'}</div><div className={`val ${inr(data.total).length > 9 ? 'val-long' : ''}`}>{inr(data.total)}</div></div>
      <div className="card"><div className="lbl"><Icon name="list" size={13} />Receipts</div><div className="val">{data.count.toLocaleString('en-IN')}</div></div>
      <div className="card"><div className="lbl"><Icon name="ok" size={13} />Cash · UPI</div><div className="val small-val">{inr(m.Cash ?? 0)} · {inr(m.UPI ?? 0)}</div></div>
      <div className={`card ${dues.length ? 'bad' : ''}`}><div className="lbl"><Icon name="clock" size={13} />Due / expired</div><div className="val">{dues.length}</div></div>
    </div>

    {dues.length > 0 && <div className="panel">
      <h2 className="h-sub"><Icon name="clock" size={16} />Fees due</h2>
      <table className="tbl"><thead><tr><th>Student</th><th>Batch</th><th>Status</th><th /></tr></thead>
        <tbody>{duePg.items.map(({ r, f }) => <tr key={r.id}>
          <td><button className="link" onClick={() => onOpen(r.id)}><b>{r.full_name}</b></button><div className="muted small">{r.username}{r.phone ? ` · ${r.phone}` : ''}</div></td>
          <td>{r.batch || <span className="muted">—</span>}</td><td><FeeBadge f={f} /></td>
          <td className="row gap" style={{ justifyContent: 'flex-end' }}>
            {r.phone ? <a className="btn sm" href={remind(r, f)} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={13} />Remind</a> : <span className="muted small">No phone saved</span>}
            <button className="btn sm primary" onClick={() => onOpen(r.id)}><Icon name="wallet" size={12} />Record fee</button></td></tr>)}</tbody></table>
      <Pager page={duePg.page} pages={duePg.pages} total={duePg.total} onPage={duePg.setPage} label="students" />
    </div>}

    <div className="panel fee-list">
      <div className="row between wrap gap">
        <h2 className="h-sub"><Icon name="list" size={16} />Payments</h2>
        <div className="row gap wrap">
          <select className="inp fee-month" value={month} onChange={e => setMonth(e.target.value)} style={{ width: 'auto' }}>{monthList.map(k => <option key={k} value={k}>{monthName(k)}</option>)}<option value="all">All months</option></select>
          <input className="inp" placeholder="Search name or receipt no." value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 230 }} />
          <button className="btn sm" disabled={!data.count || busy} onClick={exportCsv}><Icon name="export" size={12} />Excel (CSV)</button>
          <button className="btn sm" disabled={!data.count || busy} onClick={printReport}><Icon name="print" size={12} />Print report</button>
        </div>
      </div>
      {err && <p className="bad-txt">✖ {err}</p>}
      {!data.rows.length ? <p className="muted">No payments {qq ? `matching "${qq}"` : month === 'all' ? 'yet' : `in ${monthName(month)}`}. Record a payment from a student's page (Students → open the student → Fees &amp; access).</p> : <>
        <table className={`tbl fee-tbl ${busy ? 'loading' : ''}`}><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Amount</th><th>Mode</th><th>Valid till</th><th /></tr></thead>
          <tbody>{data.rows.map(p => <tr key={p.id}>
            <td><code>{p.receipt_no ?? '—'}</code></td><td>{fmtDate(p.paid_on)}</td>
            <td>{p.full_name ? <button className="link" onClick={() => onOpen(p.user_id)}>{p.full_name}</button> : <span className="muted">deleted student</span>}</td>
            <td><b>{inr(p.amount)}</b></td><td>{p.mode}</td><td>{p.until ? fmtDate(p.until) : '—'}</td>
            <td>{p.full_name && <ReceiptActions compact p={p} s={{ full_name: p.full_name!, username: p.username ?? '', batch: p.batch ?? '', phone: p.phone ?? '' }} info={info} />}</td></tr>)}</tbody></table>
        <Pager page={page} pages={pages} total={data.count} onPage={setPage} label="receipts" /></>}
      <button className="link small" disabled={busy} onClick={async () => downloadJson({ app: 'karan-typing-fees', exported: new Date().toISOString(), payments: await adminFeeAll({}) }, `fees_all_${todayIST()}.json`)}>Download all fee records (backup)</button>
    </div>
  </>
}

/** Student → Settings: own fees, history and receipts. */
export function MyFees() {
  const { me } = useCloud()
  const info = useSiteInfo()
  const [list, setList] = useState<Payment[] | null>(null)
  useEffect(() => { myPayments().then(setList) }, [])
  if (!me || me.role === 'admin') return null
  const f = feeInfo(me.fees_until)
  return (
    <div className="panel my-fees">
      <div className="row between wrap gap"><h2 className="h-sub"><Icon name="wallet" size={16} />My fees</h2><FeeBadge f={f} /></div>
      <p className="muted small">{f.ok && f.until ? `Your practice account is active till ${fmtDate(f.until)}.` : 'Your account is not active. Please pay the fees to Karan.'} Pay at the institute — Karan gives you a receipt, also saved here.</p>
      {list === null ? <p className="muted small">Loading…</p> : !list.length ? <p className="muted small">No payments recorded yet.</p> :
        <table className="tbl fee-tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Amount</th><th>Valid till</th><th /></tr></thead>
          <tbody>{list.map(p => <tr key={p.id}><td><code>{p.receipt_no ?? '—'}</code></td><td>{fmtDate(p.paid_on)}</td><td><b>{inr(p.amount)}</b> <span className="muted small">{p.mode}</span></td><td>{p.until ? fmtDate(p.until) : '—'}</td>
            <td><ReceiptActions compact admin={false} p={p} s={{ full_name: me.full_name, username: me.username, batch: me.batch, phone: me.phone }} info={info} /></td></tr>)}</tbody></table>}
    </div>
  )
}
