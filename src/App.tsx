import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Home, Practice, Lessons, Mistakes, Library, Progress, SettingsPage, AltCodes, PAGE_NAMES, applyTheme, applyWarm, useWarm, applyLook, initialTheme, useTheme, type Starter } from './pages'
import { PublicSite, type SitePage } from './site'
import { initCloud, useCloud, logout, guestChosen, hasAccess, recheckAccess } from './lib/cloud'
import { LockScreen, FeeReminder } from './fees'
import type { TestConfig } from './components/Runner'
import { Icon } from './components/ui'
import { ClockBanner } from './components/ClockBanner'
import { t, useUiLang, LangSwitch, type UiLang } from './lib/i18n'
import { LogoMark, Wordmark } from './components/Logo'
import './extra.css'
import './theme.css'
import './design.css'
import './looks.css'

applyTheme(initialTheme())
applyLook()
applyWarm()
import { useProfile, useStore, setState, loadSavedFont, loadExtraFonts, saveFontFile, krutidevInstalled } from './lib/store'

const GROUP_START: Record<string, string> = { home: 'Practice', progress: 'Track', settings: 'Account' }
/** Phone: 4 main buttons + More (the rest in a panel), so nothing is cut off at the bottom of the screen. */
function MobileNav({ tabs, current, admin, ui, go }: { tabs: readonly (readonly [string, string])[]; current: string; admin: boolean; ui: UiLang; go: (k: string) => void }) {
  const [open, setOpen] = useState(false)
  const main = (admin ? ['home', 'practice', 'lessons', 'admin'] : ['home', 'practice', 'lessons', 'progress']).filter(k => tabs.some(([x]) => x === k))
  const rest = tabs.filter(([k]) => !main.includes(k))
  const name = (k: string) => { const n = tabs.find(([x]) => x === k)?.[1] ?? k; return t(SHORT[k] ?? n, ui) }
  const moreOn = rest.some(([k]) => k === current)
  return <>
    <div className="mob-nav" role="navigation" aria-label="Main (phone)">
      {main.map(k => <button key={k} className={current === k && !open ? 'on' : ''} onClick={() => { setOpen(false); go(k) }}><Icon name={k} size={20} /><span>{name(k)}</span></button>)}
      <button className={moreOn || open ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(o => !o)}><Icon name={open ? 'close' : 'menu'} size={20} /><span>{moreOn && !open ? name(current) : t('More', ui)}</span></button>
    </div>
    {open && <div className="mob-sheet-bg" onClick={() => setOpen(false)}>
      <div className="mob-sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label="More pages">
        {rest.map(([k]) => <button key={k} className={current === k ? 'on' : ''} onClick={() => { setOpen(false); go(k) }}><Icon name={k} size={22} /><span>{name(k)}</span></button>)}
      </div></div>}
  </>
}

const SHORT: Record<string, string> = { guide: 'Start', mistakes: 'Mistakes', altcodes: 'Alt', library: 'Passages' }
const TABS = [
  ['home', 'Home'], ['guide', 'How to start'], ['practice', 'Test'], ['ctsp', 'CTSP'], ['lessons', 'Lessons'], ['mistakes', 'My mistakes'],
  ['library', 'Passages'], ['progress', 'Progress'], ['altcodes', 'Alt codes'], ['settings', 'Settings'], ['admin', 'Admin'],
] as const
type Tab = typeof TABS[number][0] | 'login'
const isTab = (s: string): s is Tab => s === 'login' || TABS.some(([k]) => k === s)
// loaded only when opened: students never download the admin pages, visitors never download CTSP
// after a new version is published the old page's file names are gone: reload once to get the new version
const fresh = <T,>(load: () => Promise<T>) => load().catch(e => {
  try { if (!sessionStorage.getItem('tbk-reloaded')) { sessionStorage.setItem('tbk-reloaded', '1'); location.reload(); return new Promise<T>(() => {}) } } catch { /* ignore */ }
  throw e
})
const Admin = lazy(() => fresh(() => import('./admin')).then(m => ({ default: m.Admin })))
const Ctsp = lazy(() => fresh(() => import('./ctsp')).then(m => ({ default: m.Ctsp })))
const Guide = lazy(() => fresh(() => import('./guide')).then(m => ({ default: m.Guide })))
try { setTimeout(() => sessionStorage.removeItem('tbk-reloaded'), 10000) } catch { /* ignore */ }
const Loading = () => <div className="empty muted">Loading…</div>
const ALLOW_GUEST = import.meta.env.VITE_ALLOW_GUEST === '1'
const siteHash = (): SitePage => { const h = location.hash.replace('#', ''); return h === 'about' ? 'about' : h === 'login' ? 'login' : h === 'admin-login' ? 'admin' : 'home' }
const hashTab = (): Tab => { const h = location.hash.replace('#', ''); return isTab(h) ? h : 'home' }
const LEAVE_MSG = 'Leave this test? Your typing so far will not be saved.'
const BANNER_KEY = 'karan_typing_hide_font_banner'

