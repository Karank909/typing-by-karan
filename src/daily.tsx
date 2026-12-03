import { useMemo, useState } from 'react'
import type { ProfileData, Result, Lang } from './lib/store'
import { usePaged, Pager } from './components/ui'
import { dayKey, goalOn } from './lib/unlock'
import { Icon } from './components/ui'

export interface DayRow { key: string; date: Date; words: number; minutes: number; tests: number; exams: number; avgWpm: number; bestWpm: number; acc: number; langs: Lang[]; results: Result[]; summarised?: boolean }

/** Group practice by local calendar day, including older days that were summarised (lib/archive.ts). */
export function dailyRows(results: Result[], archive: ProfileData['archive'] = []): DayRow[] {
  const full = fullRows(results), have = new Set(full.map(r => r.key))
  const days = new Map<string, NonNullable<ProfileData['archive']>>()
  for (const a of archive ?? []) if (!have.has(a.d)) { if (!days.has(a.d)) days.set(a.d, []); days.get(a.d)!.push(a) }
  const old: DayRow[] = [...days.entries()].map(([key, as]) => {
    const t = as.reduce((n, a) => n + a.t, 0), e = as.reduce((n, a) => n + a.e, 0)
    return { key, date: new Date(key + 'T00:00:00'), results: [], summarised: true, tests: t, exams: e,
      words: as.reduce((n, a) => n + a.w, 0), minutes: Math.round(as.reduce((n, a) => n + a.s, 0) / 60),
      avgWpm: Math.round(e ? as.reduce((n, a) => n + a.sne, 0) / e : as.reduce((n, a) => n + a.sn, 0) / Math.max(1, t)),
      bestWpm: Math.max(0, ...as.map(a => a.b)), acc: Math.round(as.reduce((n, a) => n + a.sa, 0) / Math.max(1, t)), langs: [...new Set(as.map(a => a.l))] }
  })
  return [...full, ...old].sort((a, b) => b.key.localeCompare(a.key))
}
function fullRows(results: Result[]): DayRow[] {
  const m = new Map<string, Result[]>()
  for (const r of results) { const k = dayKey(r.date); if (!m.has(k)) m.set(k, []); m.get(k)!.push(r) }
  const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0
  return [...m.entries()].map(([key, rs]) => {
    const exams = rs.filter(r => r.mode === 'exam')
    return {
      key, date: new Date(key + 'T00:00:00'), results: rs, tests: rs.length, exams: exams.length,
      words: rs.reduce((a, r) => a + (r.stats.correct ?? 0), 0),
      minutes: Math.round(rs.reduce((a, r) => a + r.stats.seconds, 0) / 60),
      avgWpm: avg((exams.length ? exams : rs).map(r => r.stats.netWpm)),
      bestWpm: Math.max(0, ...rs.map(r => r.stats.netWpm)),
      acc: avg(rs.map(r => r.stats.accuracy)),
      langs: [...new Set(rs.map(r => r.lang))],
    }
  }).sort((a, b) => b.key.localeCompare(a.key))
}

const LN: Record<Lang, string> = { hi: 'KD', rg: 'RG', en: 'EN' }
const fmtDay = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })

