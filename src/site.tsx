import { useEffect, useState } from 'react'
import { useSiteInfo, login, useCloud, type SiteInfo } from './lib/cloud'
import { Icon } from './components/ui'
import { batchesOf, batchLabel, batchCounts } from './lib/safe'
import './site.css'

export type SitePage = 'home' | 'about' | 'login' | 'admin'
export const BRAND = 'Karan Typing & Computer Institute'
/** Free photos from Unsplash (Unsplash License — free for commercial use) */
const IMG = {"hero": "https://images.unsplash.com/photo-1759662011366-8a743eae9649?auto=format&fit=crop&w=1920&q=70", "lab": "https://images.unsplash.com/photo-1569653402334-2e98fbaa80ee?auto=format&fit=crop&w=1920&q=70", "hand": "https://images.unsplash.com/photo-1772115428479-9045bc0c2a3d?auto=format&fit=crop&w=1600&q=70"}
const DEF: Record<string, string> = { hero: IMG.hero, lab: IMG.lab, students: IMG.hand, login: IMG.hero, about: IMG.lab }
/** Karan's own photo for a slot (Admin → Photos), else the default one. */
const ph = (info: SiteInfo, slot: 'hero' | 'lab' | 'students' | 'login' | 'about') => info.photos?.[slot] || DEF[slot]
export const DEFAULT_TIMINGS = '9 AM – 8 PM'
const bg = (u: string) => ({ ['--s-img' as string]: `url("${u}")` }) as React.CSSProperties

export const COURSES = [
  { key: 'kruti', icon: 'keyboard', tone: 'brand', mark: 'क', level: 'Beginner → Exam speed', popular: true, title: 'Hindi Typing — Kruti Dev', hi: 'हिंदी टाइपिंग (कृतिदेव 010)',
    desc: 'The Hindi font used in Chhattisgarh government typing tests, on the Remington keyboard.',
    learn: ['Home row F–J to the full keyboard', 'Matras, half letters and symbols', 'Book passages & timed tests'], tags: ['CG govt jobs', 'CTSP', 'Vyapam'] },
  { key: 'remington', icon: 'keyboard', tone: 'teal', mark: 'ह', level: 'Beginner → Exam speed', title: 'Hindi Typing — Remington Gail', hi: 'हिंदी यूनिकोड टाइपिंग (मंगल)',
    desc: 'Unicode Hindi with the typewriter layout — the Hindi used in CPCT, court and office work.',
    learn: ['Same keyboard as Kruti Dev', 'Unicode (Mangal) text', 'CPCT-style timed tests'], tags: ['CPCT', 'Court', 'Office'] },
  { key: 'english', icon: 'font', tone: 'violet', mark: 'A', level: 'Beginner → 40 WPM', title: 'English Typing', hi: 'अंग्रेज़ी टाइपिंग',
    desc: 'Correct finger placement first, then speed with high accuracy.',
    learn: ['Touch typing without looking', 'Capitals, numbers & punctuation', 'Speed building to 30–40+ WPM'], tags: ['SSC', 'Bank', 'Data entry'] },
  { key: 'ctsp', icon: 'ctsp', tone: 'orange', mark: '15′', level: 'For exam candidates', title: 'CTSP Exam Preparation', hi: 'सीटीएसपी परीक्षा तैयारी',
    desc: 'Printed-paper tests at 5,000, 8,000 and 10,000 key depressions per hour, checked like the real exam.',
    learn: ['15-minute paper-to-screen tests', 'Key depressions & 75% pass rule', 'Mistake review after every test'], tags: ['Mock tests', 'Printed papers'] },
  { key: 'computer', icon: 'laptop', tone: 'pink', mark: '⌘', level: 'Complete beginners', title: 'Basic Computer Course', hi: 'बेसिक कंप्यूटर कोर्स',
    desc: 'Everyday computer skills for any job — and to do your own online work.',
    learn: ['Windows, files & folders', 'MS Word & Excel basics', 'Internet, email & online forms'], tags: ['MS Office', 'Internet'] },
] as const

const DEFAULT_SERVICES = `Online forms for government jobs and exams (CG Vyapam, CGPSC and more)
Admit card and result download
Income, caste and residence certificate applications
Print, scan, photocopy and lamination`

