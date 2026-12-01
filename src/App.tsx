import { useCallback, useEffect, useRef, useState } from 'react'
import { Home, Practice, Lessons, Mistakes, Library, Progress, SettingsPage, AltCodes, PAGE_NAMES, applyTheme, applyLook, initialTheme, useTheme, type Starter } from './pages'
import { Admin } from './admin'
import { Login } from './login'
import { initCloud, useCloud, logout, guestChosen } from './lib/cloud'
import type { TestConfig } from './components/Runner'
import { Icon } from './components/ui'
import { LogoMark, Wordmark } from './components/Logo'
import './extra.css'
import './theme.css'
import './design.css'
import './looks.css'

applyTheme(initialTheme())
applyLook()
import { useProfile, useStore, setState, loadSavedFont, loadExtraFonts, saveFontFile, krutidevInstalled } from './lib/store'

const GROUP_START: Record<string, string> = { home: 'Practice', progress: 'Track', settings: 'Account' }
const SHORT: Record<string, string> = { mistakes: 'Mistakes', altcodes: 'Alt', library: 'Passages' }
const TABS = [
  ['home', 'Home'], ['practice', 'Test'], ['lessons', 'Lessons'], ['mistakes', 'My mistakes'],
  ['library', 'Passages'], ['progress', 'Progress'], ['altcodes', 'Alt codes'], ['settings', 'Settings'], ['admin', 'Admin'],
] as const
type Tab = typeof TABS[number][0] | 'login'
const isTab = (s: string): s is Tab => s === 'login' || TABS.some(([k]) => k === s)
const hashTab = (): Tab => { const h = location.hash.replace('#', ''); return isTab(h) ? h : 'home' }
const LEAVE_MSG = 'Leave this test? Your typing so far will not be saved.'
const BANNER_KEY = 'karan_typing_hide_font_banner'

export default function App() {
  const [tab, setTabState] = useState<Tab>(hashTab)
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
  useEffect(() => { initCloud() }, [])
  const admin = me?.role === 'admin'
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

  useEffect(() => { document.title = `${PAGE_NAMES[tab] ?? 'Home'} · Typing by Karan` }, [tab])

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
  const hideBanner = () => { setBannerHidden(true); try { localStorage.setItem(BANNER_KEY, '1') } catch { /* ignore */ } }

  if (cloud.status === 'loading') return <div className="login-wrap"><div className="muted">Loading…</div></div>
  // logged out (or first visit): a clean full-page login, no sidebar
  if (!me && (tab === 'login' || !guestChosen())) return <Login canSkip onDone={() => navTo('home')}
    corner={<button className="theme-btn corner" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />{theme === 'dark' ? 'Day' : 'Night'}</button>} />

  return (
    <div className="shell">
      <aside className="side">
        <button className="logo" onClick={() => navTo('home')} aria-label="Typing by Karan home">
          <LogoMark size={42} /><div><Wordmark /><span className="logo-sub">Kruti Dev · Remington · English</span></div>
        </button>
        <nav aria-label="Main">{tabs.map(([k, n]) => (<span key={k} style={{ display: 'contents' }}>
          {GROUP_START[k] && <div className="nav-label">{GROUP_START[k]}</div>}
          <button className={highlighted === k ? 'on' : ''} aria-current={highlighted === k ? 'page' : undefined} title={n} onClick={() => navTo(k)}>
            <Icon name={k} size={18} /><span className="lbl-long">{n}</span><span className="lbl-short">{SHORT[k] ?? n}</span>
          </button></span>
        ))}</nav>
        <div className="side-foot">
          {me ? <>
            <div className="who"><span className="av">{me.full_name.trim()[0]?.toUpperCase()}</span><div><b>{me.full_name}</b>
              <span><i className={`sync-dot ${cloud.sync}`} />{cloud.sync === 'saving' ? 'Saving…' : cloud.sync === 'offline' ? 'Offline — saves later' : 'Saved online'} · {admin ? 'Admin' : me.batch || 'Student'}</span></div></div>
            <div className="row"><button className="theme-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Day / night mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />{theme === 'dark' ? 'Day' : 'Night'}</button>
              <button className="theme-btn" onClick={async () => { if (busy.current && !confirm(LEAVE_MSG)) return; busy.current = false; await logout(); go('login', { force: true }) }}><Icon name="logout" size={14} />Log out</button></div>
          </> : <>
            <label className="muted small" htmlFor="profile-select">Practising as (offline)</label>
            <select id="profile-select" className="profile" value={current} onChange={e => setState(s => ({ ...s, current: e.target.value }))}>
              {profiles.filter(pr => !pr.cloud).map(pr => <option key={pr.id} value={pr.id}>{pr.name}</option>)}
            </select>
            <div className="row"><button className="theme-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} title="Day / night mode"><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={14} />{theme === 'dark' ? 'Day' : 'Night'}</button>
              <button className="theme-btn login-btn" onClick={() => navTo('login')}><Icon name="login" size={14} />Log in</button></div>
          </>}
        </div>
      </aside>

      <div className="main">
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
          {tab === 'home' && <Home start={start} go={t => navTo(t as Tab)} />}
          {tab === 'practice' && <Practice initial={pending} clearInitial={() => setPending(null)} origin={origin}
            goBack={() => { const o = origin; setOrigin('practice'); go(o, { force: true }) }} setBusy={setBusy} />}
          {tab === 'lessons' && <Lessons start={start} />}
          {tab === 'mistakes' && <Mistakes start={start} />}
          {tab === 'library' && <Library start={start} />}
          {tab === 'progress' && <Progress />}
          {tab === 'altcodes' && <AltCodes />}
          {tab === 'settings' && <SettingsPage fontOk={fontOk} onFont={checkFont} />}
          {tab === 'admin' && (admin ? <Admin /> : <div className="empty">Only the admin can open this page. <button className="link" onClick={() => navTo('login')}>Log in</button></div>)}
          {tab === 'login' && <div className="empty">You are logged in as <b>{me?.full_name}</b>. <button className="link" onClick={() => navTo('home')}>Go to Home</button></div>}
        </main>
        <footer>{me ? 'Logged in — your practice is saved online' : 'Practising without an account — data stays on this computer'} · Kruti Dev and Remington Gail use the typewriter layout — keep the Windows keyboard on English</footer>
      </div>
    </div>
  )
}
