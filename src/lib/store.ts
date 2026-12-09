import { useSyncExternalStore } from 'react'
import type { Stats } from './diff'
import type { UnlockCfg, WordCfg } from './unlock'

export type Lang = 'hi' | 'en' | 'rg'
export type Mode = 'exam' | 'learn'

export interface Passage { id: string; lang: Lang; title: string; text: string; custom?: boolean; group?: string; page?: number; format?: boolean; cls?: boolean
  /** a CTSP paper Karan pasted: used exactly as written */
  ctsp?: boolean }

/** Rules and content Karan sets for the whole class (admin panel). */
export interface ClassCfg {
  notice?: string; passages?: Passage[]; edits?: Record<string, string>; resetAt?: string
  unlock?: UnlockCfg
  words?: WordCfg
  /** all students stay signed in after the browser closes (admin's choice) */
  staySignedIn?: boolean
  /** lesson words in a new random order every time (default true) */
  lessonShuffle?: boolean
  /** when the admin last downloaded a full backup (any device) */
  lastBackup?: string
  unlockAll?: boolean; noBackspaceInExam?: boolean; targetHi?: number; targetEn?: number; dailyGoalMin?: number; examDuration?: number
}

export interface Result {
  id: string; date: string; lang: Lang; mode: Mode; source: string; title: string; stats: Stats
  /** CTSP paper test: key depressions (keystrokes) */
  ctsp?: { level: number; code: string; paperKd: number; typedKd: number; correctKd: number; need: number; pass: boolean }
}
export interface WeakWord { word: string; lang: Lang; wrong: number; streak: number; lastTyped: string; updated: string }

export interface Settings {
  duration: number; hideTextInExam: boolean; allowBackspace: boolean
  targetHi: number; targetEn: number; hideTextInLessons: boolean; dailyGoalMin: number; fontSize: number; showKeyboard: boolean; highlightWords: boolean; lastLang: Lang; liveStats: boolean; sound: boolean
  /** learning mode: show the Alt code for letters of the current word that need one (never in exams / CTSP) */
  showAltCodes?: boolean
}

export interface ProfileData {
  results: Result[]
  weak: Record<string, WeakWord>
  charStats: Record<Lang, Record<string, number>>
  settings: Settings
  /** Lessons already passed ("hi:l3"). They stay open even if the teacher raises the targets later. */
  passed?: string[]
  /** The daily word target that applied on each day practised ("2026-12-02" → 300). Old days keep their target. */
  dayGoal?: Record<string, number>
  /** Older tests summarised day by day (one row per day + language) so the saved data stays small. See lib/archive.ts. */
  archive?: DayArc[]
}
/** d day · l language · t tests · e exam tests · w correct words · s seconds · b best net WPM · be best exam net WPM ·
 *  sn / sne sum of net WPM (all / exams) · sa sum of accuracy — sums so averages stay exact when days are merged. */
export interface DayArc { d: string; l: Lang; t: number; e: number; w: number; s: number; b: number; be: number; sn: number; sne: number; sa: number }

export interface AppState {
  profiles: { id: string; name: string; cloud?: boolean }[]
  current: string
  data: Record<string, ProfileData>
  customPassages: Passage[]
  passageEdits?: Record<string, string>
  uiV2?: boolean
  bookV2?: boolean
  cls?: ClassCfg
}

const KEY = 'karan_typing_v1'

export const defaultSettings: Settings = {
  duration: 10, hideTextInExam: false, allowBackspace: true,
  targetHi: 25, targetEn: 30, hideTextInLessons: false, dailyGoalMin: 30, fontSize: 30, showKeyboard: true, highlightWords: true, lastLang: 'hi', liveStats: true, sound: false, showAltCodes: false,
}
export const emptyProfile = (): ProfileData => ({ results: [], weak: {}, charStats: { hi: {}, en: {}, rg: {} }, settings: { ...defaultSettings } })

/** Fill in anything missing (old saves, cloud rows). */
export function normalizeProfile(d?: Partial<ProfileData>): ProfileData {
  const p = { ...emptyProfile(), ...(d ?? {}) } as ProfileData
  p.settings = { ...defaultSettings, ...p.settings }
  p.charStats = Object.assign({ hi: {}, en: {}, rg: {} }, p.charStats)
  p.results ??= []; p.weak ??= {}
  return p
}

function fresh(): AppState {
  return { profiles: [{ id: 'p1', name: 'Guest' }], current: 'p1', data: { p1: emptyProfile() }, customPassages: [] }
}

function load(): AppState {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw) as AppState
      for (const p of s.profiles) {
        s.data[p.id] = normalizeProfile(s.data[p.id])
        if (!s.uiV2) s.data[p.id].settings.fontSize = Math.max(30, s.data[p.id].settings.fontSize)
      }
      s.uiV2 = true
      // book pages were re-typed from the scan: drop old fixes made to the OCR text
      if (!s.bookV2 && s.passageEdits) for (const k of Object.keys(s.passageEdits)) if (/^bk-(hi|rg)-p/.test(k)) delete s.passageEdits[k]
      s.bookV2 = true
      return s
    }
  } catch { /* storage unavailable or corrupt */ }
  return fresh()
}

let state: AppState = load()
const listeners = new Set<() => void>()

function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* quota or blocked */ }
}

