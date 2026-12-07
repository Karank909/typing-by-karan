"""Fees: access only while paid; lock screen; reminder; admin records payments, activates, pauses."""
import datetime as dt
src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
S = './shots/fee_'
T = today_ist(); iso = lambda d: d.isoformat()
def add(name, full, fees):
    i = str(uuid.uuid4()); DB['users'][name] = (i, 'pw')
    DB['profiles'].append({'id': i, 'username': name, 'full_name': full, 'role': 'student', 'batch': 'B', 'phone': '', 'active': True, 'created_at': '2026-12-01T10:00:00Z', 'fees_until': fees})
    DB['student_state'][i] = {'state': {'results': [], 'weak': {}}, 'summary': {}, 'updated_at': None}; return i
NEW = add('neha', 'Neha Patel', None)                          # never paid
OLD = add('amit', 'Amit Kumar', iso(T - dt.timedelta(days=1))) # ended yesterday
DUE = add('ravi', 'Ravi Sahu', iso(T + dt.timedelta(days=2)))  # ends in 2 days
OK = add('sita', 'Sita Verma', iso(T + dt.timedelta(days=40)))
DB['site'] = {'whatsapp': '9876543210', 'phone': '9876543210'}
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1280, 'height': 860}); photos(ctx)
    ctx.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(600)
    def login(u, pw='pw'):
        if pg.locator('.side-foot >> text=Log out').count(): pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
        if pg.locator('.lock-out').count(): pg.click('.lock-out'); pg.wait_for_timeout(500)
        to_login(pg, u); pg.fill('input[autocomplete=username]', u); pg.fill('input[type=password]', pw); pg.click('button.lg-btn'); pg.wait_for_timeout(1100)
    # never paid -> not activated screen
    login('neha')
    check(pg.locator('.lock-card').count() == 1 and pg.locator('.side').count() == 0, 'unpaid student sees lock screen, not the app')
    check('not activated yet' in pg.inner_text('.lock-card'), 'never-paid wording')
    wa = pg.locator('.lock-card a[href^="https://wa.me/"]').get_attribute('href') or ''
    check('919876543210' in wa and 'neha' in wa, 'WhatsApp button with name/username')
    pg.screenshot(path=S + 'lock_new.png')
    pg.goto(URL + '#lessons'); pg.wait_for_timeout(700); check(pg.locator('.side').count() == 0, 'cannot reach app pages by URL')
    # expired
    login('amit')
    t = pg.inner_text('.lock-card'); check('Your access is paused' in t and 'saved safely' in t, 'expired student: paused screen, progress safe')
    pg.screenshot(path=S + 'lock_expired.png')
    # server refuses saving for a locked student (even outside the website)
    pg.evaluate("""async () => { const k = JSON.parse(sessionStorage.getItem('tbk-auth') ?? localStorage.getItem('tbk-auth')); window.__r = await fetch('https://sqvkswfvcqbjggchiixw.supabase.co/rest/v1/student_state?user_id=eq.' + k.user.id, {method: 'PATCH', headers: {authorization: 'Bearer ' + k.access_token, apikey: 'x', 'content-type': 'application/json'}, body: JSON.stringify({state: {results: [1]}})}).then(r => r.status) }""")
    check(pg.evaluate('window.__r') == 403, 'server blocks saving for unpaid student')
    # check again (still locked) then Karan records payment -> unlock without logging out
    pg.click('text=I have paid — check again'); pg.wait_for_timeout(600)
    check('not activated it yet' in pg.inner_text('.lock-card'), 'check again: still locked message')
    a = b.new_context(viewport={'width': 1280, 'height': 900}); photos(a); a.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    ap = a.new_page(); ap.on('dialog', lambda d: d.accept()); ap.goto(URL + '#admin-login'); ap.wait_for_timeout(500)
    ap.fill('input[autocomplete=username]', 'karan'); ap.fill('input[type=password]', 'pw-admin'); ap.click('button.lg-btn'); ap.wait_for_timeout(1000)
    ap.click('.side nav >> text=Admin'); ap.wait_for_timeout(600); ap.click('.admin-tabs >> text=Students'); ap.wait_for_timeout(400)
    rows = ap.locator('.admin-tbl tbody tr').all_inner_texts()
    def row(n): return [r for r in rows if n in r][0]
    check('Not activated' in row('Neha') and 'Expired' in row('Amit') and 'Ends in 2d' in row('Ravi') and 'Paid till' in row('Sita'), 'student list shows fee status')
    cards = ap.inner_text('.cards'); check('2 locked' in cards and '1 due soon' in cards, f'fees card counts')
    ap.screenshot(path=S + 'admin_list.png', full_page=True)
    ap.click('.admin-tbl >> text=Amit Kumar'); ap.wait_for_timeout(700)
    ap.fill('.fee-form input[inputmode=numeric]', '700'); ap.select_option('.fee-form select >> nth=0', '1')
    ap.click('.fee-form >> text=Record payment'); ap.wait_for_timeout(700)
    amit = next(x for x in DB['profiles'] if x['id'] == OLD)
    exp = T.replace(month=T.month % 12 + 1, year=T.year + (T.month == 12)) - dt.timedelta(days=1)
    check(amit['fees_until'] == iso(exp), f'expired: 1 month from today -> {amit["fees_until"]} == {exp}')
    check('₹700' in ap.inner_text('.fee-tbl') and 'Cash' in ap.inner_text('.fee-tbl'), 'payment in history')
    check('Paid till' in ap.inner_text('.fees-panel'), 'badge updates to paid')
    ap.screenshot(path=S + 'admin_detail.png', full_page=True)
    # student taps "check again" -> app opens, practice saves
    pg.click('text=I have paid — check again'); pg.wait_for_timeout(1200)
    check(pg.locator('.side').count() == 1 and pg.locator('.lock-card').count() == 0, 'after payment: unlocked without logging out')
    # early payment adds after current end (no days lost)
    ap.click('text=All students'); ap.wait_for_timeout(500); ap.click('.admin-tbl >> text=Sita Verma'); ap.wait_for_timeout(600)
    ap.fill('.fee-form input[inputmode=numeric]', '1400'); ap.select_option('.fee-form select >> nth=0', '2'); ap.click('.fee-form >> text=Record payment'); ap.wait_for_timeout(700)
    sita = next(x for x in DB['profiles'] if x['id'] == OK)
    frm = T + dt.timedelta(days=41); m = frm.month - 1 + 2; y = frm.year + m // 12; m = m % 12 + 1
    import calendar; e2 = dt.date(y, m, min(frm.day, calendar.monthrange(y, m)[1])) - dt.timedelta(days=1)
    check(sita['fees_until'] == iso(e2), f'early payment extends from old end ({sita["fees_until"]} == {e2})')
    # manual activate + pause
    ap.click('text=All students'); ap.wait_for_timeout(500); ap.click('.admin-tbl >> text=Neha Patel'); ap.wait_for_timeout(600)
    d15 = iso(T + dt.timedelta(days=15)); ap.fill('.fee-manual input[type=date]', d15); ap.click('text=Activate till this date'); ap.wait_for_timeout(600)
    check(next(x for x in DB['profiles'] if x['id'] == NEW)['fees_until'] == d15, 'manual activate till date')
    ap.click('text=Pause access now'); ap.wait_for_timeout(600)
    check(next(x for x in DB['profiles'] if x['id'] == NEW)['fees_until'] == iso(T - dt.timedelta(days=1)), 'pause sets yesterday')
    # reminder for ending soon
    login('ravi')
    check(pg.locator('.side').count() == 1 and 'ends in 2 days' in pg.inner_text('.fee-remind'), 'reminder 3 days before')
    pg.screenshot(path=S + 'reminder.png')
    login('sita'); check(pg.locator('.fee-remind').count() == 0, 'no reminder when plenty left')
    # admin adds a new student with 1 month paid -> works at once; "not paid" -> locked
    ap.click('.admin-tabs >> text=New admission'); ap.wait_for_timeout(300)
    ap.fill('.form-grid input >> nth=0', 'Rohit Verma'); ap.fill('label:has-text("Fees paid now") input', '700')
    (ap.locator('.consent-ck').first.check() if ap.locator('.consent-ck').count() else None); ap.click('text=Create login'); ap.wait_for_timeout(800)
    ro = next(x for x in DB['profiles'] if x['full_name'] == 'Rohit Verma')
    check(ro['fees_until'] and ro['fees_until'] >= iso(T + dt.timedelta(days=27)) and any(x['user_id'] == ro['id'] and x['amount'] == 700 for x in DB['pay']), 'new student paid at admission is active')
    ap.screenshot(path=S + 'admin_add.png', full_page=True)
    # admin never locked
    check(ap.locator('.lock-card').count() == 0, 'admin never locked')
    # phone lock screen
    m = b.new_context(viewport={'width': 390, 'height': 800}); photos(m); m.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    mp = m.new_page(); mp.goto(URL + '#login'); mp.wait_for_timeout(500)
    mp.fill('input[autocomplete=username]', 'neha'); mp.fill('input[type=password]', 'pw'); mp.click('button.lg-btn'); mp.wait_for_timeout(1000)
    check(mp.locator('.lock-card').count() == 1 and mp.evaluate('document.documentElement.scrollWidth') <= 392, 'phone lock screen fits')
    mp.screenshot(path=S + 'm_lock.png')
    check(errs == [], f'no page errors {errs}')
    b.close()
print('PASS', n, 'FAIL', len(fails))
