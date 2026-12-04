import { useState, type ReactNode } from 'react'
import { Icon, PageHead } from './components/ui'
import { useLang, useProfile, useStore } from './lib/store'
import { courseFor, activeWeak, lessonText } from './lib/coach'
import { firstOpenLesson, lessonStatus, wordTargets, wordsOn } from './lib/unlock'
import { LangToggle, langName, useBank, type Starter } from './pages'

type State = 'done' | 'now' | 'next'
type UI = 'en' | 'hi'
const UI_KEY = 'tbk-guide-lang'
const langNameHi = (l: string) => l === 'hi' ? 'हिंदी (कृतिदेव)' : l === 'rg' ? 'हिंदी (रेमिंग्टन गेल)' : 'अंग्रेज़ी'
const num = (n: number) => n.toLocaleString('en-IN')

/** "How to start": the order to learn in — first every lesson, then mistakes, passages, timed tests, CTSP — with the
 *  student's own progress on each step and a button to go there. In English or Hindi (हिंदी). */
export function Guide({ start, go }: { start: Starter; go: (t: string) => void }) {
  const [ui, setUiState] = useState<UI>(() => { try { return localStorage.getItem(UI_KEY) === 'hi' ? 'hi' : 'en' } catch { return 'en' } })
  const setUi = (u: UI) => { setUiState(u); try { localStorage.setItem(UI_KEY, u) } catch { /* ignore */ } }
  const H = ui === 'hi'
  const t = (en: ReactNode, hi: ReactNode) => H ? hi : en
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
  const kb = langName(lang), kbHi = langNameHi(lang)

  const steps: { icon: string; tone: string; title: string; sub: string; state: State; body: ReactNode; status?: string; action?: ReactNode }[] = [
    {
      icon: 'settings', tone: 'blue', state: p.results.length ? 'done' : 'now',
      title: t('Get ready', 'तैयारी') as string, sub: t('बैठने का तरीका, उंगलियाँ और भाषा', 'How to sit, fingers and keyboard') as string,
      body: H ? <ul>
        <li>सीधे बैठें, स्क्रीन आँखों के सामने रखें, कलाई थोड़ी ऊपर रखें — मेज़ पर टिकाकर नहीं।</li>
        <li>उंगलियाँ <b>होम रो</b> पर रखें: बायाँ हाथ <b>A S D F</b> पर, दायाँ हाथ <b>J K L ;</b> पर। F और J पर छोटे उभार होते हैं — बिना देखे जगह पहचानने के लिए।</li>
        <li>वही कीबोर्ड चुनें जो आपकी परीक्षा में है: हिंदी के लिए <b>कृतिदेव</b> या <b>रेमिंग्टन गेल</b>, या <b>अंग्रेज़ी</b>। हिंदी में एक ही लेआउट पर टिके रहें — दोनों को मिलाएँ नहीं।</li>
        {lang === 'hi' && <li>कृतिदेव के लिए इस कंप्यूटर में Kruti Dev 010 फ़ॉन्ट होना चाहिए। अगर हिंदी अंग्रेज़ी अक्षरों जैसी दिखे, तो ऊपर की पीली पट्टी से फ़ॉन्ट लोड करें।</li>}
      </ul> : <ul>
        <li>Sit straight, screen at eye level, wrists slightly up — not resting on the table.</li>
        <li>Fingers on the <b>home row</b>: left hand on <b>A S D F</b>, right hand on <b>J K L ;</b>. Feel the small bumps on F and J — that is how you find your place without looking.</li>
        <li>Pick the keyboard your exam uses: <b>Kruti Dev</b> or <b>Remington Gail</b> for Hindi, or <b>English</b>. Stay with one Hindi layout — do not mix them.</li>
        {lang === 'hi' && <li>Kruti Dev needs the Kruti Dev 010 font on this computer. If Hindi looks like English letters, load the font from the yellow bar at the top.</li>}
      </ul>,
    },
    {
      icon: 'lessons', tone: 'violet', state: allLessons ? 'done' : 'now',
      title: t('Finish all the lessons first', 'पहले सारे पाठ पूरे करें') as string, sub: t('पहले सारे पाठ पूरे करें — एक-एक करके', 'One by one, in order') as string,
      status: H ? `${kbHi} में ${course.length} में से ${passed} पाठ पास` : `${passed} of ${course.length} lessons passed in ${kb}`,
      body: H ? <ul>
        <li>पाठ एक-एक कुंजी से आगे बढ़ते हैं: F J → होम रो → ऊपर की रो → नीचे की रो → Shift → अंक → पूरा कीबोर्ड। <b>इन्हें क्रम से करें</b> — हर पाठ पिछले पाठ पर बना है।</li>
        <li>हर पाठ लगभग 200 शब्दों का है। <b>पूरा पाठ</b> टाइप करें — बीच में Submit करने पर वह गिना नहीं जाता।</li>
        {!unlockAll && <li>अगला पाठ खोलने के लिए <b>{acc}% शुद्धता</b>{wpm ? <> और <b>{wpm} WPM</b></> : null}{lessonWords ? <> और उस पाठ में <b>{num(lessonWords)} सही शब्दों</b> का अभ्यास</> : null}{rule?.passageId ? ', साथ में करन सर का दिया हुआ अनुच्छेद' : ''} चाहिए।</li>}
        <li>धीरे चलें। पाठों में <b>गति नहीं, शुद्धता ज़रूरी है</b>। कभी नीचे कुंजियों को न देखें — स्क्रीन पर बना कीबोर्ड देखें।</li>
        <li>लक्ष्य पूरा नहीं हुआ? <b>Retry</b> दबाएँ। पास किया हुआ पाठ हमेशा खुला रहता है।</li>
      </ul> : <ul>
        <li>The lessons go key by key: F J → home row → top row → bottom row → Shift → numbers → full keyboard. <b>Do them in order</b> — each one builds on the last.</li>
        <li>Each lesson is about 200 words long. Type the <b>whole lesson</b> — Submit early and it does not count.</li>
        {!unlockAll && <li>To unlock the next lesson you need <b>{acc}% accuracy</b>{wpm ? <> and <b>{wpm} WPM</b></> : null}{lessonWords ? <> and <b>{num(lessonWords)} correct words</b> of practice in that lesson</> : null}{rule?.passageId ? ', plus the passage Karan has set' : ''}.</li>}
        <li>Go slow. In lessons <b>accuracy matters, not speed</b>. Never look down at the keys — use the keyboard picture on the screen.</li>
        <li>Missed the target? Press <b>Retry</b>. A passed lesson stays open for good.</li>
      </ul>,
      action: allLessons ? <button className="btn" onClick={() => go('lessons')}><Icon name="lessons" size={13} />{t('See lessons', 'पाठ देखें')}</button>
        : <button className="btn primary" onClick={startLesson}><Icon name="play" size={13} />{H ? `पाठ ${open + 1} शुरू करें — ${course[open].name}` : `Continue: Lesson ${open + 1} — ${course[open].name}`}</button>,
    },
    {
      icon: 'mistakes', tone: 'red', state: allLessons ? (weak ? 'now' : 'done') : 'next',
      title: t('Fix your mistakes', 'अपनी गलतियाँ सुधारें') as string, sub: t('गलत शब्दों का अभ्यास', 'Practise your wrong words') as string,
      status: H ? (weak ? `${weak} शब्द सुधारने हैं` : 'अभी कोई कमज़ोर शब्द नहीं') : (weak ? `${weak} words to fix` : 'No weak words right now'),
      body: H ? <ul>
        <li>आपका हर गलत शब्द सेव होता है। <b>My mistakes</b> उन शब्दों और सबसे ज़्यादा छूटने वाली कुंजियों से छोटा अभ्यास बनाता है।</li>
        <li>हर टेस्ट के बाद इसे करें: 5 मिनट गलतियाँ सुधारना एक और लंबे टेस्ट से ज़्यादा फ़ायदा देता है।</li>
        <li>कोई शब्द लगातार 3 बार सही टाइप करने पर सूची से हट जाता है।</li>
      </ul> : <ul>
        <li>Every word you type wrong is saved. <b>My mistakes</b> builds a short drill from those words and the keys you miss most.</li>
        <li>Do it after every test: 5 minutes of fixing mistakes helps more than one more long test.</li>
        <li>A word leaves the list after you type it right 3 times in a row.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('mistakes')}><Icon name="mistakes" size={13} />My mistakes</button>,
    },
    {
      icon: 'library', tone: 'teal', state: after(passagesDone),
      title: t('Practise full passages', 'पूरे अनुच्छेद टाइप करें') as string, sub: t('पूरे अनुच्छेद टाइप करें — किताब से भी', 'On screen, then from the book') as string,
      body: H ? <ul>
        <li><b>Passages</b> खोलें और <b>learning mode</b> में टाइप करें (कोई समय नहीं, गलत शब्द रंग से दिखते हैं), जब तक कम गलतियों के साथ पूरा अनुच्छेद न कर लें।</li>
        <li>फिर <b>किताब से टाइप करें</b>: स्क्रीन पर अनुच्छेद छिपा दें और छपे हुए पेज से पढ़कर टाइप करें — जैसे परीक्षा हॉल में।</li>
      </ul> : <ul>
        <li>Open <b>Passages</b> and type in <b>learning mode</b> (no timer, wrong words light up) until you can finish a passage with few mistakes.</li>
        <li>Then <b>type from the book</b>: hide the passage on screen and read from the printed page, like in the exam hall.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('library')}><Icon name="book" size={13} />{t('Passages', 'अनुच्छेद')}</button>,
    },
    {
      icon: 'practice', tone: 'orange', state: after(examsDone >= 5),
      title: t('Take timed exam tests', 'समय वाला टेस्ट दें') as string, sub: t('समय वाला टेस्ट — परीक्षा जैसा', 'Just like the real exam') as string,
      status: examsDone ? (H ? `${examsDone} परीक्षा टेस्ट हो चुके` : `${examsDone} exam test${examsDone > 1 ? 's' : ''} done`) : undefined,
      body: H ? <ul>
        <li><b>Test</b> में जाकर <b>{mins} मिनट का परीक्षा टेस्ट</b> दें — बिल्कुल असली परीक्षा जैसा।{cls?.noBackspaceInExam ? ' परीक्षा टेस्ट में Backspace बंद है।' : ''}</li>
        <li>आपका लक्ष्य <b>{target} WPM</b> और <b>90% से ज़्यादा शुद्धता</b> है। रोज़ अभ्यास से गति अपने आप बढ़ती है — गति के लिए शुद्धता कभी न छोड़ें।</li>
        <li>हर टेस्ट के बाद <b>जाँचा हुआ पाठ</b> देखें: हरा सही, लाल गलत, नारंगी छूटा हुआ, बैंगनी फ़ालतू।</li>
      </ul> : <ul>
        <li>Go to <b>Test</b> and take a <b>{mins}-minute exam test</b>, just like the real exam.{cls?.noBackspaceInExam ? ' Backspace is off in exam tests.' : ''}</li>
        <li>Your target is <b>{target} WPM</b> with <b>90%+ accuracy</b>. Speed comes by itself with daily practice — never trade accuracy for speed.</li>
        <li>After each test, look at the <b>checked text</b>: green correct, red wrong, orange missed, purple extra.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('practice')}><Icon name="practice" size={13} />{t('Take a test', 'टेस्ट दें')}</button>,
    },
    {
      icon: 'ctsp', tone: 'blue', state: after(ctspDone),
      title: t('CTSP practice (if your exam has it)', 'CTSP अभ्यास (अगर आपकी परीक्षा में है)') as string, sub: t('छपे हुए पेपर से टाइपिंग', 'Typing from a printed paper') as string,
      body: H ? <ul>
        <li>करन सर आपको छपा हुआ पेपर देंगे; आपको उसे 15 मिनट में स्क्रीन पर टाइप करना है। वेबसाइट सही <b>की-डिप्रेशन प्रति घंटा (KDPH)</b> गिनती है।</li>
        <li>5,000 के स्तर से शुरू करें, फिर 8,000 और 10,000। पास होने के लिए स्तर का 75% चाहिए।</li>
      </ul> : <ul>
        <li>Karan gives you a printed paper; you type it on the screen in 15 minutes. The site counts correct <b>key depressions per hour (KDPH)</b>.</li>
        <li>Start with level 5,000, then 8,000 and 10,000. Pass mark is 75% of the level.</li>
      </ul>,
      action: <button className="btn" onClick={() => go('ctsp')}><Icon name="ctsp" size={13} />CTSP</button>,
    },
  ]
  const today = wordsOn(p)
  const tag = (s: State) => s === 'done' ? t('Done', 'पूरा') : s === 'now' ? t('Do this now', 'अभी यह करें') : t('After the lessons', 'पाठों के बाद')
  return (
    <div className={`page guide ${H ? 'guide-hi' : ''}`} lang={H ? 'hi' : 'en'}>
      <PageHead title={H ? 'शुरुआत कैसे करें' : 'How to start'} icon="guide" tone="violet"
        sub={H ? 'सीखने का सही क्रम। ऊपर से नीचे तक चरण पूरे करें — बाकी सब से पहले सारे पाठ पूरे करें।' : 'The order to learn in. Follow the steps from top to bottom — finish all the lessons before the rest.'} />
      <div className="row gap wrap between">
        <LangToggle lang={lang} set={setLang} />
        <div className="seg guide-ui" role="group" aria-label="Instructions language">
          <button className={!H ? 'on' : ''} onClick={() => setUi('en')}>English</button>
          <button className={H ? 'on' : ''} onClick={() => setUi('hi')}>हिंदी</button>
        </div>
      </div>
      <ol className="roadmap">
        {steps.map((s, i) => (
          <li key={i} className={`rm-step rm-${s.state}`}>
            <span className={`rm-no tone-${s.tone}`}>{s.state === 'done' ? <Icon name="check" size={15} /> : i + 1}</span>
            <div className="rm-card">
              <div className="rm-head">
                <div><h2>{s.title}</h2><span className="rm-hi">{s.sub}</span></div>
                <span className={`rm-tag ${s.state}`}>{tag(s.state)}</span>
              </div>
              {s.status && <p className="rm-status"><Icon name="info" size={12} /> {s.status}</p>}
              <div className="rm-body">{s.body}</div>
              {s.action && <div className="row gap wrap">{s.action}</div>}
            </div>
          </li>))}
      </ol>

      <div className="guide-grid">
        <div className="panel">
          <h2 className="h-sub"><Icon name="calendar" size={16} />{t('A good daily routine (about 40 minutes)', 'रोज़ का अच्छा अभ्यास (लगभग 40 मिनट)')}</h2>
          {H ? <ol className="routine">
            <li><b>5 मिनट</b> — वार्म-अप: एक आसान पाठ या रिपीट ड्रिल।</li>
            <li><b>15 मिनट</b> — {allLessons ? 'learning mode में या किताब से एक अनुच्छेद' : 'आपका अगला पाठ'}।</li>
            <li><b>{Math.min(15, mins)} मिनट</b> — {allLessons ? 'एक समय वाला परीक्षा टेस्ट' : 'पाठ दोहराएँ जब तक पास न हो जाए'}।</li>
            <li><b>5 मिनट</b> — My mistakes अभ्यास।</li>
            <li><b>2 मिनट</b> — Progress देखें: क्या शुद्धता बढ़ रही है?</li>
          </ol> : <ol className="routine">
            <li><b>5 min</b> — warm up: one easy lesson or the repeat drill.</li>
            <li><b>15 min</b> — {allLessons ? 'a passage in learning mode, or from the book' : 'your next lesson'}.</li>
            <li><b>{Math.min(15, mins)} min</b> — {allLessons ? 'one timed exam test' : 'repeat the lesson until you pass it'}.</li>
            <li><b>5 min</b> — My mistakes drill.</li>
            <li><b>2 min</b> — check Progress: is accuracy going up?</li>
          </ol>}
          {dailyWords > 0 && <p className="muted small"><Icon name="target" size={12} /> {H
            ? <>करन सर का रोज़ का लक्ष्य: <b>{num(dailyWords)} सही शब्द</b> — आज आपके {num(today)} हुए हैं।</>
            : <>Karan's daily target: <b>{num(dailyWords)} correct words</b> — today you have {num(today)}.</>}</p>}
          <p className="muted small">{t('Practise every day — 30 minutes daily is better than 3 hours once a week.', 'रोज़ अभ्यास करें — हफ़्ते में एक बार 3 घंटे से रोज़ 30 मिनट बेहतर है।')}</p>
        </div>
        <div className="panel">
          <h2 className="h-sub"><Icon name="ok" size={16} />{t("Do and don't", 'क्या करें, क्या न करें')}</h2>
          {H ? <ul className="dodont">
            <li className="do">नज़र पाठ पर रखें, हाथों पर नहीं।</li>
            <li className="do">हर कुंजी के लिए सही उंगली इस्तेमाल करें, चाहे शुरू में धीमा लगे।</li>
            <li className="do">स्पेस अँगूठे से दबाएँ और एक जैसी लय में टाइप करें।</li>
            <li className="dont">90% शुद्धता से पहले गति के पीछे न भागें।</li>
            <li className="dont">कोई पाठ न छोड़ें — छूटी कमी बाद में गलतियों में दिखती है।</li>
            <li className="dont">कलाई में दर्द हो तो टाइप न करें — रुकें, स्ट्रेच करें, आराम करें।</li>
          </ul> : <ul className="dodont">
            <li className="do">Keep your eyes on the text, not on your hands.</li>
            <li className="do">Use the right finger for every key, even when it feels slow.</li>
            <li className="do">Press space with your thumb, and keep a steady rhythm.</li>
            <li className="dont">Don't chase speed before 90% accuracy.</li>
            <li className="dont">Don't skip lessons — gaps show up later as mistakes.</li>
            <li className="dont">Don't type with sore wrists — stop, stretch, rest.</li>
          </ul>}
        </div>
      </div>
    </div>
  )
}
