import { complete } from '../lib/unlock'
import { kdNoBreak } from '../lib/krutidev'
import type { ReactNode } from 'react'
import type { Op } from '../lib/diff'
import type { Lang, Result } from '../lib/store'
import { charDiff } from '../lib/diff'
import { describeKey } from '../lib/coach'
import { Icon } from './ui'

export default function ResultView({ r, ops, notReached, target, onRetry, onDrill, onNew, backLabel, onBack, next, nextLabel, onFixWord, lockNote, goodNote, dayNote }: {
  r: Result; ops: Op[]; notReached: string[]; target: number
  onRetry: () => void; onDrill: () => void; onNew: () => void; backLabel?: string; onBack?: () => void; next?: () => void; nextLabel?: string
  onFixWord?: (n: number, kind: 'replace' | 'remove' | 'insert', word: string) => void
  lockNote?: string; goodNote?: string; dayNote?: string
}) {
  const s = r.stats
  // untimed tests and lessons stopped early: speed from a few words is not a real result
  const unfinished = !s.notReached && !complete(r)
  const pass = !unfinished && s.netWpm >= target && s.accuracy >= 90
  // position of each op in the passage (index of the expected word it belongs to)
  let pos = 0
  const indexed = ops.map(o => { const at = pos; if (o.type !== 'extra') pos++; return { o, at } })
  const mistakes = indexed.filter(x => x.o.type !== 'ok')
  const C = 2 * Math.PI * 50
  return (
    <div className="result">
      <div className={`result-hero ${pass ? 'pass' : ''}`}>
        <div className="score-ring">
          <svg viewBox="0 0 120 120"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="var(--g1)" /><stop offset="1" stopColor="var(--g2)" /></linearGradient></defs>
            <circle cx="60" cy="60" r="50" className="bg" /><circle cx="60" cy="60" r="50" className="fg" strokeDasharray={C} strokeDashoffset={C * (1 - Math.min(1, s.netWpm / Math.max(1, target)))} /></svg>
          <div className="lbl"><b>{s.netWpm}</b><span>{unfinished ? `net WPM · ${s.typedWords} words` : 'net WPM'}</span></div>
        </div>
        <div className="rh-text">
          <h2><Icon name={pass ? 'trophy' : unfinished ? 'info' : 'target'} size={20} /> {unfinished ? `Stopped early — ${s.typedWords} of ${s.totalWords} words typed` : pass ? `Target passed — ${target} WPM!` : s.accuracy >= 90 ? 'Good accuracy — now build speed' : 'Keep practising — accuracy first'}</h2>
          <p>{unfinished ? 'Type the whole text to pass the target and count for speed.' : `Target ${target} WPM with 90%+ accuracy`} · {r.title}</p>
          <div className="rh-chips">
            <span className="stat-pill"><Icon name="target" size={13} /><b>{s.accuracy}%</b> accuracy</span>
            <span className="stat-pill"><Icon name="bad" size={13} /><b>{s.mistakes}</b> mistakes</span>
            <span className="stat-pill"><Icon name="timer" size={13} /><b>{Math.floor(s.seconds / 60)}m {Math.round(s.seconds % 60)}s</b></span>
          </div>
        </div>
      </div>
      <div className="cards">
        <Card icon="bolt" label="Gross speed" value={`${s.grossWpm}`} unit="WPM" />
        <Card icon="ok" label="Correct words" value={`${s.correct}`} />
        <Card icon="bad" label="Mistakes" value={`${s.mistakes}`} bad={s.mistakes > 0} />

        <Card icon="medal" label="Court-style marks" value={`${s.marks} / ${s.totalWords}`} hint="1 mark cut per mistake or untyped word" />
      </div>

      {dayNote && <div className={`day-note ${dayNote.startsWith('✔') ? 'done' : ''}`}><Icon name="today" size={15} />{dayNote.replace('✔ ', '')}</div>}
      {goodNote && <div className="unlock-note ok"><Icon name="unlock" size={16} />{goodNote}</div>}
      {lockNote && <div className="unlock-note"><Icon name="lock" size={15} /><span>{lockNote}</span></div>}
      <div className="row gap wrap">
        {nextLabel && (next ? <button className="btn primary lg" onClick={next}>{nextLabel.replace(/ →$/, '')} <Icon name="next" size={14} /></button> : <span className="muted"><Icon name="lock" size={13} /> {nextLabel}</span>)}
        {mistakes.length > 0 && <button className={`btn ${next ? '' : 'primary'}`} onClick={onDrill}><Icon name="mistakes" size={14} />Practise my mistakes</button>}
        <button className="btn" onClick={onRetry}><Icon name="retry" size={14} />Retry</button>
        <button className="btn ghost" onClick={onNew}><Icon name="add" size={14} />New test</button>
        {backLabel && onBack && <button className="btn ghost" onClick={onBack}><Icon name="back" size={14} />{backLabel}</button>}
      </div>

      <CheckedWords ops={ops} notReached={notReached} lang={r.lang} onFixWord={onFixWord} />
    </div>
  )
}

