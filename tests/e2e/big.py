"""Big data: 1,100 students, 3,000 bills, a student with 3,000 results + 650 weak words. Paging, totals, 1000-row limit, archive."""
import datetime as dt, random
random.seed(7)
src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
S = './shots/big_'
T = today_ist(); iso = lambda d: d.isoformat()
ids = []
for i in range(1100):
    u = str(uuid.uuid4()); name = f's{i:04d}'; DB['users'][name] = (u, 'pw')
    DB['profiles'].append({'id': u, 'username': name, 'full_name': f'Student {i:04d}', 'role': 'student', 'batch': ['Morning', 'Evening'][i % 2], 'phone': '', 'active': i % 5 != 0,
                           'created_at': (dt.datetime(2025, 1, 1) + dt.timedelta(minutes=i)).isoformat() + 'Z', 'fees_until': iso(T + dt.timedelta(days=30))})
    DB['student_state'][u] = {'state': {'results': [], 'weak': {}}, 'summary': {'tests': i}, 'updated_at': None}; ids.append(u)
modes = ['Cash', 'UPI', 'Card', 'Bank transfer', 'Other']
for i in range(3000):
    d = T - dt.timedelta(days=random.randint(0, 364)); amt = random.choice([500, 700, 750, 1400])
    DB['pay'].append({'id': i + 1, 'user_id': ids[i % 1100], 'amount': amt, 'months': 1, 'paid_on': iso(d), 'until': iso(d + dt.timedelta(days=30)), 'note': '', 'created_at': '', 'mode': random.choice(modes), 'receipt_no': f'KTCI-{d.year}-{i + 1:04d}'})
DB['rseq'] = 3000
# heavy student: 10 tests a day for 300 days, a best exam of 61 WPM long ago, and 20 unpassed-lesson attempts long ago
H = str(uuid.uuid4()); DB['users']['heavy'] = (H, 'pw')
DB['profiles'].append({'id': H, 'username': 'heavy', 'full_name': 'Heavy User', 'role': 'student', 'batch': 'Morning', 'phone': '', 'active': True, 'created_at': '2025-01-01T00:00:00Z', 'fees_until': iso(T + dt.timedelta(days=30))})
res = []
for day in range(300, 0, -1):
    base = dt.datetime.combine(T - dt.timedelta(days=day), dt.time(10, 0))
    for k in range(10):
        net = 61 if (day == 250 and k == 3) else 30 + (k % 5)
        res.append({'id': f'r{day}-{k}', 'date': (base + dt.timedelta(minutes=k * 6) - dt.timedelta(hours=5, minutes=30)).isoformat() + 'Z', 'lang': 'hi', 'mode': 'exam' if k % 2 else 'learn',
                    'source': 'course-zz-hi' if (day == 290 and k < 5) or (day == 289 and k < 5) else f'p{k}', 'title': 'Passage', 'stats': {'seconds': 300, 'typedWords': 150, 'correct': 140, 'wrong': 5, 'missed': 3, 'extra': 2, 'notReached': 0, 'mistakes': 10, 'grossWpm': 32, 'netWpm': net, 'accuracy': 50 if 'zz' in ('course-zz-hi' if (day in (290, 289) and k < 5) else '') else 92, 'totalWords': 150, 'marks': 0}})
weak = {f'hi|w{i}': {'word': f'w{i}', 'lang': 'hi', 'wrong': 1 + i % 4, 'streak': 3 if i % 3 == 0 else 0, 'lastTyped': 'x', 'updated': '2026-01-01T00:00:00Z'} for i in range(650)}
DB['student_state'][H] = {'state': {'results': res, 'weak': weak, 'charStats': {'hi': {}, 'en': {}, 'rg': {}}, 'settings': {}}, 'summary': {}, 'updated_at': None}
print('state bytes before', len(json.dumps(DB['student_state'][H]['state'])))

