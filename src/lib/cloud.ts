import { useSyncExternalStore, useEffect, useState } from 'react'
import { bestExam, archivedTests, archivedSeconds } from './archive'
import { createClient } from '@supabase/supabase-js'
import { getState, setState, subscribe, setAllowedLangs, ALL_LANGS, normalizeProfile, emptyProfile, type ProfileData, type ClassCfg, type Lang } from './store'
import { courseFor } from './coach'
import { lessonStatus, dayKey, wordsOn, settle, countsForSpeed } from './unlock'

// Public project keys (safe in the browser — every table is protected by row-level security).
const URL = 'https://sqvkswfvcqbjggchiixw.supabase.co'
const KEY = 'sb_publishable_CuJZy5lU3fsIS62wdviQsA_stKN_CFb'
// Sessions: students stay logged in on their own computer; an admin login on a shared computer lasts only
// until the browser is closed ("Keep me signed in" off) — the session then lives in sessionStorage.
const EPHEMERAL = 'tbk-ephemeral'
const useSession = () => { try { return sessionStorage.getItem(EPHEMERAL) === '1' } catch { return false } }
const authStore = {
  getItem: (k: string) => { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k) } catch { return null } },
  setItem: (k: string, v: string) => { try { if (useSession()) { sessionStorage.setItem(k, v); localStorage.removeItem(k) } else localStorage.setItem(k, v) } catch { /* ignore */ } },
  removeItem: (k: string) => { try { sessionStorage.removeItem(k); localStorage.removeItem(k) } catch { /* ignore */ } },
}
export const sb = createClient(URL, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'tbk-auth', storage: authStore } })

/** Usernames are turned into a hidden e-mail, so students only ever see a username. */
export const emailOf = (u: string) => `${u.trim().toLowerCase()}@typing-by-karan.vercel.app`

export interface Me { id: string; username: string; full_name: string; role: 'admin' | 'student'; batch: string; phone: string; active: boolean
  /** typing-class fees paid till this date (YYYY-MM-DD); null = not activated; undefined = unknown (offline) */
  fees_until?: string | null
  /** the admin lets this student stay signed in after the browser closes */
  stay_signed_in?: boolean
  /** paid course: hi = Hindi (Kruti Dev + Remington), en = English, both; null = everything */
  course?: Course }
export type Course = 'hi' | 'en' | 'both' | null
export const langsFor = (c: Course | undefined): Lang[] => c === 'hi' ? ['hi', 'rg'] : c === 'en' ? ['en'] : ['hi', 'rg', 'en']
export const COURSE_NAME: Record<string, string> = { hi: 'Hindi only', en: 'English only', both: 'Hindi + English' }
function applyCourse(me: { id: string; role?: string; course?: Course } | null) {
  if (!me) { setAllowedLangs(ALL_LANGS); return }
  const c = me.role === 'admin' ? null : me.course ?? null
  try { localStorage.setItem('tbk-course-' + me.id, c ?? '') } catch { /* ignore */ }
  setAllowedLangs(langsFor(c))
}
export const adminSetCourse = (userId: string, course: Course) => rpc('admin_set_course', { p_user: userId, p_course: course })

// ---------- fees: the typing website works only while the student's fees are paid ----------
/** Today's date in India (YYYY-MM-DD) — the server uses the same day. */
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5)
export interface FeeInfo { ok: boolean; until: string | null; daysLeft: number | null; state: 'none' | 'expired' | 'due' | 'ok' | 'unknown' }
export function feeInfo(until: string | null | undefined): FeeInfo {
  if (until === undefined) return { ok: true, until: null, daysLeft: null, state: 'unknown' }
  if (!until) return { ok: false, until: null, daysLeft: null, state: 'none' }
  const d = daysBetween(todayIST(), until)
  return { ok: d >= 0, until, daysLeft: d, state: d < 0 ? 'expired' : d <= 3 ? 'due' : 'ok' }
}
export const hasAccess = (me: Me | null) => !!me && (me.role === 'admin' || feeInfo(me.fees_until).ok)
export const fmtDate = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
export type Sync = 'idle' | 'saving' | 'saved' | 'offline'
interface CloudState { status: 'loading' | 'guest' | 'in'; me: Me | null; sync: Sync; error: string; locked?: boolean }

let cs: CloudState = { status: 'loading', me: null, sync: 'idle', error: '' }
const ls = new Set<() => void>()
const setCs = (patch: Partial<CloudState>) => { cs = { ...cs, ...patch }; ls.forEach(l => l()) }
export const useCloud = () => useSyncExternalStore(cb => { ls.add(cb); return () => { ls.delete(cb) } }, () => cs)
export const getCloud = () => cs
export const isAdmin = () => cs.me?.role === 'admin'

