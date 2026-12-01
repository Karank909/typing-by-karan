export type OpType = 'ok' | 'wrong' | 'missed' | 'extra'
export interface Op { type: OpType; expected?: string; typed?: string }

export const splitWords = (s: string) => s.trim().split(/\s+/).filter(Boolean)

/**
 * Word-level alignment of typed text against the passage.
 * Trailing passage words the user never reached are returned separately (notReached),
 * not counted as omissions.
 */
export function compareWords(expected: string[], typed: string[], norm?: (w: string) => string): { ops: Op[]; notReached: string[] } {
  const n = typed.length, m = expected.length
  const E = norm ? expected.map(norm) : expected, T = norm ? typed.map(norm) : typed
  if (n === 0) return { ops: [], notReached: expected.slice() }
  // D[i][j] = cost aligning typed[0..i) with expected[0..j)
  const W = m + 1
  const D = new Uint32Array((n + 1) * W)
  for (let j = 0; j <= m; j++) D[j] = j
  for (let i = 1; i <= n; i++) {
    D[i * W] = i
    for (let j = 1; j <= m; j++) {
      const sub = D[(i - 1) * W + j - 1] + (T[i - 1] === E[j - 1] ? 0 : 1)
      const del = D[i * W + j - 1] + 1 // missed expected word
      const ins = D[(i - 1) * W + j] + 1 // extra typed word
      D[i * W + j] = Math.min(sub, del, ins)
    }
  }
  // free trailing: choose best prefix of expected, prefer the longest prefix on ties
  let bestJ = 0
  for (let j = 0; j <= m; j++) if (D[n * W + j] <= D[n * W + bestJ]) bestJ = j
  const ops: Op[] = []
  let i = n, j = bestJ
  while (i > 0 || j > 0) {
    const cur = D[i * W + j]
    if (i > 0 && j > 0) {
      const same = T[i - 1] === E[j - 1]
      if (cur === D[(i - 1) * W + j - 1] + (same ? 0 : 1)) {
        ops.push(same ? { type: 'ok', expected: expected[j - 1], typed: typed[i - 1] }
          : { type: 'wrong', expected: expected[j - 1], typed: typed[i - 1] })
        i--; j--; continue
      }
    }
    if (j > 0 && cur === D[i * W + j - 1] + 1) { ops.push({ type: 'missed', expected: expected[j - 1] }); j--; continue }
    ops.push({ type: 'extra', typed: typed[i - 1] }); i--
  }
  ops.reverse()
  return { ops, notReached: expected.slice(bestJ) }
}

/** Characters missing from / added to a wrongly typed word (multiset difference). */
export function charDiff(expected: string, typed: string): { missing: string[]; added: string[] } {
  const a = [...expected], b = [...typed]
  const L: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
  const missing: string[] = [], added: string[] = []
  let i = 0, j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++ }
    else if (L[i + 1][j] >= L[i][j + 1]) missing.push(a[i++])
    else added.push(b[j++])
  }
  while (i < a.length) missing.push(a[i++])
  while (j < b.length) added.push(b[j++])
  return { missing, added }
}

export interface Stats {
  seconds: number; typedWords: number; correct: number; wrong: number; missed: number; extra: number
  notReached: number; mistakes: number; grossWpm: number; netWpm: number; accuracy: number
  totalWords: number; marks: number
}

export function computeStats(ops: Op[], notReached: number, totalWords: number, seconds: number, typedWords: number): Stats {
  const c = { ok: 0, wrong: 0, missed: 0, extra: 0 }
  for (const o of ops) c[o.type]++
  const minutes = Math.max(seconds, 1) / 60
  const mistakes = c.wrong + c.missed + c.extra
  const grossWpm = typedWords / minutes
  const netWpm = Math.max(0, (typedWords - mistakes) / minutes)
  const denom = c.ok + mistakes
  const accuracy = denom ? (c.ok / denom) * 100 : 0
  // court-style marks: 1 mark per passage word, minus 1 per mistake or word left untyped
  const marks = Math.max(0, totalWords - mistakes - notReached)
  return {
    seconds, typedWords, correct: c.ok, wrong: c.wrong, missed: c.missed, extra: c.extra, notReached, mistakes,
    grossWpm: round1(grossWpm), netWpm: round1(netWpm), accuracy: round1(accuracy), totalWords, marks,
  }
}
const round1 = (x: number) => Math.round(x * 10) / 10
