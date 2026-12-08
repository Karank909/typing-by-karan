import type { ClassCfg, DayArc, Lang, ProfileData, Result } from './store'
import { dayKey, countsForSpeed } from './unlock'

/** Keep every test in full until there are more than KEEP_MAX; then the oldest whole days are summarised so about
 *  KEEP tests remain in full. A test is ~350 bytes, so this caps the saved results at ~350 KB per student. */
export const KEEP_MAX = 1000, KEEP = 800

/** Tests that unlocking still needs in full: lessons not yet passed, and any passage a lesson rule points to. */
function needed(p: ProfileData, cls: ClassCfg | undefined) {
  const passed = new Set(p.passed ?? [])
  const rulePassages = new Set(Object.values(cls?.unlock?.rules ?? {}).map(r => r.passageId).filter(Boolean) as string[])
  return (r: Result) => {
    if (rulePassages.has(r.source)) return true
    const m = /^course-(.+)-(hi|rg|en)$/.exec(r.source)
    return !!m && !passed.has(`${m[2]}:${m[1]}`)
  }
}

export function compact(p: ProfileData, cls: ClassCfg | undefined, keepMax = KEEP_MAX, keep = KEEP): ProfileData {
  if (p.results.length <= keepMax) return p
  const sorted = p.results.slice().sort((a, b) => a.date.localeCompare(b.date))
  const cutDay = dayKey(sorted[sorted.length - keep].date)          // whole days only: a day is either all kept or all summarised
  const need = needed(p, cls)
  const move = p.results.filter(r => dayKey(r.date) < cutDay && !need(r))
  if (!move.length) return p
  const arc = new Map<string, DayArc>((p.archive ?? []).map(a => [a.d + '|' + a.l, { ...a }]))
  for (const r of move) {
    const k = dayKey(r.date) + '|' + r.lang, ex = r.mode === 'exam', n = countsForSpeed(r) ? r.stats.netWpm : 0
    const a = arc.get(k) ?? { d: dayKey(r.date), l: r.lang, t: 0, e: 0, w: 0, s: 0, b: 0, be: 0, sn: 0, sne: 0, sa: 0 }
    a.t++; a.w += r.stats.correct ?? 0; a.s += r.stats.seconds; a.b = Math.max(a.b, n); a.sn += n; a.sa += r.stats.accuracy
    if (ex) { a.e++; a.be = Math.max(a.be, n); a.sne += n }
    arc.set(k, a)
  }
  const gone = new Set(move.map(r => r.id))
  return { ...p, results: p.results.filter(r => !gone.has(r.id)), archive: [...arc.values()].sort((a, b) => a.d.localeCompare(b.d) || a.l.localeCompare(b.l)) }
}

/** Best exam speed in a language, counting summarised days too. */
export function bestExam(p: ProfileData, l: Lang): number {
  let b = 0
  for (const r of p.results) if (r.lang === l && r.mode === 'exam' && countsForSpeed(r) && r.stats.netWpm > b) b = r.stats.netWpm
  for (const a of p.archive ?? []) if (a.l === l && a.be > b) b = a.be
  return b
}
export const archivedTests = (p: ProfileData, l?: Lang) => (p.archive ?? []).reduce((n, a) => n + (!l || a.l === l ? a.t : 0), 0)
export const archivedSeconds = (p: ProfileData) => (p.archive ?? []).reduce((n, a) => n + a.s, 0)
export const archivedDays = (p: ProfileData) => new Set((p.archive ?? []).map(a => a.d))
