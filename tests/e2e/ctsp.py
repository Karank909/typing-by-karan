"""CTSP section: papers, paper-to-screen mode, key-depression scoring, pass/fail, timer, history, print."""
import os, re, json
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH', '/opt/pw-browsers')
from playwright.sync_api import sync_playwright
S = './shots/ct_'; URL = 'http://localhost:8766/'
fails = []; n = 0
def check(c, m):
    global n
    if c: n += 1
    else: fails.append(m); print('FAIL', m)
def num(s): return int(re.sub(r'[^\d]', '', s))
with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width': 1280, 'height': 900})
    ctx.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept())
    pg.clock.install()
    pg.goto(URL); pg.wait_for_timeout(600)
    pg.click('.side nav >> text="CTSP"'); pg.wait_for_timeout(300)
    check('CTSP practice' in pg.inner_text('h1'), 'CTSP page opens from menu')
    check(pg.locator('.choice.on >> text=5,000 KDPH').count() == 1, 'default level 5000')
    def go_lang(name): pg.click(f'.seg >> text={name}'); pg.wait_for_timeout(200)
    def codes(): return pg.locator('.ctsp-code').all_inner_texts()
    for name, L in [('Hindi (Kruti Dev 010)', 'H'), ('Hindi (Remington Gail)', 'R'), ('English', 'E')]:
        go_lang(name); cs = codes()
        check(len(cs) > 3 and all(re.fullmatch(rf'{L}5-\d{{4}}', c) for c in cs), f'{L} papers listed with codes ({len(cs)})')
        check(len(set(cs)) == len(cs), f'{L} paper codes unique')
        kds = [num(t.split('keys')[0]) for t in pg.locator('.ctsp-t span').all_inner_texts()]
        full = [k for k in kds if k >= 1668]
        check(full and all(1668 <= k < 1668 + 40 for k in full), f'{L} full papers ≈1668 keys {full[:5]}')
    # level switch
    pg.click('.choice >> text=8,000 KDPH'); pg.wait_for_timeout(200)
    check(all(c.startswith('E8-') for c in codes()), 'level 8000 codes E8-')
    kds = [num(t.split('keys')[0]) for t in pg.locator('.ctsp-t span').all_inner_texts()]
    check(max(kds) >= 2666, 'level 8000 papers reach 2666 keys')
    pg.click('.choice >> text=5,000 KDPH'); pg.wait_for_timeout(200)
    code = codes()[0]
    pg.fill('input[placeholder^="Paper number"]', code.lower()); pg.wait_for_timeout(150)
    check(codes() == [code], 'search by paper number (any case)')
    pg.screenshot(path=S + 'list.png', full_page=True)
    # paper mode: passage not on screen, no way to show it
    pg.click('.ctsp-row >> text=Start'); pg.wait_for_timeout(300)
    check(pg.locator('.book-note').count() == 1 and 'printed paper' in pg.inner_text('.book-note'), 'paper mode: passage hidden')
    check(pg.locator('text=Show passage').count() == 0, 'paper mode: cannot reveal passage')
    check('15:00' in pg.inner_text('.runner-bar'), 'timer 15:00')
    pg.screenshot(path=S + 'run.png')
    # timer ends the test at 15 minutes
    pg.click('.typebox'); pg.keyboard.type('Hello world ', delay=1)
    pg.clock.run_for('15:02'); pg.wait_for_timeout(400)
    check(pg.locator('.result-hero').count() == 1, 'auto-finish after 15 minutes')
    check('Not passed yet' in pg.inner_text('.result-hero'), 'tiny attempt fails')
    pg.click('text=Choose another paper'); pg.wait_for_timeout(200)

    def run_paper(code, typer, on_screen=True):
        pg.fill('input[placeholder^="Paper number"]', code); pg.wait_for_timeout(150)
        if pg.is_checked('text=No printout') != on_screen: pg.click('text=No printout')
        pg.click('.ctsp-row >> text=Start'); pg.wait_for_timeout(300)
        words = pg.inner_text('.passage').split() if on_screen else None
        pg.click('.typebox'); txt = typer(words); pg.keyboard.insert_text(txt); pg.wait_for_timeout(300)
        pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(500)
        return words
    def cards():
        return {c.split('\n')[0].strip(): c.split('\n')[1] for c in pg.locator('.result .cards .card').all_inner_texts()}
    # English: perfect paper
    pg.fill('input[placeholder^="Paper number"]', ''); pg.wait_for_timeout(100)
    rows = pg.locator('.ctsp-row').all_inner_texts()
    full_e = [r.split('\n')[0] for r in rows if num(r.split('\n')[2].split('keys')[0]) >= 1668][0]
    paperkd = num([r for r in rows if r.startswith(full_e)][0].split('\n')[2].split('keys')[0])
    words = run_paper(full_e, lambda w: ' '.join(w))
    check(sum(len(x) for x in words) + len(words) - 1 == paperkd, 'paper keys = characters + spaces')
    cd = cards(); print('perfect', cd)
    check(num(cd['Correct keys']) == paperkd and num(cd['Keys typed']) == paperkd, f'perfect: all {paperkd} keys correct')
    check('Pass — 5,000 KDPH' in pg.inner_text('.result-hero'), 'perfect: pass')
    check(cd['Keys wasted on mistakes'].strip() == '0', 'perfect: no wasted keys')
    pg.screenshot(path=S + 'pass.png', full_page=True)
    pg.click('text=Choose another paper'); pg.wait_for_timeout(200)
    # English: stop just below the pass line -> fail by the exact number
    def upto(ws, lim):
        out, kd = [], 0
        for w in ws:
            if kd + len(w) + 1 > lim: break
            out.append(w); kd += len(w) + 1
        return out, kd
    pg.fill('input[placeholder^="Paper number"]', full_e); pg.click('.ctsp-row >> text=Start'); pg.wait_for_timeout(200)
    ws = pg.inner_text('.passage').split(); part, kd = upto(ws, 1249)
    pg.click('.typebox'); pg.keyboard.insert_text(' '.join(part)); pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(400)
    cd = cards(); exp_correct = kd - 1  # last word has no space after it
    check(num(cd['Correct keys']) == exp_correct, f'partial: correct keys {cd["Correct keys"]} == {exp_correct}')
    check(f'{1250 - exp_correct:,} more correct keys needed'.replace(',', ',') in pg.inner_text('.result-hero') or str(1250 - exp_correct) in pg.inner_text('.result-hero'), 'partial: says how many keys short')
    pg.click('text=Choose another paper'); pg.wait_for_timeout(200)
    # English: a full paper with 3 wrong words, 1 skipped, 1 extra
    pg.fill('input[placeholder^="Paper number"]', full_e); pg.click('.ctsp-row >> text=Start'); pg.wait_for_timeout(200)
    ws = pg.inner_text('.passage').split(); t = ws[:]
    lost = len(t[10]) + len(t[40]) + len(t[90]) + 3 + len(t[150]) + 1
    t[10] = t[10] + 'x'; t[40] = t[40].upper() + 'Q'; t[90] = 'zz'; del t[150]; t.insert(200, 'extra')
    pg.click('.typebox'); pg.keyboard.insert_text(' '.join(t)); pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(400)
    cd = cards(); print('mistakes', cd)
    check(num(cd['Correct keys']) == paperkd - lost, f'mistakes: correct keys {cd["Correct keys"]} == {paperkd - lost}')
    tl = [' '.join(x.split()) for x in pg.locator('.tally-i').all_inner_texts()]
    check(tl[1:4] == ['3 Wrong', '1 Missed', '1 Extra'], f'mistakes: 3 wrong 1 missed 1 extra ({tl})')
    check(pg.locator('.result .tbl tbody tr').count() == 5, 'mistake list has 5 rows')
    check(pg.locator('.checked .d-wrong').count() == 3, 'wrong words marked on the paper')
    pg.screenshot(path=S + 'mistakes.png', full_page=True)
    pg.click('text=Choose another paper'); pg.wait_for_timeout(200)
    # Kruti Dev: type the ASCII keys of the paper exactly
    go_lang('Hindi (Kruti Dev 010)'); pg.fill('input[placeholder^="Paper number"]', ''); pg.wait_for_timeout(150)
    rows = pg.locator('.ctsp-row').all_inner_texts()
    hk = [r for r in rows if num(r.split('\n')[2].split('keys')[0]) >= 1668][0]; hcode = hk.split('\n')[0]; hkd = num(hk.split('\n')[2].split('keys')[0])
    run_paper(hcode, lambda w: ' '.join(w))
    cd = cards(); print('kruti', cd)
    check(num(cd['Correct keys']) == hkd and 'Pass' in pg.inner_text('.result-hero'), f'Kruti Dev perfect paper: {cd["Correct keys"]} == {hkd}')
    pg.click('text=Choose another paper'); pg.wait_for_timeout(200)
    # Remington Gail: paper keys counted as Kruti Dev keystrokes (more than Unicode letters)
    go_lang('Hindi (Remington Gail)'); pg.fill('input[placeholder^="Paper number"]', ''); pg.wait_for_timeout(150)
    rk = pg.locator('.ctsp-row').first.inner_text(); rcode = rk.split('\n')[0]
    pg.fill('input[placeholder^="Paper number"]', rcode); pg.click('.ctsp-row >> text=Start'); pg.wait_for_timeout(200)
    uni = pg.inner_text('.passage'); pg.click('[title="Cancel test"]')
    pg.wait_for_timeout(300)
    check(num(rk.split('\n')[2].split('keys')[0]) > len(uni.replace('\n', ' ').strip()) * 0.9, 'Remington keys counted from keystrokes')
    # backspace off
    if pg.locator('.ctsp-row').count() == 0: pg.click('.side nav >> text="CTSP"'); pg.wait_for_timeout(300)
    go_lang('English'); pg.fill('input[placeholder^="Paper number"]', full_e)
    pg.click('text=Backspace allowed')
    pg.click('.ctsp-row >> text=Start'); pg.wait_for_timeout(200)
    pg.click('.typebox'); pg.keyboard.type('abc', delay=5); pg.keyboard.press('Backspace'); pg.wait_for_timeout(100)
    check(pg.input_value('.typebox') == 'abc', 'backspace off works')
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    pg.click('text=Choose another paper'); pg.wait_for_timeout(200)
    # history + saved result
    hist = pg.locator('.tbl tbody tr').all_inner_texts()
    check(len(hist) == 6 and sum("Pass" in h for h in hist) == 3, f'history shows attempts ({len(hist)}, passes {sum("Pass" in h for h in hist)})')
    st = json.loads(pg.evaluate("localStorage.getItem('karan_typing_v1')"))
    rs = [r for d in st['data'].values() for r in d['results'] if r.get('ctsp')]
    check(len(rs) == 6 and all(r['source'].startswith('ctsp:') and r['stats']['seconds'] <= 900 for r in rs), 'results saved with ctsp details')
    pg.screenshot(path=S + 'history.png', full_page=True)
    # guest is not admin: no print button
    check(pg.locator('.ctsp-row >> text=Print').count() == 0, 'students do not see Print')
    # night mode + phone
    pg.click('.side-foot >> text=Night'); pg.wait_for_timeout(200); pg.screenshot(path=S + 'dark.png', full_page=True)
    pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(300)
    ow = pg.evaluate('document.documentElement.scrollWidth')
    check(ow <= 392, f'phone: no sideways scroll ({ow})'); pg.screenshot(path=S + 'phone.png', full_page=True)
    check(errs == [], f'no page errors {errs}')
    b.close()
print('PASS', n, 'FAIL', len(fails))
