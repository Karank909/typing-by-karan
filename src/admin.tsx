import { SiteInfoPanel } from './siteAdmin'
import { ErrorsPanel } from './errorsPanel'
import { MonthlyReport } from './report'
import { TwoStepPanel } from './twoStep'
import { TodayPanel, StudentFinder, useAdminCounts, BackupNag } from './adminHome'
import { BRAND } from './site'
import { AdmissionsPanel, AdmissionFields, AdmissionCard, storeAdmission, printAdmission, printLoginSlip, consentOk } from './admissions'
import { EMPTY_ADMISSION, saveEnquiry, eraseAdmissionData, type Enquiry, type AdmissionInput, type Admission } from './lib/admit'
import { OnlinePanel, useOnlineIds } from './online'
import { archivedTests } from './lib/archive'
import { FeesPanel, FeeBadge } from './fees'
import { FeesOverview } from './bills'
import { BackupPanel, BatchesPanel, PhotosPanel, PasswordBox, PinGate, useVault } from './adminSafe'
import { batchesOf, batchLabel, storeSecret } from './lib/safe'
import { useEffect, useMemo, useState } from 'react'
import { useStore, uid, type Lang, type ProfileData, type ClassCfg, type Passage } from './lib/store'
import { feeInfo, planFor, rupees, adminSetStay, adminSetCourse, COURSE_NAME, adminAddPayment, todayIST, adminReset, adminList, adminState, adminCreate, adminUpdate, adminDelete, useSiteInfo, adminResetProgress, saveClass, useCloud, type StudentRow, type Summary, type Course } from './lib/cloud'
import { unicodeToKrutidev, krutidevToUnicode, isDevanagari } from './lib/krutidev'
import { splitWords } from './lib/diff'
import { activeWeak } from './lib/coach'
import { Icon, Pager, usePaged } from './components/ui'
import { ResultTable, Chart, download, usePassages, groupsOf } from './pages'
import { courseFor } from './lib/coach'
import { DailyLog } from './daily'
import { ruleKey, dayKey, type RuleEdit, type WordTarget } from './lib/unlock'

const SITE = 'https://typing-by-karan.vercel.app'
const LN: Record<Lang, string> = { hi: 'Kruti Dev', rg: 'Remington', en: 'English' }
const fontCls = (l: Lang) => l === 'hi' ? 'kd' : l === 'rg' ? 'dev' : ''
const ago = (iso?: string | null) => {
  if (!iso) return 'Never'
  const d = (Date.now() - Date.parse(iso)) / 864e5
  if (d < 1 / 24) return 'Just now'
  if (d < 1) return `${Math.round(d * 24)} h ago`
  if (d < 2) return 'Yesterday'
  return `${Math.floor(d)} days ago`
}
const isToday = (iso?: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString()
const genPassword = () => { const w = ['type', 'key', 'fast', 'star', 'desk', 'ink', 'book', 'page']; return w[Math.floor(Math.random() * w.length)] + (1000 + Math.floor(Math.random() * 9000)) }
const slug = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '').slice(0, 14)

type View = 'today' | 'students' | 'admissions' | 'online' | 'fees' | 'add' | 'batches' | 'class' | 'unlock' | 'words' | 'passages' | 'site' | 'photos' | 'backup' | 'reset' | 'errors' | 'security'


const NAV: [string, [View, string, string][]][] = [
  ['Daily', [['today', 'Today', 'home'], ['students', 'Students', 'users'], ['add', 'New admission', 'adduser'], ['admissions', 'Admissions', 'idcard'], ['fees', 'Fees & bills', 'wallet'], ['online', 'Online & logins', 'online']]],
  ['Teaching', [['batches', 'Batches', 'clock'], ['class', 'Class rules & notice', 'notice'], ['unlock', 'Lesson unlock rules', 'unlock'], ['words', 'Word targets', 'keyboard'], ['passages', 'Class passages', 'passage']]],
  ['Website', [['site', 'Institute info', 'building'], ['photos', 'Photos', 'image']]],
  ['Safety', [['backup', 'Backup', 'export'], ['security', 'Two-step login', 'lock'], ['errors', 'Error reports', 'bug'], ['reset', 'Reset', 'eraser']]],
]