/** Day-by-day practice log: month calendar, monthly summary and a table. Used on Progress and in the admin panel. */
export function DailyLog({ p, dailyWords, goalMin }: { p: ProfileData; dailyWords: number; goalMin: number }) {
  const rows = useMemo(() => dailyRows(p.results, p.archive), [p.results, p.archive])
  const dayPg = usePaged(rows, 31)
  const byKey = useMemo(() => new Map(rows.map(r => [r.key, r])), [rows])
  const [month, setMonth] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1) })
  const [sel, setSel] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const goal = (r: DayRow) => goalOn(p, r.key, dailyWords)
  const met = (r?: DayRow) => !!r && (goal(r) ? r.words >= goal(r) : r.minutes >= goalMin)
  const target = dailyWords ? `${dailyWords} words` : `${goalMin} min`

  const y = month.getFullYear(), mo = month.getMonth()
  const daysIn = new Date(y, mo + 1, 0).getDate()
  const lead = (new Date(y, mo, 1).getDay() + 6) % 7 // Monday first
  const mRows = rows.filter(r => r.date.getFullYear() === y && r.date.getMonth() === mo)
  const maxW = Math.max(1, ...mRows.map(r => r.words))
  const todayK = dayKey()
  const best = mRows.slice().sort((a, b) => b.words - a.words)[0]
  const sum = (f: (r: DayRow) => number) => mRows.reduce((a, r) => a + f(r), 0)
  const level = (r?: DayRow) => !r ? 0 : met(r) ? 4 : Math.max(1, Math.ceil(r.words / maxW * 3))
  const picked = sel ? byKey.get(sel) : undefined
  const isThisMonth = y === new Date().getFullYear() && mo === new Date().getMonth()

  return (
    <div className="daily">
      <div className="kpi-row">
        <div className="kpi kpi-blue"><div className="kpi-top"><span className="kpi-label">Days practised</span><span className="kpi-ic"><Icon name="today" size={15} /></span></div>
          <div className="kpi-val">{mRows.length}<small> / {isThisMonth ? new Date().getDate() : daysIn}</small></div><div className="kpi-sub">{month.toLocaleDateString('en-IN', { month: 'long' })}</div></div>
        <div className="kpi kpi-violet"><div className="kpi-top"><span className="kpi-label">Words this month</span><span className="kpi-ic"><Icon name="keyboard" size={15} /></span></div>
          <div className="kpi-val">{sum(r => r.words).toLocaleString('en-IN')}</div><div className="kpi-sub">{sum(r => r.minutes)} min · {sum(r => r.tests)} tests</div></div>
        <div className="kpi kpi-orange"><div className="kpi-top"><span className="kpi-label">Target met</span><span className="kpi-ic"><Icon name="trophy" size={15} /></span></div>
          <div className="kpi-val">{mRows.filter(r => met(r)).length}<small> days</small></div><div className="kpi-sub">Daily target {target}</div></div>
        <div className="kpi kpi-red"><div className="kpi-top"><span className="kpi-label">Best day</span><span className="kpi-ic"><Icon name="medal" size={15} /></span></div>
          <div className="kpi-val">{best ? best.words.toLocaleString('en-IN') : 0}<small> words</small></div><div className="kpi-sub">{best ? fmtDay(best.date) : '—'}</div></div>
      </div>

      <div className="panel cal-panel">
        <div className="row between wrap gap">
          <h2 className="h-sub" style={{ margin: 0 }}><Icon name="today" size={16} />{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</h2>
          <div className="row gap">
            <button className="btn sm ghost icon-btn" title="Previous month" onClick={() => { setMonth(new Date(y, mo - 1, 1)); setSel(null) }}><Icon name="back" size={13} /></button>
            {!isThisMonth && <button className="btn sm" onClick={() => { const d = new Date(); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); setSel(null) }}>Today</button>}
            <button className="btn sm ghost icon-btn" title="Next month" disabled={isThisMonth} onClick={() => { setMonth(new Date(y, mo + 1, 1)); setSel(null) }}><Icon name="next" size={13} /></button>
          </div>
        </div>
        <div className="cal-wrap"><div><div className="cal">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d} className="cal-h">{d}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={'e' + i} />)}
          {Array.from({ length: daysIn }, (_, i) => {
            const k = dayKey(new Date(y, mo, i + 1)), r = byKey.get(k), future = k > todayK
            return <button key={k} disabled={future || !r} className={`cal-d lv${level(r)} ${k === todayK ? 'today' : ''} ${sel === k ? 'sel' : ''}`} onClick={() => setSel(sel === k ? null : k)}
              title={r ? `${fmtDay(r.date)}: ${r.words} words, ${r.minutes} min, ${r.tests} tests` : ''}>
              <b>{i + 1}</b>{r && <span>{r.words >= 1000 ? (r.words / 1000).toFixed(1) + 'k' : r.words}</span>}{met(r) && <Icon name="check" size={9} className="cal-ok" />}</button>
          })}
        </div>
        <div className="cal-legend"><span>Less</span><i className="lv1" /><i className="lv2" /><i className="lv3" /><i className="lv4" /><span>Target met</span></div></div>
        {picked ? <div className="day-detail">
          <b>{fmtDay(picked.date)}</b> · {picked.words} words · {picked.minutes} min · avg {picked.avgWpm} WPM · {picked.acc}% accuracy
          {picked.summarised && <p className="muted small"><Icon name="info" size={12} /> {picked.tests} tests this day. Older days are kept as day totals to keep your saved data small, so each test is not listed.</p>}
          <ul>{picked.results.map(r => <li key={r.id}><span className={`tag lang-${r.lang}`}>{LN[r.lang]}</span> {new Date(r.date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {r.title} — <b>{r.stats.netWpm} WPM</b>, {r.stats.accuracy}%</li>)}</ul>
        </div> : <div className="day-detail muted"><Icon name="info" size={13} /> Click a coloured day to see every test typed that day.</div>}
        </div>
      </div>

      <div className="panel">
        <h2 className="h-sub"><Icon name="list" size={16} />Day by day</h2>
        {rows.length === 0 ? <div className="empty"><Icon name="info" size={16} />No practice yet. Every day you practise will appear here.</div> :
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Date</th><th>Words</th><th>Time</th><th>Tests</th><th>Avg speed</th><th>Best</th><th>Accuracy</th><th>Typed</th><th>Target</th></tr></thead>
          <tbody>{(all ? dayPg.items : rows.slice(0, 14)).map(r => <tr key={r.key} className={r.key === todayK ? 'row-today' : ''}>
            <td><b>{r.key === todayK ? 'Today' : fmtDay(r.date)}</b></td>
            <td>{r.words.toLocaleString('en-IN')}</td><td>{r.minutes} min</td><td>{r.tests}</td>
            <td><b>{r.avgWpm}</b> WPM</td><td>{r.bestWpm}</td>
            <td><span className={r.acc >= 90 ? 'ok-txt' : r.acc < 75 ? 'bad-txt' : ''}>{r.acc}%</span></td>
            <td>{r.langs.map(l => <span key={l} className={`tag lang-${l}`} style={{ marginRight: 4 }}>{LN[l]}</span>)}</td>
            <td>{met(r) ? <span className="ok-txt"><Icon name="ok" size={13} /> Done</span> : <span className="muted">{goal(r) ? `${r.words}/${goal(r)}` : `${r.minutes}/${goalMin} min`}</span>}</td>
          </tr>)}</tbody>
        </table></div>}
        {all && <Pager page={dayPg.page} pages={dayPg.pages} total={dayPg.total} onPage={dayPg.setPage} label="days" />}
        {rows.length > 14 && <button className="btn sm" style={{ alignSelf: 'flex-start' }} onClick={() => setAll(a => !a)}>{all ? 'Show last 14 days' : `Show all ${rows.length} days`}</button>}
      </div>
    </div>
  )
}
