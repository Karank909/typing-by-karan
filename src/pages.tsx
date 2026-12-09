import { t, useUiLang, LangSwitch } from './lib/i18n'
import { useEffect, useMemo, useState } from 'react'
import { compact, bestExam, archivedDays, archivedSeconds, archivedTests } from './lib/archive'
import { MyFees } from './bills'
import { BUILTIN, buildBank } from './data'
import {
  useProfile, useLang, useAllowedLangs, useStore, updateProfile, editPassage, resetPassage, setState, getState, replaceState, addProfile, deleteProfile, uid, saveFontFile, saveExtraFont,
  type Lang, type Mode, type Passage, type Result, type Settings, type ClassCfg,
  type ProfileData,
} from './lib/store'
import { isAdmin, saveClass, useCloud, changeMyPassword } from './lib/cloud'
import { compareWords, computeStats, splitWords, type Op } from './lib/diff'
import { settle, lessonStatus, ruleText, shortfall, lessonsNeedingPassage, firstOpenLesson, complete, countsForSpeed, wordTargets, wordsOn, dayKey } from './lib/unlock'
import { activeWeak, buildDrill, describeKey, learnFromOps, courseFor, repeatDrill, lessonText, freshLessonText, MASTERED_STREAK, randomWordsTest, similarWords, topProblemKeys } from './lib/coach'
import { kdNoBreak, unicodeToKrutidev, krutidevToUnicode, isDevanagari } from './lib/krutidev'
import Runner, { normFor, type TestConfig } from './components/Runner'
import { DailyLog } from './daily'
import ResultView from './components/ResultView'
import { Icon, PageHead, Section, Pager, usePaged } from './components/ui'
import { KD_ALT, KD_KEYS, EN_ALT, kdCode } from './data/altcodes'

export type Starter = (c: Partial<TestConfig> & { lang: Lang; text: string; title: string; source: string; mode: Mode }) => void

export const langName = (l: Lang) => l === 'hi' ? 'Hindi (Kruti Dev)' : l === 'rg' ? 'Hindi (Remington Gail)' : 'English'
const fontCls = (l: Lang) => l === 'hi' ? 'kd' : l === 'rg' ? 'dev' : ''
/** Local calendar day (India time on Indian PCs) — the day changes at midnight, not 5:30 AM. */
const todayKey = (d: Date | string = new Date()) => dayKey(d)
export function groupsOf(list: Passage[]): [string, Passage[]][] {
  const m = new Map<string, Passage[]>()
  for (const p of list) { const g = p.custom ? 'My passages' : p.group ?? 'Practice passages'; if (!m.has(g)) m.set(g, []); m.get(g)!.push(p) }
  return [...m.entries()]
}
export type FixKind = 'replace' | 'remove' | 'insert'
/** Change the n-th word of a passage (keeping line breaks): replace it, remove it, or insert a word before it. */
function fixNthWord(text: string, n: number, kind: FixKind, word: string) {
  let i = -1, done = false
  const out = text.replace(/\S+(\s*)/g, (m, ws) => {
    i++
    if (i !== n) return m
    done = true
    return kind === 'replace' ? word + ws : kind === 'remove' ? '' : word + ' ' + m
  })
  return done ? out : out.replace(/\s*$/, '') + ' ' + word
}
export const CTSP_GROUP = 'CTSP papers (from Karan)'
const CLASS_GROUP = 'Class passages (from Karan)'
function mergePassages(custom: Passage[], edits: Record<string, string> | undefined, cls: ClassCfg | undefined): Passage[] {
  const classPs = (cls?.passages ?? []).map(p => ({ ...p, cls: true, group: p.ctsp ? CTSP_GROUP : CLASS_GROUP }))
  const all = { ...(cls?.edits ?? {}), ...(edits ?? {}) }
  return [...classPs, ...BUILTIN, ...custom].map(p => all[p.id] !== undefined ? { ...p, text: all[p.id], edited: true } : p)
}
export function getPassages(): Passage[] {
  const s = getState()
  return mergePassages(s.customPassages, s.passageEdits, s.cls)
}
export function usePassages(): Passage[] {
  const custom = useStore(s => s.customPassages)
  const edits = useStore(s => s.passageEdits)
  const cls = useStore(s => s.cls)
  return useMemo(() => mergePassages(custom, edits, cls), [custom, edits, cls])
}
/** Fixing a scanned passage: Karan's fixes go to the whole class, a student's stay on their computer. */
function fixPassage(id: string, text: string) {
  if (isAdmin()) saveClass({ edits: { ...(getState().cls?.edits ?? {}), [id]: text } }).catch(e => alert('Could not save the fix for the class: ' + (e as Error).message))
  else editPassage(id, text)
}
function restorePassage(id: string) {
  resetPassage(id)
  if (isAdmin()) { const e = { ...(getState().cls?.edits ?? {}) }; delete e[id]; saveClass({ edits: e }).catch(() => {}) }
}
export function useBank(lang: Lang) {
  const all = usePassages()
  return useMemo(() => buildBank(lang, all), [lang, all])
}

export const NOT_IN_COURSE = 'Not in your course — ask sir to add it'
export function LangToggle({ lang, set }: { lang: Lang; set: (l: Lang) => void }) {
  const ok = useAllowedLangs()
  return <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => ok.includes(l)
    ? <button key={l} className={lang === l ? 'on' : ''} onClick={() => set(l)}><Icon name={l === 'en' ? 'font' : 'keyboard'} size={13} />{langName(l)}</button>
    : <button key={l} className="locked-lang" disabled title={NOT_IN_COURSE}><Icon name="lock" size={12} />{langName(l)}</button>)}</div>
}

export function streakDays(p: ProfileData): number {
  const days = new Set([...p.results.map(r => todayKey(r.date)), ...archivedDays(p)])
  let n = 0; const d = new Date()
  if (!days.has(todayKey(d))) d.setDate(d.getDate() - 1)
  while (days.has(todayKey(d))) { n++; d.setDate(d.getDate() - 1) }
  return n
}

