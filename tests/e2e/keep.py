"""Scenarios: lessons stay unlocked after targets change; each day keeps its own daily target."""
import datetime as dt
src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
S = './shots/k_'
IST = dt.timezone(dt.timedelta(hours=5, minutes=30))
today = dt.datetime.now(IST).date()
def day(k): return (today - dt.timedelta(days=k)).isoformat()
def iso(d): return f'{d}T06:30:00.000Z'  # noon in India
def res(source, d, correct, total=60, acc=100, wpm=25, lang='en'):
    return {'id': str(uuid.uuid4()), 'date': iso(d), 'lang': lang, 'mode': 'learn', 'source': source, 'title': source,
            'stats': {'seconds': 120, 'typedWords': correct, 'correct': correct, 'wrong': 0, 'missed': max(0, total - correct), 'extra': 0, 'notReached': 0,
                      'mistakes': 0, 'grossWpm': wpm, 'netWpm': wpm, 'accuracy': acc, 'totalWords': total, 'marks': 0}}
def student(name, full, state):
    i = str(uuid.uuid4()); DB['users'][name] = (i, 'pw')
    DB['profiles'].append({'id': i, 'username': name, 'full_name': full, 'role': 'student', 'batch': 'B', 'phone': '', 'active': True, 'created_at': '2026-12-01T10:00:00Z'})
    DB['student_state'][i] = {'state': state, 'summary': {}, 'updated_at': None}; return i
L1 = 'course-fj-en'
DB['class'] = {'unlockAll': False, 'words': {'lessonWords': 50, 'dailyWords': 500}}
# ravi: OLD data (no "passed" list) — lesson 1 passed under 50-word target; past days of practice
RAVI = student('ravi', 'Ravi Kumar', {'results': [res(L1, day(3), 401), res(L1, day(2), 400), res('p-x', day(1), 0, acc=0)], 'weak': {},
    'dayGoal': {day(2): 300}})
