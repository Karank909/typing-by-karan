/** Correct time even when the computer's clock is wrong.
 *  Lab PCs often have the wrong date (dead CMOS battery, someone changed it). Results, "words today", streaks and
 *  fee dates all use the date, so we ask the web server for the real time and shift Date by the difference.
 *  Imported first in main.tsx, so every later `new Date()` / `Date.now()` (ours and the libraries') is correct. */
const Real = Date
const KEY = 'tbk-clock-off'
const IGNORE_MS = 60_000 // differences under a minute don't matter for dates
let offset = 0
try { const v = Number(localStorage.getItem(KEY)); if (Number.isFinite(v) && Math.abs(v) < 400 * 864e5) offset = v } catch { /* ignore */ }

class FixedDate extends Real {
  constructor(...a: unknown[]) {
    if (a.length === 0) super(Real.now() + offset)
    else super(...(a as [string]))
  }
  static now() { return Real.now() + offset }
}
;(globalThis as { Date: DateConstructor }).Date = FixedDate as unknown as DateConstructor

const subs = new Set<() => void>()
export const clockOffset = () => offset
export const onClockChange = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
/** what the computer itself shows */
export const deviceNow = () => new Real()

let busy = false
export async function syncClock(): Promise<void> {
  if (busy || !navigator.onLine) return
  busy = true
  try {
    const t0 = performance.now()
    const r = await fetch(`/brand/key32.png?clock=${Real.now()}`, { method: 'HEAD', cache: 'no-store' })
    const t1 = performance.now()
    const h = r.headers.get('date'); if (!h) return
    const server = Real.parse(h) + 500 + (t1 - t0) / 2 // the header has whole seconds
    let off = Math.round(server - Real.now())
    if (Math.abs(off) < IGNORE_MS) off = 0
    if (Math.abs(off - offset) >= IGNORE_MS || (off === 0) !== (offset === 0)) {
      offset = off
      try { localStorage.setItem(KEY, String(off)) } catch { /* ignore */ }
      subs.forEach(f => f())
    }
  } catch { /* offline: keep the last known difference */ } finally { busy = false }
}

export function startClockSync() {
  void syncClock()
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void syncClock() })
  window.addEventListener('online', () => void syncClock())
  setInterval(() => void syncClock(), 10 * 60_000)
}