// ---------------------------------------------------------------- Home
export function Home({ start, go }: { start: Starter; go: (t: string) => void }) {
  const p = useProfile()
  const name = useStore(s => s.profiles.find(x => x.id === s.current)?.name ?? '')
  const passages = usePassages()
  const notice = useStore(s => s.cls?.notice?.trim())
  const cls = useStore(s => s.cls)
  const daily = wordTargets(cls).dailyWords, wordsToday = wordsOn(p)
  const today = p.results.filter(r => todayKey(r.date) === todayKey())
  const mins = Math.round(today.reduce((a, r) => a + r.stats.seconds, 0) / 60)
  const goal = p.settings.dailyGoalMin
  const pct = Math.min(100, Math.round((mins / Math.max(1, goal)) * 100))
  const best = (l: Lang) => bestExam(p, l)
  const quick = (lang: Lang) => {
    const list = passages.filter(x => x.lang === lang)
    const ps = list[Math.floor(Math.random() * list.length)]
    start({ lang, mode: 'exam', text: ps.text, title: ps.title, source: ps.id })
  }
  const weakHi = activeWeak(p, 'hi').length + activeWeak(p, 'rg').length, weakEn = activeWeak(p, 'en').length
  const hour = new Date().getHours()
  const ui = useUiLang()
  const okLangs = useAllowedLangs()
  const greet = t(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening', ui)
  const R = 46, C = 2 * Math.PI * R
  // ring: daily words if the teacher set a target, else minutes
  const ringPct = daily ? Math.min(100, Math.round(wordsToday / daily * 100)) : pct
  const done = daily ? wordsToday >= daily : mins >= goal
  const lang = p.settings.lastLang
  const course = courseFor(lang)
  const open = firstOpenLesson(p, cls, lang)
  const bank = useBank(lang)
  const startLesson = () => { const l = course[open]; start({ lang, mode: 'learn', duration: 0, hideText: p.settings.hideTextInLessons, text: lessonText(l, lang, bank), title: `Lesson ${open + 1}: ${l.name}`, source: `course-${l.id}-${lang}` }) }
  const passedCount = open < 0 ? course.length : open
  const TILES: [string, string, string, string, string][] = [
    ['lessons', 'lessons', 'violet', 'Lessons', 'Step-by-step course from F J to the full keyboard'],
    ['library', 'book', 'teal', 'Type from the book', 'Pick a book page, hide it on screen, every word checked'],
    ['mistakes', 'mistakes', 'red', 'Fix my mistakes', 'Personal drill built from your wrong words'],
    ['progress', 'progress', 'green', 'My progress', 'Speed and accuracy graph, full history'],
  ]
  return (
    <div className="page">
      {notice && <div className="notice"><span className="badge-ic tone-orange"><Icon name="notice" /></span><div><b>Notice from Karan</b><p>{notice}</p></div></div>}
      <div className="hero">
        <div className="hero-text">
          <span className="hero-kicker"><Icon name={hour < 17 ? 'sun' : 'moon'} size={13} />{greet}{name ? `, ${name}` : ''}</span>
          <h1>{t(done ? 'Target done for today — great work!' : daily ? `${daily - wordsToday} more words to reach today's target` : `${Math.max(0, goal - mins)} minutes of practice left today`, ui)}</h1>
          <p>Accuracy first, speed later. Keep your eyes on the passage, not on the keys.</p>
          <div className="hero-actions">
            {(['hi', 'rg', 'en'] as Lang[]).filter(l => okLangs.includes(l)).map((l, i) => <button key={l} className={`btn ${i === 0 ? 'primary' : 'light'} lg`} onClick={() => quick(l)}><Icon name="play" size={15} /> {l === 'hi' ? 'Kruti Dev test' : l === 'rg' ? 'Remington Gail' : 'English'}</button>)}
          </div>
        </div>
        <div className="ring" aria-label={`${ringPct}% of today's target`}>
          <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r={R} className="ring-bg" /><circle cx="60" cy="60" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - ringPct / 100)} /></svg>
          <div className="ring-label">{daily ? <><b>{wordsToday}</b><span>of {daily} words</span></> : <><b>{mins}</b><span>of {goal} min</span></>}</div>
        </div>
      </div>

      {open >= 0 && passedCount < course.length && <button className="guide-strip" onClick={() => go('guide')}>
        <Icon name="guide" size={16} /><span><b>New to typing?</b> See <u>How to start</u> — the order to learn in: all lessons first, then passages and timed tests.</span><Icon name="next" size={13} /></button>}
      {open >= 0 && <div className="continue-card">
        <div className="cc-left"><span className="badge-ic tone-violet" style={{ width: 52, height: 52, borderRadius: 16 }}><Icon name="lessons" size={22} /></span>
          <div><span className="muted small">{langName(lang)} course · {passedCount} of {course.length} lessons passed</span><b>Next up: Lesson {open + 1} — {course[open].name}</b>
            <div className="progress-line" style={{ marginTop: 8, maxWidth: 320 }}><div style={{ width: `${passedCount / course.length * 100}%` }} /></div></div></div>
        <button className="btn primary" onClick={startLesson}>Continue lesson <Icon name="next" size={14} /></button>
      </div>}

      <div className="kpi-row">
        <div className={`kpi kpi-blue ${daily && wordsToday >= daily ? 'done' : ''}`}>
          <div className="kpi-top"><span className="kpi-label">Words today</span><span className="kpi-ic"><Icon name="keyboard" size={15} /></span></div>
          <div className="kpi-val">{wordsToday.toLocaleString('en-IN')}{daily > 0 && <small> / {daily.toLocaleString('en-IN')}</small>}</div>
          {daily > 0 ? <><div className="kpi-bar"><div style={{ width: `${Math.min(100, wordsToday / daily * 100)}%` }} /></div>
            <div className="kpi-sub">{wordsToday >= daily ? <><Icon name="ok" size={11} /> Target done</> : `${(daily - wordsToday).toLocaleString('en-IN')} to go`}</div></>
            : <div className="kpi-sub">Correct words typed</div>}
        </div>
        <div className="kpi kpi-orange">
          <div className="kpi-top"><span className="kpi-label">Streak</span><span className="kpi-ic"><Icon name="flame" size={15} /></span></div>
          <div className="kpi-val">{streakDays(p)}<small> {streakDays(p) === 1 ? 'day' : 'days'}</small></div>
          <div className="kpi-dots">{Array.from({ length: 7 }, (_, k) => { const d = new Date(); d.setDate(d.getDate() - (6 - k)); const on = p.results.some(r => todayKey(r.date) === todayKey(d)); return <i key={k} className={on ? 'on' : ''} title={d.toLocaleDateString('en-IN', { weekday: 'short' })} /> })}</div>
          <div className="kpi-sub">Last 7 days</div>
        </div>
        <div className="kpi kpi-violet">
          <div className="kpi-top"><span className="kpi-label">Best speed</span><span className="kpi-ic"><Icon name="bolt" size={15} /></span></div>
          <div className="kpi-split">
            <div><div className="kpi-val">{Math.max(best('hi'), best('rg'))}</div><div className="kpi-sub">Hindi WPM</div></div>
            <div><div className="kpi-val">{best('en')}</div><div className="kpi-sub">English WPM</div></div>
          </div>
        </div>
        <div className="kpi kpi-red">
          <div className="kpi-top"><span className="kpi-label">Words to fix</span><span className="kpi-ic"><Icon name="spell" size={15} /></span></div>
          <div className="kpi-val">{weakHi + weakEn}</div>
          <div className="kpi-tags"><span>{weakHi} Hindi</span><span>{weakEn} English</span></div>
        </div>
      </div>

      <Section title="What do you want to practise?" icon="target">
        <div className="tiles2">
          {TILES.map(([to, ic, tone, t, d]) => <button key={to} className={`tile2 t-${tone}`} onClick={() => go(to)}>
            <span className={`tile2-ic tone-${tone}`}><Icon name={ic} size={20} /></span>
            <span className="tile2-body"><b>{t}</b><span>{d}</span></span>
            <span className="tile2-go"><Icon name="next" size={13} /></span></button>)}
        </div>
      </Section>

      <Section title="Recent tests" icon="list" right={p.results.length > 0 ? <button className="btn sm ghost" onClick={() => go('progress')}>See all <Icon name="next" size={12} /></button> : undefined}>
        {p.results.length === 0 ? <div className="empty"><Icon name="info" size={16} /> No tests yet. New to typing? Read <button className="link" onClick={() => go('guide')}>How to start</button>, then begin with <b>Lessons → Lesson 1</b>. Otherwise take an exam test to see where you stand.</div> :
          <ResultTable results={p.results.slice(-6).reverse()} />}
      </Section>

    </div>
  )
}

