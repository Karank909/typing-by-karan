import { useEffect, useState } from 'react'
import { Icon } from './ui'
import { clockOffset, deviceNow, onClockChange } from '../lib/clock'

/** Tells the student / teacher that this computer's clock is wrong (the website already uses the right time). */
export function ClockBanner() {
  const [off, setOff] = useState(clockOffset())
  useEffect(() => onClockChange(() => setOff(clockOffset())), [])
  if (Math.abs(off) < 3 * 60_000) return null
  const f = (d: Date) => d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
  return <div className="banner clock-banner" role="status">
    <Icon name="clock" size={16} />
    <div><b>This computer's date / time is wrong.</b> It shows <b>{f(deviceNow())}</b>, the real time is <b>{f(new Date())}</b>. Don't worry — the website saves your work with the correct time.
      <span className="muted small"> Teacher: Windows Settings → Time &amp; language → turn on "Set time automatically". If it goes wrong again after switching off, change the CMOS battery.</span>
      <span className="muted small"> कंप्यूटर की तारीख/समय गलत है — सर को बताएं।</span></div>
  </div>
}