const GUEST_KEY = 'tbk-guest-ok'
export const guestChosen = () => { try { return localStorage.getItem(GUEST_KEY) === '1' } catch { return false } }
export const chooseGuest = () => { try { localStorage.setItem(GUEST_KEY, '1') } catch { /* ignore */ } setCs({ status: 'guest' }) }
const dirtyKey = (id: string) => 'tbk-dirty-' + id
const isDirty = (id: string) => { try { return localStorage.getItem(dirtyKey(id)) === '1' } catch { return false } }
const setDirty = (id: string, v: boolean) => { try { if (v) localStorage.setItem(dirtyKey(id), '1'); else localStorage.removeItem(dirtyKey(id)) } catch { /* ignore */ } }

export function friendlyError(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  if (/invalid login credentials/i.test(m)) return 'Wrong username or password.'
  if (/banned/i.test(m)) return 'This account is disabled. Please contact Karan.'
  if (/fetch|network|Failed to/i.test(m)) return 'No internet connection. Check the network and try again.'
  return m
}

// ---------------------------------------------------------------- summary for the admin list
export interface Summary {
  tests: number; last: string | null; minutes: number; minutes7: number; tests7: number
  acc7: number; wpm7: number; best: Record<Lang, number>; lessons: Record<Lang, number>; weak: number
  /** correct words typed per day, last 7 days */
  days: Record<string, number>
}
export function summarize(p: ProfileData): Summary {
  const now = Date.now()
  const wk = p.results.filter(r => now - Date.parse(r.date) < 7 * 864e5)
  const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0
  const best = (l: Lang) => bestExam(p, l)
  const cls = getState().cls
  const lessons = (l: Lang) => courseFor(l).filter(ls => lessonStatus(p, cls, l, ls.id, cs.me?.id).passed).length
  const days: Record<string, number> = {}
  for (let i = 0; i < 7; i++) { const k = dayKey(new Date(now - i * 864e5)); const w = wordsOn(p, k); if (w) days[k] = w }
  return {
    tests: p.results.length + archivedTests(p), last: p.results.length ? p.results[p.results.length - 1].date : null,
    minutes: Math.round((p.results.reduce((a, r) => a + r.stats.seconds, 0) + archivedSeconds(p)) / 60),
    minutes7: Math.round(wk.reduce((a, r) => a + r.stats.seconds, 0) / 60), tests7: wk.length,
    acc7: avg(wk.map(r => r.stats.accuracy)), wpm7: avg(wk.filter(r => r.mode === 'exam' && countsForSpeed(r)).map(r => r.stats.netWpm)),
    best: { hi: best('hi'), rg: best('rg'), en: best('en') }, lessons: { hi: lessons('hi'), rg: lessons('rg'), en: lessons('en') },
    weak: Object.values(p.weak).filter(w => w.streak < 3).length, days,
  }
}

// ---------------------------------------------------------------- push my practice data
let timer: ReturnType<typeof setTimeout> | null = null
let lastPushed: ProfileData | null = null
async function push() {
  timer = null
  const me = cs.me; if (!me) return
  const data = getState().data[me.id]; if (!data || data === lastPushed) return
  setCs({ sync: 'saving' })
  const { error } = await sb.from('student_state').upsert({ user_id: me.id, state: data, summary: summarize(data), updated_at: new Date().toISOString() })
  if (error) { setCs({ sync: 'offline' }); return }
  lastPushed = data
  if (getState().data[me.id] === data) setDirty(me.id, false)
  setCs({ sync: 'saved' })
}
export const flush = () => { if (timer) { clearTimeout(timer); return push() } }
subscribe(() => {
  const me = cs.me
  if (!me || cs.status !== 'in') return
  const d = getState().data[me.id]
  if (!d || d === lastPushed) return
  setDirty(me.id, true)
  if (timer) clearTimeout(timer)
  timer = setTimeout(push, 1500)
})
setInterval(() => { if (cs.me && cs.sync === 'offline') push() }, 30000)
addEventListener('online', () => { if (cs.me) push() })

// ---------------------------------------------------------------- class settings (notice, rules, passages)
/** Students stay signed in after the browser closes only when the admin allows it (for this student, or for the whole
 *  class). Moves the saved login between this browser session and the computer, as the setting says. */