with sync_playwright() as p:
    b = p.chromium.launch(); a = b.new_context(viewport={'width': 1300, 'height': 900}, accept_downloads=True); photos(a)
    a.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    ap = a.new_page(); errs = []; ap.on('pageerror', lambda e: errs.append(str(e))); ap.add_init_script("window.print = () => {}")
    ap.goto(URL + '#admin-login'); ap.wait_for_timeout(500)
    ap.fill('input[autocomplete=username]', 'karan'); ap.fill('input[type=password]', 'pw-admin'); ap.click('button.lg-btn'); ap.wait_for_timeout(1000)
    ap.click('.side nav >> text=Admin'); ap.wait_for_timeout(2500); ap.click('.admin-tabs >> text=Students'); ap.wait_for_timeout(400)
    total = len(DB['profiles'])
    pi = ap.inner_text('.pager-info')
    check(f'{total:,}'.replace(',', ',') in pi.replace(',', ',') or str(total) in pi.replace(',', ''), f'student list shows all {total} (past the 1000 limit): {pi}')
    check(ap.locator('.admin-tbl tbody tr').count() == 50, '50 students per page')
    ap.click('.pager >> text=»'); ap.wait_for_timeout(300); check(f'Page {(-(-total // 50))} of' in ap.inner_text('.pager-info'), 'last page')
    ap.fill('input.search', 'Student 1077'); ap.wait_for_timeout(300)
    check(ap.locator('.admin-tbl tbody tr').count() == 1 and ap.locator('.pager').count() == 0, 'search finds student #1077 (beyond row 1000)')
    ap.fill('input.search', ''); ap.select_option('select.stu-show', 'off'); ap.wait_for_timeout(300)
    off = sum(1 for x in DB['profiles'] if not x['active'])
    check(str(off) in ap.inner_text('.pager-info').replace(',', ''), f'left/disabled filter ({off})')
    ap.screenshot(path=S + 'students.png')
    # fees
    ap.click('.admin-tabs >> text=Fees & bills'); ap.wait_for_timeout(1500)
    mk = iso(T)[:7]; mon = [x for x in DB['pay'] if x['paid_on'][:7] == mk]
    c = ap.inner_text('.cards').replace(',', '')
    check(f'₹{sum(x["amount"] for x in mon)}' in c and f'Receipts\n{len(mon)}' in c, f'this month: {len(mon)} bills, total right')
    check(ap.locator('.fee-list .fee-tbl tbody tr').count() == min(50, len(mon)), 'first page has 50 rows')
    ap.select_option('select.fee-month', 'all'); ap.wait_for_timeout(1200)
    c = ap.inner_text('.cards').replace(',', '')
    check(f'₹{sum(x["amount"] for x in DB["pay"])}' in c and 'Receipts\n3000' in c, 'all months: 3000 bills, grand total right')
    check('Page 1 of 60' in ap.inner_text('.fee-list .pager-info'), '60 pages')
    first = ap.inner_text('.fee-list .fee-tbl tbody tr >> nth=0')
    ap.click('.fee-list .pager >> text=Next'); ap.wait_for_timeout(800)
    check('Page 2 of 60' in ap.inner_text('.fee-list .pager-info') and ap.inner_text('.fee-list .fee-tbl tbody tr >> nth=0') != first, 'page 2 loads other bills')
    ap.screenshot(path=S + 'fees.png', full_page=True)
    with ap.expect_download(timeout=60000) as d: ap.click('text=Excel (CSV)')
    lines = open(d.value.path(), encoding='utf-8-sig').read().strip().split('\n')
    check(len(lines) == 3001, f'CSV has all 3000 bills ({len(lines) - 1})')
    ap.fill('input[placeholder^="Search name"]', 'Student 0007'); ap.wait_for_timeout(1200)
    n7 = sum(1 for x in DB['pay'] if x['user_id'] == ids[7])
    check(f'Receipts\n{n7}' in ap.inner_text('.cards'), f'search over all bills ({n7})')
    # heavy student
    s = b.new_context(viewport={'width': 1300, 'height': 900}); photos(s); s.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    sp = s.new_page(); sp.on('pageerror', lambda e: errs.append(str(e)))
    sp.goto(URL); sp.wait_for_timeout(500); to_login(sp, 'heavy'); sp.fill('input[autocomplete=username]', 'heavy'); sp.fill('input[type=password]', 'pw'); sp.click('button.lg-btn'); sp.wait_for_timeout(2000)
    home = sp.inner_text('.page')
    check('300' in home.lower().split('streak')[1][:40], 'streak 300 days before')
    sp.click('.side nav >> text="Test"'); sp.click('text=Start test'); sp.wait_for_timeout(300)
    sp.click('.typebox'); sp.keyboard.type('dkuwu dk ikyu djuk gekjk ', delay=2); sp.click('.runner-bar >> text=Submit'); sp.wait_for_timeout(4000)
    st = DB['student_state'][H]['state']
    check(len(st['results']) <= 1000 and len(st['results']) >= 800, f'results kept in full: {len(st["results"])}')
    check(sum(x['t'] for x in st.get('archive', [])) + len(st['results']) == 3001, 'no test lost: archived + kept = 3001')
    check(sum(1 for r in st['results'] if r['source'] == 'course-zz-hi') == 10, 'unpassed lesson attempts kept in full')
    hi_weak = [w for w in st['weak'].values() if w['lang'] == 'hi']
    check(len(hi_weak) <= 600, f'weak words trimmed ({len(hi_weak)})')
    after = len(json.dumps(st)); print('state bytes after', after)
    check(after < 500_000, f'saved data now {after // 1000} KB')
    check(DB['student_state'][H]['summary'].get('tests') == 3001 and DB['student_state'][H]['summary']['best']['hi'] == 61, 'admin summary: 3001 tests, best 61 kept')
    sp.click('.side nav >> text="Home"'); sp.wait_for_timeout(500)
    home = sp.inner_text('.page')
    check('300' in home.lower().split('streak')[1][:40] or '301' in home.lower().split('streak')[1][:40], 'streak still counts summarised days')
    check('61' in home.lower().split('best speed')[1][:80], 'best speed 61 still shown')
    sp.click('.side nav >> text="Progress"'); sp.wait_for_timeout(500)
    dl = sp.locator('.daily .panel', has_text='Day by day')
    dl.locator('text=Show all').click(); sp.wait_for_timeout(300)
    check('Page 1 of' in dl.inner_text() and '301 days' in dl.inner_text() or '300 days' in dl.inner_text(), 'daily log pages over all days')
    sp.click('.daily .cal-panel button[title="Previous month"]'); sp.wait_for_timeout(200)
    for _ in range(5): sp.click('.daily .cal-panel button[title="Previous month"]')
    sp.wait_for_timeout(300); sp.locator('.cal-d:not([disabled])').first.click(); sp.wait_for_timeout(200)
    check('Older days are kept as day totals' in sp.inner_text('.day-detail'), 'old day shows summarised note')
    sp.screenshot(path=S + 'daily.png', full_page=True)
    sp.click('.seg >> text=Speed & tests'); sp.wait_for_timeout(400)
    t = sp.inner_text('.page')
    check('older' in t and 'in Daily log' in t, 'Progress notes older tests')
    check(sp.locator('.page .tbl tbody tr').count() == 25 and 'Page 1 of' in sp.inner_text('.pager-info'), 'history 25 per page')
    sp.click('.side nav >> text="My mistakes"'); sp.wait_for_timeout(400)
    check(sp.locator('.pager').count() == 1, 'weak words paged')
    check(not errs, f'no page errors {errs[:3]}')
    b.close()
print('PASS', n, 'FAIL', len(fails))
