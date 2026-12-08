import { getState, type ClassCfg, type Lang, type ProfileData, type Result } from './store'
import { courseFor, UNLOCK_ACCURACY } from './coach'

/** What a student must do to pass a lesson (and so open the next one). Karan sets these in the admin panel. */
export interface Rule { acc: number; wpm: number; passageId?: string; words: number }
export interface RuleEdit { acc?: number; wpm?: number; passageId?: string }
export interface UnlockCfg { acc?: number; wpm?: number; rules?: Record<string, RuleEdit> }

/** Word targets: correct words a student must practise per lesson, and per day. Class default + per-student. */
export interface WordTarget { lessonWords?: number; dailyWords?: number }
export interface WordCfg extends WordTarget { perStudent?: Record<string, WordTarget> }
export function wordTargets(cls: ClassCfg | undefined, uid = getState().current): { lessonWords: number; dailyWords: number } {
  const w = cls?.words, s = w?.perStudent?.[uid]
  return { lessonWords: s?.lessonWords ?? w?.lessonWords ?? 0, dailyWords: s?.dailyWords ?? w?.dailyWords ?? 0 }
}
/** Local calendar day, e.g. 2026-12-01 (India time on Indian computers). */
export const dayKey = (d: Date | string = new Date()) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}` }
export const wordsOn = (p: ProfileData, day = dayKey()) => p.results.filter(r => dayKey(r.date) === day).reduce((a, r) => a + (r.stats.correct ?? 0), 0)

export const ruleKey = (lang: Lang, lessonId: string) => `${lang}:${lessonId}`

export function ruleFor(cls: ClassCfg | undefined, lang: Lang, lessonId: string, uid?: string): Rule {
  const u = cls?.unlock
  const r = u?.rules?.[ruleKey(lang, lessonId)] ?? {}
  return { acc: r.acc ?? u?.acc ?? UNLOCK_ACCURACY, wpm: r.wpm ?? u?.wpm ?? 0, passageId: r.passageId || undefined, words: wordTargets(cls, uid).lessonWords }
}

/** The student must type (almost) the whole lesson or passage — no passing by typing 3 words and pressing Submit. */
export const COMPLETE = 0.9
const covered = (r: Result) => r.stats.correct + r.stats.wrong + r.stats.missed
export const complete = (r: Result) => !r.stats.totalWords || covered(r) >= Math.ceil(r.stats.totalWords * COMPLETE)
/** Counts for speed (best speed, averages, graphs): a timed test, or an untimed one typed to the end.
 *  An untimed lesson stopped after 10 words would otherwise show a made-up high speed. */
export const countsForSpeed = (r: Result) => r.stats.notReached > 0 || complete(r)
const meets = (r: Result, rule: Rule) => complete(r) && r.stats.accuracy >= rule.acc && r.stats.netWpm >= rule.wpm

export interface Status { rule: Rule; tried: boolean; lessonOk: boolean; passageTried: boolean; passageOk: boolean; practised: number; wordsOk: boolean; passed: boolean; kept: boolean; bestAcc: number; bestWpm: number }

export function lessonStatus(p: ProfileData, cls: ClassCfg | undefined, lang: Lang, lessonId: string, uid?: string): Status {
  const kept = !!p.passed?.includes(ruleKey(lang, lessonId))
  const rule = ruleFor(cls, lang, lessonId, uid)
  const rs = p.results.filter(r => r.source === `course-${lessonId}-${lang}`)
  const lessonOk = rs.some(r => meets(r, rule))
  const prs = rule.passageId ? p.results.filter(r => r.source === rule.passageId) : []
  const passageOk = !rule.passageId || prs.some(r => meets(r, rule))
  // "best" = the attempt closest to passing (accuracy first, then speed)
  const full = rs.filter(countsForSpeed)
  const best = (full.length ? full : rs).slice().sort((a, b) => (Number(meets(b, rule)) - Number(meets(a, rule))) || b.stats.accuracy - a.stats.accuracy || b.stats.netWpm - a.stats.netWpm)[0]
  const practised = rs.reduce((a, r) => a + (r.stats.correct ?? 0), 0), wordsOk = practised >= rule.words
  return { rule, tried: rs.length > 0, lessonOk, passageTried: prs.length > 0, passageOk, practised, wordsOk, passed: kept || (lessonOk && passageOk && wordsOk), kept, bestAcc: best?.stats.accuracy ?? -1, bestWpm: best?.stats.netWpm ?? 0 }
}

const LANGS: Lang[] = ['hi', 'rg', 'en']
/** Remember what the student has earned under the current targets: lessons passed (they stay open for good)
 *  and today's daily target (so a later change does not rewrite old days). Returns the same object if nothing changed. */
export function settle(p: ProfileData, cls: ClassCfg | undefined, uid?: string): ProfileData {
  // signed-in student whose class rules have not loaded yet: don't judge with the default (easier) rules
  if (!cls && getState().profiles.some(x => x.cloud)) return p
  const have = new Set(p.passed ?? []), add: string[] = []
  for (const lang of LANGS) for (const l of courseFor(lang)) {
    const k = ruleKey(lang, l.id)
    if (!have.has(k) && lessonStatus(p, cls, lang, l.id, uid).passed) add.push(k)
  }
  const today = dayKey(), goal = wordTargets(cls, uid).dailyWords
  const goalChanged = wordsOn(p, today) > 0 && p.dayGoal?.[today] !== goal
  if (!add.length && !goalChanged) return p
  return { ...p, passed: add.length ? [...(p.passed ?? []), ...add] : p.passed, dayGoal: goalChanged ? { ...p.dayGoal, [today]: goal } : p.dayGoal }
}
/** Daily target for a day: today follows the current target, past days keep the one they had. */
export const goalOn = (p: ProfileData, day: string, current: number) => day === dayKey() ? current : (p.dayGoal?.[day] ?? current)

/** Index of the first lesson not yet passed (-1 = all passed). */
export function firstOpenLesson(p: ProfileData, cls: ClassCfg | undefined, lang: Lang): number {
  return courseFor(lang).findIndex(l => !lessonStatus(p, cls, lang, l.id).passed)
}

export const ruleText = (r: Rule) => `${r.acc}% accuracy${r.wpm ? ` + ${r.wpm} WPM` : ''}`

/** Plain-language reason why an attempt did not pass. */
export function shortfall(r: Result, rule: Rule): string {
  const bits: string[] = []
  if (!complete(r)) bits.push(`you typed only ${covered(r)} of ${r.stats.totalWords} words (type the whole text)`)
  if (r.stats.accuracy < rule.acc) bits.push(`accuracy ${r.stats.accuracy}% (need ${rule.acc}%)`)
  if (r.stats.netWpm < rule.wpm) bits.push(`speed ${r.stats.netWpm} WPM (need ${rule.wpm})`)
  return bits.join(' and ')
}

/** Lessons (in this language) that ask for this passage to be typed. */
export function lessonsNeedingPassage(cls: ClassCfg | undefined, lang: Lang, passageId: string) {
  return courseFor(lang).map((l, i) => ({ l, i })).filter(({ l }) => ruleFor(cls, lang, l.id).passageId === passageId)
}