async function applyStay(cls: ClassCfg | undefined) {
  const me = cs.me
  if (!me || me.role === 'admin' || cs.status !== 'in') return
  const { data } = await sb.from('profiles').select('stay_signed_in').eq('id', me.id).maybeSingle()
  const mine = data ? !!(data as { stay_signed_in?: boolean }).stay_signed_in : !!me.stay_signed_in
  const allowed = mine || !!cls?.staySignedIn
  const keys = (st: Storage) => { const out: string[] = []; for (let i = 0; i < st.length; i++) { const k = st.key(i); if (k && (k.startsWith('tbk-auth') || k === 'tbk-sid')) out.push(k) } return out }
  try {
    if (allowed && useSession()) {
      for (const k of keys(sessionStorage)) { localStorage.setItem(k, sessionStorage.getItem(k)!); sessionStorage.removeItem(k) }
      sessionStorage.removeItem(EPHEMERAL)
    } else if (!allowed && !useSession()) {
      sessionStorage.setItem(EPHEMERAL, '1')
      for (const k of keys(localStorage)) { sessionStorage.setItem(k, localStorage.getItem(k)!); localStorage.removeItem(k) }
    }
  } catch { /* ignore */ }
}
export async function pullClass() {
  const { data, error } = await sb.from('class_config').select('data').eq('id', 1).maybeSingle()
  if (error || !data) return
  const cls = (data.data ?? {}) as ClassCfg
  setState(s => {
    const next = { ...s, cls }
    // students follow the teacher's targets and time
    const me = cs.me
    if (me && me.role !== 'admin' && s.data[me.id]) {
      const st = { ...s.data[me.id].settings }
      if (cls.targetHi) st.targetHi = cls.targetHi
      if (cls.targetEn) st.targetEn = cls.targetEn
      if (cls.dailyGoalMin) st.dailyGoalMin = cls.dailyGoalMin
      if (cls.examDuration) st.duration = cls.examDuration
      if (cls.noBackspaceInExam) st.allowBackspace = false
      next.data = { ...s.data, [me.id]: { ...s.data[me.id], settings: st } }
    }
    // lessons already earned stay open (also saves passes made before this was added)
    if (me && next.data[me.id]) {
      const d = next.data[me.id], kept = settle(settle(d, s.cls, me.id), cls, me.id)
      if (kept !== d) next.data = { ...next.data, [me.id]: kept }
    }
    return next
  })
  applyStay(cls)
  // the teacher reset the class: replace this computer's copy with the (now empty) online copy
  const me = cs.me
  if (me && cls.resetAt) {
    const seenKey = 'tbk-reset-' + me.id
    let seen: string | null = null
    try { seen = localStorage.getItem(seenKey) } catch { /* ignore */ }
    if (seen !== cls.resetAt) {
      const { data: row, error: e2 } = await sb.from('student_state').select('state').eq('user_id', me.id).maybeSingle()
      if (!e2) {
        const fresh = normalizeProfile((row?.state ?? {}) as ProfileData)
        if (timer) { clearTimeout(timer); timer = null }
        lastPushed = fresh
        setState(st => ({ ...st, data: { ...st.data, [me.id]: { ...fresh, settings: st.data[me.id]?.settings ?? fresh.settings } } }))
        lastPushed = getState().data[me.id]
        setDirty(me.id, false)
        try { localStorage.setItem(seenKey, cls.resetAt) } catch { /* ignore */ }
      }
    }
  }
}
export async function adminReset(o: { results: boolean; students: boolean; classCfg: boolean; admin: boolean }) {
  const r = await rpc('admin_reset', { p_results: o.results, p_students: o.students, p_class: o.classCfg, p_admin_results: o.admin }) as { students_deleted: number; testseries_kept?: number; accounts_cleared: number; admins_cleared: number }
  await pullClass()
  return r
}
export async function saveClass(patch: Partial<ClassCfg>) {
  const cls = { ...(getState().cls ?? {}), ...patch }
  const { error } = await sb.from('class_config').update({ data: cls, updated_at: new Date().toISOString() }).eq('id', 1)
  if (error) throw error
  setState(s => ({ ...s, cls }))
}

