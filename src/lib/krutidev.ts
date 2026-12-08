// Unicode Hindi -> Kruti Dev 010 (Remington) converter.
// Kruti Dev text is plain ASCII/Latin-1 that renders as Hindi in the Kruti Dev font,
// so typing practice compares the exact keystrokes.

const REPH = ''
const RAKAR = ''

// Ordered longest-first inside the greedy matcher.
const MAP: [string, string][] = [
  // special conjuncts
  ['क्ष्', '{'], ['क्ष', '{k'], ['त्र्', '«'], ['त्र', '='], ['ज्ञ', 'K'], ['श्र', 'J'],
  ['द्य', '|'], ['द्व', '}'], ['द्ध', ')'], ['द्र', 'æ'], ['ट्र', 'Vª'], ['ड्र', 'Mª'], ['क्र', 'Ø'],
  ['रु', ':'], ['रू', '#'],
  ['्र', 'z'],
  // half consonants
  ['क्', 'D'], ['ख्', '['], ['ग्', 'X'], ['घ्', '?'], ['च्', 'P'], ['ज्', 'T'], ['झ्', '>'],
  ['ण्', '.'], ['त्', 'R'], ['थ्', 'F'], ['ध्', '/'], ['न्', 'U'], ['प्', 'I'], ['फ्', '¶'],
  ['ब्', 'C'], ['भ्', 'H'], ['म्', 'E'], ['य्', '¸'], ['ल्', 'Y'], ['व्', 'O'], ['श्', "'"],
  ['ष्', '"'], ['स्', 'L'],
  // vowels
  ['औ', 'vkS'], ['ओ', 'vks'], ['ऑ', 'vkW'], ['आ', 'vk'], ['अ', 'v'], ['ई', 'bZ'], ['इ', 'b'],
  ['ऊ', 'Å'], ['उ', 'm'], ['ऐ', ',s'], ['ए', ','], ['ऋ', '_'],
  // full consonants
  ['क', 'd'], ['ख', '[k'], ['ग', 'x'], ['घ', '?k'], ['ङ', '³'], ['च', 'p'], ['छ', 'N'],
  ['ज', 't'], ['झ', '>k'], ['ञ', '´'], ['ट', 'V'], ['ठ', 'B'], ['ड', 'M'], ['ढ', '<'],
  ['ण', '.k'], ['त', 'r'], ['थ', 'Fk'], ['द', 'n'], ['ध', '/k'], ['न', 'u'], ['प', 'i'],
  ['फ', 'Q'], ['ब', 'c'], ['भ', 'Hk'], ['म', 'e'], ['य', ';'], ['र', 'j'], ['ल', 'y'],
  ['व', 'o'], ['श', "'k"], ['ष', '"k'], ['स', 'l'], ['ह', 'g'],
  // matras & signs
  // punctuation that has its own key in Kruti Dev (typing the plain key gives a Hindi letter)
  [';', '('], [':', '%'], ['+', '$'], ['/', '@'], ['=', '¾'], ['‘', '^'], ['’', '*'], ["'", '*'], ['“', 'ß'], ['”', 'Þ'], ['"', 'Þ'],
  ['॰', 'Œ'], ['ळ', 'G'], ['ॅ', 'W'],
  ['ॉ', 'kW'], ['ो', 'ks'], ['ौ', 'kS'], ['ा', 'k'], ['ि', 'f'], ['ी', 'h'], ['ु', 'q'], ['ू', 'w'],
  ['ृ', '`'], ['े', 's'], ['ै', 'S'], ['ं', 'a'], ['ँ', '¡'], ['ः', '%'], ['्', '~'], ['़', '+'],
  // punctuation & digits
  ['॥', 'AA'], ['।', 'A'], [',', ']'], ['.', '-'], ['-', '&'], ['?', '\\'], ['(', '¼'], [')', '½'],
  ['०', '0'], ['१', '1'], ['२', '2'], ['३', '3'], ['४', '4'], ['५', '5'], ['६', '6'], ['७', '7'], ['८', '8'], ['९', '9'],
  [REPH, 'Z'], [RAKAR, 'z'],
]
const MAX_LEN = Math.max(...MAP.map(m => m[0].length))
const LOOKUP = new Map(MAP)

const C = '[क-ह]़?'
const CLUSTER = `${C}(?:्${C})*`

export function unicodeToKrutidev(input: string): string {
  let s = input.normalize('NFD')
  // reph: र् at the start of a cluster moves after the cluster and its vowel signs
  s = s.replace(new RegExp(`(?<!्)र्(${CLUSTER})([ा-ौॢॣ]*)`, 'g'), `$1$2${REPH}`)
  // chhoti i matra is typed before the whole consonant cluster
  s = s.replace(new RegExp(`(${CLUSTER})ि`, 'g'), 'ि$1')
  // rakar (्र) binds to the consonant before it, unless a special glyph exists
  s = s.replace(/([क-ह]़?)्र/g, (m, base) => LOOKUP.has(m) ? m : base + RAKAR)
  let out = ''
  let i = 0
  while (i < s.length) {
    let hit = false
    for (let len = Math.min(MAX_LEN, s.length - i); len > 0; len--) {
      const v = LOOKUP.get(s.substr(i, len))
      if (v !== undefined) { out += v; i += len; hit = true; break }
    }
    if (!hit) { out += s[i]; i++ }
  }
  return out
}

export const isDevanagari = (s: string) => /[ऀ-ॿ]/.test(s)

