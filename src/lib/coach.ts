import { charDiff, type Op } from './diff'
import { getState, type Lang, type ProfileData, type WeakWord } from './store'
import { kdKeyLabel, uniKeyLabel, unicodeToKrutidev, krutidevToUnicode } from './krutidev'

/** Update weak words and per-key mistake counts after a test. */
export function learnFromOps(p: ProfileData, lang: Lang, ops: Op[]): ProfileData {
  const weak = { ...p.weak }
  const chars = { ...p.charStats[lang] }
  const now = new Date().toISOString()
  for (const o of ops) {
    if (o.type === 'ok' && o.expected) {
      const k = `${lang}|${o.expected}`
      if (weak[k]) weak[k] = { ...weak[k], streak: weak[k].streak + 1, updated: now }
    } else if ((o.type === 'wrong' || o.type === 'missed') && o.expected) {
      const k = `${lang}|${o.expected}`
      const prev: WeakWord = weak[k] ?? { word: o.expected, lang, wrong: 0, streak: 0, lastTyped: '', updated: now }
      weak[k] = { ...prev, wrong: prev.wrong + 1, streak: 0, lastTyped: o.typed ?? '(chhoot gaya)', updated: now }
      if (o.type === 'wrong' && o.typed) {
        const { missing, added } = charDiff(o.expected, o.typed)
        for (const ch of new Set([...missing, ...added])) chars[ch] = (chars[ch] ?? 0) + 1
        if (lang === 'en' && o.expected.toLowerCase() === o.typed.toLowerCase()) chars['⇧case'] = (chars['⇧case'] ?? 0) + 1
      }
    }
  }
  return { ...p, weak: trimWeak(weak, lang), charStats: { ...p.charStats, [lang]: chars } }
}

/** Keep the weak-word list from growing forever: above WEAK_MAX words in one language, drop words already mastered
 *  (oldest first), then the least-missed, oldest ones, down to WEAK_KEEP. */
export const WEAK_MAX = 600, WEAK_KEEP = 500
export function trimWeak(weak: Record<string, WeakWord>, lang: Lang, max = WEAK_MAX, keep = WEAK_KEEP): Record<string, WeakWord> {
  const mine = Object.entries(weak).filter(([, w]) => w.lang === lang)
  if (mine.length <= max) return weak
  const order = mine.sort(([, a], [, b]) => Number(b.streak >= MASTERED_STREAK) - Number(a.streak >= MASTERED_STREAK) || a.wrong - b.wrong || a.updated.localeCompare(b.updated))
  const out = { ...weak }
  for (const [k] of order.slice(0, mine.length - keep)) delete out[k]
  return out
}

export const MASTERED_STREAK = 3

export function activeWeak(p: ProfileData, lang: Lang): WeakWord[] {
  return Object.values(p.weak)
    .filter(w => w.lang === lang && w.streak < MASTERED_STREAK)
    .sort((a, b) => b.wrong - a.wrong || b.updated.localeCompare(a.updated))
}

export function topProblemKeys(p: ProfileData, lang: Lang, n = 5): { key: string; count: number }[] {
  return Object.entries(p.charStats[lang] ?? {})
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, n)
}