// ---------------------------------------------------------------- sign in / out
async function enter(userId: string, fresh = false) {
  const { data: me, error } = await sb.from('profiles').select('*').eq('id', userId).maybeSingle()
  if (error || !me) {
    // offline but a session exists: keep working from the local copy
    const cached = getState().profiles.find(p => p.id === userId && p.cloud)
    if (cached) {
      let c: Course = null; try { c = (localStorage.getItem('tbk-course-' + userId) || null) as Course } catch { /* ignore */ }
      setAllowedLangs(langsFor(c))
      setCs({ status: 'in', me: { id: userId, username: '', full_name: cached.name, role: 'student', batch: '', phone: '', active: true, course: c }, sync: 'offline' }); return
    }
    await sb.auth.signOut(); setCs({ status: 'guest', me: null, error: friendlyError(error ?? 'Account not found') }); return
  }
  if (!me.active) { await sb.auth.signOut(); setCs({ status: 'guest', me: null, error: 'This account is disabled. Please contact Karan.' }); return }
  applyCourse(me as Me)
  if (me.role === 'admin' && await needsCode().catch(() => false)) { await sb.auth.signOut(); setCs({ status: 'guest', me: null, error: 'Please log in again and type the two-step code.' }); return }
  // fees not paid: stay logged in but show the "access paused" screen; nothing is loaded or saved
  if (!hasAccess(me as Me)) { setCs({ status: 'in', me: me as Me, error: '', sync: 'idle', locked: true }); startSession(fresh); return }

  const { data: row } = await sb.from('student_state').select('state, updated_at').eq('user_id', userId).maybeSingle()
  const local = getState().data[userId]
  let mine: ProfileData
  if (local && isDirty(userId)) mine = local // unsaved practice on this computer wins
  else if (row && row.state && Object.keys(row.state).length) mine = normalizeProfile(row.state as ProfileData)
  else {
    // brand-new account: offer to bring practice already done on this computer as a guest
    const s = getState()
    const guest = s.profiles.filter(p => !p.cloud).map(p => ({ p, d: s.data[p.id] })).filter(x => x.d?.results.length).sort((a, b) => b.d.results.length - a.d.results.length)[0]
    mine = guest && confirm(`Copy ${guest.d.results.length} practice results from "${guest.p.name}" on this computer into your account (${me.full_name})?`) ? normalizeProfile(structuredClone(guest.d)) : emptyProfile()
    setDirty(userId, true)
  }
  lastPushed = isDirty(userId) ? null : mine
  setState(s => ({
    ...s,
    profiles: [...s.profiles.filter(p => p.id !== userId), { id: userId, name: me.full_name, cloud: true }],
    data: { ...s.data, [userId]: mine }, current: userId,
  }))
  setCs({ status: 'in', me: me as Me, error: '', sync: 'saved', locked: false })
  startSession(fresh)
  await pullClass()
  if (isDirty(userId)) push()
}


// ---------------------------------------------------------------- sessions: one computer at a time, who is online
const SID = 'tbk-sid', LOGIN_MSG = 'tbk-login-msg'
let pingTimer: ReturnType<typeof setInterval> | null = null
/** "Chrome · Windows", "Chrome · Android phone" … shown to the admin in the login history. */
export function deviceName(ua = navigator.userAgent): string {
  const b = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox\//.test(ua) ? 'Firefox'
    : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Browser'
  const o = /Android/.test(ua) ? (/Mobile/.test(ua) ? 'Android phone' : 'Android tablet') : /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad'
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X|Macintosh/.test(ua) ? 'Mac' : /CrOS/.test(ua) ? 'Chromebook' : /Linux/.test(ua) ? 'Linux' : 'computer'
  return `${b} · ${o}`
}
async function startSession(fresh: boolean) {
  let sid = authStore.getItem(SID)
  if (fresh || !sid) {
    const { data, error } = await sb.rpc('typing_start_session', { p_device: deviceName() })
    if (error || !data) return
    sid = data as string; authStore.setItem(SID, sid)
  }
  if (pingTimer) clearInterval(pingTimer)
  pingTimer = setInterval(ping, 60 * 1000)
  ping()
}
let pinging = false
async function ping() {
  const sid = authStore.getItem(SID)
  if (!sid || cs.status !== 'in' || pinging) return
  pinging = true
  try {
    const { data, error } = await sb.rpc('typing_ping', { p_session: sid })
    if (error || !data || data === 'ok') return
    if (data === 'missing') { authStore.removeItem(SID); return startSession(true) }
    // this login was ended somewhere else
    if (data === 'replaced' && cs.me?.role === 'admin') return startSession(true)
    const why = data === 'replaced' ? 'You were logged out because your account was opened on another computer or phone. Only one login at a time is allowed.'
      : data === 'admin' ? 'Karan logged you out. Please log in again.' : 'You were logged out. Please log in again.'
    try { sessionStorage.setItem(LOGIN_MSG, why) } catch { /* ignore */ }
    authStore.removeItem(SID)
    const wasAdmin = cs.me?.role === 'admin'
    await logout(true)
    location.hash = wasAdmin ? 'admin-login' : 'login'
  } finally { pinging = false }
}
async function endSession() {
  if (pingTimer) { clearInterval(pingTimer); pingTimer = null }
  const sid = authStore.getItem(SID)
  authStore.removeItem(SID)
  if (sid) await sb.rpc('typing_end_session', { p_session: sid }).then(() => {}, () => {})
}
/** Message for the login page ("logged out because …"), shown once. */
export function takeLoginMessage(): string {
  try { const m = sessionStorage.getItem(LOGIN_MSG) ?? sessionStorage.getItem('tbk-admin-msg') ?? ''; sessionStorage.removeItem(LOGIN_MSG); sessionStorage.removeItem('tbk-admin-msg'); return m } catch { return '' }
}
export interface Presence { user_id: string; full_name: string; username: string; batch: string; role: string; device: string; started_at: string; last_seen: string; ended_at: string | null; end_reason: string | null; online: boolean }
export const adminOnline = () => rpc('admin_online', {}) as Promise<Presence[]>
export const adminLoginLog = (o: { user?: string | null; limit?: number; offset?: number; students?: boolean }) =>
  rpc('admin_login_log', { p_user: o.user ?? null, p_limit: o.limit ?? 50, p_offset: o.offset ?? 0, p_students: !!o.students }) as Promise<{ count: number; rows: (Presence & { id: string })[] }>