export default function App() {
  const [tab, setTabState] = useState<Tab>(hashTab)
  const [sitePage, setSitePage] = useState<SitePage>(siteHash)
  const [pending, setPending] = useState<TestConfig | null>(null)
  const [origin, setOrigin] = useState<Tab>('practice')
  const [fontOk, setFontOk] = useState(true)
  const [bannerHidden, setBannerHidden] = useState(() => { try { return localStorage.getItem(BANNER_KEY) === '1' } catch { return false } })
  const busy = useRef(false)
  const p = useProfile()
  const profiles = useStore(s => s.profiles)
  const current = useStore(s => s.current)
  const cloud = useCloud()
  const me = cloud.me
  const cls = useStore(s => s.cls)
  const [theme, setTheme] = useTheme()
  const [warm, , toggleWarm] = useWarm()
  useEffect(() => { initCloud() }, [])
  // admin: log out after 30 minutes without any activity (shared / class computers)
  const isAdminUser = me?.role === 'admin'
  useEffect(() => {
    if (!isAdminUser) return
    // performance.now: real elapsed time, not affected by clock corrections
    let last = performance.now()
    const bump = () => { last = performance.now() }
    const evs = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll']
    evs.forEach(e => addEventListener(e, bump, { passive: true }))
    const t = setInterval(async () => {
      if (performance.now() - last > 30 * 60 * 1000) {
        try { sessionStorage.setItem('tbk-admin-msg', 'You were logged out after 30 minutes without activity.') } catch { /* ignore */ }
        await logout(); location.hash = 'admin-login'
      }
    }, 30 * 1000)
    return () => { evs.forEach(e => removeEventListener(e, bump)); clearInterval(t) }
  }, [isAdminUser])
  // fees: re-check access now and then (a new day, or Karan just recorded a payment)
  const isStudent = !!me && me.role !== 'admin'
  useEffect(() => {
    if (!isStudent) return
    const t = setInterval(() => recheckAccess(), 10 * 60 * 1000)
    const f = () => recheckAccess()
    addEventListener('focus', f)
    return () => { clearInterval(t); removeEventListener('focus', f) }
  }, [isStudent])
  const admin = me?.role === 'admin'
  const ui = useUiLang()
  const tabs = TABS.filter(([k]) => k !== 'admin' || admin)

  const setBusy = useCallback((b: boolean) => { busy.current = b }, [])

  // one place that changes page: keeps URL hash, title and scroll in step
  const go = useCallback((t: Tab, opts?: { force?: boolean }) => {
    if (!opts?.force && busy.current && !confirm(LEAVE_MSG)) return false
    busy.current = false
    if (t !== 'practice') setPending(null)
    setTabState(t)
    if (location.hash !== '#' + t) history.pushState(null, '', '#' + t)
    window.scrollTo({ top: 0 })
    return true
  }, [])

  // browser back / forward buttons
  useEffect(() => {
    const onPop = () => {
      setSitePage(siteHash())
      const t = hashTab()
      if (busy.current && !confirm(LEAVE_MSG)) { history.pushState(null, '', '#practice'); return }
      busy.current = false
      if (t !== 'practice') setPending(null)
      setTabState(t)
    }
    window.addEventListener('popstate', onPop)
    const onUnload = (e: BeforeUnloadEvent) => { if (busy.current) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', onUnload)
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('beforeunload', onUnload) }
  }, [])

  useEffect(() => { document.title = `${PAGE_NAMES[tab] ?? 'Home'} · Karan Typing & Computer Institute` }, [tab])

  const checkFont = () => setFontOk(krutidevInstalled())
  useEffect(() => { loadExtraFonts(); loadSavedFont().then(() => document.fonts.ready).then(checkFont) }, [])

  const start: Starter = c => {
    const st = p.settings
    setOrigin(tab)
    setPending({
      duration: st.duration, allowBackspace: st.allowBackspace && !(cls?.noBackspaceInExam && c.mode === 'exam'), hideText: c.mode === 'exam' ? st.hideTextInExam : st.hideTextInLessons,
      showKeyboard: st.showKeyboard, fontSize: st.fontSize, ...c,
    })
    go('practice', { force: true })
  }
  const navTo = (t: Tab) => { if (go(t)) setOrigin('practice') }
  const highlighted = tab === 'practice' ? origin : tab
  // phone: the bottom bar scrolls sideways — keep the open page's button in view
  useEffect(() => { if (window.innerWidth <= 720) document.querySelector('.side nav button.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }, [highlighted])
  const hideBanner = () => { setBannerHidden(true); try { localStorage.setItem(BANNER_KEY, '1') } catch { /* ignore */ } }

  if (cloud.status === 'loading') return <div className="login-wrap"><div className="muted">Loading…</div></div>
  // logged out (or first visit): a clean full-page login, no sidebar
  // logged out: the public website (Home, About, Login). Only students with a login use the app.
  // (VITE_ALLOW_GUEST is for local test builds only — never set on the live site.)
  if (!me && (tab === 'login' || !(ALLOW_GUEST && guestChosen()))) {
    const page: SitePage = tab === 'login' ? 'login' : sitePage
    const goSite = (pg: SitePage) => {
      if (pg !== 'login' && tab === 'login') setTabState('home')
      setSitePage(pg)
      const h = '#' + (pg === 'home' ? 'welcome' : pg === 'admin' ? 'admin-login' : pg)
      if (location.hash !== h) history.pushState(null, '', h)
    }
    return <PublicSite page={page} go={goSite} onLoggedIn={() => { setSitePage('home'); navTo('home') }} theme={theme} toggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} />
  }

  // fees not paid: the student sees only the "access paused" screen
  if (me && me.role !== 'admin' && (cloud.locked || !hasAccess(me))) return <LockScreen />

  return (
    <div className="shell">
      <aside className="side">
        <button className="logo" onClick={() => navTo('home')} aria-label="Karan Typing & Computer Institute — home">
          <LogoMark size={42} /><div><Wordmark /><span className="logo-sub">Typing &amp; Computer Institute</span></div>
        </button>
        <nav aria-label="Main">{tabs.map(([k, n]) => (<span key={k} style={{ display: 'contents' }}>
          {GROUP_START[k] && <div className="nav-label">{t(GROUP_START[k], ui)}</div>}
          <button className={highlighted === k ? 'on' : ''} aria-current={highlighted === k ? 'page' : undefined} title={t(n, ui)} onClick={() => navTo(k)}>
            <Icon name={k} size={18} /><span className="lbl-long">{t(n, ui)}</span><span className="lbl-short">{t(SHORT[k] ?? n, ui)}</span>
          </button></span>
        ))}</nav>
        <MobileNav tabs={tabs} current={highlighted} admin={admin} ui={ui} go={k => navTo(k as Tab)} />
        <div className="side-foot">
          {me ? <>
            <div className="who"><span className="av">{me.full_name.trim()[0]?.toUpperCase()}</span><div><b>{me.full_name}</b>
              <span><i className={`sync-dot ${cloud.sync}`} />{t(cloud.sync === 'saving' ? 'Saving…' : cloud.sync === 'offline' ? 'Offline — saves later' : 'Saved online', ui)} · {admin ? 'Admin' : me.batch || t('Student', ui)}</span></div></div>
            <div className="row"><button className="theme-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Day / night mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />{t(theme === 'dark' ? 'Day' : 'Night', ui)}</button>
              <button className={`theme-btn warm-btn ${warm !== 'off' ? 'on' : ''}`} onClick={toggleWarm} title={warm !== 'off' ? 'Eye comfort (warm colours): on — click to turn off' : 'Eye comfort (warm colours): off — click to turn on'} aria-pressed={warm !== 'off'}><Icon name="eye" size={14} /><span className="sr">Eye comfort</span></button>
              <button className="theme-btn" onClick={async () => { if (busy.current && !confirm(LEAVE_MSG)) return; busy.current = false; await logout(); go('login', { force: true }) }}><Icon name="logout" size={14} />{t('Log out', ui)}</button></div>
            {!admin && <LangSwitch className="side-lang" />}
          </> : <>
            {profiles.filter(pr => !pr.cloud).length > 1 && <><label className="muted small" htmlFor="profile-select">Practising as (offline)</label>
            <select id="profile-select" className="profile" value={current} onChange={e => setState(s => ({ ...s, current: e.target.value }))}>
              {profiles.filter(pr => !pr.cloud).map(pr => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
            </select></>}
            <div className="row"><button className="theme-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Day / night mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />{t(theme === 'dark' ? 'Day' : 'Night', ui)}</button>
              <button className={`theme-btn warm-btn ${warm !== 'off' ? 'on' : ''}`} onClick={toggleWarm} title={warm !== 'off' ? 'Eye comfort (warm colours): on — click to turn off' : 'Eye comfort (warm colours): off — click to turn on'} aria-pressed={warm !== 'off'}><Icon name="eye" size={14} /><span className="sr">Eye comfort</span></button>
              <button className="theme-btn login-btn" onClick={() => navTo('login')}><Icon name="login" size={14} />{t('Log in', ui)}</button></div>
            <LangSwitch className="side-lang" />
          </>}
        </div>
      </aside>

      <div className="main">
        <ClockBanner />
        {!fontOk && !bannerHidden && (
          <div className="banner">
            <div><b>Kruti Dev font not found.</b> Kruti Dev Hindi will look like English letters until you load <code>K010.TTF</code> once on this computer. (Remington Gail and English work without it.)</div>
            <div className="row gap">
              <label className="btn sm primary">Load font<input type="file" accept=".ttf,.otf,.woff,.woff2" hidden onChange={async e => {
                const f = e.target.files?.[0]; if (f) { try { await saveFontFile(f); checkFont() } catch { alert('Could not read that font file.') } }
              }} /></label>
              <button className="btn sm ghost" onClick={hideBanner}>Don't show again</button>
            </div>
          </div>
        )}
        <main>
          <FeeReminder />
          {tab === 'home' && <Home start={start} go={t => navTo(t as Tab)} />}
          {tab === 'guide' && <Suspense fallback={<Loading />}><Guide start={start} go={t => navTo(t as Tab)} /></Suspense>}
          {tab === 'practice' && <Practice initial={pending} clearInitial={() => setPending(null)} origin={origin}
            goBack={() => { const o = origin; setOrigin('practice'); go(o, { force: true }) }} setBusy={setBusy} />}
          {tab === 'ctsp' && <Suspense fallback={<Loading />}><Ctsp setBusy={setBusy} /></Suspense>}
          {tab === 'lessons' && <Lessons start={start} />}
          {tab === 'mistakes' && <Mistakes start={start} />}
          {tab === 'library' && <Library start={start} />}
          {tab === 'progress' && <Progress />}
          {tab === 'altcodes' && <AltCodes />}
          {tab === 'settings' && <SettingsPage fontOk={fontOk} onFont={checkFont} />}
          {tab === 'admin' && (admin ? <Suspense fallback={<Loading />}><Admin /></Suspense> : <div className="empty">Only the admin can open this page. <button className="link" onClick={() => navTo('login')}>Log in</button></div>)}
          {tab === 'login' && <div className="empty">You are logged in as <b>{me?.full_name}</b>. <button className="link" onClick={() => navTo('home')}>Go to Home</button></div>}
        </main>
      </div>
    </div>
  )
}
