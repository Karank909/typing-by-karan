// Daily check-in so the free Supabase database never counts as "inactive" (it pauses after 7 quiet days).
// Vercel runs this every day (see vercel.json → crons). It only records a heartbeat time.
const URL = 'https://sqvkswfvcqbjggchiixw.supabase.co'
const KEY = 'sb_publishable_CuJZy5lU3fsIS62wdviQsA_stKN_CFb' // public key, same one the website uses

export default async function handler(req, res) {
  try {
    const r = await fetch(`${URL}/rest/v1/rpc/heartbeat_ping`, {
      method: 'POST',
      headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
      body: '{}',
    })
    const body = await r.text()
    res.status(r.ok ? 200 : 502).json({ ok: r.ok, status: r.status, at: body })
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e) })
  }
}
