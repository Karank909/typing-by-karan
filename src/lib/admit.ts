import { sb, rpc, friendlyError, fetchAll } from './cloud'

// ---------------------------------------------------------------- admissions
export interface Admission {
  id: number; adm_no: string; user_id: string | null; full_name: string; father_name: string; mother_name: string
  dob: string | null; gender: string; phone: string; alt_phone: string; address: string; education: string
  course: string; batch: string; exam: string; admission_date: string; id_type: string; id_last4: string
  photo: string | null; notes: string; enquiry_id: number | null; created_at: string
  /** when the student (or a parent, if under 18) agreed to the data being kept */
  consent_at: string | null; consent_by: 'student' | 'parent' | null
}
export type AdmissionInput = Partial<Omit<Admission, 'id' | 'adm_no' | 'created_at'>> & { full_name: string }
export const EMPTY_ADMISSION: AdmissionInput = { full_name: '', father_name: '', mother_name: '', dob: null, gender: '', phone: '', alt_phone: '', address: '', education: '', course: '', batch: '', exam: '', id_type: '', id_last4: '', notes: '', consent_at: null, consent_by: null }
const err = (e: { message: string } | null) => { if (e) throw new Error(friendlyError(e as never)) }

export async function listAdmissions(): Promise<Admission[]> {
  return fetchAll<Admission>((a, b) => sb.from('admissions').select('*').order('admission_date', { ascending: false }).order('id', { ascending: false }).range(a, b))
}
export async function admissionOf(userId: string): Promise<Admission | null> {
  const { data, error } = await sb.from('admissions').select('*').eq('user_id', userId).maybeSingle(); err(error); return data as Admission | null
}
export async function saveAdmission(a: AdmissionInput & { id?: number }): Promise<Admission> {
  const row = { ...a, dob: a.dob || null, id_last4: (a.id_last4 ?? '').replace(/[^0-9A-Za-z]/g, '').slice(-4) }
  delete (row as { id?: number }).id
  const q = a.id ? sb.from('admissions').update(row).eq('id', a.id).select().single() : sb.from('admissions').insert(row).select().single()
  const { data, error } = await q; err(error); return data as Admission
}
export async function deleteAdmission(a: Admission) {
  if (a.photo) await sb.storage.from('student-photos').remove([a.photo])
  const { error } = await sb.from('admissions').delete().eq('id', a.id); err(error)
}
/** "Delete all data" on request: the admission form, its photo and the enquiry it came from. (The login, results and fees go with the account.) */
export async function eraseAdmissionData(userId: string) {
  const a = await admissionOf(userId)
  if (!a) return
  const enq = a.enquiry_id
  await deleteAdmission(a)
  if (enq) await sb.from('enquiries').delete().eq('id', enq)
  await sb.from('enquiries').delete().eq('admission_id', a.id)
}
export const isMinor = (dob: string | null | undefined) => {
  if (!dob) return false
  const d = new Date(dob), t = new Date(); let y = t.getFullYear() - d.getFullYear()
  if (t < new Date(t.getFullYear(), d.getMonth(), d.getDate())) y--
  return y >= 0 && y < 18
}
export const CONSENT_TEXT = 'The details and photo on this form are kept by the institute only for admission, fees, attendance and progress reports. They are not shared with anyone else. I can ask for them to be deleted at any time.'

// ---------------------------------------------------------------- student photos: private bucket, small JPEGs
/** Passport-style photo: cropped to 3:4 around the middle, 300 × 400 px, about 25–40 KB. */
export async function shrinkPhoto(file: File): Promise<Blob> {
  if (!/^image\//.test(file.type)) throw new Error('Choose a photo (JPG or PNG).')
  if (file.size > 30 * 1024 * 1024) throw new Error('This file is too big.')
  const img = await createImageBitmap(file)
  const W = 300, H = 400, want = W / H, got = img.width / img.height
  let sw = img.width, sh = img.height, sx = 0, sy = 0
  if (got > want) { sw = img.height * want; sx = (img.width - sw) / 2 } else { sh = img.width / want; sy = Math.max(0, (img.height - sh) * 0.3) }
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(img, sx, sy, sw, sh, 0, 0, W, H)
  for (const q of [0.82, 0.7, 0.55]) {
    const b: Blob = await new Promise((res, rej) => c.toBlob(x => x ? res(x) : rej(new Error('Could not read this photo')), 'image/jpeg', q))
    if (b.size < 120 * 1024) return b
  }
  throw new Error('Could not make this photo small enough.')
}
export async function uploadStudentPhoto(blob: Blob, old?: string | null): Promise<string> {
  const path = `${new Date().getFullYear()}/${crypto.randomUUID()}.jpg`
  const { error } = await sb.storage.from('student-photos').upload(path, blob, { contentType: 'image/jpeg', upsert: false }); err(error)
  if (old) await sb.storage.from('student-photos').remove([old])
  return path
}
const urlCache = new Map<string, { url: string; until: number }>()
/** A link that works for 1 hour, only for the admin (the photos are private). */
export async function photoUrl(path: string | null | undefined): Promise<string> {
  if (!path) return ''
  const c = urlCache.get(path); if (c && c.until > Date.now()) return c.url
  const { data, error } = await sb.storage.from('student-photos').createSignedUrl(path, 3600)
  if (error || !data) return ''
  urlCache.set(path, { url: data.signedUrl, until: Date.now() + 3500 * 1000 }); return data.signedUrl
}
/** The photo as a data: URL, for printing (a print window can't always load private links in time). */
export async function photoData(path: string | null | undefined): Promise<string> {
  const u = await photoUrl(path); if (!u) return ''
  try { const b = await (await fetch(u)).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result)); f.readAsDataURL(b) }) } catch { return '' }
}

// ---------------------------------------------------------------- enquiries
export type EnqStatus = 'new' | 'follow-up' | 'joined' | 'not-interested'
export interface Enquiry { id: number; name: string; phone: string; course: string; batch_pref: string; source: string; note: string; follow_up: string | null; status: EnqStatus; admission_id: number | null; created_at: string }
export async function listEnquiries(): Promise<Enquiry[]> {
  return fetchAll<Enquiry>((a, b) => sb.from('enquiries').select('*').order('created_at', { ascending: false }).order('id', { ascending: false }).range(a, b))
}
export async function saveEnquiry(e: Partial<Enquiry> & { name: string }): Promise<Enquiry> {
  const row = { ...e, follow_up: e.follow_up || null }; delete (row as { id?: number }).id; delete (row as { created_at?: string }).created_at
  const q = e.id ? sb.from('enquiries').update(row).eq('id', e.id).select().single() : sb.from('enquiries').insert(row).select().single()
  const { data, error } = await q; err(error); return data as Enquiry
}
export async function deleteEnquiry(id: number) { const { error } = await sb.from('enquiries').delete().eq('id', id); err(error) }

// ---------------------------------------------------------------- free plan usage
export interface Usage { db_bytes: number; files: Record<string, { count: number; bytes: number }> }
export const storageUsage = () => rpc('admin_storage_usage', {}) as Promise<Usage>
export const FREE_DB = 500 * 1024 * 1024, FREE_FILES = 1024 * 1024 * 1024
export const mb = (b: number) => b < 1024 * 1024 ? `${Math.max(0.1, b / 1024 / 1024).toFixed(1)} MB` : `${(b / 1024 / 1024).toFixed(b < 10 * 1024 * 1024 ? 1 : 0)} MB`
