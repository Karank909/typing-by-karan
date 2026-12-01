import type { Lang } from '../lib/store'
import { krutidevToUnicode } from '../lib/krutidev'

const ROWS: [string, string][][] = [
  [['`', '~'], ['1', '!'], ['2', '@'], ['3', '#'], ['4', '$'], ['5', '%'], ['6', '^'], ['7', '&'], ['8', '*'], ['9', '('], ['0', ')'], ['-', '_'], ['=', '+']],
  [['q', 'Q'], ['w', 'W'], ['e', 'E'], ['r', 'R'], ['t', 'T'], ['y', 'Y'], ['u', 'U'], ['i', 'I'], ['o', 'O'], ['p', 'P'], ['[', '{'], [']', '}'], ['\\', '|']],
  [['a', 'A'], ['s', 'S'], ['d', 'D'], ['f', 'F'], ['g', 'G'], ['h', 'H'], ['j', 'J'], ['k', 'K'], ['l', 'L'], [';', ':'], ["'", '"']],
  [['z', 'Z'], ['x', 'X'], ['c', 'C'], ['v', 'V'], ['b', 'B'], ['n', 'N'], ['m', 'M'], [',', '<'], ['.', '>'], ['/', '?']],
]
const OFFSET = [0, 1.5, 1.8, 2.3]
// finger colour per key column (left pinky .. right pinky)
const FINGER: Record<string, number> = {}
'`1qaz'.split('').forEach(k => FINGER[k] = 0); '2wsx'.split('').forEach(k => FINGER[k] = 1); '3edc'.split('').forEach(k => FINGER[k] = 2)
'45rtfgvb'.split('').forEach(k => FINGER[k] = 3); '67yuhjnm'.split('').forEach(k => FINGER[k] = 4); '8ik,'.split('').forEach(k => FINGER[k] = 5)
'9ol.'.split('').forEach(k => FINGER[k] = 6); "0p;/-['=]\\".split('').forEach(k => FINGER[k] = 7)

export default function Keyboard({ lang, next }: { lang: Lang; next?: string }) {
  let needShift = false
  let target = ''
  if (next) for (const row of ROWS) for (const [n, s] of row) { if (n === next) target = n; else if (s === next) { target = n; needShift = true } }
  if (next === ' ') target = ' '
  const hi = lang !== 'en'
  const fcls = lang === 'hi' ? 'kd' : lang === 'rg' ? 'dev' : ''
  const lab = (c: string) => lang === 'rg' ? krutidevToUnicode(c) : c
  return (
    <div className="kb">
      {ROWS.map((row, r) => (
        <div className="kb-row" key={r} style={{ paddingLeft: `${OFFSET[r] * 18}px` }}>
          {r === 3 && <div className={`key wide ${needShift ? 'target' : ''}`}>Shift</div>}
          {row.map(([n, s]) => (
            <div key={n} className={`key f${FINGER[n] ?? 7} ${target === n ? 'target' : ''} ${r === 2 && 'fj'.includes(n) ? 'bump' : ''}`}>
              <span className={`sh ${fcls}`}>{hi ? lab(s) : (/[a-z]/.test(n) ? '' : s)}</span>
              <span className={`nm ${fcls}`}>{hi ? lab(n) : n.toUpperCase()}</span>
            </div>
          ))}
          {r === 3 && <div className={`key wide ${needShift ? 'target' : ''}`}>Shift</div>}
        </div>
      ))}
      <div className="kb-row" style={{ justifyContent: 'center' }}><div className={`key space ${target === ' ' ? 'target' : ''}`}>Space</div></div>
    </div>
  )
}
