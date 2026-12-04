import { Icon, PageHead } from './components/ui'
import type { ReactNode } from 'react'
import { useLang, useProfile, useStore } from './lib/store'
import { courseFor, activeWeak, lessonText } from './lib/coach'
import { firstOpenLesson, lessonStatus, wordTargets, wordsOn } from './lib/unlock'
import { LangToggle, langName, useBank, type Starter } from './pages'
type State = 'done' | 'now' | 'next'

/** "How to start": the order to learn in — first every lesson, then mistakes, passages, timed tests, CTSP — with the
 *  student's own progress on each step and a button to go there. */
export function Guide({ start, go }: { start: Starter; go: (t: string) => void }) {
  const [lang, setLang] = useLang()
  const p = useProfile()
  const cls = useStore(s => s.cls)
  const bank = useBank(lang)
  const course = courseFor(lang)
  const open = firstOpenLesson(p, cls, lang)
  const passed = course.filter(l => lessonStatus(p, cls, lang, l.id).passed).length
  const allLessons = open < 0
  const unlockAll = !!cls?.unlockAll
  const rule = open >= 0 ? lessonStatus(p, cls, lang, course[open].id).rule : null
  const acc = cls?.unlock?.acc ?? 90, wpm = cls?.unlock?.wpm ?? 0
  const { lessonWords, dailyWords } = wordTargets(cls)
  const weak = activeWeak(p, lang).length
  const mine = p.results.filter(r => r.lang === lang)
  const passagesDone = mine.some(r => !r.source.startsWith('course-') && r.mode === 'learn' && r.source !== 'repeat' && r.source !== 'drill')
  const examsDone = mine.filter(r => r.mode === 'exam' && !r.ctsp).length
  const ctspDone = mine.some(r => r.ctsp)
  const target = lang === 'en' ? (cls?.targetEn ?? p.settings.targetEn) : (cls?.targetHi ?? p.settings.targetHi)
  const mins = cls?.examDuration ?? p.settings.duration
  const startLesson = () => {
    const l = course[open]
    start({ lang, mode: 'learn', duration: 0, hideText: p.settings.hideTextInLessons, text: lessonText(l, lang, bank), title: `Lesson ${open + 1}: ${l.name}`, source: `course-${l.id}-${lang}` })
  }
  const after = (ok: boolean): State => ok ? 'done' : allLessons ? 'now' : 'next'

  const steps: { icon: string; tone: string; title: string; hi: string; state: State; body: ReactNode; status?: string; action?: ReactNode }[] = [
    {
      icon: 'settings', tone: 'blue', title: 'Get ready', hi: 'बैठने का तरीका, उंगलियाँ और भाषा', state: p.results.length ? 'done' : 'now',
      body: <ul>
        <li>Sit straight, screen at eye level, wrists slightly up — not resting on the table.</li>
        <li>Fingers on the <b>home row</b>: left hand on <b>A S D F</b>, right hand on <b>J K L ;</b>. Feel the small bumps on F and J — that is how you find your place without looking.</li>
        <li>Pick the keyboard your exam uses: <b>Kruti Dev</b> or <b>Remington Gail</b> for Hindi, or <b>English</b>. Stay with one Hindi layout — do not mix them.</li>
        {lang === 'hi' && <li>Kruti Dev needs the Kruti Dev 010 font on this computer. If Hindi looks like English letters, load the font from the yellow bar at the top.</li>}
      </ul>,
    },
    {
      icon: 'lessons', tone: 'violet', title: 'Finish all the lessons first', hi: 'पहले सारे पाठ पूरे करें — एक-एक करके', state: allLessons ? 'done' : 'now',
      status: `${passed} of ${course.length} lessons passed in ${langName(lang)}`,
      body: <ul>
        <li>The lessons go key by key: F J → home row → top row → bottom row → Shift → numbers → full keyboard. <b>Do them in order</b> — each one builds on the last.</li>
        <li>Each lesson is about 200 words long. Type the <b>whole lesson</b> — Submit early and it does not count.</li>
        {!unlockAll && <li>To unlock the next lesson you need <b>{acc}% accuracy</b>{wpm ? <> and <b>{wpm} WPM</b></> : null}{lessonWords ? <> and <b>{lessonWords} correct words</b> of practice in that lesson</> : null}{rule?.passageId ? ', plus the passage Karan has set' : ''}.</li>}
        <li>Go slow. In lessons <b>accuracy matters, not speed</b>. Never look down at the keys — use the keyboard picture on the screen.</li>
        <li>Missed the target? Press <b>Retry</b>. A passed lesson stays open for good.</li>
      </ul>,
      action: allLessons ? <button className="btn" onClick={() => go('lessons')}><Icon name="lessons" size={13} />See lessons</button>
        : <button className="btn primary" onClick={startLesson}><Icon name="play" size={13} />Continue: Lesson {open + 1} — {course[open].name}</button>,
    },
    {
      icon: 'mistakes', tone: 'red', title: 'Fix your mistakes', hi: 'गलत शब्दों का अभ्यास', state: allLessons ? (weak ? 'now' : 'done') : 'next',
      status: weak ? `${weak} words to fix` : 'No weak words right now',
      body: <ul>
        <li>Every word you type wrong is saved. <b>My mistakes</b> builds a short drill from those words and the keys you miss most.</li>
        <li>Do it after every test: 5 minutes of fixing mistakes helps more than one more long test.</li>
        <li>A word leaves the list after you type it right 3 times in a row.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('mistakes')}><Icon name="mistakes" size={13} />My mistakes</button>,
    },
    {
      icon: 'library', tone: 'teal', title: 'Practise full passages', hi: 'पूरे अनुच्छेद टाइप करें — किताब से भी', state: after(passagesDone),
      body: <ul>
        <li>Open <b>Passages</b> and type in <b>learning mode</b> (no timer, wrong words light up) until you can finish a passage with few mistakes.</li>
        <li>Then <b>type from the book</b>: hide the passage on screen and read from the printed page, like in the exam hall.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('library')}><Icon name="book" size={13} />Passages</button>,
    },
    {
      icon: 'practice', tone: 'orange', title: 'Take timed exam tests', hi: 'समय वाला टेस्ट — परीक्षा जैसा', state: after(examsDone >= 5),
      status: examsDone ? `${examsDone} exam test${examsDone > 1 ? 's' : ''} done` : undefined,
      body: <ul>
        <li>Go to <b>Test</b> and take a <b>{mins}-minute exam test</b>, just like the real exam.{cls?.noBackspaceInExam ? ' Backspace is off in exam tests.' : ''}</li>
        <li>Your target is <b>{target} WPM</b> with <b>90%+ accuracy</b>. Speed comes by itself with daily practice — never trade accuracy for speed.</li>
        <li>After each test, look at the <b>checked text</b>: green correct, red wrong, orange missed, purple extra.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('practice')}><Icon name="practice" size={13} />Take a test</button>,
    },
    {
      icon: 'ctsp', tone: 'blue', title: 'CTSP practice (if your exam has it)', hi: 'छपे हुए पेपर से टाइपिंग', state: after(ctspDone),
      body: <ul>
        <li>Karan gives you a printed paper; you type it on the screen in 15 minutes. The site counts correct <b>key depressions per hour (KDPH)</b>.</li>
        <li>Start with level 5,000, then 8,000 and 10,000. Pass mark is 75% of the level.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('ctsp')}><Icon name="ctsp" size={13} />CTSP</button>,
    },
  ]
  const today = wordsOn(p)
  return (
    <div className="page guide">
      <PageHead title="How to start" icon="guide" tone="violet" sub="The order to learn in. Follow the steps from top to bottom — finish all the lessons before the rest." />
      <LangToggle lang={lang} set={setLang} />
      <ol className="roadmap">
        {steps.map((s, i) => (
          <li key={s.title} className={`rm-step rm-${s.state}`}>
            <span className={`rm-no tone-${s.tone}`}>{s.state === 'done' ? <Icon name="check" size={15} /> : i + 1}</span>
            <div className="rm-card">
              <div className="rm-head">
                <div><h2>{s.title}</h2><span className="rm-hi dev">{s.hi}</span></div>
                <span className={`rm-tag ${s.state}`}>{s.state === 'done' ? 'Done' : s.state === 'now' ? 'Do this now' : 'After the lessons'}</span>
              </div>
              {s.status && <p className="rm-status"><Icon name="info" size={12} /> {s.status}</p>}
              <div className="rm-body">{s.body}</div>
              {s.action && <div className="row gap wrap">{s.action}</div>}
            </div>
          </li>))}
      </ol>

      <div className="guide-grid">
        <div className="panel">
          <h2 className="h-sub"><Icon name="calendar" size={16} />A good daily routine (about 40 minutes)</h2>
          <ol className="routine">
            <li><b>5 min</b> — warm up: one easy lesson or the repeat drill.</li>
            <li><b>15 min</b> — {allLessons ? 'a passage in learning mode, or from the book' : 'your next lesson'}.</li>
            <li><b>{Math.min(15, mins)} min</b> — {allLessons ? 'one timed exam test' : 'repeat the lesson until you pass it'}.</li>
            <li><b>5 min</b> — My mistakes drill.</li>
            <li><b>2 min</b> — check Progress: is accuracy going up?</li>
          </ol>
          {dailyWords > 0 && <p className="muted small"><Icon name="target" size={12} /> Karan's daily target: <b>{dailyWords.toLocaleString('en-IN')} correct words</b> — today you have {today.toLocaleString('en-IN')}.</p>}
          <p className="muted small">Practise every day — 30 minutes daily is better than 3 hours once a week.</p>
        </div>
        <div className="panel">
          <h2 className="h-sub"><Icon name="ok" size={16} />Do and don't</h2>
          <ul className="dodont">
            <li className="do">Keep your eyes on the text, not on your hands.</li>
            <li className="do">Use the right finger for every key, even when it feels slow.</li>
            <li className="do">Press space with your thumb, and keep a steady rhythm.</li>
            <li className="dont">Don't chase speed before 90% accuracy.</li>
            <li className="dont">Don't skip lessons — gaps show up later as mistakes.</li>
            <li className="dont">Don't type with sore wrists — stop, stretch, rest.</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