const waLink = (n?: string, msg = 'Hello, I want to know about typing classes at Karan Typing & Computer Institute.') =>
  n ? `https://wa.me/${n.replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(msg)}` : ''
const telLink = (n?: string) => n ? `tel:${n.replace(/[^\d+]/g, '')}` : ''

function Contact({ info, compact }: { info: SiteInfo; compact?: boolean }) {
  const has = info.phone || info.whatsapp || info.address || info.email
  if (!has) return <div className="s-contact"><div className="s-ci"><span className="s-ci-ic"><Icon name="clock" size={16} /></span><div><b>Timings</b><p style={{ whiteSpace: 'pre-line' }}>{info.timings || DEFAULT_TIMINGS}</p></div></div>
    <p className="s-muted" style={{ alignSelf: 'center' }}>Address and phone number will be here soon. Classes start in January.</p></div>
  return (
    <div className={`s-contact ${compact ? 'compact' : ''}`}>
      {info.address && <div className="s-ci"><span className="s-ci-ic"><Icon name="pin" size={16} /></span><div><b>Address</b><p>{info.address}</p>{info.mapUrl && <a href={info.mapUrl} target="_blank" rel="noreferrer">Open in Google Maps <Icon name="arrow" size={11} /></a>}</div></div>}
      <div className="s-ci"><span className="s-ci-ic"><Icon name="clock" size={16} /></span><div><b>Timings</b><p style={{ whiteSpace: 'pre-line' }}>{info.timings || DEFAULT_TIMINGS}</p></div></div>
      {info.phone && <div className="s-ci"><span className="s-ci-ic"><Icon name="phone" size={16} /></span><div><b>Phone</b><p><a href={telLink(info.phone)}>{info.phone}</a></p></div></div>}
      {info.whatsapp && <div className="s-ci"><span className="s-ci-ic wa"><Icon name="whatsapp" size={17} /></span><div><b>WhatsApp</b><p><a href={waLink(info.whatsapp)} target="_blank" rel="noreferrer">{info.whatsapp}</a></p></div></div>}
      {info.email && <div className="s-ci"><span className="s-ci-ic"><Icon name="mail" size={16} /></span><div><b>Email</b><p><a href={`mailto:${info.email}`}>{info.email}</a></p></div></div>}
    </div>
  )
}

function CtaButtons({ info, go }: { info: SiteInfo; go: (p: SitePage) => void }) {
  return (
    <div className="s-ctas">
      {info.whatsapp
        ? <a className="s-btn primary" href={waLink(info.whatsapp)} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={16} />Ask on WhatsApp</a>
        : info.phone ? <a className="s-btn primary" href={telLink(info.phone)}><Icon name="phone" size={15} />Call now</a>
          : <a className="s-btn primary" href="#courses" onClick={e => { e.preventDefault(); document.getElementById('courses')?.scrollIntoView({ behavior: 'smooth' }) }}><Icon name="grad" size={15} />See courses</a>}
      <button className="s-btn" onClick={() => go('login')}><Icon name="login" size={15} />Student login</button>
    </div>
  )
}

function Batches({ info }: { info: SiteInfo }) {
  const list = batchesOf(info)
  const [counts, setCounts] = useState<Record<string, number> | null>(null)
  useEffect(() => { if (list.length) batchCounts().then(setCounts).catch(() => setCounts({})) }, [list.length])
  if (!list.length) return null
  return (
    <section className="s-sec" id="batches">
      <div className="s-head"><span className="s-kicker">Batch timings</span><h2>Pick a time that suits you</h2><p>Classes run {info.timings || DEFAULT_TIMINGS}. Each batch is 1 to 2 hours, with a computer for every student.</p></div>
      <div className="s-batches">
        {list.map(b => { const n = counts?.[b.name] ?? 0; const left = Math.max(0, b.seats - n); const full = counts && left === 0; return (
          <div key={b.id} className={`s-batch ${full ? 'full' : ''}`}>
            <div className="s-b-time"><Icon name="clock" size={15} /><b>{batchLabel(b)}</b></div>
            <span className="s-b-len">{b.minutes === 60 ? '1 hour' : b.minutes === 90 ? '1½ hours' : '2 hours'} · {b.days}</span>
            <span className="s-b-course">{b.course}</span>
            <span className={`s-b-seats ${full ? 'full' : left <= 3 ? 'few' : ''}`}>{counts === null ? '…' : full ? 'Full — ask for waiting list' : left <= 3 ? `Only ${left} seat${left > 1 ? 's' : ''} left` : `${left} seats available`}</span>
          </div>) })}
      </div>
    </section>
  )
}

