import { useEffect, useMemo, useState } from 'react'
import { compact } from './lib/archive'
import { useProfile, useAllowedLangs, updateProfile, getState, useStore, uid, type Lang, type Passage, type Result } from './lib/store'
import { isAdmin, saveClass } from './lib/cloud'
import { compareWords, computeStats, splitWords, type Op } from './lib/diff'
import { settle } from './lib/unlock'
import { learnFromOps } from './lib/coach'
import { unicodeToKrutidev, krutidevToUnicode, isDevanagari } from './lib/krutidev'
import Runner, { normFor, type TestConfig } from './components/Runner'
import { CheckedWords } from './components/ResultView'
import { Icon, PageHead } from './components/ui'
import { usePassages, getPassages, groupsOf, CTSP_GROUP } from './pages'

/**
 * CTSP — Chhattisgarh Shorthand & Typing Computer Skill Exam (ctsp.cg.nic.in).
 * Paper-to-screen copy typing: 15 minutes, 5,000 / 8,000 / 10,000 key depressions per hour.
 * Pass = 75% of the paper's key depressions typed correctly (1,250 / 2,000 / 2,500).
 */
export const CTSP_LEVELS = [
  { kdph: 5000, paper: 1668, need: 1250, posts: 'Assistant Grade-3, Steno-typist' },
  { kdph: 8000, paper: 2666, need: 2000, posts: 'Data Entry / Computer Operator' },
  { kdph: 10000, paper: 3333, need: 2500, posts: 'Higher speed certificate' },
] as const
const MINUTES = 15
const LANG_NAME: Record<Lang, string> = { hi: 'Hindi (Kruti Dev 010)', rg: 'Hindi (Remington Gail)', en: 'English' }
const LANG_LETTER: Record<Lang, string> = { hi: 'H', rg: 'R', en: 'E' }

/** Keys pressed for a word. Kruti Dev and English: one key per character. Remington Gail: the Kruti Dev keys behind the Unicode word. */
export const kdOf = (w: string, lang: Lang) => lang === 'rg' ? unicodeToKrutidev(w).length : w.length
/** Key depressions of a list of words, counting one space between words. */
const kdWords = (ws: string[], lang: Lang) => ws.reduce((a, w) => a + kdOf(w, lang), 0) + Math.max(0, ws.length - 1)

/** Stable short paper number from the passage id, so the printout and the screen always match. */
function paperNo(id: string) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 1000 + (h % 9000) }

export interface Paper { code: string; title: string; lang: Lang; level: number; text: string; kd: number; short: boolean; startId: string; need: number; own?: boolean }
/** 75% of the paper, but never more than the level's official pass mark */
const needFor = (kd: number, levelNeed: number) => Math.min(levelNeed, Math.round(kd * 0.75))

/** A CTSP paper: the chosen passage, continued with the next passages until it is as long as the level's paper. */
export function makePaper(list: Passage[], startId: string, lang: Lang, levelKdph: number): Paper | null {
  const level = CTSP_LEVELS.find(l => l.kdph === levelKdph)!
  const i0 = list.findIndex(p => p.id === startId)
  if (i0 < 0) return null
  const code = `${LANG_LETTER[lang]}${level.kdph / 1000}-${paperNo(startId)}`
  if (list[i0].ctsp) { // Karan's own paper: exactly as pasted
    let t = list[i0].text
    if (lang === 'hi' && isDevanagari(t)) t = unicodeToKrutidev(t)
    const kd = kdWords(splitWords(t), lang)
    return { code, title: list[i0].title, lang, level: level.kdph, text: t, kd, short: kd < level.paper, startId, need: needFor(kd, level.need), own: true }
  }
  const words: string[] = []
  let kd = 0
  for (let i = i0; i < list.length && kd < level.paper; i++) {
    if (list[i].ctsp) continue
    let t = list[i].text
    if (lang === 'hi' && isDevanagari(t)) t = unicodeToKrutidev(t)
    for (const w of splitWords(t)) { if (kd >= level.paper) break; kd += (words.length ? 1 : 0) + kdOf(w, lang); words.push(w) }
  }
  return { code, title: list[i0].title, lang, level: level.kdph, text: words.join(' '), kd, short: kd < level.paper, startId, need: needFor(kd, level.need) }
}