/** Count of each kind of word, in the same colours as the checked text below it — so it doubles as the colour key. */
export function WordTally({ ops, notReached }: { ops: Op[]; notReached: string[] }) {
  const c = { ok: 0, wrong: 0, missed: 0, extra: 0 }
  for (const o of ops) c[o.type]++
  const items: [string, string, number, string][] = [
    ['t-ok', 'Correct', c.ok, 'Typed exactly right'],
    ['t-wrong', 'Wrong', c.wrong, 'Typed, but with a mistake (crossed out = what you typed, bold = the right word)'],
    ['t-missed', 'Missed', c.missed, 'Passage word left out in the middle'],
    ['t-extra', 'Extra', c.extra, 'A word you typed that is not in the passage'],
    ['t-nr', 'Not reached', notReached.length, 'Words after the point where you stopped'],
  ]
  return (
    <div className="tally" role="list" aria-label="Word count by type">
      {items.map(([k, label, n, tip]) => <div key={k} role="listitem" className={`tally-i ${k} ${n ? '' : 'zero'}`} title={tip}><span className="sw" /><b>{n.toLocaleString('en-IN')}</b><span>{label}</span></div>)}
    </div>
  )
}

/** The passage marked word by word, plus the list of mistakes. */
export function CheckedWords({ ops, notReached, lang, onFixWord }: { ops: Op[]; notReached: string[]; lang: Lang; onFixWord?: (n: number, kind: 'replace' | 'remove' | 'insert', word: string) => void }) {
  const kd = lang === 'hi' ? 'kd' : lang === 'rg' ? 'dev' : ''
  const r = { lang }
  let pos = 0
  const indexed = ops.map(o => { const at = pos; if (o.type !== 'extra') pos++; return { o, at } })
  const mistakes = indexed.filter(x => x.o.type !== 'ok')
  return <>
      <h3 className="h-sub"><Icon name="spell" size={16} />Your text checked word by word</h3>
      <WordTally ops={ops} notReached={notReached} />
      <div className={`checked ${kd}`}>
        {ops.map((o, i) => { const n = (x?: string) => kd ? kdNoBreak(x ?? '') : x; return o.type === 'ok' ? <span key={i} className="w-ok">{n(o.expected)} </span>
          : o.type === 'wrong' ? <span key={i} className="d-wrong" title="you typed / correct"><s>{n(o.typed)}</s> <b>{n(o.expected)}</b> </span>
          : o.type === 'missed' ? <span key={i} className="d-missed">{n(o.expected)} </span>
          : <span key={i} className="d-extra"><s>{n(o.typed)}</s> </span> })}
        {notReached.length > 0 && <span className="d-nr">{kd ? kdNoBreak(notReached.join(' ')) : notReached.join(' ')}</span>}
      </div>

      {mistakes.length > 0 && <>
        <h3 className="h-sub"><Icon name="list" size={16} />Mistake list</h3>
        {onFixWord && <p className="muted small">Typing from the book? If our copy of the passage has a word wrong (the book text was scanned), press the button in the last column to correct the passage — your result updates straight away.</p>}
        <table className="tbl">
          <thead><tr><th>Correct word</th><th>You typed</th><th>What went wrong</th>{onFixWord && <th>Passage text wrong?</th>}</tr></thead>
          <tbody>
            {mistakes.map(({ o, at }, i) => (
              <tr key={i}>
                <td className={kd}>{o.expected ?? '—'}</td>
                <td className={kd}>{o.type === 'missed' ? <i className="muted">skipped</i> : o.typed}</td>
                <td>{explain(o, r.lang)}</td>
                {onFixWord && <td>
                  {o.type === 'wrong' && <button className="btn sm ghost" onClick={() => onFixWord(at, 'replace', o.typed!)} title="The book has what I typed — correct the passage"><Icon name="check" size={12} />Use my word</button>}
                  {o.type === 'missed' && <button className="btn sm ghost" onClick={() => onFixWord(at, 'remove', '')} title="This word is not in the book — remove it"><Icon name="trash" size={12} />Not in book</button>}
                  {o.type === 'extra' && <button className="btn sm ghost" onClick={() => onFixWord(at, 'insert', o.typed!)} title="The book has this word — add it to the passage"><Icon name="add" size={12} />Add to text</button>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </>}
  </>
}

function explain(o: Op, lang: Lang) {
  if (o.type === 'missed') return 'Word left out — keep your place on the page'
  if (o.type === 'extra') return 'Extra word typed'
  const { missing, added } = charDiff(o.expected!, o.typed!)
  if (lang === 'en' && o.expected!.toLowerCase() === o.typed!.toLowerCase()) return 'Capital / small letter'
  const parts: ReactNode[] = []
  missing.forEach((ch, i) => { const d = describeKey(ch, lang); parts.push(<span key={'m' + i} className="chip">missed {d.glyph ? <span className="kd">{d.glyph}</span> : null} {d.label}</span>) })
  added.forEach((ch, i) => { const d = describeKey(ch, lang); parts.push(<span key={'a' + i} className="chip">extra {d.glyph ? <span className="kd">{d.glyph}</span> : null} {d.label}</span>) })
  return <>{parts}</>
}

function Card({ label, value, unit, big, bad, hint, icon }: { label: string; value: string; unit?: string; big?: boolean; bad?: boolean; hint?: string; icon?: string }) {
  return <div className={`card ${big ? 'big' : ''} ${bad ? 'bad' : ''}`} title={hint}><div className="lbl">{icon && <Icon name={icon} size={13} />}{label}</div><div className="val">{value}{unit && <small> {unit}</small>}</div>{hint && <div className="hint">{hint}</div>}</div>
}
