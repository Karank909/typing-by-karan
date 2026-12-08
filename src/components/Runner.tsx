import { useEffect, useMemo, useRef, useState } from 'react'
import { AltHint } from './AltHint'
import { useProfile, updateProfile, type Lang, type Mode } from '../lib/store'
import { splitWords, compareWords } from '../lib/diff'
import Keyboard from './Keyboard'
import { Icon } from './ui'
import { krutidevToUnicode, unicodeToKrutidev } from '../lib/krutidev'

export interface TestConfig {
  lang: Lang; mode: Mode; title: string; source: string; text: string
  duration: number // minutes, 0 = untimed
  allowBackspace: boolean; hideText: boolean; showKeyboard: boolean; fontSize: number
  hidePassage?: boolean
  /** CTSP / printed paper: the passage is never shown on screen */
  paper?: boolean
}

// tiny click / buzz sounds made with Web Audio (no files needed)
let audio: AudioContext | null = null
function beep(ok: boolean) {
  try {
    audio ??= new AudioContext()
    const o = audio.createOscillator(), g = audio.createGain()
    o.type = ok ? 'triangle' : 'square'; o.frequency.value = ok ? 880 : 160
    g.gain.setValueAtTime(ok ? 0.04 : 0.08, audio.currentTime)
    g.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + (ok ? 0.05 : 0.15))
    o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.16)
  } catch { /* audio blocked */ }
}
const DEV_DIGITS = '०१२३४५६७८९'
/** Remington Gail: treat look-alike signs as the same (colon / visarga, curly / straight quotes, Hindi / English digits). */
const rgNorm = (w: string) => w.normalize('NFC').replace(/:/g, 'ः').replace(/[“”"]/g, '"').replace(/[‘’']/g, "'").replace(/[०-९]/g, d => String(DEV_DIGITS.indexOf(d)))
export const normFor = (lang: Lang) => lang === 'hi' ? (w: string) => rgNorm(krutidevToUnicode(w)) : lang === 'rg' ? rgNorm : undefined