export const adminSetStay = (userId: string, on: boolean) => rpc('admin_set_stay_signed_in', { p_user: userId, p_on: on })
export const adminEndSessions = (userId: string) => rpc('admin_end_sessions', { p_user: userId }) as Promise<number>

/** mode 'student': the student portal (admins are sent to the admin login).
 *  mode 'admin': the separate admin login; only admin accounts get in. */
export async function login(username: string, password: string, mode: 'student' | 'admin' = 'student', keep = false) {
  // everyone is logged out when the browser closes. The admin may tick "Keep me signed in" for himself;
  // students stay signed in only if the admin allowed it (see applyStay)
  try { if (mode === 'student' || !keep) sessionStorage.setItem(EPHEMERAL, '1'); else sessionStorage.removeItem(EPHEMERAL) } catch { /* ignore */ }
  const { data, error } = await sb.auth.signInWithPassword({ email: emailOf(username), password })
  if (error) throw new Error(friendlyError(error))
  const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).maybeSingle()
  const role = (p as { role?: string } | null)?.role
  if (mode === 'student' && role === 'admin') { await sb.auth.signOut(); throw new Error('This is an admin account. Please use the Admin login page.') }
  if (mode === 'admin' && role !== 'admin') { await sb.auth.signOut(); throw new Error('This page is only for the admin. Students log in on the Student login page.') }
  if (role === 'admin' && await needsCode()) throw new CodeNeeded(data.user.id)
  await enter(data.user.id, true)
}

