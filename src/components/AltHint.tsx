import { KD_ALT, EN_ALT, kdCode } from '../data/altcodes'
import { unicodeToKrutidev } from '../lib/krutidev'
import type { Lang } from '../lib/store'

const KD_BY_CH = new Map(KD_ALT.map(x => [x.ch, x]))
const EN_BY_CH = new Map(EN_ALT.map(x => [x.ch, x]))
export interface AltNeed { ch: string; hindi: string; code: string; kd: boolean }

/** Letters of one passage word that are typed with an Alt code (Kruti Dev / Remington: the Kruti Dev codes; English: ₹ © “ ” …). */
export function altNeeds(word: string | undefined, lang: Lang): AltNeed[] {
  if (!word) return []
  const out: AltNeed[] = [], seen = new Set<string>()
  if (lang === 'en') {
    for (const ch of word) { const e = EN_BY_CH.get(ch); if (e && !seen.has(ch)) { seen.add(ch); out.push({ ch, hindi: e.name, code: e.code, kd: false }) } }
    return out
  }
  const kd = lang === 'rg' ? unicodeToKrutidev(word) : word
  for (const ch of kd) { const e = KD_BY_CH.get(ch); if (e && !seen.has(ch)) { seen.add(ch); out.push({ ch, hindi: e.hindi, code: kdCode(ch), kd: true }) } }
  return out
}

/** Strip above the typing box: the Alt codes needed for the word being typed (and the next one). */
export function AltHint({ cur, next, lang }: { cur?: string; next?: string; lang: Lang }) {
  const a = altNeeds(cur, lang), b = altNeeds(next, lang).filter(x => !a.some(y => y.ch === x.ch))
  if (!a.length && !b.length) return null
  const item = (x: AltNeed, when: string) => (
    <span key={when + x.ch} className={`alt-hint-i ${when}`}>
      {when === 'next' && <small className="alt-next">next word</small>}
      <span className={x.kd ? 'kd alt-hint-g' : 'alt-hint-g'}>{x.ch}</span>
      <span className="alt-hint-h">{x.hindi.split(/[ —(]/)[0]}</span>
      <span className="alt-hint-k">{x.code.split(' + ').map((k, i) => <span key={i}>{i > 0 && ' + '}<kbd>{k}</kbd></span>)}</span>
    </span>)
  return (
    <div className="alt-hint" role="note" aria-label="Alt codes for this word">
      <span className="alt-hint-t">Alt code</span>
      {a.map(x => item(x, 'cur'))}{b.map(x => item(x, 'next'))}
      {lang !== 'en' && <span className="alt-hint-help">hold <kbd>Alt</kbd>, type the number on the number pad, let go</span>}
    </div>
  )
}