export function describeKey(key: string, lang: Lang): { label: string; glyph?: string } {
  if (key === '⇧case') return { label: 'Capital / small letters' }
  if (key === ' ') return { label: 'Space' }
  if (lang === 'rg') return { label: uniKeyLabel(key) }
  if (lang === 'hi') {
    const l = kdKeyLabel(key)
    if (l) return { label: l }
    if (/[A-Z¶¸'"{=]/.test(key)) return { label: 'half letter (aadha akshar)', glyph: key }
    return { label: 'letter', glyph: key }
  }
  if (/[.,;:'"!?-]/.test(key)) return { label: `punctuation "${key}"` }
  return { label: `key "${key}"` }
}

const shuffle = <T,>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }

/** Personal drill: weak words twice each + bank words that contain the problem keys. */
export function buildDrill(p: ProfileData, lang: Lang, bank: string[]): string {
  const weak = activeWeak(p, lang).slice(0, 15).map(w => w.word)
  const keys = topProblemKeys(p, lang, 4).map(k => k.key).filter(k => k !== '⇧case' && k !== ' ')
  const similar: string[] = []
  for (const k of keys) {
    const hits = shuffle(bank.filter(w => w.includes(k) && !weak.includes(w))).slice(0, 8)
    similar.push(...hits)
  }
  let words = shuffle([...weak, ...weak, ...similar])
  if (words.length < 30) words = words.concat(shuffle(bank).slice(0, 30 - words.length))
  return words.join(' ')
}

export function similarWords(word: string, bank: string[], n = 6): string[] {
  // words sharing the most characters (by multiset overlap), excluding itself
  const score = (w: string) => {
    const pool = [...word]; let s = 0
    for (const ch of w) { const i = pool.indexOf(ch); if (i >= 0) { s++; pool.splice(i, 1) } }
    return s / Math.max(word.length, w.length)
  }
  return bank.filter(w => w !== word).map(w => [w, score(w)] as const).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0])
}

export function randomWordsTest(bank: string[], count = 250): string {
  const out: string[] = []
  while (out.length < count) out.push(...shuffle(bank))
  return out.slice(0, count).join(' ')
}

// ---- finger lessons ----
export interface Lesson { id: string; name: string; keys: string; lang: Lang | 'both'; newKeys: string }

// Step-by-step course (like a typing tutor): a few new keys each step, then rows, shift, numbers.
const STEPS: [string, string, string, Lang | 'both'][] = [
  // id, name, new keys, lang
  ['fj', 'F and J', 'fj', 'both'], ['dk', 'D and K', 'dk', 'both'], ['sl', 'S and L', 'sl', 'both'], ['a;', 'A and ;', 'a;', 'both'],
  ['gh', 'G and H', 'gh', 'both'], ['home', 'Home row review', '', 'both'],
  ['ru', 'R and U', 'ru', 'both'], ['ei', 'E and I', 'ei', 'both'], ['wo', 'W and O', 'wo', 'both'], ['qp', 'Q and P', 'qp', 'both'],
  ['ty', 'T and Y', 'ty', 'both'], ['top', 'Top row review', '', 'both'],
  ['vm', 'V and M', 'vm', 'both'], ['c,', 'C and comma', 'c,', 'both'], ['x.', 'X and full stop', 'x.', 'both'],
  ['z/', 'Z and /', 'z/', 'both'], ['bn', 'B and N', 'bn', 'both'], ['bottom', 'All three rows', '', 'both'],
  ['shome', 'Shift + home row', 'ASDFGHJKL:', 'hi'], ['stop', 'Shift + top row', 'QWERTYUIOP', 'hi'], ['sbot', 'Shift + bottom row', 'ZXCVBNM<>?', 'hi'],
  ['caps', 'Capital letters', 'ASDFGHJKLQWERTYUIOPZXCVBNM', 'en'], ['brk', 'Brackets and symbols', '[]{}\\|\'"-=', 'both'],
  ['num', 'Number row', '1234567890', 'both'], ['all', 'Full keyboard', '', 'both'],
]
export const LESSONS: Lesson[] = (() => {
  let acc = ''
  return STEPS.map(([id, name, nk, lang]) => {
    if (id === 'home') acc = 'asdfghjkl;'
    else if (id === 'all') acc = 'asdfghjkl;qwertyuiopzxcvbnm,./ASDFGHJKL:QWERTYUIOPZXCVBNM<>?1234567890'
    else acc = [...new Set(acc + nk)].join('')
    return { id, name, keys: acc, lang, newKeys: nk || acc }
  })
})()
export const courseFor = (lang: Lang) => LESSONS.filter(l => l.lang === 'both' || l.lang === lang || (lang === 'rg' && l.lang === 'hi'))
export const UNLOCK_ACCURACY = 90

/** Words in one lesson run — long enough that a student does not have to restart again and again. */
export const LESSON_WORDS = 200
/** Lesson word order: shuffled every time (default) or the same for everyone — the admin chooses (Lesson unlock rules). */
export const shuffleLessons = () => getState().cls?.lessonShuffle !== false
/** Random numbers for a lesson: truly random when shuffling, else always the same sequence for that lesson. */
function lessonRandom(seedText: string): () => number {
  if (shuffleLessons()) return Math.random
  let h = 2166136261
  for (const c of seedText) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) }
  let a = h >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** New words for "Type again" on a lesson (only when shuffling). */
export function freshLessonText(source: string, bank: string[]): string | null {
  const m = /^course-(.+)-(hi|rg|en)$/.exec(source)
  if (!m || !shuffleLessons()) return null
  const l = courseFor(m[2] as Lang).find(x => x.id === m[1])
  return l ? lessonText(l, m[2] as Lang, bank) : null
}

export function lessonText(lesson: Lesson, lang: Lang, bank: string[], count = LESSON_WORDS): string {
  const R = lessonRandom(`${lesson.id}|${lang}`)
  const allowed = new Set(lesson.keys)
  const keysOf = (w: string) => lang === 'rg' ? unicodeToKrutidev(w) : w
  const fits = bank.filter(w => [...keysOf(w)].every(ch => allowed.has(ch)))
  const words: string[] = []
  const nk = [...lesson.newKeys]
  // early steps: drill the new keys themselves (fff jjj fj jf), like a tutor
  if (lesson.keys.length <= 10 && fits.length < 15) {
    const pat = (k: string) => [k.repeat(3), k + k, k]
    for (let i = 0; words.length < count; i++) {
      const k = nk[i % nk.length], other = [...lesson.keys][Math.floor(R() * lesson.keys.length)]
      const pick = [...pat(k), k + other, other + k][i % 5]
      words.push(pick)
    }
    const out = words.slice(0, count)
    if (shuffleLessons()) for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [out[i], out[j]] = [out[j], out[i]] }
    return lang === 'rg' ? out.map(w => krutidevToUnicode(w)).join(' ') : out.join(' ')
  }
  if (lang !== 'en') {
    // Hindi: only real words (random key mixes make broken letters), those using the lesson's keys the most
    const ranked = bank.map(w => { const k = keysOf(w); return [w, [...k].filter(c => allowed.has(c)).length / k.length] as const })
      .sort((a, b) => b[1] - a[1]).slice(0, Math.max(30, fits.length)).map(x => x[0])
    for (let i = 0; i < count; i++) words.push(ranked[Math.floor(R() * ranked.length)])
    return words.join(' ')
  }
  const keys = [...lesson.keys]
  for (let i = 0; i < count; i++) {
    if (fits.length >= 15 && i % 2 === 0) { words.push(fits[Math.floor(R() * fits.length)]); continue }
    const len = 2 + Math.floor(R() * 4)
    let w = ''
    for (let k = 0; k < len; k++) w += keys[Math.floor(R() * keys.length)]
    words.push(w)
  }
  return words.join(' ')
}

/** Book-style repetition drill: each word typed several times in a row (like पाठ 1-13). */
export function repeatDrill(words: string[], times = 6): string {
  return words.map(w => Array(times).fill(w).join(' ')).join(' ')
}
