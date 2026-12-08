export type OpType = 'ok' | 'wrong' | 'missed' | 'extra'
export interface Op { type: OpType; expected?: string; typed?: string }

export const splitWords = (s: string) => s.trim().split(/\s+/).filter(Boolean)

/**
 * Word-level alignment of typed text against the passage.
 * Trailing passage words the user never reached are returned separately (notReached),
 * not counted as omissions.
 */
/** Two words look alike (a typo of each other): edit distance at most ~40% of the longer word. */
export function similar(a: string, b: string): boolean {
  if (a === b) return true
  const n = a.length, m = b.length, lim = Math.max(1, Math.floor(Math.max(n, m) * 0.4))
  if (Math.abs(n - m) > lim) return false
  let prev = Array.from({ length: m + 1 }, (_, j) => j)
  for (let i = 1; i <= n; i++) {
    const cur = [i]; let best = i
    for (let j = 1; j <= m; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < best) best = cur[j] }
    if (best > lim) return false            // already too different
    prev = cur
  }
  return prev[m] <= lim
}

/**
 * Word-level alignment of typed text against the passage.
 * Costs: missed / extra word 2, wrong word 1 when it looks like the passage word (a typo) and 2 when it does not —
 * so "basisx" is matched with "basis" (wrong) and the next word counts as missed, not the other way round.
 * Trailing passage words the user never reached are returned separately (notReached), not counted as omissions.
 */
export function compareWords(expected: string[], typed: string[], norm?: (w: string) => string): { ops: Op[]; notReached: string[] } {
  const n = typed.length, m = expected.length
  const E = norm ? expected.map(norm) : expected, T = norm ? typed.map(norm) : typed
  if (n === 0) return { ops: [], notReached: expected.slice() }
  const GAP = 2, INF = 1e9
  // each distinct word gets a number, so "do these two look alike" is worked out once per pair of distinct words
  const ids = new Map<string, number>(), id = (w: string) => { let v = ids.get(w); if (v === undefined) { v = ids.size; ids.set(w, v) } return v }
  const ti = T.map(id), ei = E.map(id), U = ids.size
  const memo = U <= 4000 ? new Int8Array(U * U) : null    // 0 unknown · 1 alike · 2 not alike
  const sub = (i: number, j: number) => {
    const a = ti[i], b = ei[j]
    if (a === b) return 0
    if (!memo) return similar(T[i], E[j]) ? 1 : 2
    let v = memo[a * U + b]
    if (!v) { v = similar(T[i], E[j]) ? 1 : 2; memo[a * U + b] = v }
    return v === 1 ? 1 : 2
  }
  // D[i][j] = cost aligning typed[0..i) with expected[0..j). Only a band around the diagonal is worked out
  // (a student never drifts 250 words from the passage), which keeps long 15-minute tests instant.
  const B = 250
  const lo = (i: number) => Math.min(m, Math.max(0, i - B)), hi = (i: number) => Math.min(m, i + B)
  const W = m + 1
  const D = new Float64Array((n + 1) * W).fill(INF)
  for (let j = 0; j <= hi(0); j++) D[j] = j * GAP
  for (let i = 1; i <= n; i++) {
    const a = lo(i), b = hi(i)
    if (a === 0) D[i * W] = i * GAP
    for (let j = Math.max(1, a); j <= b; j++) {
      D[i * W + j] = Math.min(D[(i - 1) * W + j - 1] + sub(i - 1, j - 1), D[i * W + j - 1] + GAP, D[(i - 1) * W + j] + GAP)
    }
  }
  // free trailing: choose best prefix of expected, prefer the longest prefix on ties
  let bestJ = 0
  for (let j = 0; j <= m; j++) if (D[n * W + j] <= D[n * W + bestJ]) bestJ = j
  const ops: Op[] = []
  let i = n, j = bestJ
  while (i > 0 || j > 0) {
    const cur = D[i * W + j]
    if (i > 0 && j > 0 && D[(i - 1) * W + j - 1] < INF && cur === D[(i - 1) * W + j - 1] + sub(i - 1, j - 1)) {
      ops.push(T[i - 1] === E[j - 1] ? { type: 'ok', expected: expected[j - 1], typed: typed[i - 1] }
        : { type: 'wrong', expected: expected[j - 1], typed: typed[i - 1] })
      i--; j--; continue
    }
    if (j > 0 && D[i * W + j - 1] < INF && cur === D[i * W + j - 1] + GAP) { ops.push({ type: 'missed', expected: expected[j - 1] }); j--; continue }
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

/** untyped = passage words never typed (for the marks); defaults to notReached. Untimed tests pass notReached 0 but still lose marks for words left. */
export function computeStats(ops: Op[], notReached: number, totalWords: number, seconds: number, typedWords: number, untyped = notReached): Stats {
  const c = { ok: 0, wrong: 0, missed: 0, extra: 0 }
  for (const o of ops) c[o.type]++
  const minutes = Math.max(seconds, 1) / 60
  const mistakes = c.wrong + c.missed + c.extra
  const grossWpm = typedWords / minutes
  const netWpm = Math.max(0, (typedWords - mistakes) / minutes)
  const denom = c.ok + mistakes
  const accuracy = denom ? (c.ok / denom) * 100 : 0
  // court-style marks: 1 mark per passage word, minus 1 per mistake or word left untyped
  const marks = Math.max(0, totalWords - mistakes - untyped)
  return {
    seconds, typedWords, correct: c.ok, wrong: c.wrong, missed: c.missed, extra: c.extra, notReached, mistakes,
    grossWpm: round1(grossWpm), netWpm: round1(netWpm), accuracy: round1(accuracy), totalWords, marks,
  }
}
const round1 = (x: number) => Math.round(x * 10) / 10
