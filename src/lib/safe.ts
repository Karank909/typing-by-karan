// Backups, password vault (PIN), site photos and batches — admin tools that keep the institute's data safe.
import { sb, rpc, friendlyError, type SiteInfo } from './cloud'

// ---------------------------------------------------------------- backups
export interface Snapshot { id: number; created_at: string; kind: string; size: number }
export const adminBackup = () => rpc('admin_backup', {}) as Promise<Record<string, unknown>>
export const adminSnapshot = () => rpc('admin_snapshot', {}) as Promise<number>
export async function listSnapshots(): Promise<Snapshot[]> {
  const { data, error } = await sb.from('backup_snapshots').select('id, created_at, kind, size').order('id', { ascending: false })
  if (error) throw new Error(friendlyError(error))
  return (data ?? []) as Snapshot[]
}
export async function snapshotData(id: number): Promise<Record<string, unknown>> {
  const { data, error } = await sb.from('backup_snapshots').select('data').eq('id', id).maybeSingle()
  if (error || !data) throw new Error(friendlyError(error ?? 'Snapshot not found'))
  return data.data as Record<string, unknown>
}
export type RestorePart = 'progress' | 'fees' | 'settings' | 'admissions'
export const adminRestore = (data: unknown, parts: RestorePart[]) =>
  rpc('admin_restore', { p_data: data, p_parts: parts }) as Promise<{ progress: number; fees: number; skipped: number; admissions?: number }>
export async function lastHeartbeat(): Promise<{ last_at: string | null; pings: number } | null> {
  const { data } = await sb.from('heartbeat').select('last_at, pings').eq('id', 1).maybeSingle()
  return data as { last_at: string | null; pings: number } | null
}
const LAST_DL = 'tbk-last-backup-download'
export const lastDownload = () => { try { return localStorage.getItem(LAST_DL) } catch { return null } }
export function downloadJson(obj: unknown, name: string) {
  const blob = new Blob([JSON.stringify(obj, null, 1)], { type: 'application/json' })
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  try { localStorage.setItem(LAST_DL, new Date().toISOString()) } catch { /* ignore */ }
}

// ---------------------------------------------------------------- password vault
// Saved student passwords are encrypted in this browser with a key made from Karan's PIN (PBKDF2 → AES-GCM).
// The server only ever stores the scrambled text, so a leaked admin session or database copy shows no passwords.
const enc = new TextEncoder(), dec = new TextDecoder()
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u))
const unb64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))
let vaultKey: CryptoKey | null = null
const subs = new Set<() => void>()
export const vaultUnlocked = () => !!vaultKey
export const onVault = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export function lockVault() { vaultKey = null; subs.forEach(f => f()) }
addEventListener('tbk-logout', () => lockVault())
async function derive(pin: string, salt: Uint8Array, iter: number) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt as BufferSource, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
}
async function seal(key: CryptoKey, text: string) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text)))
  return b64(iv) + '.' + b64(ct)
}
async function open(key: CryptoKey, packed: string) {
  const [iv, ct] = packed.split('.')
  return dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct)))
}
export async function vaultInfo(): Promise<{ salt: string; check_cipher: string; iter: number } | null> {
  const { data } = await sb.from('admin_vault').select('salt, check_cipher, iter').eq('id', 1).maybeSingle()
  return data as { salt: string; check_cipher: string; iter: number } | null
}
/** First time: create the PIN, then lock every old readable copy with it. */
export async function createVault(pin: string) {
  if (!/^\d{4,8}$/.test(pin)) throw new Error('PIN must be 4 to 8 digits')
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 210000
  const key = await derive(pin, salt, iter)
  await rpc('admin_set_vault', { p_salt: b64(salt), p_check: await seal(key, 'karan-ok'), p_iter: iter })
  vaultKey = key; subs.forEach(f => f())
  // move old readable copies into the vault
  const { data } = await sb.from('student_passwords').select('user_id, password').not('password', 'is', null)
  for (const r of (data ?? []) as { user_id: string; password: string }[]) await rpc('admin_store_secret', { p_user: r.user_id, p_cipher: await seal(key, r.password) })
  return (data ?? []).length
}
export async function unlockVault(pin: string) {
  const v = await vaultInfo()
  if (!v) throw new Error('No PIN set yet')
  const key = await derive(pin, unb64(v.salt), v.iter)
  try { if (await open(key, v.check_cipher) !== 'karan-ok') throw 0 } catch { throw new Error('Wrong PIN') }
  vaultKey = key; subs.forEach(f => f())
  // any readable copy left over (e.g. made by an old version) gets locked now
  const { data } = await sb.from('student_passwords').select('user_id, password').not('password', 'is', null)
  for (const r of (data ?? []) as { user_id: string; password: string }[]) await rpc('admin_store_secret', { p_user: r.user_id, p_cipher: await seal(key, r.password) })
}
export async function changePin(newPin: string) {
  if (!vaultKey) throw new Error('Unlock with the old PIN first')
  if (!/^\d{4,8}$/.test(newPin)) throw new Error('PIN must be 4 to 8 digits')
  const { data } = await sb.from('student_passwords').select('user_id, cipher').not('cipher', 'is', null)
  const plain: { id: string; pw: string }[] = []
  for (const r of (data ?? []) as { user_id: string; cipher: string }[]) { try { plain.push({ id: r.user_id, pw: await open(vaultKey, r.cipher) }) } catch { /* skip broken */ } }
  const salt = crypto.getRandomValues(new Uint8Array(16)), iter = 210000
  const key = await derive(newPin, salt, iter)
  await rpc('admin_set_vault', { p_salt: b64(salt), p_check: await seal(key, 'karan-ok'), p_iter: iter })
  for (const x of plain) await rpc('admin_store_secret', { p_user: x.id, p_cipher: await seal(key, x.pw) })
  vaultKey = key; subs.forEach(f => f())
}
/** Save a locked copy of a password Karan just set (only when the vault is unlocked). */
export async function storeSecret(userId: string, password: string) {
  if (!vaultKey) return false
  await rpc('admin_store_secret', { p_user: userId, p_cipher: await seal(vaultKey, password) })
  return true
}
export async function readSecret(userId: string): Promise<{ password: string | null; set_at: string } | null> {
  const { data } = await sb.from('student_passwords').select('cipher, password, set_at').eq('user_id', userId).maybeSingle()
  if (!data) return null
  const d = data as { cipher: string | null; password: string | null; set_at: string }
  if (d.cipher && vaultKey) { try { return { password: await open(vaultKey, d.cipher), set_at: d.set_at } } catch { return { password: null, set_at: d.set_at } } }
  return { password: null, set_at: d.set_at }
}