// ---------- two-step login for the admin (code from an authenticator app) ----------
export class CodeNeeded extends Error { userId: string; constructor(userId: string) { super('code'); this.userId = userId } }
/** true when this account has two-step login on and this login has not given the code yet */
export async function needsCode() {
  const { data } = await sb.auth.mfa.getAuthenticatorAssuranceLevel()
  return !!data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
}
export async function verifyCode(userId: string, code: string) {
  const { data: f, error: e1 } = await sb.auth.mfa.listFactors()
  if (e1) throw new Error(friendlyError(e1))
  const factor = f?.totp?.find(x => x.status === 'verified')
  if (!factor) throw new Error('Two-step login is not set up on this account.')
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.replace(/\s/g, '') })
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? 'Wrong or old code. Type the 6 digits shown in the app now.' : friendlyError(error))
  await enter(userId, true)
}
export async function cancelCode() { await sb.auth.signOut().catch(() => {}) }
export async function twoStepStatus() {
  const { data, error } = await sb.auth.mfa.listFactors()
  if (error) throw new Error(friendlyError(error))
  return { on: !!data?.totp?.some(x => x.status === 'verified'), factors: data?.all ?? [] }
}
export async function startTwoStep() {
  // remove half-finished setups first
  const { data } = await sb.auth.mfa.listFactors()
  for (const f of data?.all ?? []) if (f.status !== 'verified') await sb.auth.mfa.unenroll({ factorId: f.id })
  const { data: en, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Admin phone ' + new Date().toISOString().slice(0, 10) })
  if (error) throw new Error(friendlyError(error))
  return { factorId: en.id, qr: en.totp.qr_code, secret: en.totp.secret }
}
export async function finishTwoStep(factorId: string, code: string) {
  const { error } = await sb.auth.mfa.challengeAndVerify({ factorId, code: code.replace(/\s/g, '') })
  if (error) throw new Error(/invalid|expired/i.test(error.message) ? 'Wrong code. Type the 6 digits shown in the app now.' : friendlyError(error))
}
export async function stopTwoStep() {
  const { data } = await sb.auth.mfa.listFactors()
  for (const f of data?.all ?? []) { const { error } = await sb.auth.mfa.unenroll({ factorId: f.id }); if (error) throw new Error(friendlyError(error)) }
}

export async function logout(force = false) {
  const me = cs.me
  if (me) { await flush(); if (isDirty(me.id)) await push() }
  if (!force && me && isDirty(me.id) && !confirm('Your last results could not be saved online (no internet). Log out anyway and lose them?')) return
  await endSession()
  await sb.auth.signOut().catch(() => {})
  try { sessionStorage.removeItem(EPHEMERAL) } catch { /* ignore */ }
  dispatchEvent(new Event('tbk-logout'))
  if (me) {
    setDirty(me.id, false)
    // shared class computers: remove this student's data from the browser
    setState(s => {
      const data = { ...s.data }; delete data[me.id]
      let profiles = s.profiles.filter(p => p.id !== me.id)
      if (!profiles.length) { profiles = [{ id: 'p1', name: 'Guest' }]; data.p1 = emptyProfile() }
      return { ...s, profiles, data, current: profiles[0].id, cls: undefined }
    })
  }
  lastPushed = null
  setCs({ status: 'guest', me: null, sync: 'idle' }); setAllowedLangs(ALL_LANGS)
}

export async function changeMyPassword(pw: string) {
  if (cs.me?.role !== 'admin') throw new Error('Only the admin can change passwords')
  const { error } = await sb.auth.updateUser({ password: pw })
  if (error) throw new Error(friendlyError(error))
}

/** Browser was closed without logging out (session ended): remove that student's practice data from this computer,
 *  like Log out does — unless some of it is not saved online yet (it is kept, and saved at their next login). */
function forgetClosedSessions() {
  const st = getState(), gone = st.profiles.filter(p => p.cloud && !isDirty(p.id)).map(p => p.id)
  if (!gone.length) return
  setState(s => {
    const data = { ...s.data }; for (const id of gone) delete data[id]
    let profiles = s.profiles.filter(p => !gone.includes(p.id))
    if (!profiles.length) { profiles = [{ id: 'p1', name: 'Guest' }]; data.p1 = emptyProfile() }
    return { ...s, profiles, data, current: profiles.some(p => p.id === s.current) ? s.current : profiles[0].id, cls: undefined }
  })
}
export async function initCloud() {
  const { data } = await sb.auth.getSession()
  if (data.session) await enter(data.session.user.id)
  else { forgetClosedSessions(); setCs({ status: 'guest' }) }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ping() })
  addEventListener('focus', () => { if (cs.status === 'in') pullClass() })
  setInterval(() => { if (cs.status === 'in') pullClass() }, 5 * 60 * 1000)
  addEventListener('beforeunload', () => { if (timer) push() })
}

