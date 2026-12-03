import { SiteInfoPanel } from './siteAdmin'
import { FeesPanel, FeeBadge } from './fees'
import { useEffect, useMemo, useState } from 'react'
import { useStore, uid, type Lang, type ProfileData, type ClassCfg, type Passage } from './lib/store'
import { feeInfo, adminAddPayment, todayIST, adminReset, adminList, adminState, adminCreate, adminSetPassword, adminPassword, adminUpdate, adminDelete, adminResetProgress, saveClass, useCloud, type StudentRow, type Summary } from './lib/cloud'
import { unicodeToKrutidev, krutidevToUnicode, isDevanagari } from './lib/krutidev'
import { splitWords } from './lib/diff'
import { activeWeak } from './lib/coach'
import { PageHead, Icon } from './components/ui'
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

type View = 'students' | 'add' | 'class' | 'unlock' | 'words' | 'passages' | 'site' | 'reset'

export function Admin() {
  const me = useCloud().me
  const [view, setView] = useState<View>('students')
  const [rows, setRows] = useState<StudentRow[] | null>(null)
  const [err, setErr] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const reload = () => adminList().then(r => { setRows(r); setErr('') }).catch(e => setErr((e as Error).message))
  useEffect(() => { reload() }, [])
  if (me?.role !== 'admin') return <div className="empty">Only the admin can open this page.</div>
  const student = rows?.find(r => r.id === open)

  return (
    <div className="page">
      <PageHead title="Admin panel" icon="admin" tone="grad" sub="Your class — students, their progress, and the rules everyone follows." />
      <div className="admin-tabs">
        {([['students', 'Students', 'users'], ['add', 'Add student', 'adduser'], ['class', 'Class rules & notice', 'notice'], ['unlock', 'Lesson unlock rules', 'unlock'], ['words', 'Word targets', 'keyboard'], ['passages', 'Class passages', 'passage'], ['site', 'Institute info', 'building'], ['reset', 'Reset', 'eraser']] as [View, string, string][]).map(([k, n, ic]) =>
          <button key={k} className={view === k ? 'on' : ''} onClick={() => { setView(k); setOpen(null) }}><Icon name={ic} size={14} />{n}</button>)}
      </div>
      {err && <div className="banner"><span>✖ {err}</span><button className="btn sm" onClick={reload}>Try again</button></div>}
      {view === 'students' && (student ? <StudentDetail s={student} onBack={() => setOpen(null)} onChanged={reload} meId={me.id} /> :
        rows ? <StudentList rows={rows} onOpen={setOpen} onAdd={() => setView('add')} /> : !err && <p className="muted">Loading students…</p>)}
      {view === 'add' && <AddStudent batches={[...new Set((rows ?? []).map(r => r.batch).filter(Boolean))]} onDone={reload} />}
      {view === 'class' && <ClassRules />}
      {view === 'unlock' && <UnlockRules />}
      {view === 'words' && (rows ? <WordTargets rows={rows} /> : <p className="muted">Loading students…</p>)}
      {view === 'passages' && <ClassPassages />}
      {view === 'site' && <SiteInfoPanel />}
      {view === 'reset' && <ResetPanel rows={rows ?? []} onDone={reload} />}
    </div>
  )
}