function Gallery({ info }: { info: SiteInfo }) {
  const g = info.gallery ?? []
  const [open, setOpen] = useState<number | null>(null)
  useEffect(() => {
    if (open === null) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); if (e.key === 'ArrowRight') setOpen(i => i === null ? i : (i + 1) % g.length); if (e.key === 'ArrowLeft') setOpen(i => i === null ? i : (i - 1 + g.length) % g.length) }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [open, g.length])
  if (!g.length) return null
  return (
    <section className="s-sec" id="gallery">
      <div className="s-head"><span className="s-kicker">Gallery</span><h2>Our institute</h2></div>
      <div className={`s-gallery n${Math.min(g.length, 4)}`}>
        {g.map((u, i) => <button key={u} className="s-g-item" style={{ backgroundImage: `url("${u}")` }} onClick={() => setOpen(i)} aria-label={`Open photo ${i + 1}`} />)}
      </div>
      {open !== null && <div className="s-lightbox" onClick={() => setOpen(null)} role="dialog" aria-label="Photo">
        <img src={g[open]} alt="" onClick={e => e.stopPropagation()} />
        <button className="s-lb-close" aria-label="Close"><Icon name="close" size={18} /></button>
        {g.length > 1 && <><button className="s-lb-nav l" aria-label="Previous" onClick={e => { e.stopPropagation(); setOpen((open - 1 + g.length) % g.length) }}><Icon name="back" size={16} /></button>
          <button className="s-lb-nav r" aria-label="Next" onClick={e => { e.stopPropagation(); setOpen((open + 1) % g.length) }}><Icon name="next" size={16} /></button></>}
      </div>}
    </section>
  )
}