export default function Runner({ cfg, onDone, onCancel }: { cfg: TestConfig; onDone: (typed: string, seconds: number) => void; onCancel: () => void }) {
  const [raw, setRaw] = useState('') // keys pressed (Remington Gail)
  const [plain, setPlain] = useState('')
  const [hidden, setHidden] = useState(cfg.hideText)
  const settings = useProfile().settings
  const highlight = settings.highlightWords
  const [passageHidden, setPassageHidden] = useState(!!cfg.hidePassage)
  const setSetting = (patch: Partial<typeof settings>) => updateProfile(pr => ({ ...pr, settings: { ...pr.settings, ...patch } }))
  const fs = settings.fontSize
  const bump = (d: number) => { setSetting({ fontSize: Math.min(44, Math.max(18, fs + d)) }); taRef.current?.focus() }
  const toggleHighlight = () => updateProfile(pr => ({ ...pr, settings: { ...pr.settings, highlightWords: !pr.settings.highlightWords } }))
  const rg = cfg.lang === 'rg'
  const typed = rg ? krutidevToUnicode(raw) : plain
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(performance.now())
  const doneRef = useRef(false)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const curRef = useRef<HTMLSpanElement>(null)
  const words = useMemo(() => splitWords(cfg.text), [cfg.text])
  const kd = cfg.lang === 'hi' ? 'kd' : rg ? 'dev' : ''
  const learn = cfg.mode === 'learn'

  useEffect(() => { taRef.current?.focus() }, [])
  useEffect(() => {
    if (!startedAt) return
    const t = setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(t)
  }, [startedAt])

  const elapsed = startedAt ? (now - startedAt) / 1000 : 0
  const limit = cfg.duration * 60
  const left = limit ? Math.max(0, limit - elapsed) : 0

  const finish = () => {
    if (doneRef.current) return
    doneRef.current = true
    const secs = startedAt ? Math.max(1, (performance.now() - startedAt) / 1000) : 1
    onDone(typed, limit ? Math.min(secs, limit) : secs)
  }
  useEffect(() => { if (limit && startedAt && left <= 0) finish() })

  const typedWords = splitWords(typed)
  const passRef = useRef<HTMLDivElement>(null)
  const tokens = useMemo(() => { let n = 0; return cfg.text.split(/(\s+)/).filter(x => x !== '').map(x => /^\s+$/.test(x) ? { s: x, w: -1 } : { s: x, w: n++ }) }, [cfg.text])
  const endsWithSpace = /\s$/.test(typed)
  const curIndex = typed.length === 0 ? 0 : endsWithSpace ? typedWords.length : typedWords.length - 1
  const partial = endsWithSpace || typed.length === 0 ? '' : typedWords[typedWords.length - 1]
  const expectedCur = words[curIndex] ?? ''
  let nextChar: string | undefined
  if (learn && !rg) nextChar = partial.length < expectedCur.length ? expectedCur[partial.length] : ' '
  if (learn && rg) {
    const rawPartial = /\s$/.test(raw) || !raw ? '' : raw.split(/\s+/).pop() ?? ''
    const keys = unicodeToKrutidev(expectedCur)
    nextChar = rawPartial.length < keys.length ? keys[rawPartial.length] : ' '
  }

  // Remington Gail: we read the physical keys and convert them to Unicode Hindi ourselves
  useEffect(() => {
    const ta = taRef.current
    if (!rg || !ta) return
    const onBefore = (e: InputEvent) => {
      e.preventDefault()
      if (doneRef.current) return
      const t = e.inputType
      let delta: ((r: string) => string) | null = null
      if (t === 'insertText' || t === 'insertCompositionText') { const d = e.data ?? ''; delta = r => r + d }
      else if (t === 'insertLineBreak' || t === 'insertParagraph') delta = r => r + ' '
      else if (t.startsWith('delete') && cfg.allowBackspace) delta = r => r.slice(0, -1)
      if (!delta) return
      setStartedAt(s => s ?? performance.now())
      setNow(performance.now())
      setRaw(delta)
    }
    ta.addEventListener('beforeinput', onBefore)
    return () => ta.removeEventListener('beforeinput', onBefore)
  }, [rg, cfg.allowBackspace])
  useEffect(() => { const ta = taRef.current; if (rg && ta) ta.selectionStart = ta.selectionEnd = ta.value.length }, [raw, rg])

  // keep the current word in view inside the passage box (all modes), without moving the page:
  // the passage moves up ONE line each time the student reaches a new line, so the line being typed stays the
  // second line of the box (the line just finished stays visible above it) — no big jumps
  const lastLine = useRef('')
  useEffect(() => {
    const box = passRef.current, el = curRef.current
    if (!box || !el) return
    const lineH = parseFloat(getComputedStyle(box).lineHeight) || fs * 2
    const r = el.getBoundingClientRect()
    const lineTop = r.top - box.getBoundingClientRect().top + box.scrollTop - (lineH - r.height) / 2
    const lineNo = Math.round(lineTop / lineH)
    const key = fs + ':' + lineNo
    if (key === lastLine.current) return
    lastLine.current = key
    const want = Math.max(0, Math.round(lineTop - lineH - 6))
    if (Math.abs(box.scrollTop - want) > 2) box.scrollTo({ top: want, behavior: 'smooth' })
  }, [curIndex, fs])
  // the typing box always shows the end of what was typed
  useEffect(() => { const ta = taRef.current; if (ta && document.activeElement === ta && ta.selectionStart === ta.value.length) ta.scrollTop = ta.scrollHeight }, [typed])
  // learning/untimed: finish automatically after the last word
  useEffect(() => {
    if (!limit && typedWords.length >= words.length && (endsWithSpace || typedWords[words.length - 1] === words[words.length - 1])) finish()
  })

  const liveWpm = elapsed > 3 ? Math.round(Math.max(0, curIndex) / (elapsed / 60)) : 0
  const norm = normFor(cfg.lang)
  const live = useMemo(() => {
    if (!settings.liveStats || curIndex === 0) return { errors: 0, acc: 100 }
    const { ops } = compareWords(words, typedWords.slice(0, curIndex), norm)
    const bad = ops.filter(o => o.type !== 'ok').length
    return { errors: bad, acc: Math.round(((ops.length - bad) / Math.max(1, ops.length)) * 100) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curIndex, settings.liveStats, words])
  // sound: judge each keystroke against the expected word
  const lastLen = useRef(0)
  useEffect(() => {
    const len = rg ? raw.length : typed.length
    const grew = len > lastLen.current
    lastLen.current = len
    if (!settings.sound || !grew) return
    if (rg) {
      const rawPartial = /\s$/.test(raw) ? null : raw.split(/\s+/).pop() ?? ''
      if (rawPartial === null) { beep(typedWords[curIndex - 1] === words[curIndex - 1]); return }
      const keys = unicodeToKrutidev(words[curIndex] ?? '')
      beep(keys.startsWith(rawPartial))
    } else if (endsWithSpace) beep(typedWords[curIndex - 1] === words[curIndex - 1] || (!!norm && norm(typedWords[curIndex - 1] ?? '') === norm(words[curIndex - 1] ?? '')))
    else beep((words[curIndex] ?? '').startsWith(partial))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, plain])
  const mm = (s0: number) => { const s = Math.max(0, s0); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` }

  return (
    <div className="runner">
      <div className="runner-bar">
        <div className="rb-title"><span className={`badge-ic tone-${learn ? 'green' : 'orange'}`}><Icon name={learn ? 'highlight' : 'timer'} size={16} /></span>
          <div><b>{cfg.title}</b><span className="muted">{cfg.lang === 'hi' ? 'Kruti Dev' : rg ? 'Remington Gail' : 'English'} · {learn ? 'Learning mode' : 'Exam mode'}</span></div></div>
        <div className="runner-stats">
          {(learn || settings.liveStats) && <span className="stat-pill"><Icon name="gauge" size={13} /><b>{liveWpm}</b> WPM</span>}
          {settings.liveStats && <span className="stat-pill"><Icon name="target" size={13} /><b>{live.acc}%</b> · {live.errors} err</span>}
          <span className="stat-pill"><Icon name="list" size={13} /><b>{Math.min(curIndex, words.length)}</b>/{words.length}</span>
          <span className={`timer ${limit && left < 60 && startedAt ? 'warn' : ''}`}><Icon name="timer" size={16} />{limit ? mm(startedAt ? left : limit) : mm(elapsed)}</span>
          <button className={`btn ghost icon-btn ${hidden ? 'on' : ''}`} onClick={() => { setHidden(h => !h); taRef.current?.focus() }} title={hidden ? 'Show my typing' : 'Hide my typing'}><Icon name={hidden ? 'eyeoff' : 'eye'} size={15} /><span className="sr">{hidden ? 'Show typing' : 'Hide typing'}</span></button>
          <details className="tools"><summary className="btn ghost icon-btn" title="Options: text size, highlight, sounds"><Icon name="rules" size={15} /><span className="sr">Options</span></summary><div className="tools-menu">
            <div className="tm-row"><span>Text size</span><span className="size-btns"><button className="btn sm" onClick={() => bump(-2)} title="Smaller text">A−</button><b>{fs}</b><button className="btn sm" onClick={() => bump(2)} title="Bigger text">A+</button></span></div>
            {learn && <label className="chk"><input type="checkbox" checked={highlight} onChange={() => { toggleHighlight(); taRef.current?.focus() }} /> Highlight right / wrong words<span className="sr">{highlight ? 'Highlight: On' : 'Highlight: Off'}</span></label>}
            <label className="chk"><input type="checkbox" checked={settings.liveStats} onChange={e => setSetting({ liveStats: e.target.checked })} /> Live speed &amp; errors</label>
            <label className="chk"><input type="checkbox" checked={settings.sound} onChange={e => setSetting({ sound: e.target.checked })} /> Key sounds</label>
            {!cfg.paper && <label className="chk"><input type="checkbox" checked={passageHidden} onChange={e => setPassageHidden(e.target.checked)} /> Hide passage (typing from book)</label>}
          </div></details>
          <button className="btn primary" onClick={finish} disabled={!startedAt}><Icon name="finish" size={14} />Submit</button>
          <button className="btn ghost icon-btn" onClick={onCancel} title="Cancel test"><Icon name="close" size={16} /><span className="sr">Cancel</span></button>
        </div>
      </div>
      <div className="progress-line"><div style={{ width: `${Math.min(100, (curIndex / Math.max(1, words.length)) * 100)}%` }} /></div>

      {passageHidden ? <div className="passage book-note"><span className="badge-ic tone-orange"><Icon name="book" /></span><span style={{ flex: 1 }}><b>{cfg.paper ? 'Type from your printed paper.' : 'Passage hidden — type from your book.'}</b><br /><span className="muted">Every word is checked when you submit.</span></span>{!cfg.paper && <button className="btn sm" onClick={() => setPassageHidden(false)}><Icon name="eye" size={13} />Show passage</button>}</div> :
      <div ref={passRef} className={`passage big-pass ${kd} ${cfg.text.includes('\n') ? 'fmt' : ''}`} style={{ fontSize: fs }}>
        {tokens.map((t, k) => {
          if (t.w < 0) return t.s
          const i = t.w, w = t.s
          let cls = ''
          if (learn && highlight) {
            if (i < curIndex) cls = typedWords[i] === w || (norm && norm(typedWords[i] ?? '') === norm(w)) ? 'w-ok' : 'w-bad'
            else if (i === curIndex) cls = 'w-cur' + (partial && !w.startsWith(partial) ? ' w-bad' : '')
          }
          return <span key={k} ref={i === curIndex ? curRef : undefined} data-cur={i === curIndex ? '' : undefined} className={cls}>{w}</span>
        })}
      </div>}

      {learn && !cfg.paper && settings.showAltCodes && <AltHint cur={words[curIndex]} next={words[curIndex + 1]} lang={cfg.lang} />}

      <textarea
        ref={taRef}
        className={`typebox ${kd} ${hidden ? 'hidden-text' : ''}`}
        style={{ fontSize: fs }}
        value={typed}
        spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off"
        placeholder={startedAt ? '' : 'Start typing here… the timer starts with your first key.'}
        onPaste={e => e.preventDefault()} onDrop={e => e.preventDefault()} onContextMenu={e => e.preventDefault()}
        onKeyDown={e => {
          if (!cfg.allowBackspace && (e.key === 'Backspace' || e.key === 'Delete')) e.preventDefault()
          if ((e.ctrlKey || e.metaKey) && ['v', 'z', 'y'].includes(e.key.toLowerCase())) e.preventDefault()
        }}
        onChange={e => {
          if (doneRef.current) return
          if (!startedAt) { setStartedAt(performance.now()); setNow(performance.now()) }
          if (!rg) setPlain(e.target.value)
        }}
      />
      {rg && !startedAt && <div className="muted small">Remington Gail: keep the Windows keyboard on English and type with the Kruti Dev / typewriter keys — the app turns them into Unicode Hindi (Mangal) like the exam software.</div>}
      {hidden && <div className="muted small">Your typing is hidden, like copying from paper. Keep your eyes on the passage.</div>}
      {learn && cfg.showKeyboard && <Keyboard lang={cfg.lang} next={nextChar} />}
    </div>
  )
}