export function ResultTable({ results, onDelete, reset, size = 25 }: { results: Result[]; onDelete?: (id: string) => void; reset?: unknown; size?: number }) {
  const pg = usePaged(results, size, reset)
  return (<>
    <table className="tbl">
      <thead><tr><th>Date</th><th>Lang</th><th>Mode</th><th>Passage</th><th>Net WPM</th><th>Accuracy</th><th>Mistakes</th>{onDelete && <th />}</tr></thead>
      <tbody>{pg.items.map(r => (
        <tr key={r.id}>
          <td>{new Date(r.date).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
          <td><span className={`tag lang-${r.lang}`}>{r.lang === 'hi' ? 'Kruti Dev' : r.lang === 'rg' ? 'Remington' : 'English'}</span></td><td><span className="muted"><Icon name={r.mode === 'exam' ? 'timer' : 'lessons'} size={12} /> {r.mode === 'exam' ? 'Exam' : 'Learn'}</span></td>
          <td>{r.title}</td>
          <td>{countsForSpeed(r) ? <b>{r.stats.netWpm}</b> : <span className="muted" title="Stopped early — not counted for speed">{r.stats.netWpm} <small>(early)</small></span>}</td><td><span className={r.stats.accuracy >= 90 ? 'ok-txt' : r.stats.accuracy < 75 ? 'bad-txt' : ''}>{r.stats.accuracy}%</span></td><td>{r.stats.mistakes}</td>
          {onDelete && <td><button className="btn sm ghost icon-btn" title="Delete this result" onClick={() => onDelete(r.id)}><Icon name="trash" size={13} /><span className="sr">delete</span></button></td>}
        </tr>))}</tbody>
    </table>
    <Pager page={pg.page} pages={pg.pages} total={pg.total} onPage={pg.setPage} label="tests" />
  </>)
}

// ---------------------------------------------------------------- Practice
type Phase = { k: 'setup' } | { k: 'run'; cfg: TestConfig; key: number } | { k: 'result'; cfg: TestConfig; r: Result; ops: Op[]; notReached: string[]; typed: string }

export const PAGE_NAMES: Record<string, string> = { home: 'Home', guide: 'How to start', practice: 'New test', ctsp: 'CTSP practice', lessons: 'Lessons', mistakes: 'My mistakes', library: 'Passages', progress: 'Progress', altcodes: 'Alt codes', settings: 'Settings', admin: 'Admin panel', login: 'Log in' }

export function Practice({ initial, clearInitial, origin, goBack, setBusy }: {
  initial: TestConfig | null; clearInitial: () => void; origin: string; goBack: () => void; setBusy: (b: boolean) => void
}) {
  const p = useProfile()
  const [phase, setPhase] = useState<Phase>(initial ? { k: 'run', cfg: initial, key: Date.now() } : { k: 'setup' })
  const [seen, setSeen] = useState(initial)
  if (initial && initial !== seen) { setSeen(initial); setPhase({ k: 'run', cfg: initial, key: Date.now() }) }

  const run = (cfg: TestConfig) => setPhase({ k: 'run', cfg, key: Date.now() })
  useEffect(() => { setBusy(phase.k === 'run'); window.scrollTo({ top: 0 }) }, [phase.k, setBusy])
  useEffect(() => () => setBusy(false), [setBusy])
  const fromElsewhere = origin !== 'practice'
  const exit = () => { clearInitial(); if (fromElsewhere) goBack(); else setPhase({ k: 'setup' }) }

  const done = (cfg: TestConfig, typed: string, seconds: number) => {
    clearInitial()
    const exp = splitWords(cfg.text), got = splitWords(typed)
    const { ops, notReached } = compareWords(exp, got, normFor(cfg.lang))
    const stats = computeStats(ops, cfg.duration ? notReached.length : 0, exp.length, seconds, got.length, notReached.length)
    const r: Result = { id: uid(), date: new Date().toISOString(), lang: cfg.lang, mode: cfg.mode, source: cfg.source, title: cfg.title, stats }
    if (got.length > 0) updateProfile(pr => compact(settle({ ...learnFromOps(pr, cfg.lang, ops), results: [...pr.results, r] }, getState().cls), getState().cls))
    setPhase({ k: 'result', cfg, r, ops, notReached, typed })
  }

  if (phase.k === 'run') return <Runner key={phase.key} cfg={phase.cfg} onDone={(t, s) => done(phase.cfg, t, s)} onCancel={exit} />
  if (phase.k === 'result') {
    const { cfg } = phase
    let next: (() => void) | undefined, nextLabel = '', lockNote = '', goodNote = ''
    const cls = getState().cls, prof = getState().data[getState().current]
    const course = courseFor(cfg.lang)
    const startLesson = (i: number) => { const l = course[i]; run({ ...cfg, mode: 'learn', duration: 0, text: lessonText(l, cfg.lang, buildBank(cfg.lang, getPassages())), title: `Lesson ${i + 1}: ${l.name}`, source: `course-${l.id}-${cfg.lang}` }) }
    const typePassage = (id: string) => { const ps = getPassages().find(x => x.id === id); if (ps) run({ ...cfg, mode: 'exam', duration: 0, text: ps.text, title: ps.title, source: ps.id, hidePassage: false }) }
    const titleOf = (id?: string) => getPassages().find(x => x.id === id)?.title ?? 'the set passage'
    if (cfg.source.startsWith('course-')) {
      const id = cfg.source.slice(7, cfg.source.lastIndexOf('-'))
      const i = course.findIndex(l => l.id === id)
      if (i >= 0) {
        const st = lessonStatus(prof, cls, cfg.lang, id)
        const thisOk = complete(phase.r) && phase.r.stats.accuracy >= st.rule.acc && phase.r.stats.netWpm >= st.rule.wpm
        const hasNext = i + 1 < course.length
        if (st.passed && hasNext) {
          nextLabel = `Next: Lesson ${i + 2} — ${course[i + 1].name} →`; next = () => startLesson(i + 1)
          if (thisOk) goodNote = `Lesson ${i + 1} passed! Lesson ${i + 2} is unlocked.`
        } else if (st.lessonOk && !st.passageOk) {
          lockNote = `${thisOk ? 'Lesson done! ' : ''}One more step: type “${titleOf(st.rule.passageId)}” with ${ruleText(st.rule)} to unlock Lesson ${i + 2}.`
          nextLabel = `Type “${titleOf(st.rule.passageId)}” now →`; next = () => typePassage(st.rule.passageId!)
        } else if (st.lessonOk && st.passageOk && !st.wordsOk) {
          lockNote = `${thisOk ? 'Good attempt! ' : ''}Practice needed: you have typed ${st.practised} of ${st.rule.words} correct words in this lesson. Type it again — ${st.rule.words - st.practised} more words to unlock Lesson ${i + 2}.`
          nextLabel = 'Practise this lesson again →'; next = () => startLesson(i)
        } else if (!st.lessonOk) {
          lockNote = `To unlock Lesson ${i + 2}, type the whole lesson with ${ruleText(st.rule)}${st.rule.passageId ? `, then type “${titleOf(st.rule.passageId)}”` : ''}. This time: ${shortfall(phase.r, st.rule)}.`
          nextLabel = 'Try this lesson again →'; next = () => startLesson(i)
        } else if (st.passed && !hasNext) goodNote = 'You finished the whole course! 🎓'
      }
    } else {
      // a passage the teacher set as a lesson requirement
      for (const { l, i } of lessonsNeedingPassage(cls, cfg.lang, cfg.source)) {
        const st = lessonStatus(prof, cls, cfg.lang, l.id)
        if (st.passed && i + 1 < course.length) { goodNote = `Requirement done! Lesson ${i + 2} — ${course[i + 1].name} is unlocked.`; nextLabel = `Start Lesson ${i + 2} →`; next = () => startLesson(i + 1); break }
        if (!st.passageOk) { lockNote = `For Lesson ${i + 2} this passage needs ${ruleText(st.rule)}. This time: ${shortfall(phase.r, st.rule)}.`; nextLabel = 'Try again →'; next = () => run(cfg); break }
        if (st.lessonOk && !st.wordsOk) { lockNote = `Passage done ✔ — now practise Lesson ${i + 1}: ${st.rule.words - st.practised} more correct words to unlock Lesson ${i + 2}.`; nextLabel = `Go to Lesson ${i + 1} →`; next = () => startLesson(i); break }
        if (!st.lessonOk) { lockNote = `Passage done ✔ — now pass Lesson ${i + 1} (${ruleText(st.rule)}) to unlock Lesson ${i + 2}.`; nextLabel = `Go to Lesson ${i + 1} →`; next = () => startLesson(i); break }
      }
    }
    const passage = getPassages().find(x => x.id === cfg.source)
    const fixWord = passage ? (n: number, kind: FixKind, word: string) => {
      const text = fixNthWord(passage.text, n, kind, word)
      fixPassage(passage.id, text)
      const exp = splitWords(text), got = splitWords(phase.typed)
      const { ops, notReached } = compareWords(exp, got, normFor(cfg.lang))
      const stats = computeStats(ops, cfg.duration ? notReached.length : 0, exp.length, phase.r.stats.seconds, got.length, notReached.length)
      const r = { ...phase.r, stats }
      updateProfile(pr => ({ ...pr, results: pr.results.map(x => x.id === r.id ? r : x) }))
      setPhase({ ...phase, cfg: { ...cfg, text }, r, ops, notReached })
    } : undefined
    const daily = wordTargets(cls).dailyWords, today = wordsOn(prof)
    const dayNote = daily ? (today >= daily ? `✔ Daily target done: ${today} / ${daily} words today` : `Today: ${today} / ${daily} words — ${daily - today} more to reach your daily target`) : ''
    return <ResultView next={next} nextLabel={nextLabel} lockNote={lockNote} goodNote={goodNote} dayNote={dayNote} onFixWord={fixWord} r={phase.r} ops={phase.ops} notReached={phase.notReached}
      target={cfg.lang === 'en' ? p.settings.targetEn : p.settings.targetHi}
      onRetry={() => { const t2 = cfg.source ? freshLessonText(cfg.source, buildBank(cfg.lang, getPassages())) : null; run(t2 ? { ...cfg, text: t2 } : cfg) }}
      onNew={() => setPhase({ k: 'setup' })}
      backLabel={fromElsewhere ? `Back to ${PAGE_NAMES[origin] ?? 'previous page'}` : undefined}
      onBack={goBack}
      onDrill={() => {
        const prof = getState().data[getState().current]
        const bank = buildBank(cfg.lang, getPassages())
        run({ ...cfg, mode: 'learn', duration: 0, hideText: prof.settings.hideTextInLessons, title: 'My mistakes drill', source: 'drill', text: buildDrill(prof, cfg.lang, bank) })
      }} />
  }
  return <Setup onStart={run} />
}

function Setup({ onStart }: { onStart: (c: TestConfig) => void }) {
  const p = useProfile()
  const st = p.settings
  const passages = usePassages()
  const [lang, setLang] = useLang()
  const [mode, setMode] = useState<Mode>('exam')
  const [src, setSrc] = useState<'random' | 'pick' | 'words' | 'drill'>('random')
  const [pick, setPick] = useState('')
  const [duration, setDuration] = useState(st.duration)
  const [backspace, setBackspace] = useState(st.allowBackspace)
  const [hide, setHide] = useState(st.hideTextInExam)
  const [hidePassage, setHidePassage] = useState(false)
  const noBs = !!useStore(s => s.cls?.noBackspaceInExam) && mode === 'exam'
  useEffect(() => { setHide(mode === 'exam' ? st.hideTextInExam : st.hideTextInLessons) }, [mode, st.hideTextInExam, st.hideTextInLessons])
  const bank = useBank(lang)
  const list = passages.filter(x => x.lang === lang)
  const weakCount = activeWeak(p, lang).length

  const go = () => {
    let text = '', title = '', source = ''
    if (src === 'random' || (src === 'pick' && !pick)) {
      const recent = new Set(p.results.slice(-Math.min(list.length - 1, 8)).map(r => r.source))
      const pool = list.filter(x => !recent.has(x.id))
      const ps = (pool.length ? pool : list)[Math.floor(Math.random() * (pool.length || list.length))]
      text = ps.text; title = ps.title; source = ps.id
    } else if (src === 'pick') { const ps = list.find(x => x.id === pick)!; text = ps.text; title = ps.title; source = ps.id }
    else if (src === 'words') { text = randomWordsTest(bank, 250); title = 'Random words'; source = 'words' }
    else { text = buildDrill(p, lang, bank); title = 'My mistakes drill'; source = 'drill' }
    onStart({ lang, mode, text, title, source, duration, allowBackspace: backspace && !noBs, hideText: hide, hidePassage, showKeyboard: st.showKeyboard, fontSize: st.fontSize })
  }

  const okLangs = useAllowedLangs()
  const LANGS: [Lang, string, string, string][] = [
    ['hi', 'Kruti Dev', 'Hindi, typewriter font (most govt exams)', 'violet'],
    ['rg', 'Remington Gail', 'Typewriter keys → Unicode Hindi (CPCT, court)', 'teal'],
    ['en', 'English', 'Normal English typing', 'blue'],
  ]
  const SRCS: [typeof src, string, string, string][] = [
    ['random', 'magic', 'Random passage', 'Avoids ones you did recently'],
    ['pick', 'book', 'Choose passage', 'Book pages, class and practice passages'],
    ['words', 'repeat', 'Common words', 'New random words every time'],
    ['drill', 'mistakes', 'My mistakes', `${weakCount} weak words + similar words`],
  ]
  const chosen = src === 'pick' ? list.find(x => x.id === pick)?.title ?? 'Random (none picked)' : SRCS.find(x => x[0] === src)![2]
  return (
    <div className="page">
      <PageHead title="New test" icon="test" sub="Pick a language, mode and passage. The timer starts with your first key." />
      <div className="setup-grid">
        <div className="panel">
          <div className="field"><span className="field-label"><Icon name="lang" size={14} />Language</span>
            <div className="choices">{LANGS.map(([l, n, d, tone]) => okLangs.includes(l) ? <button key={l} className={`choice ${lang === l ? 'on' : ''}`} onClick={() => { setLang(l); setPick('') }}>
              <span className={`badge-ic tone-${tone}`}><Icon name={l === 'en' ? 'font' : 'keyboard'} size={16} /></span><b>{n}</b><span className="muted">{d}</span></button>
              : <button key={l} className="choice locked-lang" disabled title={NOT_IN_COURSE}><span className="badge-ic"><Icon name="lock" size={16} /></span><b>{n}</b><span className="muted">{NOT_IN_COURSE}</span></button>)}</div></div>

          <div className="field"><span className="field-label"><Icon name="target" size={14} />Mode</span>
            <div className="choices">
              <button className={`choice ${mode === 'exam' ? 'on' : ''}`} onClick={() => setMode('exam')}><span className="badge-ic tone-orange"><Icon name="timer" size={16} /></span><b>Exam mode</b><span className="muted">Like the real test — result only at the end</span></button>
              <button className={`choice ${mode === 'learn' ? 'on' : ''}`} onClick={() => setMode('learn')}><span className="badge-ic tone-green"><Icon name="highlight" size={16} /></span><b>Learning mode</b><span className="muted">Words turn green / red, keyboard shows next key</span></button>
            </div></div>

          <div className="field"><span className="field-label"><Icon name="passage" size={14} />Passage</span>
            <div className="choices four">{SRCS.map(([k, ic, n, d]) => <button key={k} className={`choice ${src === k ? 'on' : ''}`} disabled={k === 'drill' && weakCount === 0} onClick={() => setSrc(k)}>
              <span className="badge-ic tone-blue"><Icon name={ic} size={16} /></span><b>{n}</b><span className="muted">{d}</span></button>)}</div>
            {src === 'pick' && <select className="inp" value={pick} onChange={e => setPick(e.target.value)}>
              <option value="">— select a passage —</option>
              {groupsOf(list).map(([g, ps]) => <optgroup key={g} label={g}>{ps.map(x => <option key={x.id} value={x.id}>{x.title}{x.custom ? ' ★' : ''}</option>)}</optgroup>)}
            </select>}</div>

          <div className="field"><span className="field-label"><Icon name="clock" size={14} />Time</span>
            <div className="pill-row">{[1, 2, 5, 10, 15, 30, 0].map(m => <button key={m} className={`pill ${duration === m ? 'on' : ''}`} onClick={() => setDuration(m)}>{m ? `${m} min` : 'No limit'}</button>)}</div></div>

          <div className="field"><span className="field-label"><Icon name="rules" size={14} />Options</span>
            <div className="toggles">
              <Toggle icon="eraser" title="Allow Backspace" sub={noBs ? 'Turned off for exams by your teacher' : 'Let me correct typing mistakes'} checked={backspace && !noBs} disabled={noBs} onChange={setBackspace} />
              <Toggle icon="book" title="Type from the book" sub="Hide the passage on screen — every word checked at the end" checked={hidePassage} onChange={setHidePassage} />
              <Toggle icon="eyeoff" title="Hide my typing" sub="Keeps your eyes on the passage, like copying from paper" checked={hide} onChange={setHide} />
            </div></div>
        </div>

        <aside className="summary-card">
          <h3><Icon name="submit" size={16} /> Your test</h3>
          <div className="sum-row"><span>Language</span><b>{langName(lang)}</b></div>
          <div className="sum-row"><span>Mode</span><b>{mode === 'exam' ? 'Exam' : 'Learning'}</b></div>
          <div className="sum-row"><span>Passage</span><b>{chosen}</b></div>
          <div className="sum-row"><span>Time</span><b>{duration ? `${duration} minutes` : 'No limit'}</b></div>
          <div className="sum-row"><span>Backspace</span><b>{backspace && !noBs ? 'Allowed' : 'Off'}</b></div>
          <button className="btn lg" onClick={go}><Icon name="play" size={15} /> Start test</button>
          <span style={{ fontSize: 12.5, color: '#dfe3ff' }}>Timer starts with your first key.</span>
        </aside>
      </div>
    </div>
  )
}

export function Toggle({ icon, title, sub, checked, onChange, disabled }: { icon?: string; title: string; sub?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return <label className="toggle-row">{icon && <span className="badge-ic tone-blue" style={{ width: 36, height: 36 }}><Icon name={icon} size={15} /></span>}
    <span className="tr-text"><b>{title}</b>{sub && <span>{sub}</span>}</span>
    <input type="checkbox" className="switch" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /></label>
}

// ---------------------------------------------------------------- Lessons
export function Lessons({ start }: { start: Starter }) {
  const [lang, setLang] = useLang()
  const bank = useBank(lang)
  const p = useProfile()
  const course = courseFor(lang)
  const cls = useStore(s => s.cls)
  const passages = usePassages()
  const hide = p.settings.hideTextInLessons
  const setHide = (v: boolean) => updateProfile(pr => ({ ...pr, settings: { ...pr.settings, hideTextInLessons: v } }))
  const [drillWords, setDrillWords] = useState('')
  const status = course.map(l => lessonStatus(p, cls, lang, l.id))
  const firstOpen = firstOpenLesson(p, cls, lang)
  const unlockAll = !!cls?.unlockAll
  const kd = fontCls(lang)
  const startStep = (i: number) => { const l = course[i]; start({ lang, mode: 'learn', duration: 0, hideText: hide, text: lessonText(l, lang, bank), title: `Lesson ${i + 1}: ${l.name}`, source: `course-${l.id}-${lang}` }) }
  const titleOf = (id?: string) => passages.find(x => x.id === id)?.title ?? 'set passage'
  const typePassage = (id: string) => { const ps = passages.find(x => x.id === id); if (ps) start({ lang, mode: 'exam', duration: 0, text: ps.text, title: ps.title, source: ps.id }) }
  const cur = firstOpen >= 0 ? status[firstOpen] : null
  const weak = activeWeak(p, lang).map(w => w.word)
  const runRepeat = (words: string[], title: string) => start({ lang, mode: 'learn', duration: 0, hideText: hide, text: repeatDrill(words, 6), title, source: 'repeat' })
  const lw = wordTargets(cls).lessonWords
  const defaultRule = (cls?.unlock ? ruleText({ acc: cls.unlock.acc ?? 90, wpm: cls.unlock.wpm ?? 0, words: 0 }) : '90% accuracy') + (lw ? `, ${lw} words of practice` : '')
  return (
    <div className="page">
      <PageHead title="Lessons" icon="lessons" tone="violet" sub={unlockAll ? 'A step-by-step course. All lessons are open.' : `A step-by-step course. Pass each lesson (${defaultRule}) to unlock the next one.`} />
      <div className="row gap wrap between"><LangToggle lang={lang} set={setLang} />
        <div style={{ minWidth: 280 }}><Toggle icon="eyeoff" title="Hide my typing in lessons" checked={hide} onChange={setHide} /></div></div>
      <div className="course-progress"><span className="badge-ic tone-grad" style={{ width: 46, height: 46, borderRadius: 14 }}><Icon name="trophy" size={19} /></span>
        <div className="cp-bar"><b>{status.filter(x => x.passed).length} of {course.length} lessons passed</b><div className="progress-line" style={{ marginTop: 8 }}><div style={{ width: `${status.filter(x => x.passed).length / course.length * 100}%` }} /></div></div>
        {firstOpen >= 0 && !(cur && cur.lessonOk) && <button className="btn primary" onClick={() => startStep(firstOpen)}>Continue: Lesson {firstOpen + 1} <Icon name="next" size={13} /></button>}</div>
      <p className="muted small"><Icon name="info" size={13} /> Fingers on the home row (A S D F — J K L ;), feel the bumps on F and J, and use the on-screen keyboard instead of looking down.{lang !== 'en' && ' In Kruti Dev and Remington Gail the same keys type Hindi letters — the keyboard map shows which.'}</p>
      <div className="course">
        {course.map((l, i) => {
          const st = status[i], passed = st.passed, half = st.lessonOk && !st.passed, locked = !unlockAll && firstOpen >= 0 && i > firstOpen
          return (
            <button key={l.id} className={`step ${passed ? 'passed' : ''} ${half ? 'half' : ''} ${locked ? 'locked' : ''} ${i === firstOpen ? 'current' : ''}`} disabled={locked} onClick={() => startStep(i)} title={locked ? 'Finish the earlier lessons first' : ''}>
              <span className="step-no">{passed ? <Icon name="check" size={15} /> : locked ? <Icon name="lock" size={14} /> : i + 1}</span>
              <span className="step-body"><b>{l.name}</b>
                <span className={lang === 'hi' ? 'kd' : lang === 'rg' ? 'dev' : 'mono'}>{lang === 'rg' ? [...l.newKeys.slice(0, 12)].map(c => krutidevToUnicode(c)).join(' ') : l.newKeys.slice(0, 12)}</span>
                {!passed && <><span className="need"><Icon name="target" size={11} /> {st.rule.acc}%{st.rule.wpm ? ` · ${st.rule.wpm} WPM` : ''}</span>
                {st.rule.passageId && <span className="need pass-need" title={titleOf(st.rule.passageId)}><Icon name="book" size={11} /> + {titleOf(st.rule.passageId)}</span>}
                {st.rule.words > 0 && <span className="need words-need"><Icon name="keyboard" size={11} /> {Math.min(st.practised, st.rule.words)} / {st.rule.words} words{st.wordsOk && ' ✓'}</span>}</>}
                <span className="muted small">{passed ? `Passed · best ${st.bestAcc}% · ${st.bestWpm} WPM` : half ? (!st.passageOk ? 'Lesson done — type the passage' : 'Lesson done — practise more words') : st.tried ? `Best ${st.bestAcc}% · ${st.bestWpm} WPM` : locked ? 'Locked' : 'Not started'}</span></span>
            </button>)
        })}
      </div>
      {cur && (cur.lessonOk && !cur.passageOk
        ? <div className="unlock-note"><Icon name="lock" size={15} /><span style={{ flex: 1 }}>Lesson {firstOpen + 1} done. To unlock Lesson {firstOpen + 2}, type <b>{titleOf(cur.rule.passageId)}</b> with {ruleText(cur.rule)}.</span>
            <button className="btn primary" onClick={() => typePassage(cur.rule.passageId!)}><Icon name="book" size={13} />Type it now</button></div>
        : cur.lessonOk && !cur.wordsOk
        ? <div className="unlock-note"><Icon name="keyboard" size={15} /><span style={{ flex: 1 }}>Lesson {firstOpen + 1}: you have practised {cur.practised} of {cur.rule.words} words. Type it {Math.ceil((cur.rule.words - cur.practised) / Math.max(1, splitWords(lessonText(course[firstOpen], lang, bank)).length))} more time(s) to unlock Lesson {firstOpen + 2}.</span>
            <button className="btn primary" onClick={() => startStep(firstOpen)}><Icon name="repeat" size={13} />Practise now</button></div>
        : null)}

      <div className="panel"><h2 className="h-sub"><Icon name="repeat" size={16} />Word repeat drill (book style)</h2>
        <p className="muted small">Each word is typed 6 times in a row, like पाठ 1–13 in the book. Use your weak words, common words, or type your own list.</p>
        <div className="row gap wrap">
          <button className="btn" disabled={!weak.length} onClick={() => runRepeat(weak.slice(0, 12), 'Repeat drill: my weak words')}><Icon name="mistakes" size={13} />My weak words ({weak.length})</button>
          <button className="btn" onClick={() => runRepeat([...bank].sort(() => Math.random() - 0.5).slice(0, 12), 'Repeat drill: common words')}><Icon name="magic" size={13} />12 common words</button>
        </div>
        <input className={`inp ${kd}`} placeholder={lang === 'en' ? 'Your own words, separated by spaces' : 'Your own words (Kruti Dev keys or Hindi), separated by spaces'} value={drillWords} onChange={e => setDrillWords(e.target.value)} />
        <button className="btn" style={{ alignSelf: 'flex-start' }} disabled={!drillWords.trim()} onClick={() => {
          let ws = splitWords(drillWords)
          if (lang === 'hi' && isDevanagari(drillWords)) ws = ws.map(unicodeToKrutidev)
          if (lang === 'rg' && !isDevanagari(drillWords)) ws = ws.map(krutidevToUnicode)
          runRepeat(ws, 'Repeat drill: my words')
        }}><Icon name="play" size={12} />Start my word drill</button>
      </div>
    </div>
  )
}

export function Mistakes({ start }: { start: Starter }) {
  const p = useProfile()
  const [lang, setLang] = useLang()
  const bank = useBank(lang)
  const weak = activeWeak(p, lang)
  const mastered = Object.values(p.weak).filter(w => w.lang === lang && w.streak >= MASTERED_STREAK)
  const weakPg = usePaged(weak, 30, lang)
  const keys = topProblemKeys(p, lang, 8)
  const kd = fontCls(lang)
  return (
    <div className="page">
      <PageHead title="My mistakes" icon="mistakes" tone="red" sub="Every wrong word is saved here automatically, with drills to fix it." />
      <LangToggle lang={lang} set={setLang} />
      <div className="cards">
        <div className="card"><div className="lbl"><Icon name="spell" size={13} />Weak words</div><div className="val">{weak.length}</div></div>
        <div className="card"><div className="lbl"><Icon name="keyboard" size={13} />Problem keys</div><div className="val">{keys.length}</div></div>
        <div className="card"><div className="lbl"><Icon name="medal" size={13} />Mastered</div><div className="val">{mastered.length}</div></div>
      </div>
      {weak.length === 0 && keys.length === 0 ? <div className="empty"><Icon name="ok" size={16} />No mistakes recorded yet in {langName(lang)}. Take a test and your wrong words will appear here automatically.</div> : <>
        <div className="continue-card">
          <div className="cc-left"><span className="badge-ic tone-red" style={{ width: 50, height: 50, borderRadius: 15 }}><Icon name="target" size={20} /></span><div><b>Personal drill</b><span className="muted small">Your weak words twice each + similar words with the same problem keys. A word is "mastered" after {MASTERED_STREAK} correct in a row.</span></div></div>
          <button className="btn primary" onClick={() => start({ lang, mode: 'learn', duration: 0, text: buildDrill(p, lang, bank), title: 'My mistakes drill', source: 'drill' })}>
            <Icon name="play" size={13} />Start personal drill</button>
        </div>

        {keys.length > 0 && <><h2 className="h-sub"><Icon name="keyboard" size={16} />Problem keys</h2>
          <div className="chips">{keys.map(k => { const d = describeKey(k.key, lang); return (
            <span key={k.key} className="chip lg">{d.glyph && <span className="kd big-kd">{d.glyph}</span>} {d.label} <b>×{k.count}</b></span>) })}</div></>}

        <h2 className="h-sub"><Icon name="spell" size={16} />Weak words ({weak.length})</h2>
        <table className="tbl">
          <thead><tr><th>Word</th><th>Times wrong</th><th>Last typed</th><th>Progress</th><th>Similar words to practise</th></tr></thead>
          <tbody>{weakPg.items.map(w => (
            <tr key={w.word}>
              <td className={`${kd} strong`}>{w.word}</td><td>{w.wrong}</td><td className={kd}>{w.lastTyped}</td>
              <td>{'●'.repeat(w.streak)}{'○'.repeat(MASTERED_STREAK - w.streak)}</td>
              <td className={kd}>{similarWords(w.word, bank, 5).join('  ')}</td>
            </tr>))}</tbody>
        </table>
        <Pager page={weakPg.page} pages={weakPg.pages} total={weakPg.total} onPage={weakPg.setPage} label="words" />
        {mastered.length > 0 && <p className="muted small">Mastered ({mastered.length}): <span className={kd}>{mastered.slice().sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 60).map(m => m.word).join('  ')}</span>{mastered.length > 60 && ' …'}</p>}
        <button className="btn ghost" onClick={() => { if (confirm('Clear all mistake history for ' + langName(lang) + '?')) updateProfile(pr => ({ ...pr, weak: Object.fromEntries(Object.entries(pr.weak).filter(([, w]) => w.lang !== lang)), charStats: { ...pr.charStats, [lang]: {} } })) }}><Icon name="eraser" size={13} />Reset mistake history</button>
      </>}
    </div>
  )
}

// ---------------------------------------------------------------- Library
const groupIcon = (g: string) => g.startsWith('Class') ? 'teacher' : g.includes('पाठ') ? 'repeat' : g.includes('पत्र') ? 'passage' : g.includes('गति') ? 'bolt' : g.includes('प्रेक्टिस') ? 'medal' : g.startsWith('Book') ? 'book' : g.startsWith('My') ? 'star' : 'list'
const groupTone = (g: string) => g.startsWith('Class') ? 'orange' : g.includes('पत्र') ? 'pink' : g.includes('गति') ? 'violet' : g.startsWith('Book') ? 'teal' : g.startsWith('My') ? 'orange' : 'blue'
export function Library({ start }: { start: Starter }) {
  const passages = usePassages()
  const [lang, setLang] = useLang()
  const [open, setOpen] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [conv, setConv] = useState('')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const list = passages.filter(p => p.lang === lang && (!q || p.title.includes(q) || String(p.page ?? '') === q.trim()))
  const kd = fontCls(lang)
  const preview = lang === 'hi' && isDevanagari(text) ? unicodeToKrutidev(text) : lang === 'rg' && !isDevanagari(text) ? krutidevToUnicode(text) : text
  const [conv2, setConv2] = useState('')

  const add = (t: string, body: string) => {
    const clean = body.replace(/\s+/g, ' ').trim()
    if (!clean) return
    const final = lang === 'hi' && isDevanagari(clean) ? unicodeToKrutidev(clean) : lang === 'rg' && !isDevanagari(clean) ? krutidevToUnicode(clean) : lang === 'rg' ? clean.normalize('NFC') : clean
    setState(s => ({ ...s, customPassages: [...s.customPassages, { id: 'c-' + uid(), lang, title: t || `My passage ${s.customPassages.length + 1}`, text: final, custom: true }] }))
  }
  const importFile = async (f: File) => {
    const raw = await f.text()
    const parts = raw.split(/\n\s*\n/).map(x => x.trim()).filter(x => splitWords(x).length >= 20)
    parts.forEach((x, i) => add(`${f.name.replace(/\.\w+$/, '')} ${i + 1}`, x))
    alert(`Added ${parts.length} passages (paragraphs separated by a blank line, 20+ words each).`)
  }

  return (
    <div className="page">
      <PageHead title="Passages" icon="library" tone="teal" sub="Book pages, class passages, your own passages and Unicode ⇄ Kruti Dev converters." />
      <div className="row gap wrap between"><LangToggle lang={lang} set={setLang} />
        <span className="search-box"><Icon name="search" size={14} /><input className="inp search" placeholder="Search title or book page no. (e.g. 24)" value={q} onChange={e => setQ(e.target.value)} /></span></div>
      <div className="lib" style={{ gap: 12 }}>
      {groupsOf(list).map(([g, ps]) => <details key={g} className="lib-group" open={!!q || !g.startsWith('Book') || ps.length < 8}>
      <summary><span className={`badge-ic tone-${groupTone(g)}`} style={{ width: 36, height: 36 }}><Icon name={groupIcon(g)} size={15} /></span><b>{g}</b> <span className="muted small">{ps.length} passages</span><Icon name="next" size={13} className="chev" /></summary>
      <div className="lib">
        {ps.map(p => (
          <div key={p.id} className="lib-item">
            <div className="row between">
              <button className="link strong" onClick={() => setOpen(open === p.id ? null : p.id)}><Icon name={open === p.id ? 'eyeoff' : 'eye'} size={13} /> <span>{p.title}</span> {p.custom && <Icon name="star" size={12} />} <span className="muted small">· {splitWords(p.text).length} words</span></button>
              <div className="row gap wrap">
                <button className="btn sm primary" onClick={() => start({ lang, mode: 'exam', text: p.text, title: p.title, source: p.id })}><Icon name="timer" size={12} />Exam</button>
                <button className="btn sm" onClick={() => start({ lang, mode: 'learn', duration: 0, text: p.text, title: p.title, source: p.id })}><Icon name="highlight" size={12} />Learn</button>
                {p.page && <button className="btn sm" title="Hide the passage and type from the printed book" onClick={() => start({ lang, mode: 'exam', text: p.text, title: p.title, source: p.id, hidePassage: true })}><Icon name="book" size={12} />From book</button>}
                <button className="btn sm ghost icon-btn" title="Edit text" onClick={() => setEditing({ id: p.id, text: p.text })}><Icon name="edit" size={13} /><span className="sr">edit</span></button>
                {p.custom && <button className="btn sm ghost icon-btn danger" title="Delete" onClick={() => setState(s => ({ ...s, customPassages: s.customPassages.filter(x => x.id !== p.id) }))}><Icon name="trash" size={13} /><span className="sr">delete</span></button>}
              </div>
            </div>
            {open === p.id && editing?.id !== p.id && <div className={`passage small-pass ${kd}`}>{kd ? kdNoBreak(p.text) : p.text}</div>}
            {editing?.id === p.id && <div className="edit-box">
              <textarea className={`inp area ${kd}`} rows={10} value={editing.text} onChange={e => setEditing({ id: p.id, text: e.target.value })} />
              <div className="row gap wrap">
                <button className="btn sm primary" onClick={() => { if (p.custom) setState(s => ({ ...s, customPassages: s.customPassages.map(x => x.id === p.id ? { ...x, text: editing.text } : x) })); else fixPassage(p.id, editing.text); setEditing(null) }}>Save</button>
                <button className="btn sm ghost" onClick={() => setEditing(null)}>Cancel</button>
                {!p.custom && 'edited' in p && <button className="btn sm ghost" onClick={() => { restorePassage(p.id); setEditing(null) }}>Restore original</button>}
              </div></div>}
          </div>))}
      </div></details>)}

      </div><div className="panel"><h2 className="h-sub"><Icon name="add" size={16} />Add your own passage</h2>
      <p className="muted small">{lang === 'rg' ? 'Paste Unicode Hindi from anywhere (or Kruti Dev text — it is converted to Unicode).' : lang === 'hi' ? 'Paste Hindi from anywhere — normal Unicode Hindi (from websites, news) is converted to Kruti Dev automatically. Kruti Dev text can be pasted as it is.' : 'Paste any English paragraph from a newspaper, book or old exam paper.'}</p>
      <input className="inp" placeholder="Title (optional)" value={title} onChange={e => setTitle(e.target.value)} />
      <textarea className="inp area" placeholder="Paste passage here…" value={text} onChange={e => setText(e.target.value)} />
      {text && lang !== 'en' && <div className={`passage small-pass ${kd}`}>{preview}</div>}
      <div className="row gap">
        <button className="btn primary" onClick={() => { add(title, text); setTitle(''); setText('') }} disabled={!text.trim()}><Icon name="check" size={13} />Save passage</button>
        <label className="btn ghost"><Icon name="import" size={13} />Import .txt file<input type="file" accept=".txt,text/plain" hidden onChange={e => e.target.files?.[0] && importFile(e.target.files[0])} /></label>
      </div>

      </div><div className="panel"><h2 className="h-sub"><Icon name="sync" size={16} />Unicode → Kruti Dev converter</h2>
      <textarea className="inp area" placeholder="Paste Unicode Hindi (e.g. from Google, news websites)…" value={conv} onChange={e => setConv(e.target.value)} />
      {conv && <>
        <div className="passage small-pass kd">{unicodeToKrutidev(conv)}</div>
        <button className="btn sm" onClick={() => navigator.clipboard?.writeText(unicodeToKrutidev(conv))}><Icon name="copy" size={12} />Copy Kruti Dev text</button>
      </>}

      </div><div className="panel"><h2 className="h-sub"><Icon name="sync" size={16} />Kruti Dev → Unicode converter</h2>
      <textarea className="inp area kd" placeholder="Paste Kruti Dev text…" value={conv2} onChange={e => setConv2(e.target.value)} />
      {conv2 && <>
        <div className="passage small-pass dev">{krutidevToUnicode(conv2)}</div>
        <button className="btn sm" onClick={() => navigator.clipboard?.writeText(krutidevToUnicode(conv2))}><Icon name="copy" size={12} />Copy Unicode text</button>
      </>}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Progress
export function Progress() {
  const p = useProfile()
  const cls = useStore(s => s.cls)
  const [tab, setTab] = useState<'daily' | 'tests'>('daily')
  const [lang, setLang] = useLang()
  const [mode, setMode] = useState<Mode | 'all'>('exam')
  const rs = p.results.filter(r => r.lang === lang && (mode === 'all' || r.mode === mode))
  const last = rs.filter(countsForSpeed).slice(-40)
  const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : 0
  const week = rs.filter(r => Date.now() - new Date(r.date).getTime() < 7 * 864e5)
  const totalMin = Math.round((p.results.reduce((a, r) => a + r.stats.seconds, 0) + archivedSeconds(p)) / 60)
  const olderTests = archivedTests(p, lang)

  const exportCsv = () => {
    const rows = [['date', 'language', 'mode', 'passage', 'net_wpm', 'gross_wpm', 'accuracy', 'mistakes', 'seconds']]
    for (const a of p.archive ?? []) rows.push([a.d, a.l, `day total (${a.t} tests)`, 'older tests summarised', String(Math.round(a.sn / Math.max(1, a.t))), '', String(Math.round(a.sa / Math.max(1, a.t))), '', String(Math.round(a.s))])
    for (const r of p.results) rows.push([r.date, r.lang, r.mode, r.title.replace(/,/g, ' '), String(r.stats.netWpm), String(r.stats.grossWpm), String(r.stats.accuracy), String(r.stats.mistakes), String(Math.round(r.stats.seconds))])
    download('typing-results.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv')
  }
  return (
    <div className="page">
      <PageHead title="Progress" icon="progress" tone="green" sub="Your practice day by day, and your speed and accuracy over time." />
      <div className="seg"><button className={tab === 'daily' ? 'on' : ''} onClick={() => setTab('daily')}><Icon name="today" size={13} />Daily log</button><button className={tab === 'tests' ? 'on' : ''} onClick={() => setTab('tests')}><Icon name="progress" size={13} />Speed &amp; tests</button></div>
      {tab === 'daily' ? <DailyLog p={p} dailyWords={wordTargets(cls).dailyWords} goalMin={p.settings.dailyGoalMin} /> : <>
      <div className="row gap wrap"><LangToggle lang={lang} set={setLang} />
        <div className="seg">{(['exam', 'learn', 'all'] as const).map(m => <button key={m} className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{m === 'exam' ? 'Exam tests' : m === 'learn' ? 'Learning' : 'All'}</button>)}</div></div>
      <div className="cards">
        <div className="card"><div className="lbl"><Icon name="list" size={13} />Tests</div><div className="val">{rs.length}</div>{olderTests > 0 && <div className="muted small" title="Older tests are kept as day-by-day totals in the Daily log">+ {olderTests.toLocaleString('en-IN')} older ({langName(lang)}, all modes) in Daily log</div>}</div>
        <div className="card"><div className="lbl"><Icon name="gauge" size={13} />This week avg</div><div className="val">{avg(week.filter(countsForSpeed).map(r => r.stats.netWpm))}<small> WPM</small></div></div>
        <div className="card"><div className="lbl"><Icon name="target" size={13} />This week accuracy</div><div className="val">{avg(week.map(r => r.stats.accuracy))}%</div></div>
        <div className="card"><div className="lbl"><Icon name="clock" size={13} />Total practice (all)</div><div className="val">{totalMin}<small> min</small></div></div>
      </div>
      {last.length >= 2 ? <Chart data={last} target={lang === 'en' ? p.settings.targetEn : p.settings.targetHi} /> : <p className="muted chart-empty">Take at least 2 tests to see your graph. (Tests stopped early are not counted for speed.)</p>}
      <div className="row between"><h2 className="h-sub"><Icon name="list" size={16} />History</h2><button className="btn sm" onClick={exportCsv}><Icon name="export" size={12} />Export CSV</button></div>
      <ResultTable reset={lang + mode} results={rs.slice().reverse()} onDelete={id => updateProfile(pr => ({ ...pr, results: pr.results.filter(r => r.id !== id) }))} />
      </>}
    </div>
  )
}

export function Chart({ data, target }: { data: Result[]; target: number }) {
  const W = 720, H = 240, P = 36
  const maxW = Math.max(target + 5, ...data.map(d => d.stats.netWpm)) * 1.1
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, data.length - 1)
  const yW = (v: number) => H - P - (v / maxW) * (H - 2 * P)
  const yA = (v: number) => H - P - (v / 100) * (H - 2 * P)
  const line = (f: (r: Result) => number, y: (v: number) => number) => data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(f(d)).toFixed(1)}`).join(' ')
  return (
    <div className="chart">
      <div className="legend"><span className="lg-wpm">Net WPM</span><span className="lg-acc">Accuracy %</span><span className="lg-tgt">Target {target} WPM</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Speed and accuracy over recent tests">
        {[0, 0.25, 0.5, 0.75, 1].map(t => <g key={t}><line x1={P} x2={W - P} y1={H - P - t * (H - 2 * P)} y2={H - P - t * (H - 2 * P)} className="grid" />
          <text x={P - 6} y={H - P - t * (H - 2 * P) + 4} textAnchor="end" className="axis">{Math.round(t * maxW)}</text>
          <text x={W - P + 6} y={H - P - t * (H - 2 * P) + 4} className="axis">{t * 100}%</text></g>)}
        <line x1={P} x2={W - P} y1={yW(target)} y2={yW(target)} className="tgt" />
        <path d={line(r => r.stats.accuracy, yA)} className="acc" />
        <path d={line(r => r.stats.netWpm, yW)} className="wpm" />
        {data.map((d, i) => <circle key={d.id} cx={x(i)} cy={yW(d.stats.netWpm)} r={3.5} className="dot"><title>{`${d.stats.netWpm} WPM · ${d.stats.accuracy}% · ${new Date(d.date).toLocaleDateString('en-IN')}`}</title></circle>)}
        <text x={P} y={H - 10} className="axis">older</text><text x={W - P} y={H - 10} textAnchor="end" className="axis">latest</text>
      </svg>
    </div>
  )
}

export function download(name: string, content: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([content], { type }))
  a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

// ---------------------------------------------------------------- Settings
export function SettingsPage({ fontOk, onFont }: { fontOk: boolean; onFont: () => void }) {
  const p = useProfile()
  const profiles = useStore(s => s.profiles)
  const current = useStore(s => s.current)
  const st = p.settings
  const set = (patch: Partial<Settings>) => updateProfile(pr => ({ ...pr, settings: { ...pr.settings, ...patch } }))
  const [newName, setNewName] = useState('')
  const me = useCloud().me
  return (
    <div className="page setup">
      <PageHead title="Settings" icon="settings" tone="violet" sub="Appearance, font, test defaults, account and backup." />
      <div className="panel ui-lang-panel"><div className="row between wrap gap"><div><b>Menu language / मेनू की भाषा</b><p className="muted small">Menus, buttons and page headings. Typing passages do not change.</p></div><LangSwitch /></div></div>
      <Appearance />
      <div className="panel"><h2 className="h-sub"><Icon name="font" size={16} />Kruti Dev font</h2>
      <p className={fontOk ? 'ok-txt' : 'bad-txt'}><Icon name={fontOk ? 'ok' : 'bad'} size={15} /> {fontOk ? 'Kruti Dev font is working on this computer.' : 'Kruti Dev font not found. Kruti Dev Hindi will show as English letters.'}</p>
      <p className="muted small">Choose the Kruti Dev 010 font file (usually <code>K010.TTF</code>, from C:\Windows\Fonts or any typing software). It is saved inside this app, so you only do it once per computer/browser. Remington Gail does not need it.</p>
      <label className="btn"><Icon name="upload" size={13} />Load font file (.ttf)<input type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) { try { await saveFontFile(f); onFont() } catch { alert('Could not read that font file.') } } }} /></label>

      </div><div className="panel"><h2 className="h-sub"><Icon name="rules" size={16} />Test defaults</h2>
      <label className="fld"><span>Default time</span><select value={st.duration} onChange={e => set({ duration: +e.target.value })}>{[1, 2, 5, 10, 15, 30].map(m => <option key={m} value={m}>{m} minutes</option>)}</select></label>
      <label className="fld"><span>Hindi target (WPM)</span><input className="inp num" type="number" value={st.targetHi} onChange={e => set({ targetHi: +e.target.value })} /></label>
      <label className="fld"><span>English target (WPM)</span><input className="inp num" type="number" value={st.targetEn} onChange={e => set({ targetEn: +e.target.value })} /></label>
      <label className="fld"><span>Daily goal (minutes)</span><input className="inp num" type="number" value={st.dailyGoalMin} onChange={e => set({ dailyGoalMin: +e.target.value })} /></label>
      <label className="fld"><span>Text size</span><input type="range" min={18} max={44} value={st.fontSize} onChange={e => set({ fontSize: +e.target.value })} /> {st.fontSize}px</label>
      <div className="toggles">
      <Toggle icon="eraser" title="Allow Backspace by default" checked={st.allowBackspace} onChange={v => set({ allowBackspace: v })} />
      <Toggle icon="eyeoff" title="Hide typing in exam mode by default" checked={st.hideTextInExam} onChange={v => set({ hideTextInExam: v })} />
      <Toggle icon="eyeoff" title="Hide typing in lessons and learning mode by default" checked={st.hideTextInLessons} onChange={v => set({ hideTextInLessons: v })} />
      <Toggle icon="highlight" title="Highlight right / wrong words while typing (learning mode)" checked={st.highlightWords} onChange={v => set({ highlightWords: v })} />
      <Toggle icon="gauge" title="Show live speed, errors and accuracy while typing (exam and learning)" checked={st.liveStats} onChange={v => set({ liveStats: v })} />
      <Toggle icon="sound" title="Key sounds (click when right, buzz when wrong)" checked={st.sound} onChange={v => set({ sound: v })} />
      <Toggle icon="keyboard" title="Show keyboard map in learning mode" checked={st.showKeyboard} onChange={v => set({ showKeyboard: v })} />
      <Toggle icon="altcodes" title="Show Alt codes while typing — for letters like क्र, त्त, ऊ (learning only, not in exams or CTSP)" checked={!!st.showAltCodes} onChange={v => set({ showAltCodes: v })} />
      </div>

      </div>{me ? <><AccountPanel /><MyFees /></> : <div className="panel"><h2 className="h-sub"><Icon name="users" size={16} />Offline profiles (this computer only)</h2>
      <p className="muted small">For practice without an account. Students of the class should log in instead, so Karan can see their progress.</p>
      <table className="tbl"><tbody>{profiles.filter(pr => !pr.cloud).map(pr => (
        <tr key={pr.id}><td>{pr.name} {pr.id === current && <b>(active)</b>}</td>
          <td>{pr.id !== current && <button className="link" onClick={() => setState(s => ({ ...s, current: pr.id }))}>switch</button>}</td>
          <td>{profiles.length > 1 && <button className="link" onClick={() => confirm(`Delete ${pr.name} and all their results?`) && deleteProfile(pr.id)}>delete</button>}</td></tr>))}</tbody></table>
      <div className="row gap"><input className="inp" placeholder="New profile name" value={newName} onChange={e => setNewName(e.target.value)} />
        <button className="btn" disabled={!newName.trim()} onClick={() => { addProfile(newName.trim()); setNewName('') }}>Add</button></div>
      </div>}
      {!me && <div className="panel"><h2 className="h-sub"><Icon name="download" size={16} />Backup</h2>
      <p className="muted small">Offline profiles are stored in this browser only. Take a backup to move them to another computer.</p>
      <div className="row gap">
        <button className="btn" onClick={() => download(`typing-backup-${todayKey()}.json`, JSON.stringify(getState()), 'application/json')}><Icon name="download" size={13} />Download backup</button>
        <label className="btn ghost"><Icon name="upload" size={13} />Restore backup<input type="file" accept=".json" hidden onChange={async e => {
          const f = e.target.files?.[0]; if (!f) return
          try { const s = JSON.parse(await f.text()); if (!s.profiles || !s.data) throw 0; if (confirm('Replace all current data with this backup?')) { replaceState(s); location.reload() } }
          catch { alert('That is not a valid backup file.') }
        }} /></label>
      </div>
      </div>}
    </div>
  )
}

function AccountPanel() {
  const me = useCloud().me!
  const [pw, setPw] = useState(''), [pw2, setPw2] = useState(''), [msg, setMsg] = useState('')
  return (
    <div className="panel"><h2 className="h-sub"><Icon name="key" size={16} />My account</h2>
      <p><b>{me.full_name}</b> <span className="muted">· username <code>{me.username}</code>{me.batch && ` · ${me.batch}`}{me.role === 'admin' && ' · Admin'}</span></p>
      <p className="muted small">Your results are saved online. Log in on any computer or phone to continue where you left off.</p>
      {me.role !== 'admin' ? <p className="muted small"><Icon name="key" size={12} /> Only Karan can change or reset your password. Ask him if you forget it.</p> : <>
      <h3 className="h-sub" style={{ fontSize: 15 }}>Change password</h3>
      <div className="row gap wrap">
        <input className="inp" style={{ maxWidth: 220 }} type="password" placeholder="New password" value={pw} onChange={e => setPw(e.target.value)} autoComplete="new-password" />
        <input className="inp" style={{ maxWidth: 220 }} type="password" placeholder="Repeat new password" value={pw2} onChange={e => setPw2(e.target.value)} autoComplete="new-password" />
        <button className="btn" disabled={pw.length < 6 || pw !== pw2} onClick={async () => { try { await changeMyPassword(pw); setPw(''); setPw2(''); setMsg('✔ Password changed.') } catch (e) { setMsg('✖ ' + (e as Error).message) } }}><Icon name="check" size={13} />Save password</button>
      </div>
      <p className="muted small">{pw && pw.length < 6 ? 'At least 6 characters.' : pw2 && pw !== pw2 ? 'The two passwords do not match.' : msg}</p></>}
    </div>
  )
}

export type Theme = 'light' | 'dark'
const THEME_KEY = 'tbk-theme'
export function initialTheme(): Theme {
  try { const t = localStorage.getItem(THEME_KEY); if (t === 'light' || t === 'dark') return t } catch { /* ignore */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}
export function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = t
  try { localStorage.setItem(THEME_KEY, t) } catch { /* ignore */ }
  window.dispatchEvent(new Event('tbk-theme'))
}
export function useTheme(): [Theme, (t: Theme) => void] {
  const [t, setT] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || initialTheme())
  useEffect(() => { const on = () => setT(document.documentElement.dataset.theme as Theme); window.addEventListener('tbk-theme', on); return () => window.removeEventListener('tbk-theme', on) }, [])
  return [t, applyTheme]
}
/** Eye comfort: a soft warm (amber) tint over the whole screen, like a phone's night light. Each computer keeps its own. */
export type Warm = 'off' | 'low' | 'mid' | 'high'
export const WARM: [Warm, string, string, number][] = [
  ['off', 'Off', 'Normal colours', 0], ['low', 'Low', 'A little warm — good all day', 0.07],
  ['mid', 'Medium', 'Warmer, for long practice', 0.13], ['high', 'High', 'Strong, for evening and night', 0.2],
]
const WARM_KEY = 'tbk-warm', WARM_LAST = 'tbk-warm-last'
export function applyWarm(w?: Warm): Warm {
  let cur: Warm = 'low'
  try { const v = localStorage.getItem(WARM_KEY) as Warm | null; if (v && WARM.some(x => x[0] === v)) cur = v } catch { /* ignore */ }
  const next = w ?? cur, a = WARM.find(x => x[0] === next)![3]
  const el = document.documentElement
  if (a) { el.dataset.warm = next; el.style.setProperty('--warm-a', String(a)) } else { delete el.dataset.warm; el.style.removeProperty('--warm-a') }
  try { localStorage.setItem(WARM_KEY, next); if (next !== 'off') localStorage.setItem(WARM_LAST, next) } catch { /* ignore */ }
  window.dispatchEvent(new Event('tbk-warm'))
  return next
}
export function useWarm(): [Warm, (w: Warm) => void, () => void] {
  const [w, setW] = useState<Warm>(() => (document.documentElement.dataset.warm as Warm) || 'off')
  useEffect(() => { const on = () => setW((document.documentElement.dataset.warm as Warm) || 'off'); window.addEventListener('tbk-warm', on); return () => window.removeEventListener('tbk-warm', on) }, [])
  const toggle = () => { let last: Warm = 'low'; try { last = (localStorage.getItem(WARM_LAST) as Warm) || 'low' } catch { /* ignore */ } applyWarm(w === 'off' ? last : 'off') }
  return [w, applyWarm, toggle]
}
export const ACCENTS: [string, string, string, string][] = [
  ['indigo', 'Indigo', '#4f63ff', '#8b5cf6'], ['ocean', 'Ocean', '#0284c7', '#14b8a6'], ['sunset', 'Sunset', '#f97316', '#ec4899'],
  ['forest', 'Forest', '#16a34a', '#0d9488'], ['royal', 'Royal', '#7c3aed', '#c026d3'],
]
export const STYLES: [string, string, string][] = [
  ['modern', 'Modern', 'Clean white cards with soft shadows'],
  ['neu', 'Neumorphism', 'Soft raised and pressed surfaces, one calm colour'],
  ['exam', 'Classic exam', 'Navy and white, square corners — like CPCT / court software'],
  ['contrast', 'High contrast', 'Black and white, bold text — for weak eyesight or bright rooms'],
]
/** [key, label, CSS font stack] */
export const APP_FONTS: [string, string, string][] = [
  ['inter', 'Inter', "'Inter', system-ui, sans-serif"], ['poppins', 'Poppins', "'Poppins', system-ui, sans-serif"],
  ['nunito', 'Nunito', "'Nunito', system-ui, sans-serif"], ['mukta', 'Mukta', "'Mukta', 'Noto Sans Devanagari', sans-serif"],
  ['noto', 'Noto Sans', "'Noto Sans', 'Noto Sans Devanagari', sans-serif"],
]
export const EN_FONTS: [string, string, string][] = [
  ['inter', 'Inter (clean)', "'Inter', system-ui, sans-serif"], ['arial', 'Arial (exam software)', "Arial, 'Helvetica Neue', sans-serif"],
  ['courier', 'Courier (typewriter)', "'Courier Prime', 'Courier New', monospace"], ['mono', 'Roboto Mono', "'Roboto Mono', Consolas, monospace"],
  ['times', 'Times New Roman', "'Times New Roman', Times, serif"],
]
export const HI_FONTS: [string, string, string][] = [
  ['mangal', 'Mangal (exam standard)', "'Mangal', 'MangalWeb', 'Nirmala UI', 'Noto Sans Devanagari', sans-serif"],
  ['vedmata', 'Vedmata', "'VedmataUser', 'Vedmata', 'VedmataWeb', 'Mangal', 'Noto Sans Devanagari', sans-serif"],
  ['noto', 'Noto Sans Devanagari', "'Noto Sans Devanagari', sans-serif"], ['mukta', 'Mukta', "'Mukta', 'Noto Sans Devanagari', sans-serif"],
  ['hind', 'Hind', "'Hind', 'Noto Sans Devanagari', sans-serif"], ['tiro', 'Tiro (book style)', "'Tiro Devanagari Hindi', serif"],
]
const stackOf = (list: [string, string, string][], k?: string) => (list.find(x => x[0] === k) ?? list[0])[2]
type Look = { accent: string; style: string; font: string; en: string; hi: string }
const LOOK_KEY = 'tbk-look'
export function applyLook(look?: Partial<Look>): Look {
  let cur: Look = { accent: 'indigo', style: 'modern', font: 'inter', en: 'inter', hi: 'mangal' }
  try { cur = { ...cur, ...JSON.parse(localStorage.getItem(LOOK_KEY) ?? '{}') } } catch { /* ignore */ }
  const next = { ...cur, ...(look ?? {}) }
  if (!STYLES.some(x => x[0] === next.style)) next.style = 'modern'
  if (!ACCENTS.some(x => x[0] === next.accent)) next.accent = 'indigo'
  document.documentElement.dataset.accent = next.accent
  document.documentElement.dataset.style = next.style
  const st = document.documentElement.style
  st.setProperty('--app-font', stackOf(APP_FONTS, next.font))
  st.setProperty('--en-type', stackOf(EN_FONTS, next.en))
  st.setProperty('--hi-type', stackOf(HI_FONTS, next.hi))
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(next)) } catch { /* ignore */ }
  window.dispatchEvent(new Event('tbk-theme'))
  return next
}
function hasFont(name: string) {
  try {
    const c = document.createElement('canvas').getContext('2d')!; const t = 'भारत एक विशाल देश abc'
    c.font = '40px monospace'; const a = c.measureText(t).width; c.font = `40px '${name}', monospace`; return Math.abs(c.measureText(t).width - a) > 0.5
  } catch { return false }
}
function Appearance() {
  const [t, set] = useTheme()
  const [warm, setWarm] = useWarm()
  const [look, setLook] = useState(() => applyLook())
  const [vedOk, setVedOk] = useState(true)
  useEffect(() => { document.fonts.ready.then(() => setVedOk(hasFont('VedmataUser') || hasFont('Vedmata') || hasFont('VedmataWeb'))) }, [look.hi])
  const pick = (l: Partial<Look>) => setLook(applyLook(l))
  return <div className="panel"><h2 className="h-sub"><Icon name="magic" size={16} />Appearance</h2>
    <div className="field"><span className="field-label"><Icon name="sun" size={14} />Mode</span>
      <div className="choices">
        <button className={`choice ${t === 'light' ? 'on' : ''}`} onClick={() => set('light')}><span className="badge-ic tone-orange"><Icon name="sun" size={16} /></span><b>Day</b><span className="muted">Bright, for daytime and classrooms</span></button>
        <button className={`choice ${t === 'dark' ? 'on' : ''}`} onClick={() => set('dark')}><span className="badge-ic tone-violet"><Icon name="moon" size={16} /></span><b>Night</b><span className="muted">Dark, easy on the eyes at night</span></button>
      </div></div>
    <div className="field"><span className="field-label"><Icon name="eye" size={14} />Eye comfort — warm colours</span>
      <div className="pill-row warm-pills">{WARM.map(([k, n, d]) => <button key={k} className={`pill ${warm === k ? 'on' : ''}`} title={d} onClick={() => setWarm(k)}><span className={`warm-dot w-${k}`} />{n}</button>)}</div>
      <span className="muted small">{WARM.find(x => x[0] === warm)?.[2]}. Adds a soft yellow tint, like the night light on a phone — less tiring for the eyes in long practice.</span></div>
    <div className="field"><span className="field-label"><Icon name="rules" size={14} />Style</span>
      <div className="choices">{STYLES.map(([k, n, d]) => <button key={k} className={`choice ${look.style === k ? 'on' : ''}`} onClick={() => pick({ style: k })}>
        <span className={`style-preview sp-${k}`}><i /><i /></span><b>{n}</b><span className="muted">{d}</span></button>)}</div></div>
    <div className="field"><span className="field-label"><Icon name="highlight" size={14} />Colour</span>
      <div className="swatches">{ACCENTS.map(([k, n, a, b]) => <button key={k} className={`swatch ${look.accent === k ? 'on' : ''}`} onClick={() => pick({ accent: k })} title={n}>
        <span style={{ background: `linear-gradient(135deg, ${a}, ${b})` }}>{look.accent === k && <Icon name="check" size={14} />}</span>{n}</button>)}</div></div>
    <div className="field"><span className="field-label"><Icon name="font" size={14} />App font</span>
      <div className="pill-row">{APP_FONTS.map(([k, n, f]) => <button key={k} className={`pill ${look.font === k ? 'on' : ''}`} style={{ fontFamily: f }} onClick={() => pick({ font: k })}>{n}</button>)}</div></div>
    <div className="font-grid">
      <div className="field"><span className="field-label"><Icon name="font" size={14} />English typing font</span>
        <select className="inp" value={look.en} onChange={e => pick({ en: e.target.value })}>{EN_FONTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <div className="font-sample" style={{ fontFamily: stackOf(EN_FONTS, look.en) }}>The quick brown fox jumps over the lazy dog. 1234</div></div>
      <div className="field"><span className="field-label"><Icon name="lang" size={14} />Hindi Unicode font (Remington Gail)</span>
        <select className="inp" value={look.hi} onChange={e => pick({ hi: e.target.value })}>{HI_FONTS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        <div className="font-sample dev-sample" style={{ fontFamily: stackOf(HI_FONTS, look.hi) }}>भारत एक विशाल देश है। क्षत्रिय, ज्ञान, श्रम, द्वार</div>
        {look.hi === 'vedmata' && !vedOk && <span className="bad-txt small"><Icon name="info" size={12} /> Vedmata is not on this computer — showing Mangal for now. Load the Vedmata font file once:</span>}
        {look.hi === 'vedmata' && <label className="btn sm" style={{ alignSelf: 'flex-start' }}><Icon name="upload" size={12} />Load Vedmata font (.ttf)<input type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={async e => { const f = e.target.files?.[0]; if (f) { try { await saveExtraFont('VedmataUser', f); setVedOk(true) } catch { alert('Could not read that font file.') } } }} /></label>}</div>
    </div>
    <p className="muted small">Kruti Dev lessons always use the Kruti Dev 010 font, like the exam. Saved on this computer — each student can choose their own look.</p>
  </div>
}

// ---------------------------------------------------------------- Alt codes
export function AltCodes() {
  const [q, setQ] = useState('')
  const [copied, setCopied] = useState('')
  const [tryKd, setTryKd] = useState('')
  const copy = (t: string) => { try { navigator.clipboard?.writeText(t); setCopied(t); setTimeout(() => setCopied(''), 1200) } catch { /* blocked */ } }
  const m = (s: string) => s.toLowerCase().includes(q.toLowerCase())
  const kdAlt = KD_ALT.filter(x => m(x.hindi + x.note + kdCode(x.ch)))
  const kdKeys = KD_KEYS.filter(x => m(x.hindi + x.keys))
  const enAlt = EN_ALT.filter(x => m(x.name + x.code + x.ch))
  return (
    <div className="page">
      <PageHead title="Alt codes & special keys" icon="altcodes" tone="orange" sub="Hold Alt, type the number on the numpad (Num Lock on), then release Alt. Works in MS Word, LibreOffice on Windows and in this app.">
        <span className="search-box"><Icon name="search" size={14} /><input className="inp search" placeholder="Search… e.g. क्र, ऊ, bracket, rupee" value={q} onChange={e => setQ(e.target.value)} /></span>
      </PageHead>

      <Section icon="altcodes" title="Kruti Dev — Alt codes" sub="Letters that are not printed on any key. The same codes work in Remington Gail mode here.">
        <div className="alt-grid">
          {kdAlt.map(x => (
            <button key={x.ch} className="alt-card" onClick={() => copy(x.ch)} title="Click to copy">
              <span className="alt-glyph kd">{x.ch}</span>
              <span className="alt-body"><b>{x.hindi}</b><span className="alt-code">{kdCode(x.ch)}</span><span className="muted small">{x.note}</span></span>
              {copied === x.ch && <span className="copied"><Icon name="check" size={14} /> copied</span>}
            </button>))}
        </div>
      </Section>

      <Section icon="keyboard" title="Kruti Dev — tricky keys" sub="These are on the keyboard but students often can't find them.">
        <table className="tbl">
          <thead><tr><th>Hindi</th><th>Press</th><th>Looks like</th></tr></thead>
          <tbody>{kdKeys.map(x => (
            <tr key={x.keys}><td className="strong">{x.hindi}</td><td><kbd>{x.keys}</kbd></td><td className="kd td-kd">{x.typed}</td></tr>))}</tbody>
        </table>
      </Section>

      <Section icon="edit" title="Try it here" sub="Type with the Kruti Dev font — try Alt + 0216 for क्र.">
        <textarea className="typebox kd short" value={tryKd} onChange={e => setTryKd(e.target.value)} placeholder="Practice Alt codes here…" />
      </Section>

      <Section icon="font" title="English — common Alt codes" sub="Useful for office, court and form-filling work.">
        <div className="alt-grid">
          {enAlt.map(x => (
            <button key={x.code} className="alt-card" onClick={() => copy(x.ch)} title="Click to copy">
              <span className="alt-glyph">{x.ch}</span>
              <span className="alt-body"><b>{x.name}</b><span className="alt-code">{x.code}</span></span>
              {copied === x.ch && <span className="copied"><Icon name="check" size={14} /> copied</span>}
            </button>))}
        </div>
      </Section>
    </div>
  )
}
