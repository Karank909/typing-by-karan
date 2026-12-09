"""Admission details (father's name, photo …) can be edited from the Admissions list and the student page; forms can be deleted."""
src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
fails = []
def ck(c, m): print(('PASS ' if c else 'FAIL ') + m); c or fails.append(m)
pri = next(x for x in DB['profiles'] if x['username'] == 'priya')
base = {'father_name': 'Ramesh Sahu', 'mother_name': '', 'dob': '2004-05-01', 'gender': 'Female', 'phone': '9876500000', 'alt_phone': '', 'address': 'Sector 6, Bhilai', 'education': '12th', 'course': 'Hindi typing', 'batch': 'Morning', 'exam': '', 'admission_date': '2026-12-05', 'id_type': '', 'id_last4': '', 'photo': None, 'notes': '', 'enquiry_id': None, 'consent_at': '2026-12-05T10:00:00Z', 'consent_by': 'student', 'created_at': '2026-12-05T10:00:00Z'}
DB['admissions'] = [{'id': 1, 'adm_no': 'KTCI-ADM-2026-001', 'user_id': pri['id'], 'full_name': 'Priya Sahu', **base},
                    {'id': 2, 'adm_no': 'KTCI-ADM-2026-002', 'user_id': None, 'full_name': 'Rohit Verma', **base, 'father_name': 'Old Name'}]
DB['admissions_seq'] = 2
with sync_playwright() as p:
    b = p.chromium.launch(); c = b.new_context(viewport={'width': 1300, 'height': 900}); photos(c); c.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.goto(URL + '#admin-login'); pg.wait_for_timeout(400)
    pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    pg.goto(URL + '#admin'); pg.wait_for_timeout(900)
    pg.click('.admin-tabs >> text=Admissions'); pg.wait_for_timeout(400); pg.click('.adm-seg >> text=Admission forms'); pg.wait_for_timeout(600)
    ck(pg.locator('.adm-tbl button:has-text("Edit")').count() == 2, 'every admission form has an Edit button')
    # linked student: opens the student page with the form in edit mode
    pg.locator('.adm-tbl tr', has_text='Priya Sahu').locator('button:has-text("Edit")').click(); pg.wait_for_timeout(1500)
    ck(pg.locator('#adm-card .adm-grid, #adm-card input').count() > 3, 'student page opens with the admission form ready to edit')
    fn = pg.locator('#adm-card label', has_text="Father").locator('input')
    fn.fill('Ramesh Kumar Sahu'); pg.click('#adm-card button:has-text("Save admission form")'); pg.wait_for_timeout(900)
    ck(DB['admissions'][0]['father_name'] == 'Ramesh Kumar Sahu', "father's name saved")
    ck(pg.locator('.sd-jump button').count() == 4, 'student page: jump buttons (admission, fees, report, delete)')
    pg.click('.sd-jump >> text=Admission form'); pg.wait_for_timeout(300)
    ck(pg.locator('#adm-card button:has-text("Edit details & photo")').count() == 1, 'clear "Edit details & photo" button'); pg.wait_for_timeout(500); pg.screenshot(path='shots/adm_student.png')
    # form without a login: edit in the list, then delete
    pg.click('.admin-tabs >> text=Admissions'); pg.wait_for_timeout(400); pg.click('.adm-seg >> text=Admission forms'); pg.wait_for_timeout(600)
    pg.locator('.adm-tbl tr', has_text='Rohit Verma').locator('button:has-text("Edit")').click(); pg.wait_for_timeout(500)
    pg.locator('.adm-card-panel label', has_text='Father').locator('input').fill('Suresh Verma')
    pg.click('.adm-card-panel button:has-text("Save admission form")'); pg.wait_for_timeout(800)
    ck(next(a for a in DB['admissions'] if a['id'] == 2)['father_name'] == 'Suresh Verma' and pg.locator('.adm-tbl').count() == 1, 'form without login edited from the list')
    pg.locator('.adm-tbl tr', has_text='Rohit Verma').locator('button.danger').click(); pg.wait_for_timeout(700)
    ck(not any(a['id'] == 2 for a in DB['admissions']), 'form without login deleted')
    pg.screenshot(path='shots/admedit.png')
    ck(not errs, f'no page errors {errs[:2]}')
    b.close()
print('FAILS', fails)