export function Admin() {
  const me = useCloud().me
  const [view, setViewRaw] = useState<View>(() => { try { return (sessionStorage.getItem('tbk-admin-view') as View) || 'today' } catch { return 'today' } })
  const setView = (v: View) => { setViewRaw(v); try { sessionStorage.setItem('tbk-admin-view', v) } catch { /* ignore */ } }
  const [fromEnq, setFromEnq] = useState<Enquiry | null>(null)
  const [addKey, setAddKey] = useState(0)
  const [rows, setRows] = useState<StudentRow[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [editAdm, setEditAdm] = useState(false)
  const reload = () => adminList().then(r => { setRows(r); setErr('') }).catch(e => setErr((e as Error).message))
  useEffect(() => { reload() }, [])
  const counts = useAdminCounts(rows)
  if (me?.role !== 'admin') return <div className="empty">Only the admin can open this page.</div>
  const student = rows?.find(r => r.id === open)

  return (
    <div className="page">
      <div className="admin-top">
        <div className="admin-title"><span className="admin-ic"><Icon name="admin" size={18} /></span><div><h1>Admin</h1><small className="muted">{BRAND}</small></div></div>
        <StudentFinder rows={rows} onOpen={id => { setView('students'); setOpen(id) }} />
        <button className="btn primary admin-new" onClick={() => { setFromEnq(null); setAddKey(k => k + 1); setView('add'); setOpen(null) }}><Icon name="adduser" size={14} /><span>New admission</span></button>
      </div>
      <BackupNag go={() => { setView('backup'); setOpen(null) }} students={(rows ?? []).filter(r => r.role !== 'admin').length} />
      <div className="admin-shell">
      <nav className="admin-tabs" aria-label="Admin sections">
        {NAV.map(([group, items]) => <div key={group} className="an-group">
          <span className="an-label">{group}</span>
          {items.map(([k, n, ic]) => { const badge = k === 'fees' ? counts.due : k === 'admissions' ? counts.calls : k === 'online' ? counts.online : 0
            return <button key={k} className={view === k ? 'on' : ''} aria-current={view === k ? 'page' : undefined} onClick={() => { setView(k); setOpen(null); if (k !== 'add') setFromEnq(null) }}>
              <Icon name={ic} size={15} /><span className="an-t">{n}</span>{badge > 0 && <span className={`an-badge ${k === 'online' ? 'live' : k === 'fees' ? 'bad' : 'warn'}`}>{badge}</span>}</button> })}
        </div>)}
      </nav>
      <div className="admin-main">
      {err && <div className="banner"><span>✖ {err}</span><button className="btn sm" onClick={reload}>Try again</button></div>}
      {view === 'today' && <TodayPanel rows={rows} go={v => { setView(v as View); setOpen(null) }} openStudent={id => { setView('students'); setOpen(id) }} admit={e => { setFromEnq(e); setAddKey(k => k + 1); setView('add') }} />}
      {view === 'students' && (student ? <StudentDetail key={student.id} s={student} editAdm={editAdm} onBack={() => { setOpen(null); setEditAdm(false) }} onChanged={reload} meId={me.id} /> :
        rows ? <StudentList rows={rows} onOpen={setOpen} onAdd={() => setView('add')} /> : !err && <p className="muted">Loading students…</p>)}
      {view === 'online' && <OnlinePanel onOpen={id => { setView('students'); setOpen(id) }} />}
      {view === 'fees' && <FeesOverview onOpen={id => { setView('students'); setOpen(id) }} />}
      {view === 'admissions' && <AdmissionsPanel onOpen={(id, ed) => { setView('students'); setEditAdm(!!ed); setOpen(id) }} onAdmit={e => { setFromEnq(e); setAddKey(k => k + 1); setView('add') }} />}
      {view === 'add' && <AddStudent key={addKey} from={fromEnq} batches={[...new Set((rows ?? []).map(r => r.batch).filter(Boolean))]} onDone={reload} />}
      {view === 'class' && <ClassRules />}
      {view === 'unlock' && <UnlockRules />}
      {view === 'words' && (rows ? <WordTargets rows={rows} /> : <p className="muted">Loading students…</p>)}
      {view === 'passages' && <ClassPassages />}
      {view === 'site' && <SiteInfoPanel />}
      {view === 'batches' && <BatchesPanel />}
      {view === 'photos' && <PhotosPanel />}
      {view === 'backup' && <BackupPanel />}
      {view === 'errors' && <ErrorsPanel />}
      {view === 'security' && <TwoStepPanel />}
      {view === 'reset' && <ResetPanel rows={rows ?? []} onDone={reload} />}
      </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- student list
function StudentList({ rows, onOpen, onAdd }: { rows: StudentRow[]; onOpen: (id: string) => void; onAdd: () => void }) {
  const onlineIds = useOnlineIds()
  const [q, setQ] = useState('')
  const [batch, setBatch] = useState('')
  const [sort, setSort] = useState<'name' | 'active' | 'wpm' | 'acc'>('active')
  const [show, setShow] = useState<'all' | 'on' | 'off'>('all')
  const batches = [...new Set(rows.map(r => r.batch).filter(Boolean))]
  const students = rows.filter(r => r.role === 'student')
  const sm = (r: StudentRow) => r.summary as Partial<Summary>
  const list = useMemo(() => rows
    .filter(r => (show === 'all' || (show === 'on') === r.active) && (!batch || r.batch === batch) && (!q || (r.full_name + ' ' + r.username + ' ' + r.phone).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => sort === 'name' ? a.full_name.localeCompare(b.full_name)
      : sort === 'wpm' ? Math.max(...Object.values(sm(b).best ?? { x: 0 })) - Math.max(...Object.values(sm(a).best ?? { x: 0 }))
      : sort === 'acc' ? (sm(b).acc7 ?? 0) - (sm(a).acc7 ?? 0)
      : (Date.parse(sm(b).last ?? '') || 0) - (Date.parse(sm(a).last ?? '') || 0)), [rows, q, batch, sort, show])
  const pg = usePaged(list, 50, q + '|' + batch + '|' + sort + '|' + show)
  const wk = students.map(sm).filter(s => s.tests7)
  const avg = (xs: number[]) => xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0
  const exportCsv = () => {
    const head = ['name', 'username', 'batch', 'phone', 'active', 'last_practice', 'tests', 'tests_7d', 'minutes_7d', 'accuracy_7d', 'best_krutidev', 'best_remington', 'best_english', 'lessons_hi', 'lessons_en']
    const body = list.map(r => { const s = sm(r); return [r.full_name, r.username, r.batch, r.phone, r.active ? 'yes' : 'no', s.last ?? '', s.tests ?? 0, s.tests7 ?? 0, s.minutes7 ?? 0, s.acc7 ?? 0, s.best?.hi ?? 0, s.best?.rg ?? 0, s.best?.en ?? 0, s.lessons?.hi ?? 0, s.lessons?.en ?? 0].map(v => `"${String(v).replace(/"/g, "'")}"`).join(',') })
    download('class-report.csv', [head.join(','), ...body].join('\n'), 'text/csv')
  }
  return <>
    <div className="cards">
      <div className="card big"><div className="lbl"><Icon name="users" size={13} />Students</div><div className="val">{students.filter(s => s.active).length}<small> active</small></div></div>
      <div className="card"><div className="lbl"><Icon name="today" size={13} />Practised today</div><div className="val">{students.filter(s => isToday(sm(s).last)).length}</div></div>
      <div className="card"><div className="lbl"><Icon name="list" size={13} />Tests this week</div><div className="val">{students.reduce((a, s) => a + (sm(s).tests7 ?? 0), 0)}</div></div>
      <div className="card"><div className="lbl"><Icon name="target" size={13} />Class accuracy (7 days)</div><div className="val">{avg(wk.map(s => s.acc7 ?? 0))}%</div></div>
      {(() => { const st = students.filter(s => s.active && s.role !== 'admin').map(s => feeInfo(s.fees_until ?? null)); const due = st.filter(f => f.state === 'due').length, off = st.filter(f => !f.ok).length
        return <div className={`card ${off ? 'bad' : ''}`} title="Students whose fees end within 3 days / have ended"><div className="lbl"><Icon name="wallet" size={13} />Fees</div><div className="val">{off}<small> locked</small>{due > 0 && <small> · {due} due soon</small>}</div></div> })()}
    </div>
    <div className="row gap wrap between">
      <div className="row gap wrap">
        <input className="inp search" placeholder="Search name, username, phone" value={q} onChange={e => setQ(e.target.value)} />
        <select className="inp stu-show" style={{ width: 'auto' }} value={show} onChange={e => setShow(e.target.value as typeof show)}><option value="all">All students</option><option value="on">Current (active)</option><option value="off">Left / disabled</option></select>
        <select className="inp" style={{ width: 'auto' }} value={batch} onChange={e => setBatch(e.target.value)}><option value="">All batches</option>{batches.map(b => <option key={b}>{b}</option>)}</select>
        <select className="inp" style={{ width: 'auto' }} value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="active">Last practice first</option><option value="name">Name A–Z</option><option value="wpm">Best speed</option><option value="acc">Best accuracy</option></select>
      </div>
      <div className="row gap"><button className="btn ghost" onClick={exportCsv}><Icon name="export" size={13} />Export CSV</button><button className="btn primary" onClick={onAdd}><Icon name="adduser" size={13} />Add student</button></div>
    </div>
    {list.length === 0 ? <div className="empty">{rows.length <= 1 ? 'No students yet. Click “+ Add student” to create the first login.' : 'No student matches.'}</div> :
    <table className="tbl admin-tbl">
      <thead><tr><th>Student</th><th>Last practice</th><th>Words today</th><th>This week</th><th>Best WPM <span className="muted">KD · RG · EN</span></th><th>Accuracy</th><th>Lessons</th><th /></tr></thead>
      <tbody>{pg.items.map(r => { const s = sm(r); return (
        <tr key={r.id} className={r.active ? '' : 'off'} onClick={() => onOpen(r.id)} style={{ cursor: 'pointer' }}>
          <td><div className="stu-cell"><span className="stu-av">{r.full_name.trim()[0]?.toUpperCase()}{onlineIds.has(r.id) && <i className="on-dot" title="Online now" />}</span><div><b>{r.full_name}</b>{r.role === 'admin' && <span className="tag">admin</span>}{!r.active && <span className="tag bad">disabled</span>}{r.role !== 'admin' && r.active && <FeeBadge f={feeInfo(r.fees_until ?? null)} />}<div className="muted small">{r.username}{r.batch && ` · ${r.batch}`}{r.role !== 'admin' && r.course && ` · ${COURSE_NAME[r.course]}`}</div></div></div></td>
          <td className={isToday(s.last) ? 'ok-txt' : ''}>{ago(s.last)}</td>
          <td><TodayWords r={r} /></td>
          <td>{s.tests7 ?? 0} tests · {s.minutes7 ?? 0} min</td>
          <td><b>{s.best?.hi ?? 0}</b> · <b>{s.best?.rg ?? 0}</b> · <b>{s.best?.en ?? 0}</b></td>
          <td>{s.tests7 ? <span className={(s.acc7 ?? 0) >= 90 ? 'ok-txt' : (s.acc7 ?? 0) < 75 ? 'bad-txt' : ''}>{s.acc7}%</span> : <span className="muted">—</span>}</td>
          <td>{s.lessons?.hi ?? 0} Hindi · {s.lessons?.en ?? 0} Eng</td>
          <td><button className="btn sm">Open <Icon name="next" size={11} /></button></td>
        </tr>) })}</tbody>
    </table>}
    <Pager page={pg.page} pages={pg.pages} total={pg.total} onPage={pg.setPage} label="students" />
  </>
}

// ---------------------------------------------------------------- one student
function StudentDetail({ s, onBack, onChanged, meId, editAdm = false }: { s: StudentRow; onBack: () => void; onChanged: () => void; meId: string; editAdm?: boolean }) {
  const [data, setData] = useState<ProfileData | null>(null)
  const [lang, setLang] = useState<Lang>('hi')
  const [form, setForm] = useState({ full_name: s.full_name, batch: s.batch, phone: s.phone, active: s.active })
  const [stay, setStay] = useState(!!s.stay_signed_in)
  const [course, setCourse] = useState<Course>(s.course ?? null)
  const [msg, setMsg] = useState('')
  const self = s.id === meId
  const batchNames = batchesOf(useSiteInfo()).map(b => b.name)
  useEffect(() => { adminState(s.id).then(setData).catch(e => setMsg('✖ ' + (e as Error).message)) }, [s.id])
  const act = async (f: () => Promise<unknown>, ok: string) => { try { await f(); setMsg('✔ ' + ok); onChanged() } catch (e) { setMsg('✖ ' + (e as Error).message) } }
  const rs = data?.results.filter(r => r.lang === lang) ?? []
  const exams = rs.filter(r => r.mode === 'exam').slice(-40)
  const weak = data ? activeWeak(data, lang) : []
  const sm = s.summary as Partial<Summary>
  const cls = useStore(st => st.cls)
  return <>
    <div className="row gap wrap between">
      <button className="btn ghost" onClick={onBack}><Icon name="back" size={13} />All students</button>
      {msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}
    </div>
    {s.role !== 'admin' && <div className="sd-jump">
      {([['adm-card', 'idcard', 'Admission form & photo'], ['fees-card', 'wallet', 'Fees & bills'], ['report-card', 'award', 'Monthly report'], ['danger-zone', 'trash', 'Delete']] as const).map(([id, ic, t]) =>
        <button key={id} className={'btn sm ' + (id === 'danger-zone' ? 'ghost danger' : 'ghost')} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><Icon name={ic} size={12} />{t}</button>)}
    </div>}
    <div className="panel">
      <div className="row gap wrap between"><div><h2 className="h-sub" style={{ margin: 0 }}>{s.full_name}</h2>
        <span className="muted">username <code>{s.username}</code> · joined {new Date(s.created_at).toLocaleDateString('en-IN')} · last practice {ago(sm.last)}</span></div>
        <div className="row gap"><span className="chip">{sm.tests ?? 0} tests</span><span className="chip">{sm.minutes ?? 0} min total</span></div></div>
      <div className="form-grid">
        <label><span>Name</span><input className="inp" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} /></label>
        <label><span>Batch</span><input className="inp" list="batch-names" value={form.batch} onChange={e => setForm({ ...form, batch: e.target.value })} placeholder={batchNames[0] ?? 'e.g. 9 AM batch'} /><datalist id="batch-names">{batchNames.map(b => <option key={b} value={b} />)}</datalist></label>
        <label><span>Phone</span><input className="inp" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
        <label className="chk" style={{ alignSelf: 'end' }}><input type="checkbox" checked={form.active} disabled={self} onChange={e => setForm({ ...form, active: e.target.checked })} /> Account active (can log in)</label>
      </div>
      <div className="row gap wrap"><button className="btn primary" onClick={() => act(() => adminUpdate(s.id, form), 'Saved.')}><Icon name="check" size={13} />Save details</button></div>
      <PasswordBox userId={s.id} gen={genPassword} />
      {s.role !== 'admin' && <label className="course-pick"><span><b>Course paid for</b> — the student can practise only these languages</span>
        <select className="inp" value={course ?? ''} onChange={e => { const c = (e.target.value || null) as Course; setCourse(c); act(() => adminSetCourse(s.id, c), c ? `${s.full_name}: ${COURSE_NAME[c]} now. They see the change within a few minutes (or at once after logging in again).` : `${s.full_name} can practise every language.`) }}>
          <option value="hi">Hindi only — Kruti Dev + Remington Gail</option><option value="en">English only</option><option value="both">Hindi + English</option><option value="">Everything (no limit)</option>
        </select></label>}
      {s.role !== 'admin' && <label className="chk stay-one"><input type="checkbox" checked={stay} onChange={e => { const on = e.target.checked; setStay(on); act(() => adminSetStay(s.id, on), on ? `${s.full_name} can now stay signed in (on their own phone or computer).` : `${s.full_name} will be logged out when the browser closes.`) }} />
        Can stay signed in after closing the browser <span className="muted small">— only for a student's own phone or computer. {cls?.staySignedIn ? 'Now ON for all students in Class rules.' : 'Off = logged out when the browser closes (safe on class computers).'}</span></label>}
      <div className="row gap wrap danger-row" id="danger-zone">
        <button className="btn ghost" onClick={() => confirm(`Delete all practice results and mistakes of ${s.full_name}? The login stays.`) && act(async () => { await adminResetProgress(s.id); setData(await adminState(s.id)) }, 'Progress cleared.')}><Icon name="eraser" size={13} />Clear progress</button>
        {!self && <button className="btn ghost danger" onClick={() => confirm(`Delete ALL data of ${s.full_name}?\n\nThis removes the login, results, fee records, admission form, photo and enquiry. Use it when the student or a parent asks for their data to be deleted. It cannot be undone — download a backup first if you need the fee records for your accounts.`) && act(async () => { await eraseAdmissionData(s.id); const r = await adminDelete(s.id); if (r === 'typing_only') { alert(`${s.full_name} also uses the Test Series website, so the login was kept. Only the typing-class data (progress, fees, saved password) was removed.`) } onBack() }, 'Deleted.')}><Icon name="trash" size={13} />Delete all data</button>}
      </div>
    </div>

    {s.role !== 'admin' && <AdmissionCard userId={s.id} startEdit={editAdm} student={{ full_name: s.full_name, username: s.username, batch: s.batch, phone: s.phone }} />}
    {s.role !== 'admin' && <div id="fees-card" />}
    {s.role !== 'admin' && <FeesPanel userId={s.id} name={s.full_name} until={s.fees_until ?? null} onChange={onChanged} student={{ full_name: s.full_name, username: s.username, batch: s.batch, phone: s.phone }} />}
    {s.role !== 'admin' && <div id="report-card" />}
    {s.role !== 'admin' && data && <MonthlyReport data={data} s={{ full_name: s.full_name, batch: s.batch, username: s.username, phone: s.phone }} />}

    <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{LN[l]}</button>)}</div>
    {!data ? <p className="muted">Loading results…</p> : <>
      <div className="cards">
        <div className="card"><div className="lbl"><Icon name="gauge" size={13} />Best exam speed</div><div className="val">{sm.best?.[lang] ?? 0}<small> WPM</small></div></div>
        <div className="card"><div className="lbl"><Icon name="lessons" size={13} />Lessons passed</div><div className="val">{sm.lessons?.[lang] ?? 0}</div></div>
        <div className="card"><div className="lbl"><Icon name="list" size={13} />Tests in {LN[lang]}</div><div className="val">{rs.length + archivedTests(data, lang)}</div>{archivedTests(data, lang) > 0 && <div className="muted small">{archivedTests(data, lang)} older ones kept as day totals</div>}</div>
        <div className="card bad"><div className="lbl"><Icon name="spell" size={13} />Weak words</div><div className="val">{weak.length}</div></div>
      </div>
      {exams.length >= 2 ? <Chart data={exams} target={lang === 'en' ? data.settings.targetEn : data.settings.targetHi} /> : <p className="muted small">Not enough {LN[lang]} exam tests for a graph yet.</p>}
      <h2 className="h-sub" style={{ marginTop: 8 }}><Icon name="today" size={16} />Daily log</h2>
      <DailyLog p={data} dailyWords={targetOf(cls, s.id).daily} goalMin={data.settings.dailyGoalMin} />
      {weak.length > 0 && <div className="panel"><h2 className="h-sub"><Icon name="spell" size={16} />Words {s.full_name.split(' ')[0]} gets wrong</h2>
        <div className="chips">{weak.slice(0, 40).map(w => <span key={w.word} className="chip lg"><span className={fontCls(lang)} style={{ fontSize: 20 }}>{w.word}</span> <b>×{w.wrong}</b></span>)}</div></div>}
      {rs.length > 0 && <ResultTable reset={lang} results={rs.slice().reverse()} />}
    </>}
  </>
}

// ---------------------------------------------------------------- add student
function AddStudent({ batches, onDone, from: from0 }: { batches: string[]; onDone: () => void; from?: Enquiry | null }) {
  const [fromUsed, setFromUsed] = useState(false)
  const from = fromUsed ? null : from0
  const info = useSiteInfo()
  const defBatches = batchesOf(info)
  const [f, setF] = useState({ full_name: from?.name ?? '', username: from ? slug(from.name) : '', password: genPassword(),
    batch: from?.batch_pref && defBatches.some(b => b.name === from.batch_pref) ? from.batch_pref : (batches[0] ?? ''), phone: from?.phone ?? '', role: 'student' as 'student' | 'admin' })
  const [userEdited, setUserEdited] = useState(false)
  const [adm, setAdm] = useState<AdmissionInput>({ ...EMPTY_ADMISSION, course: from?.course ?? '', admission_date: todayIST() })
  const [photo, setPhoto] = useState<Blob | null>(null)
  const [admDone, setAdmDone] = useState<Admission | null>(null)
  const [madeBatch, setMadeBatch] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [made, setMade] = useState<{ name: string; username: string; password: string } | null>(null)
  const [fee, setFee] = useState({ amount: '', months: 1 })
  const [feeEdited, setFeeEdited] = useState(false)
  const plan = planFor(info, adm.course)
  // the fee follows the course and the months chosen (Hindi ₹700, English ₹700, both ₹1,200 a month) unless typed by hand
  useEffect(() => { if (!feeEdited) setFee(x => ({ ...x, amount: plan && x.months ? String(plan.fee * x.months) : '' })) }, [plan?.fee, fee.months, feeEdited])
  const vaultOpen = useVault()
  const defined = defBatches
  const [savedCopy, setSavedCopy] = useState(true)
  const card = made ? `Karan Typing & Computer Institute — login\nWebsite: ${SITE}\nName: ${made.name}\nUsername: ${made.username}\nPassword: ${made.password}` : ''
  const submit = async () => {
    setBusy(true); setErr('')
    try {
      const id = await adminCreate({ ...f, username: f.username.trim().toLowerCase() }) as string
      if (f.role === 'student' && id) { const k = planFor(info, adm.course)?.key; if (k === 'hi' || k === 'en' || k === 'both') await adminSetCourse(id, k) }
      if (f.role === 'student' && fee.months > 0 && id) await adminAddPayment(id, { amount: +fee.amount || 0, months: fee.months, note: 'At admission', paidOn: todayIST() })
      setSavedCopy(id ? await storeSecret(id, f.password) : false)
      setMade({ name: f.full_name, username: f.username.trim().toLowerCase(), password: f.password }); setMadeBatch(f.batch)
      setAdmDone(null)
      if (f.role === 'student' && id) {
        try {
          const saved = await storeAdmission({ ...adm, user_id: id, full_name: f.full_name.trim(), phone: f.phone, batch: f.batch, enquiry_id: from?.id ?? null }, photo)
          setAdmDone(saved)
          if (from) { await saveEnquiry({ ...from, status: 'joined', admission_id: saved.id }); setFromUsed(true) }
        } catch (x) { setErr('Login created, but the admission form was not saved: ' + (x as Error).message + ' — open the student and fill it there.') }
      }
      setF({ ...f, full_name: '', username: '', password: genPassword(), phone: '' }); setUserEdited(false)
      setAdm({ ...EMPTY_ADMISSION, admission_date: todayIST() }); setPhoto(null); setFeeEdited(false)
      onDone()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return <div className="panel setup">
    <h2 className="h-sub"><Icon name="adduser" size={16} />New admission</h2>
    {from && <p className="ok-txt small"><Icon name="phone" size={11} /> From the enquiry of {from.name}{from.course && ` (${from.course})`} — it will be marked as joined.</p>}
    <p className="muted small">Makes the student's login (username and password for any computer or phone) and their admission form with photo.</p>
    <div className="form-grid">
      <label><span>Full name</span><input className="inp" value={f.full_name} autoFocus onChange={e => setF({ ...f, full_name: e.target.value, username: userEdited ? f.username : slug(e.target.value) })} placeholder="e.g. Priya Sahu" /></label>
      <label><span>Username</span><input className="inp" value={f.username} onChange={e => { setUserEdited(true); setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') }) }} placeholder="e.g. priya" /></label>
      <label><span>Password</span><div className="row gap"><input className="inp" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /><button className="btn ghost sm" onClick={() => setF({ ...f, password: genPassword() })}>New</button></div></label>
      <label><span>Batch</span>{defined.length
        ? <select className="inp" value={f.batch} onChange={e => setF({ ...f, batch: e.target.value })}><option value="">— No batch yet —</option>{defined.map(b => <option key={b.id} value={b.name}>{b.name} · {b.days}</option>)}</select>
        : <input className="inp" list="batches" value={f.batch} onChange={e => setF({ ...f, batch: e.target.value })} placeholder="Add batches in the Batches tab" />}<datalist id="batches">{batches.map(b => <option key={b} value={b} />)}</datalist></label>
      <label><span>Phone (optional)</span><input className="inp" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
      {f.role === 'student' && <>
        <label><span>Fees paid now (₹)</span><input className="inp fee-now" inputMode="numeric" placeholder={plan ? '' : 'choose the course below'} value={fee.amount} onChange={e => { setFeeEdited(true); setFee({ ...fee, amount: e.target.value.replace(/\D/g, '') }) }} />
          <small className="muted">{plan ? `${plan.name}: ${rupees(plan.fee)} × ${fee.months || 0} month${fee.months === 1 ? '' : 's'}${feeEdited ? ' (changed by hand)' : ''}` : 'Pick the course in the admission form — the fee fills in.'}</small></label>
        <label><span>Access</span><select className="inp" value={fee.months} onChange={e => setFee({ ...fee, months: +e.target.value })}>
          {[1, 2, 3, 6, 12].map(m => <option key={m} value={m}>Active for {m} month{m > 1 ? 's' : ''}</option>)}<option value={0}>Not paid yet — activate later</option></select></label>
      </>}
      <label><span>Role</span><select className="inp" value={f.role} onChange={e => setF({ ...f, role: e.target.value as 'student' | 'admin' })}><option value="student">Student</option><option value="admin">Admin (another teacher)</option></select></label>
    </div>
    {f.role === 'student' && <details className="adm-details" open>
      <summary><Icon name="idcard" size={14} /> Admission form — father's name, photo, address, course</summary>
      <AdmissionFields v={adm} set={setAdm} photo={photo} setPhoto={setPhoto} />
    </details>}
    {!vaultOpen && <PinGate compact />}
    {err && <p className="bad-txt">✖ {err}</p>}
    {f.role === 'student' && !consentOk(adm) && <p className="warn-txt small"><Icon name="info" size={11} /> Tick the consent box at the end of the admission form to create the login.</p>}
    <button className="btn primary lg" style={{ alignSelf: 'flex-start' }} disabled={busy || !f.full_name.trim() || f.username.length < 3 || f.password.length < 6 || (f.role === 'student' && !consentOk(adm))} onClick={submit}><Icon name="adduser" size={14} />{busy ? 'Creating…' : 'Create login'}</button>
    {made && <div className="cred">
      <b>✔ Login created — give this to {made.name}:</b>
      {!savedCopy && <p className="bad-txt small">The password was not saved (passwords are locked). Copy or send it now — later you can only reset it.</p>}
      <pre>{card}</pre>
      {admDone && <p className="ok-txt small">Admission no. <b>{admDone.adm_no}</b> saved.</p>}
      <div className="row gap wrap">
        <button className="btn sm primary" onClick={() => { const b = defBatches.find(x => x.name === madeBatch); printLoginSlip({ name: made.name, username: made.username, password: made.password, batch: madeBatch, timing: b ? batchLabel(b) : '' }, info) }}><Icon name="print" size={12} />Print login slip</button>
        {admDone && <button className="btn sm" onClick={() => printAdmission(admDone, info, { username: made.username })}><Icon name="print" size={12} />Print admission form</button>}
        <button className="btn sm" onClick={() => navigator.clipboard?.writeText(card)}><Icon name="copy" size={12} />Copy</button>
        <a className="btn sm ghost" href={`https://wa.me/?text=${encodeURIComponent(card)}`} target="_blank" rel="noreferrer"><Icon name="whatsapp" size={14} />Send on WhatsApp</a></div>
    </div>}
  </div>
}

// ---------------------------------------------------------------- class rules
function ClassRules() {
  const cls = useStore(s => s.cls) ?? {}
  const [f, setF] = useState<ClassCfg>(cls)
  const [msg, setMsg] = useState('')
  const num = (v: string) => v === '' ? undefined : Math.max(0, +v)
  const fixes = Object.keys(cls.edits ?? {}).length
  const save = async (patch: Partial<ClassCfg>) => { try { await saveClass(patch); setMsg('✔ Saved — students get it when they open the site.') } catch (e) { setMsg('✖ ' + (e as Error).message) } }
  return <div className="panel setup">
    <h2 className="h-sub"><Icon name="notice" size={16} />Notice board</h2>
    <p className="muted small">Shown at the top of every student's Home page. Leave empty to hide.</p>
    <textarea className="inp area" value={f.notice ?? ''} onChange={e => setF({ ...f, notice: e.target.value })} placeholder="e.g. Tomorrow 10-minute Hindi test at 8 AM. Come 10 minutes early." />
    <h2 className="h-sub"><Icon name="rules" size={16} />Rules for all students</h2>
    <label className="chk"><input type="checkbox" checked={!!f.unlockAll} onChange={e => setF({ ...f, unlockAll: e.target.checked })} /> Unlock all lessons (students don't need 90% to open the next one)</label>
    <label className="chk"><input type="checkbox" checked={!!f.noBackspaceInExam} onChange={e => setF({ ...f, noBackspaceInExam: e.target.checked })} /> No Backspace in exam tests (like the real exam)</label>
    <label className="chk stay-all"><input type="checkbox" checked={!!f.staySignedIn} onChange={e => setF({ ...f, staySignedIn: e.target.checked })} /> All students stay signed in after closing the browser <span className="muted small">(not safe on shared class computers — better allow it only for chosen students, on their page)</span></label>
    <label className="fld"><span>Exam time</span><select value={f.examDuration ?? ''} onChange={e => setF({ ...f, examDuration: num(e.target.value) })}>
      <option value="">Student chooses</option>{[1, 2, 5, 10, 15, 30].map(m => <option key={m} value={m}>{m} minutes</option>)}</select></label>
    <label className="fld"><span>Hindi target (WPM)</span><input className="inp num" type="number" value={f.targetHi ?? ''} placeholder="25" onChange={e => setF({ ...f, targetHi: num(e.target.value) })} /></label>
    <label className="fld"><span>English target (WPM)</span><input className="inp num" type="number" value={f.targetEn ?? ''} placeholder="30" onChange={e => setF({ ...f, targetEn: num(e.target.value) })} /></label>
    <label className="fld"><span>Daily goal (minutes)</span><input className="inp num" type="number" value={f.dailyGoalMin ?? ''} placeholder="30" onChange={e => setF({ ...f, dailyGoalMin: num(e.target.value) })} /></label>
    <div className="row gap wrap"><button className="btn primary" onClick={() => save({ notice: f.notice, unlockAll: f.unlockAll, noBackspaceInExam: f.noBackspaceInExam, staySignedIn: f.staySignedIn, examDuration: f.examDuration, targetHi: f.targetHi, targetEn: f.targetEn, dailyGoalMin: f.dailyGoalMin })}><Icon name="check" size={13} />Save for the class</button>
      {msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}</div>
    <h2 className="h-sub"><Icon name="book" size={16} />Book text fixes</h2>
    <p className="muted small">When you fix a wrong word in a book passage (on the result screen or in Passages → edit), the fix goes to every student. {fixes} passage{fixes === 1 ? '' : 's'} fixed so far.</p>
    {fixes > 0 && <button className="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => confirm('Undo all your book text fixes for the class?') && save({ edits: {} })}>Undo all fixes</button>}
  </div>
}

// ---------------------------------------------------------------- class passages
function ClassPassages() {
  const list = useStore(s => s.cls?.passages) ?? []
  const [lang, setLang] = useState<Lang>('hi')
  const [both, setBoth] = useState(true)
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const conv = (l: Lang, t: string) => l === 'hi' ? (isDevanagari(t) ? unicodeToKrutidev(t) : t) : l === 'rg' ? (isDevanagari(t) ? t.normalize('NFC') : krutidevToUnicode(t)) : t
  const clean = text.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
  const add = async () => {
    const langs: Lang[] = lang !== 'en' && both ? ['hi', 'rg'] : [lang]
    const t = title.trim() || `Class passage ${list.length + 1}`
    const ps: Passage[] = langs.map(l => ({ id: 'cls-' + uid(), lang: l, title: t, text: conv(l, clean), format: clean.includes('\n') }))
    try { await saveClass({ passages: [...ps, ...list] }); setTitle(''); setText(''); setMsg(`✔ Added for ${langs.map(l => LN[l]).join(' and ')}.`) } catch (e) { setMsg('✖ ' + (e as Error).message) }
  }
  const remove = async (id: string) => { try { await saveClass({ passages: list.filter(p => p.id !== id) }) } catch (e) { setMsg('✖ ' + (e as Error).message) } }
  return <>
    <div className="panel setup">
      <h2 className="h-sub"><Icon name="add" size={16} />Add a passage for the whole class</h2>
      <p className="muted small">It appears for every student under Passages → “Class passages (from Karan)” and in random tests. Paste Unicode Hindi (from news sites, Google) or Kruti Dev text — it is converted for you.</p>
      <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{l === 'hi' ? 'Hindi (Kruti Dev)' : l === 'rg' ? 'Hindi (Remington Gail)' : 'English'}</button>)}</div>
      {lang !== 'en' && <label className="chk"><input type="checkbox" checked={both} onChange={e => setBoth(e.target.checked)} /> Add it for both Kruti Dev and Remington Gail</label>}
      <input className="inp" placeholder="Title, e.g. CG Vyapam 2025 paper" value={title} onChange={e => setTitle(e.target.value)} />
      <textarea className="inp area" rows={8} placeholder="Paste the passage…" value={text} onChange={e => setText(e.target.value)} />
      {clean && lang !== 'en' && <div className={`passage small-pass ${fontCls(lang)}`}>{conv(lang, clean)}</div>}
      <div className="row gap wrap"><button className="btn primary" disabled={splitWords(clean).length < 5} onClick={add}><Icon name="add" size={13} />Add for the class</button>
        {clean && <span className="muted small">{splitWords(clean).length} words</span>}
        {msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}</div>
    </div>
    <div className="panel"><h2 className="h-sub"><Icon name="passage" size={16} />Class passages ({list.length})</h2>
      {list.length === 0 ? <p className="muted">None yet.</p> :
      <table className="tbl"><thead><tr><th>Title</th><th>Language</th><th>Words</th><th /></tr></thead>
        <tbody>{list.map(p => <tr key={p.id}><td>{p.title}</td><td>{LN[p.lang]}</td><td>{splitWords(p.text).length}</td>
          <td><button className="link" onClick={() => confirm(`Remove "${p.title}" (${LN[p.lang]}) for everyone?`) && remove(p.id)}>remove</button></td></tr>)}</tbody></table>}
    </div>
  </>
}

// ---------------------------------------------------------------- lesson unlock rules
function UnlockRules() {
  const cls = useStore(s => s.cls) ?? {}
  const passages = usePassages()
  const [lang, setLang] = useState<Lang>('hi')
  const [acc, setAcc] = useState<number | undefined>(cls.unlock?.acc)
  const [wpm, setWpm] = useState<number | undefined>(cls.unlock?.wpm)
  const [rules, setRules] = useState<Record<string, RuleEdit>>(cls.unlock?.rules ?? {})
  const [msg, setMsg] = useState('')
  const [shuf, setShuf] = useState(cls.lessonShuffle !== false)
  const course = courseFor(lang)
  const list = passages.filter(p => p.lang === lang)
  const num = (v: string) => v === '' ? undefined : Math.min(100000, Math.max(0, +v))
  const setRule = (id: string, patch: RuleEdit) => {
    const k = ruleKey(lang, id), r = { ...rules[k], ...patch }
    const next = { ...rules }
    if (r.acc === undefined && r.wpm === undefined && !r.passageId) delete next[k]; else next[k] = r
    setRules(next); setMsg('')
  }
  const save = async () => {
    try { await saveClass({ unlock: { acc, wpm, rules } }); setMsg('✔ Saved — students see the new rules when they open Lessons.') } catch (e) { setMsg('✖ ' + (e as Error).message) }
  }
  const dAcc = acc ?? 90, dWpm = wpm ?? 0
  return <div className="panel">
    <h2 className="h-sub"><Icon name="unlock" size={16} />Lesson unlock rules</h2>
    <label className="chk lesson-shuffle"><input type="checkbox" checked={shuf} onChange={async e => { const on = e.target.checked; setShuf(on); try { await saveClass({ lessonShuffle: on }); setMsg(on ? '✔ Lesson words now come in a new order every time.' : '✔ Every student now gets the same words, in the same order, for each lesson.') } catch (x) { setMsg('✖ ' + (x as Error).message); setShuf(!on) } }} />
      <span><b>Shuffle lesson words every time</b> — each attempt (and "Type again") gives the same practice keys in a new order, so students can't type from memory. Turn off to give everyone the same text (useful when you read it aloud or compare students).</span></label>
    <p className="muted small">A student opens the next lesson only after one attempt of this lesson reaches <b>both</b> the accuracy and the speed. If you pick a passage (for example a book page), they must also type that passage at the same accuracy and speed. Empty boxes use the default.</p>
    <div className="row gap wrap">
      <label className="row gap"><b>Default for every lesson:</b></label>
      <label className="row gap">Accuracy <input className="inp num" style={{ width: 84 }} type="number" min={0} max={100} placeholder="90" value={acc ?? ''} onChange={e => { setAcc(num(e.target.value)); setMsg('') }} /> %</label>
      <label className="row gap">Speed <input className="inp num" style={{ width: 84 }} type="number" min={0} placeholder="0" value={wpm ?? ''} onChange={e => { setWpm(num(e.target.value)); setMsg('') }} /> WPM</label>
    </div>
    {cls.unlockAll && <p className="bad-txt small">“Unlock all lessons” is ON in Class rules, so these rules are not used until you turn it off.</p>}
    <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{l === 'hi' ? 'Kruti Dev' : l === 'rg' ? 'Remington Gail' : 'English'}</button>)}</div>
    <table className="tbl rules-tbl">
      <thead><tr><th>#</th><th>Lesson</th><th>Accuracy %</th><th>Speed WPM</th><th>Must also type (optional)</th></tr></thead>
      <tbody>{course.map((l, i) => { const r = rules[ruleKey(lang, l.id)] ?? {}; return (
        <tr key={l.id}><td>{i + 1}</td><td><b>{l.name}</b></td>
          <td><input className="inp" type="number" min={0} max={100} placeholder={String(dAcc)} value={r.acc ?? ''} onChange={e => setRule(l.id, { acc: num(e.target.value) })} /></td>
          <td><input className="inp" type="number" min={0} placeholder={String(dWpm)} value={r.wpm ?? ''} onChange={e => setRule(l.id, { wpm: num(e.target.value) })} /></td>
          <td><select className="inp" value={r.passageId ?? ''} onChange={e => setRule(l.id, { passageId: e.target.value || undefined })}>
            <option value="">— nothing extra —</option>
            {groupsOf(list).map(([g, ps]) => <optgroup key={g} label={g}>{ps.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</optgroup>)}
          </select></td></tr>) })}</tbody>
    </table>
    <div className="row gap wrap"><button className="btn primary" onClick={save}><Icon name="check" size={13} />Save unlock rules</button>
      <button className="btn ghost" onClick={() => { const next = { ...rules }; for (const k of Object.keys(next)) if (k.startsWith(lang + ':')) delete next[k]; setRules(next) }}>Clear {lang === 'en' ? 'English' : lang === 'hi' ? 'Kruti Dev' : 'Remington'} lesson rules</button>
      {msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}</div>
  </div>
}

function targetOf(cls: { words?: { dailyWords?: number; lessonWords?: number; perStudent?: Record<string, WordTarget> } } | undefined, id: string) {
  const w = cls?.words, p = w?.perStudent?.[id]
  return { daily: p?.dailyWords ?? w?.dailyWords ?? 0, lesson: p?.lessonWords ?? w?.lessonWords ?? 0 }
}
function TodayWords({ r }: { r: StudentRow }) {
  const cls = useStore(s => s.cls)
  const n = (r.summary as Partial<Summary>).days?.[dayKey()] ?? 0
  const t = targetOf(cls, r.id).daily
  if (!t) return <span>{n}</span>
  return <span className={n >= t ? 'ok-txt' : n === 0 ? 'bad-txt' : ''}>{n} / {t}{n >= t && ' ✔'}</span>
}

// ---------------------------------------------------------------- word targets
function WordTargets({ rows }: { rows: StudentRow[] }) {
  const cls = useStore(s => s.cls)
  const [lessonW, setLessonW] = useState<number | undefined>(cls?.words?.lessonWords)
  const [dailyW, setDailyW] = useState<number | undefined>(cls?.words?.dailyWords)
  const [per, setPer] = useState<Record<string, WordTarget>>(cls?.words?.perStudent ?? {})
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [batch, setBatch] = useState('')
  const [bulk, setBulk] = useState<WordTarget>({})
  const [msg, setMsg] = useState('')
  const num = (v: string) => v === '' ? undefined : Math.min(1000000, Math.max(0, Math.round(+v)))
  const students = rows.filter(r => r.role === 'student' && (!batch || r.batch === batch))
  const batches = [...new Set(rows.map(r => r.batch).filter(Boolean))]
  const setOne = (id: string, patch: WordTarget) => {
    const v = { ...per[id], ...patch }, next = { ...per }
    if (v.lessonWords === undefined && v.dailyWords === undefined) delete next[id]; else next[id] = v
    setPer(next); setMsg('')
  }
  const applyBulk = (clear = false) => {
    const next = { ...per }
    for (const id of sel) {
      if (clear) { delete next[id]; continue }
      const v = { ...next[id] }
      if (bulk.lessonWords !== undefined) v.lessonWords = bulk.lessonWords
      if (bulk.dailyWords !== undefined) v.dailyWords = bulk.dailyWords
      next[id] = v
    }
    setPer(next); setMsg('')
  }
  const save = async () => {
    try { await saveClass({ words: { lessonWords: lessonW, dailyWords: dailyW, perStudent: per } }); setMsg('✔ Saved — students get the new targets when they open the site.') } catch (e) { setMsg('✖ ' + (e as Error).message) }
  }
  const today = dayKey()
  const allOn = students.length > 0 && students.every(s => sel.has(s.id))
  return <div className="panel">
    <h2 className="h-sub"><Icon name="keyboard" size={16} />Word targets</h2>
    <p className="muted small"><b>Words per lesson:</b> correct words a student must type in a lesson (adding up all their attempts) before the next lesson opens — so they practise each lesson several times. <b>Daily words:</b> the target shown on the student's Home page every day. 0 or empty = no target.</p>
    <div className="row gap wrap">
      <b>Whole class:</b>
      <label className="row gap">Words per lesson <input className="inp num" type="number" min={0} placeholder="0" value={lessonW ?? ''} onChange={e => { setLessonW(num(e.target.value)); setMsg('') }} /></label>
      <label className="row gap">Daily words <input className="inp num" type="number" min={0} placeholder="0" value={dailyW ?? ''} onChange={e => { setDailyW(num(e.target.value)); setMsg('') }} /></label>
    </div>

    <h2 className="h-sub"><Icon name="users" size={16} />Different target for some students</h2>
    <div className="row gap wrap">
      <select className="inp" style={{ width: 'auto' }} value={batch} onChange={e => setBatch(e.target.value)}><option value="">All batches</option>{batches.map(b => <option key={b}>{b}</option>)}</select>
      <span className="muted small">Tick students, then set their numbers together — or type in a row. Empty = class target.</span>
    </div>
    {sel.size > 0 && <div className="wt-bulk"><b>{sel.size} selected:</b>
      <label className="row gap">Words per lesson <input className="inp" type="number" min={0} value={bulk.lessonWords ?? ''} onChange={e => setBulk({ ...bulk, lessonWords: num(e.target.value) })} /></label>
      <label className="row gap">Daily words <input className="inp" type="number" min={0} value={bulk.dailyWords ?? ''} onChange={e => setBulk({ ...bulk, dailyWords: num(e.target.value) })} /></label>
      <button className="btn sm primary" disabled={bulk.lessonWords === undefined && bulk.dailyWords === undefined} onClick={() => applyBulk()}>Apply</button>
      <button className="btn sm ghost" onClick={() => applyBulk(true)}>Use class target</button></div>}
    {students.length === 0 ? <div className="empty">No students yet.</div> :
    <table className="tbl wt-tbl">
      <thead><tr><th><input type="checkbox" checked={allOn} onChange={e => setSel(e.target.checked ? new Set(students.map(s => s.id)) : new Set())} aria-label="Select all" /></th>
        <th>Student</th><th>Words today</th><th>Words per lesson</th><th>Daily words</th></tr></thead>
      <tbody>{students.map(r => { const p = per[r.id] ?? {}; const n = (r.summary as Partial<Summary>).days?.[today] ?? 0; const t = p.dailyWords ?? dailyW ?? 0; return (
        <tr key={r.id}>
          <td><input type="checkbox" checked={sel.has(r.id)} onChange={e => { const x = new Set(sel); if (e.target.checked) x.add(r.id); else x.delete(r.id); setSel(x) }} aria-label={'Select ' + r.full_name} /></td>
          <td><b>{r.full_name}</b><div className="muted small">{r.username}{r.batch && ` · ${r.batch}`}</div></td>
          <td className={t ? (n >= t ? 'ok-txt' : '') : ''}>{n}{t ? ` / ${t}` : ''}</td>
          <td><input className="inp" type="number" min={0} placeholder={String(lessonW ?? 0)} value={p.lessonWords ?? ''} onChange={e => setOne(r.id, { lessonWords: num(e.target.value) })} /></td>
          <td><input className="inp" type="number" min={0} placeholder={String(dailyW ?? 0)} value={p.dailyWords ?? ''} onChange={e => setOne(r.id, { dailyWords: num(e.target.value) })} /></td>
        </tr>) })}</tbody>
    </table>}
    <div className="row gap wrap"><button className="btn primary" onClick={save}><Icon name="check" size={13} />Save word targets</button>
      {msg && <span className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</span>}</div>
  </div>
}

// ---------------------------------------------------------------- reset (fresh start)
function ResetPanel({ rows, onDone }: { rows: StudentRow[]; onDone: () => void }) {
  const [o, setO] = useState({ results: true, students: false, classCfg: false, admin: false })
  const [ask, setAsk] = useState(false)
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const nStu = rows.filter(r => r.role === 'student').length
  const nothing = !o.results && !o.students && !o.classCfg && !o.admin
  const what = [o.students && `delete ${nStu} student account${nStu === 1 ? '' : 's'}`, o.results && 'clear all students\' practice results', o.admin && 'clear your own (admin) practice results', o.classCfg && 'clear class settings'].filter(Boolean).join(', ')
  const go = async () => {
    setBusy(true); setMsg('')
    try {
      const r = await adminReset(o)
      setMsg(`✔ Done. ${o.students ? `${r.students_deleted} student account(s) deleted${r.testseries_kept ? `, ${r.testseries_kept} kept because they use Test Series (only their typing data was cleared)` : ''}. ` : ''}${o.results ? `${r.accounts_cleared} student account(s) cleared. ` : ''}${o.admin ? 'Your admin results cleared. ' : ''}${o.classCfg ? 'Class settings cleared.' : ''}`)
      setAsk(false); setWord(''); setO({ results: true, students: false, classCfg: false, admin: false }); onDone()
    } catch (e) { setMsg('✖ ' + (e as Error).message) } finally { setBusy(false) }
  }
  const Opt = ({ k, title, sub }: { k: keyof typeof o; title: string; sub: string }) =>
    <label className="toggle-row"><span className="badge-ic tone-red" style={{ width: 36, height: 36 }}><Icon name={k === 'students' ? 'disable' : k === 'results' ? 'eraser' : k === 'admin' ? 'admin' : 'rules'} size={15} /></span>
      <span className="tr-text"><b>{title}</b><span>{sub}</span></span>
      <input type="checkbox" className="switch" checked={o[k]} onChange={e => { setO({ ...o, [k]: e.target.checked }); setAsk(false); setMsg('') }} /></label>
  return <div className="panel danger-panel">
    <h2 className="h-sub"><Icon name="eraser" size={16} />Reset — fresh start</h2>
    <p className="muted small">Choose what to remove. Your own admin login always stays. This cannot be undone, so download a CSV from the Students tab first if you need a record.</p>
    <div className="toggles" style={{ gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <Opt k="results" title="Clear students' practice results" sub="Every student's tests, mistakes, lessons passed and daily log go back to zero. Logins stay." />
      <Opt k="admin" title="Clear my (admin) practice results" sub="Your own tests, mistakes, lessons and daily log. Your login and password stay." />
      <Opt k="students" title={`Delete all student accounts (${nStu})`} sub="Removes every student login and their data. Admin logins stay." />
      <Opt k="classCfg" title="Clear class settings" sub="Notice, class rules, lesson unlock rules, word targets, class passages and book text fixes." />
    </div>
    {!ask ? <button className="btn danger" style={{ alignSelf: 'flex-start' }} disabled={nothing} onClick={() => { setAsk(true); setWord('') }}><Icon name="eraser" size={13} />Reset…</button> :
    <div className="confirm-box">
      <b><Icon name="mistakes" size={15} /> Do you really want to reset?</b>
      <p>This will {what}. It cannot be undone.</p>
      <label className="lf"><span>Type <code>RESET</code> to confirm</span><input className="inp" style={{ maxWidth: 220 }} value={word} onChange={e => setWord(e.target.value)} autoFocus /></label>
      <div className="row gap wrap">
        <button className="btn danger-solid" disabled={word.trim().toUpperCase() !== 'RESET' || busy} onClick={go}><Icon name="eraser" size={13} />{busy ? 'Resetting…' : 'Yes, reset now'}</button>
        <button className="btn ghost" onClick={() => { setAsk(false); setWord('') }}>Cancel</button>
      </div>
    </div>}
    {msg && <p className={msg.startsWith('✔') ? 'ok-txt' : 'bad-txt'}>{msg}</p>}
  </div>
}