// ---------------------------------------------------------------- admin calls
/** The server sends at most 1000 rows per request, so long lists are fetched in pages of 1000 until all are in. */
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>, size = 1000): Promise<T[]> {
  const out: T[] = []
  for (let from = 0; ; from += size) {
    const { data, error } = await page(from, from + size - 1)
    if (error) throw new Error(friendlyError(error as never))
    out.push(...(data ?? []))
    if (!data || data.length < size) return out
  }
}
export interface StudentRow extends Me { created_at: string; summary: Partial<Summary>; updated_at: string | null }
export async function adminList(): Promise<StudentRow[]> {
  const [ps, st] = await Promise.all([
    fetchAll<Me & { created_at: string }>((a, b) => sb.from('profiles').select('*').order('created_at').order('id').range(a, b)),
    fetchAll<{ user_id: string; summary: Partial<Summary>; updated_at: string | null }>((a, b) => sb.from('student_state').select('user_id, summary, updated_at').order('user_id').range(a, b)),
  ])
  const m = new Map(st.map(r => [r.user_id, r]))
  return ps.map(p => ({ ...p, summary: m.get(p.id)?.summary ?? {}, updated_at: m.get(p.id)?.updated_at ?? null }))
}
export async function adminState(id: string): Promise<ProfileData> {
  const { data, error } = await sb.from('student_state').select('state').eq('user_id', id).maybeSingle()
  if (error) throw new Error(friendlyError(error))
  return normalizeProfile((data?.state ?? {}) as ProfileData)
}
/** The password Karan last set for this account (null = set before passwords were saved). */
export async function adminPassword(id: string): Promise<{ password: string; set_at: string } | null> {
  const { data, error } = await sb.from('student_passwords').select('password, set_at').eq('user_id', id).maybeSingle()
  if (error) return null
  return data
}
export async function adminResetProgress(id: string) {
  const fresh = emptyProfile()
  const { error } = await sb.from('student_state').update({ state: fresh, summary: summarize(fresh), updated_at: new Date().toISOString() }).eq('user_id', id)
  if (error) throw new Error(friendlyError(error))
}
export const rpc = async (fn: string, args: Record<string, unknown>) => {
  const { data, error } = await sb.rpc(fn, args)
  if (error) throw new Error(friendlyError(error))
  return data
}
export const adminCreate = (a: { username: string; full_name: string; password: string; batch: string; phone: string; role?: 'admin' | 'student' }) =>
  rpc('admin_create_user', { p_username: a.username, p_full_name: a.full_name, p_password: a.password, p_batch: a.batch, p_phone: a.phone, p_role: a.role ?? 'student' })
export const adminSetPassword = (id: string, pw: string) => rpc('admin_set_password', { p_user: id, p_password: pw })
export const adminUpdate = (id: string, a: { full_name: string; batch: string; phone: string; active: boolean }) =>
  rpc('admin_update_user', { p_user: id, p_full_name: a.full_name, p_batch: a.batch, p_phone: a.phone, p_active: a.active })
export const adminDelete = (id: string) => rpc('admin_delete_user', { p_user: id }) as Promise<'deleted' | 'typing_only'>

// ---------- public institute info (shown on the public website, edited by the admin) ----------
export interface CourseInfo { show?: boolean; fee?: string; duration?: string }
export interface SiteInfo {
  notice?: string; phone?: string; whatsapp?: string; email?: string; address?: string; mapUrl?: string
  timings?: string; about?: string; aboutKaran?: string; instagram?: string; youtube?: string
  services?: string; courses?: Record<string, CourseInfo>
  /** uploaded photos (URLs) replacing the default ones */
  photos?: Partial<Record<'hero' | 'lab' | 'students' | 'login' | 'about', string>>; gallery?: string[]
  batches?: { id: string; name: string; start: string; minutes: number; days: string; course: string; seats: number }[]
  /** monthly fee plans (Hindi, English, both) — used on the website, in admissions and when recording fees */
  plans?: Plan[]
}
export interface Plan { key: 'hi' | 'en' | 'both'; name: string; fee: number; covers: string }
export const DEFAULT_PLANS: Plan[] = [
  { key: 'hi', name: 'Hindi typing', fee: 700, covers: 'Kruti Dev + Remington Gail, CTSP practice' },
  { key: 'en', name: 'English typing', fee: 700, covers: 'Touch typing to exam speed' },
  { key: 'both', name: 'Hindi + English', fee: 1200, covers: 'Both courses together' },
]
export const plansOf = (info: SiteInfo): Plan[] => DEFAULT_PLANS.map(d => ({ ...d, ...(info.plans ?? []).find(p => p.key === d.key) }))
/** the plan a course name belongs to ("Hindi + English", "Hindi typing — Kruti Dev", …) */
export function planFor(info: SiteInfo, course: string | null | undefined): Plan | undefined {
  const c = (course ?? '').toLowerCase(), ps = plansOf(info)
  if (!c) return undefined
  const exact = ps.find(p => p.name.toLowerCase() === c); if (exact) return exact
  if (c.includes('hindi') && c.includes('english') || c.includes('both')) return ps.find(p => p.key === 'both')
  if (c.includes('english')) return ps.find(p => p.key === 'en')
  if (c.includes('hindi') || c.includes('kruti') || c.includes('remington') || c.includes('ctsp')) return ps.find(p => p.key === 'hi')
  return undefined
}
export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN')
const SITE_KEY = 'tbk-site-info'
let siteCache: SiteInfo | null = (() => { try { return JSON.parse(localStorage.getItem(SITE_KEY) || 'null') } catch { return null } })()
const siteSubs = new Set<() => void>()
export async function fetchSiteInfo(): Promise<SiteInfo> {
  const { data, error } = await sb.from('site_info').select('data').eq('id', 1).maybeSingle()
  if (error) throw new Error(error.message)
  siteCache = (data?.data ?? {}) as SiteInfo
  try { localStorage.setItem(SITE_KEY, JSON.stringify(siteCache)) } catch { /* ignore */ }
  siteSubs.forEach(f => f())
  return siteCache
}
export async function saveSiteInfo(d: SiteInfo) {
  const { error } = await sb.from('site_info').update({ data: d, updated_at: new Date().toISOString() }).eq('id', 1)
  if (error) throw new Error(error.message)
  siteCache = d
  try { localStorage.setItem(SITE_KEY, JSON.stringify(d)) } catch { /* ignore */ }
  siteSubs.forEach(f => f())
}
/** Institute info, cached; refreshed from the server once per page load. */
export function useSiteInfo(): SiteInfo {
  const [, force] = useState(0)
  useEffect(() => {
    const f = () => force(x => x + 1)
    siteSubs.add(f)
    if (!siteFetched) { siteFetched = true; fetchSiteInfo().catch(() => { /* offline: keep cache */ }) }
    return () => { siteSubs.delete(f) }
  }, [])
  return siteCache ?? {}
}
let siteFetched = false

