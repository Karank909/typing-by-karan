src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
import datetime as dt, random
fails = []
def ck(c, m): print(('PASS ' if c else 'FAIL ') + m); c or fails.append(m)
T = dt.datetime.now(dt.timezone.utc); ym = (T + dt.timedelta(hours=5, minutes=30)).strftime('%Y-%m')
res = []
random.seed(1)
for i in range(1, 21):
    d = T.replace(day=1, hour=6) + dt.timedelta(days=i % 6)  # spread over first days of this month
    for k in range(2):
        w = 18 + i // 2 + k
        res.append({'id': f'r{i}{k}', 'date': d.isoformat(), 'lang': 'hi', 'mode': 'exam', 'source': 'x', 'title': 'Test',
                    'stats': {'seconds': 600, 'typedWords': 200, 'correct': 190, 'wrong': 5, 'missed': 2, 'extra': 1, 'notReached': 0, 'mistakes': 8, 'grossWpm': w + 2, 'netWpm': w, 'accuracy': 94, 'totalWords': 200, 'marks': 0}})
DB['student_state'][STU]['state'] = {'results': res, 'weak': {}, 'charStats': {'hi': {}, 'en': {}, 'rg': {}}, 'passed': ['hi:l1', 'hi:l2', 'hi:l3']}
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 1300, 'height': 900}); photos(c)
    c.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL + '#admin-login'); pg.wait_for_timeout(400)
    pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    pg.goto(URL + '#admin'); pg.wait_for_timeout(900); pg.fill('.finder-inp', 'priya'); pg.keyboard.press('Enter'); pg.wait_for_timeout(1500)
    t = pg.inner_text('.report-panel')
    ck('MONTHLY PROGRESS REPORT' in t and 'Priya Sahu' in t, 'report shows on the student page')
    ck('Hindi (Kruti Dev)' in t and '40' in t and '94%' in t, 'Hindi row: tests, accuracy')
    ck('lessons passed' in t and 'Teacher' in t, 'tiles and remark')
    pg.locator('.report-panel').screenshot(path='shots/report.png')
    with pg.expect_download() as dl: pg.click('.report-panel button:has-text("Picture")')
    f = dl.value.path(); import os
    ck(os.path.getsize(f) > 30000, f'picture made ({os.path.getsize(f)//1024} KB)')
    os.system(f'cp {f} shots/report_pic.png')
    ck(not errs, f'no page errors {errs}')
    b.close()
print('FAILS', fails)