function Home({ info, go }: { info: SiteInfo; go: (p: SitePage) => void }) {
  const courses = COURSES.filter(c => info.courses?.[c.key]?.show !== false)
  const services = (info.services ?? DEFAULT_SERVICES).split('\n').map(s => s.trim()).filter(Boolean)
  return <>
    <div className="s-hero-band" style={bg(ph(info, 'hero'))}>
    <section className="s-hero">
      <div className="s-hero-text">
        <span className="s-pill"><span className="dot" />{info.notice || 'Admissions open · New batch from January 2027'}</span>
        <h1>Hindi &amp; English typing,<br /><span className="grad">the exam-ready way.</span></h1>
        <p className="s-lead">Kruti Dev, Remington Gail and English typing for CTSP, CPCT and government jobs — taught in class, practised at home on our own website, every mistake checked.</p>
        <CtaButtons info={info} go={go} />
        <div className="s-hero-points">
          <span><Icon name="tick" size={14} />Computer for every student</span>
          <span><Icon name="tick" size={14} />Online practice login for every student</span>
          <span><Icon name="tick" size={14} />Hindi &amp; English medium</span>
        </div>
      </div>
      <div className="s-hero-art" aria-hidden="true">
        <div className="s-window">
          <div className="s-win-bar"><i /><i /><i /><span>CTSP practice · paper H5-5719</span></div>
          <div className="s-win-body">
            <p className="kd s-kd">Hkkjr ,d fo'kky ns'k gS A ;gk¡ vusd Hkk"kk,¡ cksyh tkrh gSa A</p>
            <p className="s-typed"><span className="ok">भारत एक विशाल देश है।</span> <span className="ok">यहाँ अनेक</span> <span className="bad">भाषाए</span><span className="caret" /></p>
            <div className="s-bars"><span style={{ width: '82%' }} /></div>
            <div className="s-win-stats"><b>1,368</b> correct keys <em>of 1,250 needed</em></div>
          </div>
        </div>
        <div className="s-float f1"><Icon name="target" size={14} /><b>98%</b> accuracy</div>
        <div className="s-float f2"><Icon name="bolt" size={14} /><b>42</b> WPM</div>
        <div className="s-float f3"><Icon name="trophy" size={14} />CTSP <b>Pass</b></div>
        <img className="s-hero-logo" src="/brand/key128.png" alt="" />
      </div>
    </section>
    </div>

    <section className="s-strip">
      <div><b>3</b><span>keyboards — Kruti Dev, Remington, English</span></div>
      <div><b>80+</b><span>book passages to practise</span></div>
      <div><b>15 min</b><span>CTSP mock tests on printed paper</span></div>
      <div><b>24×7</b><span>practice from home on our website</span></div>
    </section>

    <section className="s-sec" id="courses">
      <div className="s-head"><span className="s-kicker">Courses</span><h2>What you can learn</h2><p>Choose one course or combine them. Every course has daily practice and regular tests.</p></div>
      <div className="s-courses">
        {courses.map(c => { const ci = info.courses?.[c.key]; const ask = waLink(info.whatsapp, `Hello, I want to know about the ${c.title} course (fees and timings).`); return (
          <article key={c.key} className={`s-course s-tone-${c.tone}`}>
            {'popular' in c && c.popular && <span className="s-ribbon"><Icon name="star" size={11} />Most popular</span>}
            <div className="s-c-head">
              <span className="s-c-mark" aria-hidden="true">{c.mark}</span>
              <span className="s-c-ic"><Icon name={c.icon} size={22} /></span>
              <span className="s-c-level">{c.level}</span>
            </div>
            <div className="s-c-body">
              <h3>{c.title}</h3><p className="s-hi">{c.hi}</p>
              <p className="s-c-desc">{c.desc}</p>
              <ul className="s-learn">{c.learn.map(l => <li key={l}><Icon name="tick" size={13} />{l}</li>)}</ul>
              <div className="s-tags">{c.tags.map(t => <span key={t}>{t}</span>)}</div>
            </div>
            <div className="s-c-foot">
              <div className="s-c-meta">
                <span><Icon name="clock" size={12} />{ci?.duration || 'Flexible batches'}</span>
                <b>{ci?.fee || <em>Ask for fees</em>}</b>
              </div>
              {ask ? <a className="s-c-btn" href={ask} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={14} />Enquire</a>
                : <a className="s-c-btn" href="#contact" onClick={e => { e.preventDefault(); document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' }) }}><Icon name="arrow" size={12} />Enquire</a>}
            </div>
          </article>) })}
        <article className={`s-course s-course-help span-${3 - (courses.length % 3)}`}>
          <div className="s-c-body">
            <span className="s-help-ic"><Icon name="grad" size={24} /></span>
            <h3>Not sure which course?</h3>
            <p className="s-c-desc">Tell us the exam or job you are preparing for — we will suggest the right course and batch, and show you the lab.</p>
            <ul className="s-learn light">
              <li><Icon name="tick" size={13} />Free counselling</li>
              <li><Icon name="tick" size={13} />Combine Hindi + English</li>
              <li><Icon name="tick" size={13} />Batches from 9 AM to 8 PM</li>
            </ul>
          </div>
          <div className="s-c-foot">
            {info.whatsapp ? <a className="s-c-btn white" href={waLink(info.whatsapp, 'Hello, which typing course should I join?')} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={14} />Ask on WhatsApp</a>
              : info.phone ? <a className="s-c-btn white" href={telLink(info.phone)}><Icon name="phone" size={13} />Call us</a>
                : <a className="s-c-btn white" href="#contact" onClick={e => { e.preventDefault(); document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' }) }}><Icon name="pin" size={13} />Visit us</a>}
          </div>
        </article>
      </div>
    </section>

    <Batches info={info} />

    <section className="s-sec s-how">
      <div className="s-photo-banner" style={bg(ph(info, 'lab'))}><div><span className="s-kicker light">Our lab</span><h3>A computer for every student, guided practice every day</h3></div></div>
      <div className="s-head"><span className="s-kicker">How we teach</span><h2>Accuracy first, speed follows</h2></div>
      <div className="s-steps">
        <div><span>1</span><h3>Right fingers from day one</h3><p>Lessons start with F and J and add a few keys at a time, so you never learn bad habits.</p></div>
        <div><span>2</span><h3>Practice at home too</h3><p>Every student gets a login to our typing website — lessons, book passages and tests on any computer.</p></div>
        <div><span>3</span><h3>Every mistake checked</h3><p>The website marks each wrong, missed or extra word and builds a drill from your own mistakes.</p></div>
        <div><span>4</span><h3>Real exam practice</h3><p>Timed CTSP-style tests from printed papers, scored in key depressions just like the real exam.</p></div>
      </div>
    </section>

    <section className="s-sec s-split">
      <div className="s-head left"><span className="s-kicker">Online services</span><h2>Forms &amp; online work, done right</h2><p>Our counter also helps with online applications — no running around, no wrong entries.</p></div>
      <ul className="s-services">{services.map(s => <li key={s}><Icon name="form" size={15} />{s}</li>)}</ul>
    </section>

    <section className="s-sec s-practice">
      <div className="s-practice-in" style={bg(ph(info, 'students'))}>
        <div><span className="s-kicker light">For our students</span><h2>Practise at home on your own login</h2>
          <p>Every student of the institute gets a username and password for our typing website — lessons, tests, CTSP papers and progress, saved online.</p></div>
        <div className="s-ctas"><button className="s-btn white" onClick={() => go('login')}><Icon name="login" size={14} />Student login</button>{info.whatsapp && <a className="s-btn ghost-w" href={waLink(info.whatsapp, 'Hello, I want to join Karan Typing & Computer Institute.')} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={15} />Join the institute</a>}</div>
      </div>
    </section>

    <Gallery info={info} />

    <section className="s-sec" id="contact">
      <div className="s-head"><span className="s-kicker">Visit us</span><h2>Contact &amp; timings</h2></div>
      <div className="s-contact-card"><Contact info={info} /><CtaButtons info={info} go={go} /></div>
    </section>
  </>
}

function About({ info, go }: { info: SiteInfo; go: (p: SitePage) => void }) {
  return <>
    <div className="s-page-band" style={bg(ph(info, 'about'))}>
    <section className="s-page-hero">
      <span className="s-kicker">About us</span>
      <h1>{BRAND}</h1>
      <p className="s-lead">{info.about || 'A small, focused institute for Hindi and English typing and basic computer skills — built to help students clear typing tests for government jobs.'}</p>
    </section>
    </div>
    <section className="s-sec s-about">
      <div className="s-about-card">
        <img src="/brand/key128.png" alt="" />
        <div><h2>From Karan</h2>
          <p style={{ whiteSpace: 'pre-line' }}>{info.aboutKaran || `Typing tests decide many government jobs — but most students only practise speed and lose marks on small mistakes. I started this institute to teach typing properly: correct fingers, Kruti Dev and Remington keyboards, and real exam practice.

I also built our own typing website so every student can practise at home and see exactly where they go wrong.`}</p>
          <p className="s-sign">— Karan</p></div>
      </div>
      <div className="s-values">
        <div><Icon name="target" size={18} /><h3>Accuracy first</h3><p>Typing tests count correct work. We train you to be careful before fast.</p></div>
        <div><Icon name="teach" size={18} /><h3>Personal attention</h3><p>Small batches, so every student's progress is watched and corrected.</p></div>
        <div><Icon name="homepc" size={18} /><h3>Practice anywhere</h3><p>Your own login to our website — practise at home, results saved online.</p></div>
        <div><Icon name="award" size={18} /><h3>Exam focused</h3><p>CTSP, CPCT and Vyapam typing patterns, timed and checked like the real test.</p></div>
      </div>
    </section>
    <Gallery info={info} />
    <section className="s-sec">
      <div className="s-head"><span className="s-kicker">Questions</span><h2>Good to know</h2></div>
      <div className="s-faq">
        <details><summary>Do I need my own computer?</summary><p>No. Practice computers are available at the institute. If you have a computer or laptop at home, you can also practise on our website.</p></details>
        <details><summary>I have never typed before. Can I join?</summary><p>Yes. Lessons start from the home keys (F and J) and go step by step.</p></details>
        <details><summary>Which Hindi typing should I learn — Kruti Dev or Remington Gail?</summary><p>For most Chhattisgarh government typing tests (including CTSP) learn Kruti Dev. For CPCT and Unicode office work, Remington Gail. Both use the same typewriter keyboard, so learning one helps the other.</p></details>
        <details><summary>How long does it take?</summary><p>With daily practice most students are comfortable in 2–3 months; reaching exam speed depends on regular practice.</p></details>
        <details><summary>What are the fees and timings?</summary><p>Classes run {info.timings || DEFAULT_TIMINGS}, in batches of 1 to 2 hours. Contact us for the current fees and free seats.</p></details>
      </div>
    </section>
    <section className="s-sec" id="contact">
      <div className="s-contact-card"><Contact info={info} /><CtaButtons info={info} go={go} /></div>
    </section>
  </>
}

function LoginPage({ onDone, info, go }: { onDone: () => void; info: SiteInfo; go: (p: SitePage) => void }) {
  const err0 = useCloud().error
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [show, setShow] = useState(false)
  const [caps, setCaps] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(err0)
  const [touched, setTouched] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setTouched(true); setErr('')
    if (!u.trim() || !p) { setErr(!u.trim() ? 'Enter your username.' : 'Enter your password.'); return }
    setBusy(true)
    try { await login(u, p, 'student'); onDone() } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState?.('CapsLock') ?? false)
  const forgot = waLink(info.whatsapp, `Hello Karan, I forgot my typing website password. My username is: ${u || '…'}`)
  return (
    <section className="lg">
      <aside className="lg-art" style={bg(ph(info, 'login'))}>
        <div className="lg-art-top">
          <img src="/brand/key128.png" alt="" />
          <div><b>KARAN</b><small>Typing &amp; Computer Institute</small></div>
        </div>
        <div className="lg-art-mid">
          <span className="lg-chip"><span className="dot" />Student portal · छात्र लॉगिन</span>
          <h2>Practise every day.<br /><span>See every mistake.</span></h2>
          <p>Your lessons, tests, CTSP papers and daily progress — in one place, saved online.</p>
          <div className="lg-mock" aria-hidden="true">
            <div className="lg-mock-row"><span className="lg-mock-ic"><Icon name="ctsp" size={14} /></span><div><b>CTSP paper H5-5719</b><small>Kruti Dev · 5,000 KDPH</small></div><em className="ok">Pass</em></div>
            <div className="lg-mock-bar"><i style={{ width: '86%' }} /></div>
            <div className="lg-mock-stats"><span><b>1,368</b> correct keys</span><span><b>98%</b> accuracy</span><span><b>42</b> WPM</span></div>
          </div>
        </div>
        <ul className="lg-feats">
          <li><Icon name="tick" size={14} />Lessons from F J to full speed</li>
          <li><Icon name="tick" size={14} />Every wrong word marked</li>
          <li><Icon name="tick" size={14} />Kruti Dev · Remington · English</li>
        </ul>
      </aside>

      <div className="lg-main">
        <form className="lg-form" onSubmit={submit} noValidate>
          <div className="lg-brand-m"><img src="/brand/key128.png" alt="" /><div><b>KARAN</b><small>Typing &amp; Computer Institute</small></div></div>
          <h1>Student login</h1>
          <p className="lg-sub">Welcome back! Use the username and password given by Karan.</p>

          <label className="lg-field" htmlFor="lg-user"><span>Username</span></label>
          <div className={`lg-inp ${touched && !u.trim() ? 'bad' : ''}`}>
            <Icon name="user" size={15} />
            <input id="lg-user" name="username" value={u} onChange={e => setU(e.target.value.toLowerCase().replace(/\s/g, ''))}
              autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus required aria-describedby="lg-user-hint" />
          </div>
          <small id="lg-user-hint" className="lg-hint">Small letters, no spaces — for example <code>priya</code></small>

          <div className="lg-field-row"><label className="lg-field" htmlFor="current-password"><span>Password</span></label>
            {forgot ? <a className="lg-link" href={forgot} target="_blank" rel="noreferrer">Forgot password?</a> : <span className="lg-link muted">Forgot? Ask Karan</span>}</div>
          <div className={`lg-inp ${touched && !p ? 'bad' : ''}`}>
            <Icon name="key" size={15} />
            <input id="current-password" name="password" type={show ? 'text' : 'password'} value={p} onChange={e => setP(e.target.value)}
              onKeyUp={onKey} onKeyDown={onKey} autoComplete="current-password" required />
            <button type="button" className="lg-show" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show}>
              <Icon name={show ? 'eyeoff' : 'eye'} size={14} /><span>{show ? 'Hide' : 'Show'}</span></button>
          </div>
          {caps && <small className="lg-caps"><Icon name="mistakes" size={12} />Caps Lock is on</small>}

          {err && <p className="lg-err" role="alert"><Icon name="bad" size={14} />{err}</p>}
          <button className="lg-btn" disabled={busy}>{busy ? <><span className="lg-spin" />Logging in…</> : <>Log in<Icon name="arrow" size={14} /></>}</button>

          <div className="lg-help">
            <Icon name="lock" size={13} />
            <span>Only for students of the institute. Not a student yet? <a href="#welcome" onClick={e => { e.preventDefault(); go('home'); setTimeout(() => document.getElementById('courses')?.scrollIntoView({ behavior: 'smooth' }), 120) }}>See courses</a>{info.whatsapp && <> or <a href={waLink(info.whatsapp, 'Hello, I want to join Karan Typing & Computer Institute.')} target="_blank" rel="noreferrer">message us</a></>}.</span>
          </div>
        </form>
        <p className="lg-admin"><Icon name="admin" size={13} />Are you the admin? <a href="#admin-login" onClick={e => { e.preventDefault(); go('admin') }}>Admin login</a></p>
        <p className="lg-foot">© {new Date().getFullYear()} {BRAND} · <a href="#welcome" onClick={e => { e.preventDefault(); go('home') }}>Home</a> · <a href="#about" onClick={e => { e.preventDefault(); go('about') }}>About</a></p>
      </div>
    </section>
  )
}

/** Separate admin login — not linked from the student pages. Session ends when the browser closes unless "Keep me signed in". */
function AdminLogin({ onDone, go }: { onDone: () => void; go: (p: SitePage) => void }) {
  const [u, setU] = useState(''), [p, setP] = useState(''), [keep, setKeep] = useState(false)
  const [show, setShow] = useState(false), [busy, setBusy] = useState(false)
  const [err, setErr] = useState(() => { try { const m = sessionStorage.getItem('tbk-admin-msg') ?? ''; sessionStorage.removeItem('tbk-admin-msg'); return m } catch { return '' } })
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr('')
    if (!u.trim() || !p) { setErr('Enter the admin username and password.'); return }
    setBusy(true)
    try { await login(u, p, 'admin', keep); onDone() } catch (x) { setErr((x as Error).message) } finally { setBusy(false) }
  }
  return (
    <section className="adm-login">
      <form className="adm-card" onSubmit={submit} noValidate>
        <div className="adm-top"><span className="adm-shield"><Icon name="admin" size={20} /></span><div><b>Admin access</b><small>{BRAND}</small></div></div>
        <label className="lg-field" htmlFor="adm-user"><span>Admin username</span></label>
        <div className="lg-inp"><Icon name="user" size={15} /><input id="adm-user" value={u} onChange={e => setU(e.target.value.toLowerCase().replace(/\s/g, ''))} autoComplete="username" autoCapitalize="off" spellCheck={false} autoFocus /></div>
        <label className="lg-field" htmlFor="adm-pw" style={{ marginTop: 16 }}><span>Password</span></label>
        <div className="lg-inp"><Icon name="key" size={15} /><input id="adm-pw" type={show ? 'text' : 'password'} value={p} onChange={e => setP(e.target.value)} autoComplete="current-password" />
          <button type="button" className="lg-show" onClick={() => setShow(s => !s)} aria-label={show ? 'Hide password' : 'Show password'}><Icon name={show ? 'eyeoff' : 'eye'} size={14} /><span>{show ? 'Hide' : 'Show'}</span></button></div>
        <label className="chk adm-keep"><input type="checkbox" checked={keep} onChange={e => setKeep(e.target.checked)} /> Keep me signed in <span className="muted small">(only on your own computer)</span></label>
        {err && <p className="lg-err" role="alert"><Icon name="bad" size={14} />{err}</p>}
        <button className="lg-btn" disabled={busy}>{busy ? <><span className="lg-spin" />Checking…</> : <>Log in as admin<Icon name="arrow" size={14} /></>}</button>
        <ul className="adm-notes">
          <li><Icon name="lock" size={11} />Never use this on a class computer students use.</li>
          <li><Icon name="clock" size={11} />You are logged out after 30 minutes without activity.</li>
        </ul>
        <a className="adm-back" href="#welcome" onClick={e => { e.preventDefault(); go('home') }}><Icon name="back" size={11} />Back to website</a>
      </form>
    </section>
  )
}

export function PublicSite({ page, go, onLoggedIn, theme, toggleTheme }: { page: SitePage; go: (p: SitePage) => void; onLoggedIn: () => void; theme: string; toggleTheme: () => void }) {
  const info = useSiteInfo()
  const [menu, setMenu] = useState(false)
  useEffect(() => { setMenu(false); window.scrollTo({ top: 0 }); document.title = (page === 'about' ? 'About · ' : page === 'login' ? 'Student login · ' : page === 'admin' ? 'Admin · ' : '') + BRAND + (page === 'home' ? ' — Hindi & English typing, Bhilai' : '') }, [page])
  const link = (p: SitePage, label: string) => <a href={`#${p === 'home' ? 'welcome' : p}`} className={page === p ? 'on' : ''} onClick={e => { e.preventDefault(); go(p) }}>{label}</a>
  return (
    <div className={`site ${page === 'login' ? 'is-login' : ''} ${page === 'admin' ? 'is-admin' : ''}`}>
      <header className="s-nav">
        <a className="s-brand" href="#welcome" onClick={e => { e.preventDefault(); go('home') }}>
          <img src="/brand/key128.png" alt="" /><span><b>KARAN</b><small>Typing &amp; Computer Institute</small></span></a>
        <nav className={menu ? 'open' : ''}>
          {link('home', 'Home')}
          <a href="#courses" onClick={e => { e.preventDefault(); if (page !== 'home') go('home'); setTimeout(() => document.getElementById('courses')?.scrollIntoView({ behavior: 'smooth' }), 60); setMenu(false) }}>Courses</a>
          {link('about', 'About')}
          <a href="#contact" onClick={e => { e.preventDefault(); setMenu(false); document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' }) }}>Contact</a>
          <button className="s-theme" onClick={toggleTheme} aria-label="Day / night"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} /></button>
          {page !== 'admin' && <button className="s-btn sm s-admin-btn" onClick={() => go('admin')}><Icon name="admin" size={13} />Admin</button>}
          {page !== 'login' && <button className="s-btn primary sm" onClick={() => go('login')}><Icon name="login" size={13} />{page === 'admin' ? 'Student login' : 'Login'}</button>}
        </nav>
        <button className="s-burger" onClick={() => setMenu(m => !m)} aria-label="Menu"><Icon name={menu ? 'close' : 'menu'} size={18} /></button>
      </header>
      <main className="s-main">
        {page === 'home' && <Home info={info} go={go} />}
        {page === 'about' && <About info={info} go={go} />}
        {page === 'login' && <LoginPage onDone={onLoggedIn} info={info} go={go} />}
        {page === 'admin' && <AdminLogin onDone={onLoggedIn} go={go} />}
      </main>
      {page !== 'login' && page !== 'admin' && <footer className="s-foot">
        <div className="s-foot-in">
          <div className="s-brand"><img src="/brand/key128.png" alt="" /><span><b>KARAN</b><small>Typing &amp; Computer Institute</small></span></div>
          <p className="s-muted">{info.address || 'Bhilai, Chhattisgarh'}</p>
          <div className="s-social">
            {info.whatsapp && <a href={waLink(info.whatsapp)} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon name="whatsapp" size={16} /></a>}
            {info.phone && <a href={telLink(info.phone)} aria-label="Call"><Icon name="phone" size={14} /></a>}
            {info.instagram && <a href={info.instagram} target="_blank" rel="noreferrer" aria-label="Instagram"><Icon name="instagram" size={16} /></a>}
            {info.youtube && <a href={info.youtube} target="_blank" rel="noreferrer" aria-label="YouTube"><Icon name="youtube" size={16} /></a>}
          </div>
        </div>
        <p className="s-copy">© {new Date().getFullYear()} {BRAND} · <a href="#admin-login" className="s-staff" onClick={e => { e.preventDefault(); go('admin') }}>Staff</a></p>
      </footer>}
      {page !== 'login' && page !== 'admin' && info.whatsapp && <a className="s-wa-fab" href={waLink(info.whatsapp)} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"><Icon name="whatsapp" size={26} /></a>}
    </div>
  )
}