SITA = student('sita', 'Sita Verma', {'results': [res(L1, day(1), 60)], 'weak': {}})   # passes once target drops
MOHAN = student('mohan', 'Mohan Das', {'results': [res(L1, day(1), 60)], 'weak': {}})  # own (higher) target
DB['class']['words']['perStudent'] = {MOHAN: {'lessonWords': 2000}}
DB['class']['words']['lessonWords'] = 1000   # before anyone opens the new version: sita not yet passed

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900}, timezone_id='Asia/Kolkata')
    ctx.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(600)
    def login(u, pw='pw'):
        if pg.locator('.side-foot >> text=Log out').count(): pg.click('.side-foot >> text=Log out'); pg.wait_for_timeout(500)
        to_login(pg, u); pg.fill('input[autocomplete=username]', u); pg.fill('input[type=password]', pw); pg.click('button.lg-btn'); pg.wait_for_timeout(1100)
    def lessons():
        pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=English'); pg.wait_for_timeout(250)
        steps = pg.locator('.step'); n = steps.count()
        return [('passed' if 'passed' in (steps.nth(i).get_attribute('class') or '') else 'locked' if 'locked' in (steps.nth(i).get_attribute('class') or '') else 'open') for i in range(n)]
    def reload():
        pg.reload(); pg.wait_for_timeout(1200)
    def daily_rows():
        pg.click('.side nav >> text="Progress"'); pg.wait_for_timeout(250); pg.click('.seg >> text=Daily log'); pg.wait_for_timeout(200)
        if pg.locator('text=Show all').count(): pg.click('text=Show all')
        return {r.split('\t')[1].replace(',', ''): r for r in pg.locator('.tbl tbody tr').all_inner_texts()}
    def state(i): return DB['student_state'][i]['state']

    # 1. ravi passed lesson 1 under the OLD 50-word target; admin raised it to 1000 before this version
    #    -> his pass was never saved; with the current 1000 target lesson 1 is not passed (honest: no record)
    login('ravi'); ls = lessons(); print('ravi', ls[:3])
    check(ls[0] == 'open' and ls[1] == 'locked', 'S1 old unrecorded pass judged by current target')
    # 2. admin lowers to 50 -> passes now, and is SAVED
    DB['class']['words']['lessonWords'] = 50; reload(); ls = lessons()
    check(ls[0] == 'passed' and ls[1] == 'open', 'S2 lowering the target unlocks at once')
    pg.wait_for_timeout(2000); check('en:fj' in (state(RAVI).get('passed') or []), 'S2 pass saved online')
    # 3. admin raises to 1000 again -> lesson 1 STAYS passed, lesson 2 open
    DB['class']['words']['lessonWords'] = 1000; reload(); ls = lessons()
    check(ls[0] == 'passed' and ls[1] == 'open' and set(ls[2:]) == {'locked'}, 'S3 raised target: passed lesson stays open')
    check('/ 1000 words' in pg.inner_text('.step >> nth=1'), 'S3 lesson 2 shows the new target')
    # 4. stricter accuracy/speed + a required passage on lesson 1 -> still kept
    DB['class']['unlock'] = {'rules': {'en:fj': {'acc': 100, 'wpm': 999, 'passageId': 'p-x'}}}; reload(); ls = lessons()
    check(ls[0] == 'passed' and ls[1] == 'open', 'S4 stricter rules: passed lesson stays open')
    DB['class'].pop('unlock')
    pg.screenshot(path=S + 'kept_lessons.png', full_page=True)
    # 5. daily log: past day with saved goal 300 -> Done; past day without saved goal -> current 500
    rows = daily_rows(); print(rows.keys())
    check('Done' in rows['400'], 'S5 past day keeps its own target (300) -> Done')
    check('401/500' in rows['401'], 'S5 old day with no saved target uses current one')
    # 6. practise today -> today's target saved; raise daily target -> today follows, old day unchanged
    pg.click('.side nav >> text="Test"'); pg.click('.choice >> text=English'); pg.click('text=Start test'); pg.wait_for_timeout(200)
    w = pg.inner_text('.passage').split(); pg.click('.typebox'); pg.keyboard.type(' '.join(w[:12]) + ' ', delay=1)
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(2600)
    check(state(RAVI).get('dayGoal', {}).get(day(0)) == 500, f"S6 today's target saved {state(RAVI).get('dayGoal')}")
    DB['class']['words']['dailyWords'] = 800; reload(); rows = daily_rows()
    t = [r for k, r in rows.items() if r.startswith('Today')][0]; print('today row:', t)
    check('/800' in t, 'S6 today follows the new target')
    check('Done' in rows['400'] and '401/800' in rows['401'], 'S6 saved past day unchanged; unsaved one follows')
    pg.screenshot(path=S + 'kept_daily.png', full_page=True)
    # 7. sita: not passed at 1000; mohan has own 2000; lower class to 50 -> sita passes, mohan still locked
    login('sita'); ls = lessons(); check(ls[0] == 'open', 'S7 sita not passed at 1000')
    login('mohan'); ls = lessons(); check(ls[0] == 'open' and ls[1] == 'locked', 'S7 mohan not passed')
    DB['class']['words']['lessonWords'] = 50
    login('sita'); ls = lessons(); check(ls[0] == 'passed', 'S7 sita passes when class target lowered')
    login('mohan'); ls = lessons(); check(ls[0] == 'open' and ls[1] == 'locked', 'S7 mohan own target 2000 still applies')
    # 8. admin sees the same in student detail
    login('karan', 'pw-admin'); pg.click('.side nav >> text=Admin'); pg.wait_for_timeout(500); pg.click('.admin-tabs >> text=Students'); pg.wait_for_timeout(400)
    pg.click('.admin-tbl >> text=Ravi Kumar'); pg.wait_for_timeout(600)
    txt = pg.inner_text('main'); check('Done' in txt, 'S8 admin sees past day Done')
    rs = DB['student_state'][RAVI]['summary']; print('summary lessons', rs.get('lessons'))
    check((rs.get('lessons') or {}).get('en') == 1, 'S8 summary counts the kept lesson')
    pg.screenshot(path=S + 'kept_admin.png', full_page=True)
    # 9. admin resets students' results -> kept lessons and day targets are wiped too
    pg.click('.admin-tabs >> text=Reset'); pg.wait_for_timeout(200); pg.click('text=Reset…'); pg.wait_for_timeout(100)
    pg.fill('.confirm-box input', 'RESET'); pg.click('text=Yes, reset now'); pg.wait_for_timeout(800)
    login('ravi'); ls = lessons(); pg.wait_for_timeout(2000)
    check(ls[0] == 'open' and set(ls[1:]) == {'locked'}, 'S9 after reset only lesson 1 open')
    check(not state(RAVI).get('passed') and not state(RAVI).get('results'), 'S9 kept list cleared online, not re-uploaded')
    check(errs == [], f'no page errors {errs}')
    b.close()
print('errors', errs); print('PASS', n, 'FAIL', len(fails))