// ---------------------------------------------------------------- site photos
export type PhotoSlot = 'hero' | 'lab' | 'students' | 'login' | 'about'
export const PHOTO_SLOTS: { slot: PhotoSlot; title: string; where: string; w: number; h: number; tip: string }[] = [
  { slot: 'hero', title: 'Home — top banner', where: 'Big photo behind the heading on the Home page', w: 1920, h: 1080, tip: 'Landscape 16:9. A wide classroom or hands-on-keyboard shot. Keep the main subject on the RIGHT half — text sits on the left.' },
  { slot: 'lab', title: 'Home — “Our lab” strip', where: 'Wide strip above “How we teach”', w: 1600, h: 600, tip: 'Very wide (8:3). A row of computers or students at work. Keep the subject in the middle band — top and bottom get cut.' },
  { slot: 'students', title: 'Home — students band', where: 'Purple band “Practise at home on your own login”', w: 1600, h: 600, tip: 'Very wide (8:3). Close-up of hands typing or a student smiling at the screen.' },
  { slot: 'login', title: 'Login page — left panel', where: 'Left half of the student login page', w: 1200, h: 1400, tip: 'Portrait (about 6:7). A tall shot works best. Kept dark so the white text stays readable.' },
  { slot: 'about', title: 'About page — top banner', where: 'Behind “About us” at the top of the About page', w: 1920, h: 800, tip: 'Wide (12:5). Your institute front, signboard or the whole lab.' },
]
export const GALLERY_TIP = { w: 1200, h: 900, max: 8, tip: 'Up to 8 photos, landscape 4:3 (1200 × 900). Real photos of your lab, batches and certificates build the most trust.' }

/** Shrink and compress a photo in the browser before uploading (keeps the website fast). */
export async function preparePhoto(file: File, w: number, h: number): Promise<{ blob: Blob; width: number; height: number; warn: string }> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error('Use a JPG, PNG or WebP photo.')
  if (file.size > 25 * 1024 * 1024) throw new Error('This file is too big (over 25 MB).')
  const img = await createImageBitmap(file)
  const scale = Math.min(1, Math.max(w / img.width, h / img.height) * 1.0, (w * 1.25) / img.width)
  const W = Math.round(img.width * scale), H = Math.round(img.height * scale)
  const c = document.createElement('canvas'); c.width = W; c.height = H
  c.getContext('2d')!.drawImage(img, 0, 0, W, H)
  const blob: Blob = await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('Could not read this photo')), 'image/jpeg', 0.82))
  const want = w / h, got = img.width / img.height
  const warn = img.width < w * 0.6 || img.height < h * 0.6 ? `This photo is small (${img.width} × ${img.height}). It may look blurry — ${w} × ${h} or bigger is best.`
    : Math.abs(got - want) / want > 0.35 ? `This photo's shape (${img.width} × ${img.height}) is quite different from ${w} × ${h} — parts will be cut off.` : ''
  return { blob, width: W, height: H, warn }
}
export async function uploadPhoto(name: string, blob: Blob): Promise<string> {
  const path = `photos/${name}-${Date.now()}.jpg`
  const { error } = await sb.storage.from('site').upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (error) throw new Error(friendlyError(error))
  return sb.storage.from('site').getPublicUrl(path).data.publicUrl
}
export async function removePhoto(url: string) {
  const i = url.indexOf('/site/'); if (i < 0) return
  await sb.storage.from('site').remove([url.slice(i + 6)])
}

// ---------------------------------------------------------------- batches
export interface Batch { id: string; name: string; start: string; minutes: number; days: string; course: string; seats: number }
export const OPEN = '09:00', CLOSE = '20:00'
export const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
export const fmtTime = (t: string | number) => { const m = typeof t === 'number' ? t : toMin(t); const h = Math.floor(m / 60), mm = m % 60; return `${((h + 11) % 12) + 1}${mm ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}` }
export const batchEnd = (b: Batch) => toMin(b.start) + b.minutes
export const batchLabel = (b: Batch) => `${fmtTime(b.start)} – ${fmtTime(batchEnd(b))}`
export const batchesOf = (info: SiteInfo) => ((info.batches ?? []) as Batch[]).slice().sort((a, b) => toMin(a.start) - toMin(b.start))
export async function batchCounts(): Promise<Record<string, number>> {
  const { data } = await sb.rpc('batch_counts')
  const m: Record<string, number> = {}
  for (const r of (data ?? []) as { batch: string; students: number }[]) m[r.batch] = r.students
  return m
}
