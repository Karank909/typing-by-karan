import { useEffect, useMemo, useState } from 'react'
import { adminPayments, adminList, feeInfo, fmtDate, todayIST, useSiteInfo, myPayments, useCloud, type Payment, type StudentRow, type SiteInfo } from './lib/cloud'
import { FeeBadge } from './fees'
import { Icon } from './components/ui'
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

/** Printable fee receipt (A5). Print it, or choose "Save as PDF" to send on WhatsApp. */
export function receiptHtml(p: Payment, s: ReceiptStudent, info: SiteInfo) {
  const period = p.until ? (p.months ? `${p.months} month${p.months > 1 ? 's' : ''} — valid till ${fmtDate(p.until)}` : `Access till ${fmtDate(p.until)}`) : '—'
  const contact = [info.address, info.phone && `Ph: ${info.phone}`].filter(Boolean).join(' · ') || 'Bhilai, Chhattisgarh'
  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(p.receipt_no ?? '')}</title><style>
@page { size: A5 landscape; margin: 10mm; }
* { box-sizing: border-box; } body { font-family: Arial, sans-serif; color: #111; margin: 0; }
.r { border: 2px solid #312e81; border-radius: 10px; padding: 14px 18px; position: relative; overflow: hidden; }
.r::before { content: 'PAID'; position: absolute; right: 40px; top: 96px; font: 800 50px Arial; color: rgba(22,163,74,.13); transform: rotate(-14deg); letter-spacing: 6px; }
.top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #312e81; padding-bottom: 8px; }
.brand { display: flex; gap: 10px; align-items: center; } .brand img { width: 44px; height: 44px; border-radius: 9px; }
.brand b { display: block; font-size: 15pt; color: #1e1b4b; } .brand small { font-size: 8.5pt; color: #444; }
.title { text-align: right; } .title b { display: block; font-size: 13pt; letter-spacing: 2px; color: #312e81; } .title span { font-size: 9.5pt; }
table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 10.5pt; }
td { padding: 6px 8px; border-bottom: 1px solid #ddd; vertical-align: top; } td.k { width: 30%; color: #555; }
.amt { margin-top: 10px; display: flex; justify-content: space-between; align-items: center; background: #eef2ff; border-radius: 8px; padding: 10px 12px; }
.amt b { font-size: 18pt; color: #1e1b4b; } .amt span { font-size: 9.5pt; max-width: 65%; }
.foot { display: flex; justify-content: space-between; align-items: flex-end; margin-top: 18px; font-size: 8.5pt; color: #555; }
.sign { text-align: center; } .sign div { border-top: 1px solid #333; width: 220px; padding-top: 4px; margin-top: 26px; color: #111; }
</style></head><body><div class="r">
<div class="top"><div class="brand"><img src="${location.origin}/brand/key128.png" alt=""><div><b>${BRAND}</b><small>${esc(contact)}</small></div></div>
<div class="title"><b>FEE RECEIPT</b><span>No. <b style="display:inline;font-size:10.5pt;letter-spacing:0">${esc(p.receipt_no ?? '—')}</b><br>Date: ${fmtDate(p.paid_on)}</span></div></div>
<table>
<tr><td class="k">Received from</td><td><b>${esc(s.full_name)}</b> (username: ${esc(s.username)})${s.phone ? ' · ' + esc(s.phone) : ''}</td></tr>
${s.batch ? `<tr><td class="k">Batch</td><td>${esc(s.batch)}</td></tr>` : ''}
<tr><td class="k">For</td><td>Typing class fees — ${esc(period)}</td></tr>
<tr><td class="k">Paid by</td><td>${esc(p.mode || 'Cash')}${p.note ? ' — ' + esc(p.note) : ''}</td></tr>
</table>
<div class="amt"><span>Rupees ${inWords(p.amount)} Only</span><b>${inr(p.amount)}</b></div>
<div class="foot"><span>Please keep this receipt safe.<br>Computer-generated receipt · typing-by-karan.vercel.app</span><div class="sign"><div>For ${BRAND}</div></div></div>
</div></body></html>`
}
export const printReceipt = (p: Payment, s: ReceiptStudent, info: SiteInfo) => printHtml(receiptHtml(p, s, info))

const monthKey = (d: string) => d.slice(0, 7)
const monthName = (k: string) => new Date(k + '-15T12:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, "'")}"`

/** Admin → Fees: every payment, month by month, totals, export, dues with WhatsApp reminders. */
export function FeesOverview({ onOpen }: { onOpen: (id: string) => void }) {
  const info = useSiteInfo()
  const [pays, setPays] = useState<Payment[] | null>(null)
  const [rows, setRows] = useState<StudentRow[]>([])
  const [month, setMonth] = useState(monthKey(todayIST()))
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { Promise.all([adminPayments(), adminList()]).then(([p, r]) => { setPays(p); setRows(r) }).catch(e => setErr((e as Error).message)) }, [])
  const byId = useMemo(() => new Map(rows.map(r => [r.id, r])), [rows])
  const months = useMemo(() => { const s = new Set((pays ?? []).map(p => monthKey(p.paid_on))); s.add(monthKey(todayIST())); return [...s].sort().reverse() }, [pays])
  const list = (pays ?? []).filter(p => (month === 'all' || monthKey(p.paid_on) === month) && (!q || (byId.get(p.user_id)?.full_name ?? '').toLowerCase().includes(q.toLowerCase()) || (p.receipt_no ?? '').toLowerCase().includes(q.toLowerCase())))
  const total = list.reduce((a, p) => a + p.amount, 0)
  const modes = list.reduce<Record<string, number>>((m, p) => { m[p.mode || 'Cash'] = (m[p.mode || 'Cash'] ?? 0) + p.amount; return m }, {})
  const students = rows.filter(r => r.role === 'student' && r.active)
  const dues = students.map(r => ({ r, f: feeInfo(r.fees_until ?? null) })).filter(x => x.f.state !== 'ok').sort((a, b) => (a.f.daysLeft ?? -999) - (b.f.daysLeft ?? -999))
  const exportCsv = () => {
    const head = ['receipt_no', 'paid_on', 'student', 'username', 'batch', 'amount', 'mode', 'months', 'valid_till', 'note']
    const body = list.map(p => { const s = byId.get(p.user_id); return [p.receipt_no, p.paid_on, s?.full_name, s?.username, s?.batch, p.amount, p.mode, p.months, p.until, p.note].map(csvCell).join(',') })
    const blob = new Blob(['﻿' + [head.join(','), ...body].join('\n')], { type: 'text/csv' })
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `fees_${month}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  const printReport = () => {
    const rowsHtml = list.slice().reverse().map(p => { const s = byId.get(p.user_id); return `<tr><td>${esc(p.receipt_no ?? '')}</td><td>${fmtDate(p.paid_on)}</td><td>${esc(s?.full_name ?? '?')}</td><td>${esc(s?.batch ?? '')}</td><td>${esc(p.mode)}</td><td style="text-align:right">${inr(p.amount)}</td></tr>` }).join('')
    printHtml(`<!doctype html><html><head><meta charset="utf-8"><title>Fees ${month}</title><style>@page{size:A4;margin:14mm}body{font-family:Arial,sans-serif;color:#111}h1{font-size:15pt;margin:0}small{color:#555}table{width:100%;border-collapse:collapse;margin-top:12px;font-size:10pt}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left}th{background:#eef2ff}.t{margin-top:10px;font-size:11pt}</style></head><body>
<h1>${BRAND} — Fee collection</h1><small>${month === 'all' ? 'All months' : monthName(month)} · printed ${fmtDate(todayIST())}</small>
<table><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Batch</th><th>Mode</th><th style="text-align:right">Amount</th></tr>${rowsHtml}</table>
<p class="t"><b>Total: ${inr(total)}</b> · ${list.length} receipts · ${Object.entries(modes).map(([m, v]) => `${m} ${inr(v)}`).join(' · ')}</p></body></html>`)
  }
  const remind = (r: StudentRow, f: ReturnType<typeof feeInfo>) => {
    const msg = f.state === 'none' ? `Namaste ${r.full_name}, your typing class account is ready. Please pay the fees to start. — ${BRAND}`
      : f.state === 'expired' ? `Namaste ${r.full_name}, your typing class fees were paid till ${fmtDate(f.until!)}. Please pay the next month's fees to continue. — ${BRAND}`
        : `Namaste ${r.full_name}, a reminder: your typing class fees end on ${fmtDate(f.until!)}. Please pay the next month's fees. — ${BRAND}`
    const ph = (r.phone ?? '').replace(/\D/g, '')
    return `https://wa.me/${ph.length === 10 ? '91' + ph : ph}?text=${encodeURIComponent(msg)}`
  }
  if (err) return <div className="panel"><p className="bad-txt">✖ {err}</p></div>
  if (!pays) return <div className="panel"><p className="muted">Loading…</p></div>
  return <>
    <div className="cards">
      <div className="card big"><div className="lbl"><Icon name="wallet" size={13} />{month === 'all' ? 'All time' : monthName(month)}</div><div className="val">{inr(total)}</div></div>
      <div className="card"><div className="lbl"><Icon name="list" size={13} />Receipts</div><div className="val">{list.length}</div></div>
      <div className="card"><div className="lbl"><Icon name="ok" size={13} />Cash · UPI</div><div className="val small-val">{inr(modes.Cash ?? 0)} · {inr(modes.UPI ?? 0)}</div></div>
      <div className={`card ${dues.length ? 'bad' : ''}`}><div className="lbl"><Icon name="clock" size={13} />Due / expired</div><div className="val">{dues.length}</div></div>
    </div>

    {dues.length > 0 && <div className="panel">
      <h2 className="h-sub"><Icon name="clock" size={16} />Fees due</h2>
      <table className="tbl"><thead><tr><th>Student</th><th>Batch</th><th>Status</th><th /></tr></thead>
        <tbody>{dues.map(({ r, f }) => <tr key={r.id}>
          <td><button className="link" onClick={() => onOpen(r.id)}><b>{r.full_name}</b></button><div className="muted small">{r.username}{r.phone ? ` · ${r.phone}` : ''}</div></td>
          <td>{r.batch || <span className="muted">—</span>}</td><td><FeeBadge f={f} /></td>
          <td className="row gap" style={{ justifyContent: 'flex-end' }}>
            {r.phone ? <a className="btn sm" href={remind(r, f)} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={13} />Remind</a> : <span className="muted small">No phone saved</span>}
            <button className="btn sm primary" onClick={() => onOpen(r.id)}><Icon name="wallet" size={12} />Record fee</button></td></tr>)}</tbody></table>
    </div>}

    <div className="panel">
      <div className="row between wrap gap">
        <h2 className="h-sub"><Icon name="list" size={16} />Payments</h2>
        <div className="row gap wrap">
          <select className="inp" value={month} onChange={e => setMonth(e.target.value)} style={{ width: 'auto' }}>{months.map(m => <option key={m} value={m}>{monthName(m)}</option>)}<option value="all">All months</option></select>
          <input className="inp" placeholder="Search name or receipt no." value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 230 }} />
          <button className="btn sm" disabled={!list.length} onClick={exportCsv}><Icon name="export" size={12} />Excel (CSV)</button>
          <button className="btn sm" disabled={!list.length} onClick={printReport}><Icon name="print" size={12} />Print report</button>
        </div>
      </div>
      {!list.length ? <p className="muted">No payments {month === 'all' ? 'yet' : `in ${monthName(month)}`}. Record a payment from a student's page (Students → open the student → Fees &amp; access).</p> :
        <table className="tbl fee-tbl"><thead><tr><th>Receipt</th><th>Date</th><th>Student</th><th>Amount</th><th>Mode</th><th>Valid till</th><th /></tr></thead>
          <tbody>{list.map(p => { const s = byId.get(p.user_id); return <tr key={p.id}>
            <td><code>{p.receipt_no ?? '—'}</code></td><td>{fmtDate(p.paid_on)}</td>
            <td>{s ? <button className="link" onClick={() => onOpen(s.id)}>{s.full_name}</button> : <span className="muted">deleted student</span>}</td>
            <td><b>{inr(p.amount)}</b></td><td>{p.mode}</td><td>{p.until ? fmtDate(p.until) : '—'}</td>
            <td>{s && <button className="btn ghost sm" onClick={() => printReceipt(p, s, info)}><Icon name="print" size={12} />Receipt</button>}</td></tr> })}</tbody></table>}
      <button className="link small" onClick={() => downloadJson({ app: 'karan-typing-fees', exported: new Date().toISOString(), payments: pays }, `fees_all_${todayIST()}.json`)}>Download all fee records (backup)</button>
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
            <td><button className="btn ghost sm" onClick={() => printReceipt(p, { full_name: me.full_name, username: me.username, batch: me.batch, phone: me.phone }, info)}><Icon name="print" size={12} />Receipt</button></td></tr>)}</tbody></table>}
    </div>
  )
}