/** Check the fees date again (after paying, or when the day changes). Unlocks without logging out. */
export async function recheckAccess() {
  const me = cs.me
  if (!me) return
  const { data } = await sb.from('profiles').select('*').eq('id', me.id).maybeSingle()
  if (!data) return
  if (cs.locked && hasAccess(data as Me)) { await enter(me.id); return }
  applyCourse(data as Me)
  setCs({ me: { ...me, ...(data as Me) }, locked: !hasAccess(data as Me) })
}

// ---------- admin: fees ----------
export type PayMode = 'Cash' | 'UPI' | 'Card' | 'Bank transfer' | 'Other'
export interface Payment { id: number; user_id: string; amount: number; months: number; paid_on: string; until: string | null; note: string; created_at: string; mode: PayMode; receipt_no: string | null }
export async function adminPayments(userId: string): Promise<Payment[]> {
  return fetchAll<Payment>((a, b) => sb.from('fee_payments').select('*').eq('user_id', userId).order('paid_on', { ascending: false }).order('id', { ascending: false }).range(a, b))
}
export interface FeeRow extends Payment { full_name: string | null; username: string | null; batch: string | null; phone: string | null }
export interface FeePage { count: number; total: number; modes: Record<string, number>; rows: FeeRow[] }
/** One page of payments (newest first) + the count, total and mode split of ALL matching payments, worked out by the database. */
export const adminFeeList = (o: { from?: string | null; to?: string | null; q?: string; limit?: number; offset?: number }) =>
  rpc('admin_fee_list', { p_from: o.from ?? null, p_to: o.to ?? null, p_q: o.q ?? '', p_limit: o.limit ?? 50, p_offset: o.offset ?? 0 }) as Promise<FeePage>
export const adminFeeMonths = () => rpc('admin_fee_months', {}) as Promise<string[]>
/** Every matching payment, fetched 1000 at a time (for Excel and the printed report). */
export async function adminFeeAll(o: { from?: string | null; to?: string | null; q?: string }): Promise<FeeRow[]> {
  const out: FeeRow[] = []
  for (let off = 0; ; off += 1000) {
    const pg = await adminFeeList({ ...o, limit: 1000, offset: off })
    out.push(...pg.rows)
    if (pg.rows.length < 1000 || out.length >= pg.count) return out
  }
}
export const adminAddPayment = (userId: string, o: { amount: number; months: number; until?: string | null; note?: string; paidOn?: string; mode?: PayMode }) =>
  rpc('admin_add_payment', { p_user: userId, p_amount: o.amount, p_months: o.months, p_until: o.until ?? null, p_note: o.note ?? '', p_paid_on: o.paidOn ?? null, p_mode: o.mode ?? 'Cash' }) as Promise<{ id: number; until: string; receipt_no: string }>
/** A student's own payments (receipts) — readable by that student. */
export async function myPayments(): Promise<Payment[]> {
  const me = cs.me; if (!me) return []
  return fetchAll<Payment>((a, b) => sb.from('fee_payments').select('*').eq('user_id', me.id).order('paid_on', { ascending: false }).order('id', { ascending: false }).range(a, b)).catch(() => [])
}
export const adminSetFeesUntil = (userId: string, until: string | null) => rpc('admin_set_fees_until', { p_user: userId, p_until: until })
export const adminDeletePayment = (id: number) => rpc('admin_delete_payment', { p_id: id })