export function setState(fn: (s: AppState) => AppState) {
  state = fn(state)
  save()
  listeners.forEach(l => l())
}
export function getState() { return state }
export function subscribe(cb: () => void) { listeners.add(cb); return () => { listeners.delete(cb) } }

/** Save a corrected copy of a passage (used to fix scanned book text). */
export function editPassage(id: string, text: string) {
  setState(s => ({ ...s, passageEdits: { ...(s.passageEdits ?? {}), [id]: text } }))
}
export function resetPassage(id: string) {
  setState(s => { const e = { ...(s.passageEdits ?? {}) }; delete e[id]; return { ...s, passageEdits: e } })
}
export function replaceState(s: AppState) { setState(() => s) }

export function useStore<T>(sel: (s: AppState) => T): T {
  return useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => sel(state))
}

export const useProfile = () => useStore(s => s.data[s.current])

/** Language chosen last on any page; shared by Test, Lessons, Mistakes, Passages and Progress. */
// ---- languages this student has paid for (Hindi = Kruti Dev + Remington, English, or both) ----
export const ALL_LANGS: Lang[] = ['hi', 'rg', 'en']
let allowedLangs: Lang[] = ALL_LANGS
const langSubs = new Set<() => void>()
export function setAllowedLangs(l: Lang[]) {
  const next = l.length ? l : ALL_LANGS
  if (next.join() === allowedLangs.join()) return
  allowedLangs = next; langSubs.forEach(f => f())
}
export const getAllowedLangs = () => allowedLangs
export const useAllowedLangs = () => useSyncExternalStore(f => { langSubs.add(f); return () => { langSubs.delete(f) } }, () => allowedLangs)

export function useLang(): [Lang, (l: Lang) => void] {
  const last = useProfile().settings.lastLang
  const ok = useAllowedLangs()
  const lang = ok.includes(last) ? last : ok[0]
  return [lang, l => { if (ok.includes(l)) updateProfile(p => ({ ...p, settings: { ...p.settings, lastLang: l } })) }]
}

export function updateProfile(fn: (p: ProfileData) => ProfileData) {
  setState(s => ({ ...s, data: { ...s.data, [s.current]: fn(s.data[s.current]) } }))
}

export function addProfile(name: string) {
  const id = 'p' + Date.now()
  setState(s => ({ ...s, profiles: [...s.profiles, { id, name }], data: { ...s.data, [id]: emptyProfile() }, current: id }))
}
export function deleteProfile(id: string) {
  setState(s => {
    if (s.profiles.length <= 1) return s
    const profiles = s.profiles.filter(p => p.id !== id)
    const data = { ...s.data }; delete data[id]
    return { ...s, profiles, data, current: s.current === id ? profiles[0].id : s.current }
  })
}

export const uid = () => Math.random().toString(36).slice(2, 10)

// ---- Kruti Dev font (user-supplied file, kept in its own storage key) ----
const FONT_KEY = 'karan_typing_font'
/** Kruti Dev 010 shipped with the website (public/fonts/K010.ttf), so no computer needs it installed. */
async function loadBundledFont(): Promise<boolean> {
  try {
    const r = await fetch('./fonts/K010.ttf')
    if (!r.ok || !(r.headers.get('content-type') ?? '').match(/font|octet|ttf/)) return false
    await registerFont(await r.arrayBuffer())
    return true
  } catch { return false }
}
export async function loadSavedFont(): Promise<boolean> {
  if (await loadBundledFont()) return true
  try {
    const b64 = localStorage.getItem(FONT_KEY)
    if (!b64) return false
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0))
    await registerFont(bin.buffer)
    return true
  } catch { return false }
}
export async function saveFontFile(file: File): Promise<void> {
  const buf = await file.arrayBuffer()
  await registerFont(buf)
  let bin = ''
  const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  try { localStorage.setItem(FONT_KEY, btoa(bin)) } catch { /* too big to keep; works this session only */ }
}
/** Any other font a user loads (e.g. Vedmata), kept per computer. */
export async function saveExtraFont(family: string, file: File) {
  const buf = await file.arrayBuffer()
  await registerFont(buf, family)
  let bin = ''; const bytes = new Uint8Array(buf)
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  try { localStorage.setItem('tbk-font-' + family, btoa(bin)) } catch { /* too big */ }
}
export async function loadExtraFonts() {
  for (const family of ['VedmataUser']) {
    try { const b64 = localStorage.getItem('tbk-font-' + family); if (b64) await registerFont(Uint8Array.from(atob(b64), c => c.charCodeAt(0)).buffer, family) } catch { /* ignore */ }
  }
}
async function registerFont(buf: ArrayBuffer, family = 'KrutiDevUser') {
  const face = new FontFace(family, buf)
  await face.load()
  document.fonts.add(face)
}
export function krutidevInstalled(): boolean {
  try {
    const c = document.createElement('canvas').getContext('2d')!
    const sample = 'dkSu lk Hkkjr ds fy, 123'
    c.font = '40px monospace'; const base = c.measureText(sample).width
    for (const f of ["'KrutiDevUser'", "'Kruti Dev 010'", "'KrutiDev010'", "'Kruti Dev 10'"]) {
      c.font = `40px ${f}, monospace`
      if (Math.abs(c.measureText(sample).width - base) > 0.5) return true
    }
  } catch { /* ignore */ }
  return false
}
