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
const meets = (r: Result, rule: Rule) => complete(r) && r.stats.accuracy >= rule.acc && r.stats.netWpm >= rule.wpm

export interface Status { rule: Rule; tried: boolean; lessonOk: boolean; passageTried: boolean; passageOk: boolean; practised: number; wordsOk: boolean; passed: boolean; bestAcc: number; bestWpm: number }

export function lessonStatus(p: ProfileData, cls: ClassCfg | undefined, lang: Lang, lessonId: string, uid?: string): Status {
  const rule = ruleFor(cls, lang, lessonId, uid)
  const rs = p.results.filter(r => r.source === `course-${lessonId}-${lang}`)
  const lessonOk = rs.some(r => meets(r, rule))
  const prs = rule.passageId ? p.results.filter(r => r.source === rule.passageId) : []
  const passageOk = !rule.passageId || prs.some(r => meets(r, rule))
  // "best" = the attempt closest to passing (accuracy first, then speed)
  const best = rs.slice().sort((a, b) => (Number(meets(b, rule)) - Number(meets(a, rule))) || b.stats.accuracy - a.stats.accuracy || b.stats.netWpm - a.stats.netWpm)[0]
  const practised = rs.reduce((a, r) => a + (r.stats.correct ?? 0), 0), wordsOk = practised >= rule.words
  return { rule, tried: rs.length > 0, lessonOk, passageTried: prs.length > 0, passageOk, practised, wordsOk, passed: lessonOk && passageOk && wordsOk, bestAcc: best?.stats.accuracy ?? -1, bestWpm: best?.stats.netWpm ?? 0 }
}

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
