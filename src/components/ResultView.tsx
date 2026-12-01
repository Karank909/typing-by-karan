import type { ReactNode } from 'react'
import type { Op } from '../lib/diff'
import type { Lang, Result } from '../lib/store'
import { charDiff } from '../lib/diff'
import { describeKey } from '../lib/coach'

export default function ResultView({ r, ops, notReached, target, onRetry, onDrill, onNew, backLabel, onBack, next, nextLabel, onFixWord, lockNote, goodNote, dayNote }: {
  r: Result; ops: Op[]; notReached: string[]; target: number
  onRetry: () => void; onDrill: () => void; onNew: () => void; backLabel?: string; onBack?: () => void; next?: () => void; nextLabel?: string
  onFixWord?: (n: number, kind: 'replace' | 'remove' | 'insert', word: string) => void
  lockNote?: string; goodNote?: string; dayNote?: string
}) {
  const s = r.stats
  const kd = r.lang === 'hi' ? 'kd' : r.lang === 'rg' ? 'dev' : ''
  const pass = s.netWpm >= target && s.accuracy >= 90
  // position of each op in the passage (index of the expected word it belongs to)
  let pos = 0
  const indexed = ops.map(o => { const at = pos; if (o.type !== 'extra') pos++; return { o, at } })
  const mistakes = indexed.filter(x => x.o.type !== 'ok')
  return (
    <div className="result">
      <div className={`verdict ${pass ? 'pass' : 'fail'}`}>
        {pass ? `✔ Passed your target of ${target} WPM` : `Target ${target} WPM with 90%+ accuracy — keep practising`}
      </div>
      <div className="cards">
        <Card big label="Net speed" value={`${s.netWpm}`} unit="WPM" />
        <Card label="Gross speed" value={`${s.grossWpm}`} unit="WPM" />
        <Card label="Accuracy" value={`${s.accuracy}%`} />
        <Card label="Mistakes" value={`${s.mistakes}`} bad={s.mistakes > 0} />
        <Card label="Wrong / Missed / Extra" value={`${s.wrong} / ${s.missed} / ${s.extra}`} />
        <Card label="Time" value={`${Math.floor(s.seconds / 60)}m ${Math.round(s.seconds % 60)}s`} />
        <Card label="Court-style marks" value={`${s.marks} / ${s.totalWords}`} hint="1 mark cut per mistake or untyped word" />
      </div>

      {dayNote && <div className={`day-note ${dayNote.startsWith('✔') ? 'done' : ''}`}>{dayNote}</div>}
      {goodNote && <div className="unlock-note ok">🎉 {goodNote}</div>}
      {lockNote && <div className="unlock-note">🔒 {lockNote}</div>}
      {nextLabel && (next ? <button className="btn primary lg" style={{ alignSelf: 'flex-start' }} onClick={next}>{nextLabel}</button> : <div className="muted">🔒 {nextLabel}</div>)}
      <div className="row gap wrap">
        {mistakes.length > 0 && <button className="btn primary" onClick={onDrill}>Practise my mistakes now</button>}
        <button className="btn" onClick={onRetry}>Retry same passage</button>
        <button className="btn ghost" onClick={onNew}>New test</button>
        {backLabel && onBack && <button className="btn ghost" onClick={onBack}>← {backLabel}</button>}
      </div>

      <h3>Your text checked word by word</h3>
      <div className="legend"><span className="w-ok">correct</span><span className="d-wrong">wrong</span><span className="d-missed">missed</span><span className="d-extra">extra</span><span className="d-nr">not reached</span></div>
      <div className={`checked ${kd}`}>
        {ops.map((o, i) => o.type === 'ok' ? <span key={i}>{o.expected} </span>
          : o.type === 'wrong' ? <span key={i} className="d-wrong" title="you typed / correct"><s>{o.typed}</s> <b>{o.expected}</b> </span>
          : o.type === 'missed' ? <span key={i} className="d-missed">{o.expected} </span>
          : <span key={i} className="d-extra"><s>{o.typed}</s> </span>)}
        {notReached.length > 0 && <span className="d-nr">{notReached.join(' ')}</span>}
      </div>

      {mistakes.length > 0 && <>
        <h3>Mistake list</h3>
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
                  {o.type === 'wrong' && <button className="btn sm ghost" onClick={() => onFixWord(at, 'replace', o.typed!)} title="The book has what I typed — correct the passage">Use my word</button>}
                  {o.type === 'missed' && <button className="btn sm ghost" onClick={() => onFixWord(at, 'remove', '')} title="This word is not in the book — remove it">Not in book</button>}
                  {o.type === 'extra' && <button className="btn sm ghost" onClick={() => onFixWord(at, 'insert', o.typed!)} title="The book has this word — add it to the passage">Add to text</button>}
                </td>}
              </tr>
            ))}
          </tbody>
        </table>
      </>}
    </div>
  )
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

function Card({ label, value, unit, big, bad, hint }: { label: string; value: string; unit?: string; big?: boolean; bad?: boolean; hint?: string }) {
  return <div className={`card ${big ? 'big' : ''} ${bad ? 'bad' : ''}`} title={hint}><div className="lbl">{label}</div><div className="val">{value}{unit && <small> {unit}</small>}</div>{hint && <div className="hint">{hint}</div>}</div>
}
