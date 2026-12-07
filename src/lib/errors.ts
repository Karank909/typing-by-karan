import { sb, deviceName } from './cloud'

/** Sends website errors to the database so the admin can see them (Admin → Error reports).
 *  At most 8 reports per page load; the same error from the same person is counted, not repeated. */
let sent = 0
const seen = new Set<string>()
const version = () => (document.querySelector('script[type=module][src]') as HTMLScriptElement | null)?.src.split('/').pop()?.replace(/\.js$/, '') ?? ''
const IGNORE = /ResizeObserver loop|Script error\.?$|chrome-extension:|moz-extension:|Non-Error promise rejection|AbortError|Load failed|NetworkError|Failed to fetch/i

export function reportError(err: unknown, where = '') {
  try {
    const e = err instanceof Error ? err : new Error(typeof err === 'string' ? err : JSON.stringify(err) ?? 'Unknown error')
    const msg = (where ? `[${where}] ` : '') + (e.message || String(err))
    if (IGNORE.test(msg) || IGNORE.test(e.stack ?? '') || seen.has(msg) || sent >= 8) return
    seen.add(msg); sent++
    void sb.rpc('report_error', { p_message: msg.slice(0, 500), p_stack: (e.stack ?? '').slice(0, 3000), p_page: location.hash || '/', p_device: deviceName(), p_version: version() }).then(() => {}, () => {})
  } catch { /* never let reporting break the page */ }
}

export function installErrorReporter() {
  window.addEventListener('error', ev => { if (ev.error || ev.message) reportError(ev.error ?? ev.message) })
  window.addEventListener('unhandledrejection', ev => reportError(ev.reason, 'promise'))
}

export interface ErrorRow { id: number; first_at: string; last_at: string; times: number; username: string | null; message: string; stack: string; page: string; device: string; version: string }
export async function listErrors(): Promise<ErrorRow[]> {
  const { data, error } = await sb.from('error_reports').select('*').order('last_at', { ascending: false }).limit(200)
  if (error) throw new Error(error.message)
  return (data ?? []) as ErrorRow[]
}
export async function clearErrors(id?: number) {
  const q = sb.from('error_reports').delete()
  const { error } = await (id ? q.eq('id', id) : q.gt('id', 0))
  if (error) throw new Error(error.message)
}