// Human labels for Kruti Dev keys involved in mistakes
const LABELS: Record<string, string> = {
  f: 'ि (chhoti i)', h: 'ी (badi ee)', q: 'ु (chhota u)', w: 'ू (bada oo)', s: 'े (e matra)',
  S: 'ै (ai matra)', k: 'ा (aa matra)', a: 'ं (bindu)', '¡': 'ँ (chandrabindu)', Z: 'र्  reph (upar ka r)',
  z: '्र (neeche ka r)', '~': '् (halant)', A: '। (purn viram)', ']': ', (comma)', '+': '़ (nukta)',
  ' ': 'space',
}
export function kdKeyLabel(ch: string): string | null { return LABELS[ch] ?? null }

// ---- Kruti Dev keystrokes -> Unicode (used for Remington Gail typing) ----
const I_MARK = '', R_MARK = ''
const REV: [string, string][] = (() => {
  const seen = new Map<string, string>()
  for (const [u, k] of MAP) if (u !== REPH && u !== RAKAR && !seen.has(k)) seen.set(k, u)
  seen.set('f', I_MARK); seen.set('Z', R_MARK); seen.set('z', '्र'); seen.set('%', 'ः')
  // number keys give normal digits (as in the printed passages and the exam)
  for (let d = 0; d <= 9; d++) seen.set(String(d), String(d))
  // extra Alt-code glyphs of Kruti Dev 010 (from the class book)
  const extra: [string, string][] = [['Ù', 'त्त्'], ['ç', 'प्र'], ['Á', 'प्र'], ['Ñ', 'कृ'], ['—', 'कृ'], ['–', 'दृ'], ['™', 'न्न'], ['ô', 'क्क'], ['|', 'द्य'], ['Ì', 'द्द'], ['í', 'द्द'], ['Í', 'ट्ट'], ['Î', 'ट्ठ'], ['Ï', 'ड्ड'], ['Ô', 'ड्ढ'],
    ['Ý', 'फ्र'], ['à', 'ह्न'], ['á', 'ह्य'], ['â', 'हृ'], ['ã', 'ह्म'], ['ä', 'क्त'], ['é', 'न्न'], ['ó', 'स्त्र'], ['·', 'ऽ'], ['Ö', 'झ्'], ['Þ', '”'], ['ß', '“'], ['¾', '='],
    ['W', 'ॅ'], ['‚', 'ॉ'], ['v‚', 'ऑ'], ['$', '+'], ['@', '/'], ['^', '‘'], ['*', '’'], ['(', ';'], ['G', 'ळ'], ['Œ', '॰']]
  for (const [k, u] of extra) seen.set(k, u)
  return [...seen.entries()]
})()
const REV_MAX = Math.max(...REV.map(r => r[0].length))
const REV_LOOKUP = new Map(REV)

export function krutidevToUnicode(input: string): string {
  let out = ''
  let i = 0
  while (i < input.length) {
    let hit = false
    for (let len = Math.min(REV_MAX, input.length - i); len > 0; len--) {
      const v = REV_LOOKUP.get(input.substr(i, len))
      if (v !== undefined) { out += v; i += len; hit = true; break }
    }
    if (!hit) { out += input[i]; i++ }
  }
  // half letter + aa sign = full letter (e.g. F + k = थ)
  out = out.replace(/्ा/g, '')
  // chhoti i must be typed before the WHOLE cluster (fYy = ल्लि). Typed after a half letter (Yfy) it is a mistake:
  // keep a loose-sign marker there so the word does not quietly become ल्लि
  out = out.replace(new RegExp(`्${I_MARK}`, 'g'), `्\u25CC${I_MARK}`)
  // chhoti i typed before the cluster
  out = out.replace(new RegExp(`${I_MARK}(${CLUSTER})`, 'g'), '$1ि')
  // a chhoti i NOT typed before a letter (e.g. "jf" — र first, then f) is a mistake in Kruti Dev / Remington:
  // keep it visible as a loose sign (◌ि) instead of quietly fixing it to रि, so the word is marked wrong
  out = out.replace(new RegExp(I_MARK, 'g'), '\u25CCि')
  // reph typed after the cluster and its vowel signs
  out = out.replace(new RegExp(`(${CLUSTER})([\\u093E-\\u094C]*)${R_MARK}`, 'g'), 'र्$1$2')
  // same for reph typed before the letter (Z then d) — in Kruti Dev it must come after the letter (dZ = र्क)
  out = out.replace(new RegExp(R_MARK, 'g'), '\u25CCर्')
  return out.normalize('NFC')
}

const UNI_LABELS: Record<string, string> = {
  'ि': 'ि (chhoti i — key f)', 'ी': 'ी (badi ee — key h)', 'ु': 'ु (key q)', 'ू': 'ू (key w)', 'े': 'े (key s)', 'ै': 'ै (key S)',
  'ा': 'ा (key k)', 'ो': 'ो (keys ks)', 'ौ': 'ौ (keys kS)', 'ं': 'ं bindu (key a)', 'ँ': 'ँ chandrabindu (Alt+0161)', '्': '् half letter / halant',
  '़': '़ nukta (key +)', '।': '। purn viram (key A)', 'र': 'र (key j / reph Z / rakar z)',
}
export function uniKeyLabel(ch: string): string { return UNI_LABELS[ch] ?? `letter ${ch}` }

/** Kruti Dev words contain ? / ! - ) and similar letters (?k = घ, /k = ध). Browsers may break a line after them,
 *  splitting one Hindi word over two lines. For display only: glue them to the next letter with a zero-width word joiner. */
export const kdNoBreak = (s: string) => s.replace(/([?/!\-)}\]|%])(?=[^\s])/g, '$1\u2060')
