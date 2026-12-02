import { HINDI_PASSAGES, ENGLISH_PASSAGES, HINDI_EXTRA_WORDS, ENGLISH_EXTRA_WORDS } from './passages'
import { unicodeToKrutidev } from '../lib/krutidev'
import type { Lang, Passage } from '../lib/store'
import { BOOK_DRILLS } from './bookDrills'
import { BOOK_PAGES } from './bookPages'
import { krutidevToUnicode } from '../lib/krutidev'

const section = (page: number) => page <= 19 ? 'अभ्यास' : page <= 38 ? 'गति अभ्यास' : page <= 49 ? 'प्रेक्टिस सेट' : 'पत्र / प्रारूप'
const groupName = (page: number) => page <= 19 ? 'Book · अभ्यास (passages)' : page <= 38 ? 'Book · गति अभ्यास (speed)' : page <= 49 ? 'Book · प्रेक्टिस सेट' : 'Book · पत्र और प्रारूप (letters & formats)'

function bookPassages(): Passage[] {
  const out: Passage[] = []
  BOOK_DRILLS.forEach((d, i) => {
    const uni = d.uni ?? krutidevToUnicode(d.kd!)
    const kd = d.kd ?? unicodeToKrutidev(d.uni!)
    const base = { title: `${d.title} · पृष्ठ ${d.page}`, group: 'Book · पाठ (word drills)', page: d.page }
    out.push({ ...base, id: `bk-hi-d${i}`, lang: 'hi', text: kd }, { ...base, id: `bk-rg-d${i}`, lang: 'rg', text: uni })
  })
  for (const p of BOOK_PAGES) {
    // English words can't be typed with a Hindi keyboard layout — leave them out of the Hindi passages
    const noLatin = p.text.split('\n').map(l => l.split(/[ \t]+/).filter(w => !/[A-Za-z]/.test(w)).join(' ').trim()).filter(l => l && /[ऀ-ॿ0-9]/.test(l)).join('\n')
    const text = p.format ? noLatin : noLatin.replace(/\s*\n\s*/g, ' ')
    const base = { title: `पृष्ठ ${p.page} · ${section(p.page)}`, group: groupName(p.page), page: p.page, format: p.format }
    out.push({ ...base, id: `bk-hi-p${p.page}`, lang: 'hi', text: unicodeToKrutidev(text) }, { ...base, id: `bk-rg-p${p.page}`, lang: 'rg', text: text.normalize('NFC') })
  }
  return out
}

export const BUILTIN: Passage[] = [
  ...bookPassages(),
  ...HINDI_PASSAGES.map((p, i) => ({ id: `hi-${i}`, lang: 'hi' as Lang, title: p.title, text: unicodeToKrutidev(p.text) })),
  ...HINDI_PASSAGES.map((p, i) => ({ id: `rg-${i}`, lang: 'rg' as Lang, title: p.title, text: p.text.normalize('NFC') })),
  ...ENGLISH_PASSAGES.map((p, i) => ({ id: `en-${i}`, lang: 'en' as Lang, title: p.title, text: p.text })),
]

const clean = (w: string, lang: Lang) => lang === 'rg' ? w.replace(/[।,.?()\-]+/g, '') : lang === 'hi' ? w.replace(/[A\]\-\\¼½]+$/g, '').replace(/^[¼]+/, '') : w.replace(/[^A-Za-z']/g, '')

export function buildBank(lang: Lang, passages: Passage[]): string[] {
  const words = new Set<string>()
  for (const p of passages.filter(p => p.lang === lang)) for (const w of p.text.split(/\s+/)) { const c = clean(w, lang); if (c.length > 1) words.add(c) }
  const extra = lang === 'hi' ? unicodeToKrutidev(HINDI_EXTRA_WORDS) : lang === 'rg' ? HINDI_EXTRA_WORDS.normalize('NFC') : ENGLISH_EXTRA_WORDS.toLowerCase()
  for (const w of extra.split(/\s+/)) { const c = clean(w, lang); if (c.length > 1) words.add(c) }
  return [...words]
}