// ---------------------------------------------------------------- student list
function StudentList({ rows, onOpen, onAdd }: { rows: StudentRow[]; onOpen: (id: string) => void; onAdd: () => void }) {
  const [q, setQ] = useState('')
  const [batch, setBatch] = useState('')
  const [sort, setSort] = useState<'name' | 'active' | 'wpm' | 'acc'>('active')
  const batches = [...new Set(rows.map(r => r.batch).filter(Boolean))]
  const students = rows.filter(r => r.role === 'student')
  const sm = (r: StudentRow) => r.summary as Partial<Summary>
  const list = useMemo(() => rows
    .filter(r => (!batch || r.batch === batch) && (!q || (r.full_name + ' ' + r.username + ' ' + r.phone).toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => sort === 'name' ? a.full_name.localeCompare(b.full_name)
      : sort === 'wpm' ? Math.max(...Object.values(sm(b).best ?? { x: 0 })) - Math.max(...Object.values(sm(a).best ?? { x: 0 }))
      : sort === 'acc' ? (sm(b).acc7 ?? 0) - (sm(a).acc7 ?? 0)
      : (Date.parse(sm(b).last ?? '') || 0) - (Date.parse(sm(a).last ?? '') || 0)), [rows, q, batch, sort])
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
        <select className="inp" style={{ width: 'auto' }} value={batch} onChange={e => setBatch(e.target.value)}><option value="">All batches</option>{batches.map(b => <option key={b}>{b}</option>)}</select>
        <select className="inp" style={{ width: 'auto' }} value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          <option value="active">Last practice first</option><option value="name">Name A–Z</option><option value="wpm">Best speed</option><option value="acc">Best accuracy</option></select>
      </div>
      <div className="row gap"><button className="btn ghost" onClick={exportCsv}><Icon name="export" size={13} />Export CSV</button><button className="btn primary" onClick={onAdd}><Icon name="adduser" size={13} />Add student</button></div>
    </div>
    {list.length === 0 ? <div className="empty">{rows.length <= 1 ? 'No students yet. Click “+ Add student” to create the first login.' : 'No student matches.'}</div> :
    <table className="tbl admin-tbl">
      <thead><tr><th>Student</th><th>Last practice</th><th>Words today</th><th>This week</th><th>Best WPM <span className="muted">KD · RG · EN</span></th><th>Accuracy</th><th>Lessons</th><th /></tr></thead>
      <tbody>{list.map(r => { const s = sm(r); return (
        <tr key={r.id} className={r.active ? '' : 'off'} onClick={() => onOpen(r.id)} style={{ cursor: 'pointer' }}>
          <td><div className="stu-cell"><span className="stu-av">{r.full_name.trim()[0]?.toUpperCase()}</span><div><b>{r.full_name}</b>{r.role === 'admin' && <span className="tag">admin</span>}{!r.active && <span className="tag bad">disabled</span>}{r.role !== 'admin' && r.active && <FeeBadge f={feeInfo(r.fees_until ?? null)} />}<div className="muted small">{r.username}{r.batch && ` · ${r.batch}`}</div></div></div></td>
          <td className={isToday(s.last) ? 'ok-txt' : ''}>{ago(s.last)}</td>
          <td><TodayWords r={r} /></td>
          <td>{s.tests7 ?? 0} tests · {s.minutes7 ?? 0} min</td>
          <td><b>{s.best?.hi ?? 0}</b> · <b>{s.best?.rg ?? 0}</b> · <b>{s.best?.en ?? 0}</b></td>
          <td>{s.tests7 ? <span className={(s.acc7 ?? 0) >= 90 ? 'ok-txt' : (s.acc7 ?? 0) < 75 ? 'bad-txt' : ''}>{s.acc7}%</span> : <span className="muted">—</span>}</td>
          <td>{s.lessons?.hi ?? 0} Hindi · {s.lessons?.en ?? 0} Eng</td>
          <td><button className="btn sm">Open <Icon name="next" size={11} /></button></td>
        </tr>) })}</tbody>
    </table>}
  </>
}

// ---------------------------------------------------------------- one student
function StudentDetail({ s, onBack, onChanged, meId }: { s: StudentRow; onBack: () => void; onChanged: () => void; meId: string }) {
  const [data, setData] = useState<ProfileData | null>(null)
  const [lang, setLang] = useState<Lang>('hi')
  const [form, setForm] = useState({ full_name: s.full_name, batch: s.batch, phone: s.phone, active: s.active })
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState('')
  const [cur, setCur] = useState<{ password: string; set_at: string } | null | undefined>(undefined)
  const [showPw, setShowPw] = useState(false)
  const self = s.id === meId
  useEffect(() => { adminState(s.id).then(setData).catch(e => setMsg('✖ ' + (e as Error).message)) }, [s.id])
  useEffect(() => { adminPassword(s.id).then(setCur) }, [s.id])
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
    <div className="panel">
      <div className="row gap wrap between"><div><h2 className="h-sub" style={{ margin: 0 }}>{s.full_name}</h2>
        <span className="muted">username <code>{s.username}</code> · joined {new Date(s.created_at).toLocaleDateString('en-IN')} · last practice {ago(sm.last)}</span></div>
        <div className="row gap"><span className="chip">{sm.tests ?? 0} tests</span><span className="chip">{sm.minutes ?? 0} min total</span></div></div>
      <div className="form-grid">
        <label><span>Name</span><input className="inp" value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} /></label>
        <label><span>Batch</span><input className="inp" value={form.batch} onChange={e => setForm({ ...form, batch: e.target.value })} placeholder="e.g. Morning 8 AM" /></label>
        <label><span>Phone</span><input className="inp" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></label>
        <label className="chk" style={{ alignSelf: 'end' }}><input type="checkbox" checked={form.active} disabled={self} onChange={e => setForm({ ...form, active: e.target.checked })} /> Account active (can log in)</label>
      </div>
      <div className="row gap wrap"><button className="btn primary" onClick={() => act(() => adminUpdate(s.id, form), 'Saved.')}><Icon name="check" size={13} />Save details</button></div>
      <div className="pw-now row gap wrap">
        <Icon name="key" size={14} /><span>Current password:</span>
        {cur === undefined ? <span className="muted">loading…</span>
          : cur ? <><code className="pw-code">{showPw ? cur.password : '••••••••'}</code>
            <button className="btn ghost sm" onClick={() => setShowPw(!showPw)}><Icon name={showPw ? 'eyeoff' : 'eye'} size={13} />{showPw ? 'Hide' : 'Show'}</button>
            <button className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(cur.password); setMsg('✔ Password copied.') }}><Icon name="copy" size={13} />Copy</button>
            <span className="muted small">set {new Date(cur.set_at).toLocaleDateString('en-IN')}</span></>
          : <span className="muted small">Not saved — this password was made before the website started keeping them. Reset it once below and it will show here.</span>}
      </div>
      <div className="row gap wrap">
        <input className="inp" style={{ maxWidth: 220 }} placeholder="New password" value={pw} onChange={e => setPw(e.target.value)} />
        <button className="btn ghost sm" onClick={() => setPw(genPassword())}>Suggest</button>
        <button className="btn" disabled={pw.length < 6} onClick={() => act(async () => { await adminSetPassword(s.id, pw); setCur(await adminPassword(s.id)); setShowPw(true); setPw('') }, `Password changed. New password: ${pw}`)}><Icon name="key" size={13} />Reset password</button>
      </div>
      <div className="row gap wrap danger-row">
        <button className="btn ghost" onClick={() => confirm(`Delete all practice results and mistakes of ${s.full_name}? The login stays.`) && act(async () => { await adminResetProgress(s.id); setData(await adminState(s.id)) }, 'Progress cleared.')}><Icon name="eraser" size={13} />Clear progress</button>
        {!self && <button className="btn ghost danger" onClick={() => confirm(`Delete ${s.full_name}'s account and ALL their results? This cannot be undone.`) && act(async () => { await adminDelete(s.id); onBack() }, 'Deleted.')}><Icon name="trash" size={13} />Delete account</button>}
      </div>
    </div>

    {s.role !== 'admin' && <FeesPanel userId={s.id} name={s.full_name} until={s.fees_until ?? null} onChange={onChanged} />}

    <div className="seg">{(['hi', 'rg', 'en'] as Lang[]).map(l => <button key={l} className={lang === l ? 'on' : ''} onClick={() => setLang(l)}>{LN[l]}</button>)}</div>
    {!data ? <p className="muted">Loading results…</p> : <>
      <div className="cards">
        <div className="card"><div className="lbl"><Icon name="gauge" size={13} />Best exam speed</div><div className="val">{sm.best?.[lang] ?? 0}<small> WPM</small></div></div>
        <div className="card"><div className="lbl"><Icon name="lessons" size={13} />Lessons passed</div><div className="val">{sm.lessons?.[lang] ?? 0}</div></div>
        <div className="card"><div className="lbl"><Icon name="list" size={13} />Tests in {LN[lang]}</div><div className="val">{rs.length}</div></div>
        <div className="card bad"><div className="lbl"><Icon name="spell" size={13} />Weak words</div><div className="val">{weak.length}</div></div>
      </div>
      {exams.length >= 2 ? <Chart data={exams} target={lang === 'en' ? data.settings.targetEn : data.settings.targetHi} /> : <p className="muted small">Not enough {LN[lang]} exam tests for a graph yet.</p>}
      <h2 className="h-sub" style={{ marginTop: 8 }}><Icon name="today" size={16} />Daily log</h2>
      <DailyLog p={data} dailyWords={targetOf(cls, s.id).daily} goalMin={data.settings.dailyGoalMin} />
      {weak.length > 0 && <div className="panel"><h2 className="h-sub"><Icon name="spell" size={16} />Words {s.full_name.split(' ')[0]} gets wrong</h2>
        <div className="chips">{weak.slice(0, 40).map(w => <span key={w.word} className="chip lg"><span className={fontCls(lang)} style={{ fontSize: 20 }}>{w.word}</span> <b>×{w.wrong}</b></span>)}</div></div>}
      {rs.length > 0 && <ResultTable results={rs.slice().reverse().slice(0, 100)} />}
    </>}
  </>
}