/** Score a CTSP attempt in key depressions. */
export function scoreCtsp(paper: Paper, ops: Op[], typed: string) {
  // a correct word earns its keys plus the space after it
  const total = splitWords(paper.text).length
  let correctKd = 0, at = 0
  for (const o of ops) {
    if (o.type === 'ok') correctKd += kdOf(o.expected!, paper.lang) + (at < total - 1 ? 1 : 0)
    if (o.type !== 'extra') at++
  }
  const typedWords = splitWords(typed)
  const typedKd = kdWords(typedWords, paper.lang)
  correctKd = Math.min(correctKd, typedKd)
  return { level: paper.level, code: paper.code, paperKd: paper.kd, typedKd, correctKd, need: paper.need, pass: correctKd >= paper.need }
}

/** Print the paper (Karan hands it out; students type it on screen). */
export function printPaper(p: Paper) {
  const level = CTSP_LEVELS.find(l => l.kdph === p.level)!
  const font = p.lang === 'hi' ? "'KrutiDevWeb'" : p.lang === 'rg' ? "'Mangal','Nirmala UI','Noto Sans Devanagari',sans-serif" : "'Times New Roman',serif"
  const size = p.lang === 'hi' ? 16 : p.lang === 'rg' ? 13 : 12.5
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>CTSP ${p.code}</title><style>
@font-face { font-family: 'KrutiDevWeb'; src: url('${location.origin}/fonts/K010.ttf') format('truetype'); }
@page { size: A4; margin: 14mm 15mm 12mm; }
body { font-family: Arial, sans-serif; color: #111; margin: 0; }
.top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #111; padding-bottom: 6px; }
.top h1 { font-size: 15pt; margin: 0; } .brand { display: flex; gap: 10px; align-items: center; } .brand img { width: 42px; height: 42px; border-radius: 9px; } .top small { font-size: 9pt; color: #444; }
.code { font-size: 20pt; font-weight: 800; border: 2px solid #111; padding: 2px 10px; border-radius: 6px; }
table { width: 100%; border-collapse: collapse; margin: 8px 0 10px; font-size: 10pt; }
td { border: 1px solid #999; padding: 4px 6px; } td b { font-size: 10.5pt; }
.text { font-family: ${font}; font-size: ${size}pt; line-height: 1.75; text-align: justify; white-space: pre-wrap; }
.foot { position: fixed; left: 0; right: 0; bottom: 0; font-size: 9pt; color: #444; border-top: 1px solid #999; padding-top: 4px; display: flex; justify-content: space-between; background: #fff; }
body { padding-bottom: 10mm; }
</style></head><body>
<div class="top"><div class="brand"><img src="${location.origin}/brand/key128.png" alt=""><div><h1>Karan Typing &amp; Computer Institute</h1><small>CTSP Practice Paper · computer typing skill test (paper to screen)</small></div></div><div class="code">${p.code}</div></div>
<table><tr><td>Language: <b>${LANG_NAME[p.lang]}</b></td><td>Speed: <b>${level.kdph.toLocaleString('en-IN')} key depressions / hour</b></td><td>Time: <b>${MINUTES} minutes</b></td></tr>
<tr><td>Paper: <b>${p.kd.toLocaleString('en-IN')} key depressions</b></td><td>To pass: <b>${p.need.toLocaleString('en-IN')} correct key depressions</b></td><td>Name: ______________________</td></tr></table>
<div class="text">${esc(p.text)}</div>
<div class="foot"><span>On the website: CTSP → paper <b>${p.code}</b> → Start. Type exactly what is printed.</span><span>typing-by-karan.vercel.app</span></div>
</body></html>`
  const f = document.createElement('iframe')
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(f)
  const d = f.contentDocument!
  d.open(); d.write(html); d.close()
  const go = () => { f.contentWindow?.focus(); f.contentWindow?.print(); setTimeout(() => f.remove(), 60000) }
  const fonts = (d as Document).fonts
  const imgs = Promise.all([...d.images].map(i => i.complete ? 1 : new Promise(r => { i.onload = i.onerror = r })))
  const fontsDone = fonts?.ready ? fonts.load(`${size}pt KrutiDevWeb`).then(() => fonts.ready) : new Promise(r => setTimeout(r, 800))
  Promise.race([Promise.all([imgs, fontsDone]), new Promise(r => setTimeout(r, 3000))]).then(go)
}

type Phase = { k: 'pick' } | { k: 'run'; paper: Paper; key: number } | { k: 'result'; paper: Paper; r: Result; ops: Op[]; notReached: string[] }

export function Ctsp({ setBusy }: { setBusy: (b: boolean) => void }) {
  const p = useProfile()
  const passages = usePassages()
  const okLangs = useAllowedLangs()
  const [lang0, setLang] = useState<Lang>(() => p.settings.lastLang ?? 'hi')
  const lang = okLangs.includes(lang0) ? lang0 : okLangs[0]
  const [level, setLevel] = useState<number>(5000)
  const [q, setQ] = useState('')
  const [onScreen, setOnScreen] = useState(false)
  const [backspace, setBackspace] = useState(true)
  const [phase, setPhase] = useState<Phase>({ k: 'pick' })
  const admin = isAdmin()
  useEffect(() => { setBusy(phase.k === 'run'); window.scrollTo({ top: 0 }) }, [phase.k, setBusy])
  useEffect(() => () => setBusy(false), [setBusy])

  const list = useMemo(() => { const l = passages.filter(x => x.lang === lang && (x.ctsp || (!x.format && !x.group?.includes('word drills')))); return [...l.filter(x => x.ctsp), ...l.filter(x => !x.ctsp)] }, [passages, lang])
  const [adding, setAdding] = useState(false)
  const papers = useMemo(() => list.map(x => makePaper(list, x.id, lang, level)!).filter(Boolean), [list, lang, level])
  const qq = q.trim().toUpperCase()
  const shown = papers.filter(x => !qq || x.code.includes(qq) || x.title.toUpperCase().includes(qq))
  const lv = CTSP_LEVELS.find(l => l.kdph === level)!
  const history = p.results.filter(r => r.ctsp).slice(-30).reverse()

  const start = (paper: Paper) => setPhase({ k: 'run', paper, key: Date.now() })
  const cfgOf = (paper: Paper): TestConfig => ({
    lang: paper.lang, mode: 'exam', title: `CTSP ${paper.code} · ${paper.title}`, source: `ctsp:${paper.code}`, text: paper.text,
    duration: MINUTES, allowBackspace: backspace, hideText: false, hidePassage: !onScreen, paper: !onScreen, showKeyboard: false, fontSize: p.settings.fontSize,
  })
  const done = (paper: Paper, typed: string, seconds: number) => {
    const exp = splitWords(paper.text), got = splitWords(typed)
    const { ops, notReached } = compareWords(exp, got, normFor(paper.lang))
    const stats = computeStats(ops, notReached.length, exp.length, seconds, got.length)
    const r: Result = { id: uid(), date: new Date().toISOString(), lang: paper.lang, mode: 'exam', source: `ctsp:${paper.code}`, title: `CTSP ${paper.code} · ${paper.title}`, stats, ctsp: scoreCtsp(paper, ops, typed) }
    if (got.length > 0) updateProfile(pr => compact(settle({ ...learnFromOps(pr, paper.lang, ops), results: [...pr.results, r] }, getState().cls), getState().cls))
    setPhase({ k: 'result', paper, r, ops, notReached })
  }

  if (phase.k === 'run') return <Runner key={phase.key} cfg={cfgOf(phase.paper)} onDone={(t, s) => done(phase.paper, t, s)} onCancel={() => setPhase({ k: 'pick' })} />
  if (phase.k === 'result') return <CtspResult {...phase} admin={admin} onRetry={() => start(phase.paper)} onBack={() => setPhase({ k: 'pick' })} />

  return (
    <div className="page">
      <PageHead title="CTSP practice" icon="ctsp" tone="orange" sub="Chhattisgarh computer typing skill test — type the printed paper on screen in 15 minutes. Only correct key depressions count." />

      <div className="ctsp-rules">
        <div><Icon name="timer" size={16} /><b>{MINUTES} minutes</b><span>timer starts with your first key</span></div>
        <div><Icon name="print" size={16} /><b>Printed paper</b><span>passage is not shown on screen</span></div>
        <div><Icon name="keyboard" size={16} /><b>Key depressions</b><span>every key you press for a correct word counts</span></div>
        <div><Icon name="target" size={16} /><b>Pass = 75%</b><span>of the paper typed correctly</span></div>
      </div>

      <div className="panel">
        <div className="field"><span className="field-label"><Icon name="gauge" size={14} />Speed level</span>
          <div className="choices">{CTSP_LEVELS.map(l => <button key={l.kdph} className={`choice ${level === l.kdph ? 'on' : ''}`} onClick={() => setLevel(l.kdph)}>
            <span className="badge-ic tone-orange"><Icon name="gauge" size={16} /></span><b>{l.kdph.toLocaleString('en-IN')} KDPH</b>
            <span className="muted">Paper ≈ {l.paper.toLocaleString('en-IN')} keys · pass {l.need.toLocaleString('en-IN')} correct</span><span className="muted small">{l.posts}</span></button>)}</div></div>
        <div className="field"><span className="field-label"><Icon name="lang" size={14} />Language</span>
          <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => okLangs.includes(l) ? <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}><Icon name={l === 'en' ? 'font' : 'keyboard'} size={13} />{LANG_NAME[l]}</button>
            : <button key={l} className="locked-lang" disabled title="Not in your course — ask sir to add it"><Icon name="lock" size={12} />{LANG_NAME[l]}</button>)}</div></div>
        <div className="row gap wrap">
          <label className="chk"><input type="checkbox" checked={backspace} onChange={e => setBackspace(e.target.checked)} /> Backspace allowed</label>
          <label className="chk"><input type="checkbox" checked={onScreen} onChange={e => setOnScreen(e.target.checked)} /> No printout — show the paper on screen</label>
        </div>
      </div>

      <div className="section-head"><div><h2><Icon name="passage" size={16} className="sec-ic" />Papers</h2>
        <p className="muted small">{admin ? 'Print a paper and give it to the student. They open the same paper number here and press Start.' : 'Find the paper number printed on your sheet (top right), then press Start.'}</p></div>
        <div className="row gap">{admin && <button className={`btn ${adding ? '' : 'primary'}`} onClick={() => setAdding(!adding)}><Icon name={adding ? 'close' : 'add'} size={13} />{adding ? 'Close' : 'Add my own paper'}</button>}
        <input className="inp" style={{ maxWidth: 240 }} placeholder="Paper number e.g. H5-1234" value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      {admin && adding && <AddPaper lang={lang} level={level} onSaved={(id, l, print) => {
        setAdding(false); setQ(''); if (l !== lang) setLang(l)
        if (print) { const ps = getPassages().filter(x => x.lang === l); const pp = makePaper(ps, id, l, level); if (pp) printPaper(pp) }
      }} />}
      {shown.length === 0 ? <div className="empty">No paper found{q ? ` for “${q}”` : ''}.</div> :
        <div className="ctsp-list">
          {groupsOf(shown.map(x => ({ ...list.find(y => y.id === x.startId)!, _paper: x }))).map(([g, ps]) => <div key={g} className="ctsp-group">
            <h3 className="muted small">{g}</h3>
            {ps.map(pp => { const x = (pp as unknown as { _paper: Paper })._paper; return (
              <div key={x.code} className="ctsp-row">
                <span className="ctsp-code">{x.code}</span>
                <div className="ctsp-t"><b>{x.title}</b><span className="muted small">{x.own && <span className="own-tag">your paper</span>}{x.kd.toLocaleString('en-IN')} keys · pass {x.need.toLocaleString('en-IN')}{x.short ? ` · shorter than a full ${lv.kdph / 1000}k paper` : ''}</span></div>
                {admin && x.own && <button className="btn sm ghost danger" title="Delete this paper" onClick={() => confirm(`Delete paper ${x.code} “${x.title}”?`) && removeOwnPaper(x.startId)}><Icon name="trash" size={12} /></button>}
                {admin && <button className="btn sm" onClick={() => printPaper(x)}><Icon name="print" size={12} />Print</button>}
                <button className="btn sm primary" onClick={() => start(x)}><Icon name="play" size={12} />Start</button>
              </div>) })}
          </div>)}
        </div>}

      {history.length > 0 && <>
        <div className="section-head"><div><h2><Icon name="list" size={16} className="sec-ic" />My CTSP attempts</h2></div></div>
        <table className="tbl"><thead><tr><th>Date</th><th>Paper</th><th>Level</th><th>Correct keys</th><th>Accuracy</th><th>Result</th></tr></thead>
          <tbody>{history.map(r => { const c = r.ctsp!; return <tr key={r.id}>
            <td>{new Date(r.date).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
            <td><code>{c.code}</code></td><td>{c.level.toLocaleString('en-IN')}</td>
            <td><b>{c.correctKd.toLocaleString('en-IN')}</b> / {c.need.toLocaleString('en-IN')}</td>
            <td>{c.typedKd ? Math.round(c.correctKd / c.typedKd * 100) : 0}%</td>
            <td>{c.pass ? <span className="badge ok">Pass</span> : <span className="badge bad">Not yet</span>}</td></tr> })}</tbody></table>
      </>}
    </div>
  )
}

function CtspResult({ paper, r, ops, notReached, admin, onRetry, onBack }: { paper: Paper; r: Result; ops: Op[]; notReached: string[]; admin: boolean; onRetry: () => void; onBack: () => void }) {
  const c = r.ctsp!, s = r.stats
  const wrongKd = Math.max(0, c.typedKd - c.correctKd)
  const acc = c.typedKd ? Math.round(c.correctKd / c.typedKd * 1000) / 10 : 0
  const pct = Math.min(100, c.correctKd / c.need * 100)
  const perHour = Math.round(c.correctKd / Math.max(1, s.seconds) * 3600)
  const short = Math.max(0, c.need - c.correctKd)
  return (
    <div className="result">
      <div className={`result-hero ${c.pass ? 'pass' : ''}`}>
        <div className="rh-text" style={{ flex: 1 }}>
          <h2><Icon name={c.pass ? 'trophy' : 'target'} size={20} /> {c.pass ? `Pass — ${c.level.toLocaleString('en-IN')} KDPH` : `Not passed yet — ${short.toLocaleString('en-IN')} more correct keys needed`}</h2>
          <p>CTSP paper <b>{c.code}</b> · {LANG_NAME[r.lang]} · {paper.title}</p>
          <div className="ctsp-bar"><i style={{ width: `${pct}%` }} /><span className="mark" style={{ left: '100%' }} /></div>
          <p className="small"><b>{c.correctKd.toLocaleString('en-IN')}</b> correct key depressions of <b>{c.need.toLocaleString('en-IN')}</b> needed (75% of the paper)</p>
          <div className="rh-chips">
            <span className="stat-pill"><Icon name="target" size={13} /><b>{acc}%</b> keys correct</span>
            <span className="stat-pill"><Icon name="bad" size={13} /><b>{s.mistakes}</b> word mistakes</span>
            <span className="stat-pill"><Icon name="timer" size={13} /><b>{Math.floor(s.seconds / 60)}m {Math.round(s.seconds % 60)}s</b></span>
          </div>
        </div>
      </div>
      <div className="cards">
        <div className="card"><div className="lbl"><Icon name="ok" size={13} />Correct keys</div><div className="val">{c.correctKd.toLocaleString('en-IN')}</div></div>
        <div className="card"><div className="lbl"><Icon name="keyboard" size={13} />Keys typed</div><div className="val">{c.typedKd.toLocaleString('en-IN')}</div></div>
        <div className={`card ${wrongKd ? 'bad' : ''}`}><div className="lbl"><Icon name="bad" size={13} />Keys wasted on mistakes</div><div className="val">{wrongKd.toLocaleString('en-IN')}</div></div>
        <div className="card" title="Correct keys per hour at the speed you typed"><div className="lbl"><Icon name="gauge" size={13} />Your speed</div><div className="val">{s.seconds >= 60 ? <>{perHour.toLocaleString('en-IN')}<small> KDPH</small></> : '—'}</div></div>

        <div className="card"><div className="lbl"><Icon name="passage" size={13} />Paper typed</div><div className="val">{Math.round(Math.min(c.typedKd, c.paperKd) / c.paperKd * 100)}<small>%</small></div></div>
      </div>
      <div className="row gap wrap">
        <button className="btn primary" onClick={onRetry}><Icon name="retry" size={14} />Try this paper again</button>
        <button className="btn" onClick={onBack}><Icon name="list" size={14} />Choose another paper</button>
        {admin && <button className="btn ghost" onClick={() => printPaper(paper)}><Icon name="print" size={14} />Print this paper</button>}
      </div>
      <p className="muted small">How it is checked: your typing is matched word by word with the paper. Each correct word earns its key depressions (plus the space after it). Wrong, missed or extra words earn nothing — so a careful typist beats a fast, careless one.</p>
      <CheckedWords ops={ops} notReached={notReached} lang={r.lang} />
    </div>
  )
}

const convFor = (l: Lang, t: string) => l === 'hi' ? (isDevanagari(t) ? unicodeToKrutidev(t) : t) : l === 'rg' ? (isDevanagari(t) ? t.normalize('NFC') : krutidevToUnicode(t)) : t

async function removeOwnPaper(id: string) {
  const list = getState().cls?.passages ?? []
  try { await saveClass({ passages: list.filter(p => p.id !== id) }) } catch (e) { alert('Could not delete: ' + (e as Error).message) }
}

/** Karan pastes his own paragraph → saved for the whole class as a CTSP paper → printed. */
function AddPaper({ lang: lang0, level, onSaved }: { lang: Lang; level: number; onSaved: (id: string, lang: Lang, print: boolean) => void }) {
  const cls = useStore(s => s.cls)
  const [lang, setLang] = useState<Lang>(lang0)
  const [both, setBoth] = useState(true)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const lv = CTSP_LEVELS.find(l => l.kdph === level)!
  const clean = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  const out = convFor(lang, clean)
  const kd = clean ? kdWords(splitWords(out), lang) : 0
  const need = needFor(kd, lv.need)
  const save = async (print: boolean) => {
    setBusy(true); setMsg('')
    const langs: Lang[] = lang !== 'en' && both ? [lang, lang === 'hi' ? 'rg' : 'hi'] : [lang]
    const t = title.trim() || `My CTSP paper ${(cls?.passages ?? []).filter(p => p.ctsp).length + 1}`
    const ps: Passage[] = langs.map(l => ({ id: 'ctsp-' + uid(), lang: l, title: t, text: convFor(l, clean), ctsp: true }))
    try { await saveClass({ passages: [...ps, ...(cls?.passages ?? [])] }); onSaved(ps[0].id, lang, print) }
    catch (e) { setMsg('✖ Could not save: ' + (e as Error).message) }
    setBusy(false)
  }
  const tone = !kd ? '' : kd < lv.paper * 0.9 ? 'bad-txt' : 'ok-txt'
  return (
    <div className="panel setup ctsp-add">
      <h2 className="h-sub"><Icon name="add" size={16} />Add my own paper</h2>
      <p className="muted small">Paste any paragraph — Unicode Hindi (from Google, news sites, Word) or Kruti Dev text both work; it is converted for you. It is saved for the whole class under “{CTSP_GROUP}”, used exactly as you paste it.</p>
      <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{LANG_NAME[l]}</button>)}</div>
      {lang !== 'en' && <label className="chk"><input type="checkbox" checked={both} onChange={e => setBoth(e.target.checked)} /> Also add it for {lang === 'hi' ? 'Remington Gail' : 'Kruti Dev'}</label>}
      <input className="inp" placeholder="Title, e.g. CTSP 2025 paper — Raipur" value={title} onChange={e => setTitle(e.target.value)} />
      <textarea className="inp area" rows={9} placeholder="Paste the paragraph here…" value={text} onChange={e => setText(e.target.value)} />
      {clean && <>
        <p className={`small ${tone}`}><b>{kd.toLocaleString('en-IN')} key depressions</b> · {splitWords(out).length} words · pass needs {need.toLocaleString('en-IN')} correct
          {kd < lv.paper * 0.9 ? ` · a full ${lv.kdph.toLocaleString('en-IN')} KDPH paper is about ${lv.paper.toLocaleString('en-IN')} keys — add more text, or choose a lower level` : ''}</p>
        <div className={`passage small-pass ${lang === 'hi' ? 'kd' : lang === 'rg' ? 'dev' : ''}`} style={{ whiteSpace: 'pre-wrap' }}>{out}</div>
      </>}
      <div className="row gap wrap">
        <button className="btn primary" disabled={busy || splitWords(clean).length < 5} onClick={() => save(true)}><Icon name="print" size={13} />Save &amp; print</button>
        <button className="btn" disabled={busy || splitWords(clean).length < 5} onClick={() => save(false)}><Icon name="check" size={13} />Save only</button>
        {msg && <span className="bad-txt">{msg}</span>}
      </div>
    </div>
  )
}