// ---------------------------------------------------------------- add student
function AddStudent({ batches, onDone }: { batches: string[]; onDone: () => void }) {
  const [f, setF] = useState({ full_name: '', username: '', password: genPassword(), batch: batches[0] ?? '', phone: '', role: 'student' as 'student' | 'admin' })
  const [userEdited, setUserEdited] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [made, setMade] = useState<{ name: string; username: string; password: string } | null>(null)
  const [fee, setFee] = useState({ amount: '', months: 1 })
  const card = made ? `Karan Typing & Computer Institute — login\nWebsite: ${SITE}\nName: ${made.name}\nUsername: ${made.username}\nPassword: ${made.password}` : ''
  const submit = async () => {
    setBusy(true); setErr('')
    try {
      const id = await adminCreate({ ...f, username: f.username.trim().toLowerCase() }) as string
      if (f.role === 'student' && fee.months > 0 && id) await adminAddPayment(id, { amount: +fee.amount || 0, months: fee.months, note: 'At admission', paidOn: todayIST() })
      setMade({ name: f.full_name, username: f.username.trim().toLowerCase(), password: f.password })
      setF({ ...f, full_name: '', username: '', password: genPassword(), phone: '' }); setUserEdited(false)
      onDone()
    } catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  return <div className="panel setup">
    <h2 className="h-sub"><Icon name="adduser" size={16} />Add a student</h2>
    <p className="muted small">The student logs in with this username and password on any computer or phone. They can change the password later in Settings.</p>
    <div className="form-grid">
      <label><span>Full name</span><input className="inp" value={f.full_name} autoFocus onChange={e => setF({ ...f, full_name: e.target.value, username: userEdited ? f.username : slug(e.target.value) })} placeholder="e.g. Priya Sahu" /></label>
      <label><span>Username</span><input className="inp" value={f.username} onChange={e => { setUserEdited(true); setF({ ...f, username: e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, '') }) }} placeholder="e.g. priya" /></label>
      <label><span>Password</span><div className="row gap"><input className="inp" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} /><button className="btn ghost sm" onClick={() => setF({ ...f, password: genPassword() })}>New</button></div></label>
      <label><span>Batch</span><input className="inp" list="batches" value={f.batch} onChange={e => setF({ ...f, batch: e.target.value })} placeholder="e.g. Morning 8 AM" /><datalist id="batches">{batches.map(b => <option key={b} value={b} />)}</datalist></label>
      <label><span>Phone (optional)</span><input className="inp" value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></label>
      {f.role === 'student' && <>
        <label><span>Fees paid now (₹)</span><input className="inp" inputMode="numeric" placeholder="e.g. 700" value={fee.amount} onChange={e => setFee({ ...fee, amount: e.target.value.replace(/\D/g, '') })} /></label>
        <label><span>Access</span><select className="inp" value={fee.months} onChange={e => setFee({ ...fee, months: +e.target.value })}>
          {[1, 2, 3, 6, 12].map(m => <option key={m} value={m}>Active for {m} month{m > 1 ? 's' : ''}</option>)}<option value={0}>Not paid yet — activate later</option></select></label>
      </>}
      <label><span>Role</span><select className="inp" value={f.role} onChange={e => setF({ ...f, role: e.target.value as 'student' | 'admin' })}><option value="student">Student</option><option value="admin">Admin (another teacher)</option></select></label>
    </div>
    {err && <p className="bad-txt">✖ {err}</p>}
    <button className="btn primary lg" style={{ alignSelf: 'flex-start' }} disabled={busy || !f.full_name.trim() || f.username.length < 3 || f.password.length < 6} onClick={submit}><Icon name="adduser" size={14} />{busy ? 'Creating…' : 'Create login'}</button>
    {made && <div className="cred">
      <b>✔ Login created — give this to {made.name}:</b>
      <pre>{card}</pre>
      <div className="row gap"><button className="btn sm" onClick={() => navigator.clipboard?.writeText(card)}><Icon name="copy" size={12} />Copy</button>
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
    <label className="fld"><span>Exam time</span><select value={f.examDuration ?? ''} onChange={e => setF({ ...f, examDuration: num(e.target.value) })}>
      <option value="">Student chooses</option>{[1, 2, 5, 10, 15, 30].map(m => <option key={m} value={m}>{m} minutes</option>)}</select></label>
    <label className="fld"><span>Hindi target (WPM)</span><input className="inp num" type="number" value={f.targetHi ?? ''} placeholder="25" onChange={e => setF({ ...f, targetHi: num(e.target.value) })} /></label>
    <label className="fld"><span>English target (WPM)</span><input className="inp num" type="number" value={f.targetEn ?? ''} placeholder="30" onChange={e => setF({ ...f, targetEn: num(e.target.value) })} /></label>
    <label className="fld"><span>Daily goal (minutes)</span><input className="inp num" type="number" value={f.dailyGoalMin ?? ''} placeholder="30" onChange={e => setF({ ...f, dailyGoalMin: num(e.target.value) })} /></label>
    <div className="row gap wrap"><button className="btn primary" onClick={() => save({ notice: f.notice, unlockAll: f.unlockAll, noBackspaceInExam: f.noBackspaceInExam, examDuration: f.examDuration, targetHi: f.targetHi, targetEn: f.targetEn, dailyGoalMin: f.dailyGoalMin })}><Icon name="check" size={13} />Save for the class</button>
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
      setMsg(`✔ Done. ${o.students ? `${r.students_deleted} student account(s) deleted. ` : ''}${o.results ? `${r.accounts_cleared} student account(s) cleared. ` : ''}${o.admin ? 'Your admin results cleared. ' : ''}${o.classCfg ? 'Class settings cleared.' : ''}`)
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
