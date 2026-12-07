import os
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
from playwright.sync_api import sync_playwright
S='./shots/n_'; URL='http://localhost:8766/'
fails=[]; n=0
def check(c,m):
    global n
    if c: n+=1
    else: fails.append(m); print('FAIL',m)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1280,'height':900}); pg.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.accept())
    pg.goto(URL); pg.wait_for_timeout(500)
    check('Karan Typing & Computer Institute' in pg.title(), 'title renamed')
    check(pg.evaluate("(() => { const i = document.querySelector('button.logo img'); return !!i && i.complete && i.naturalWidth > 0 })()") and 'KARAN' in pg.inner_text('button.logo') and 'Computer Institute' in pg.inner_text('button.logo'), 'logo image + name')
    check(pg.evaluate("fetch('/brand/key32.png').then(r => r.ok)"), 'favicon file served')
    pg.screenshot(path=S+'home.png')
    # book mode test, Kruti Dev
    pg.click('.side nav >> text="Test"'); pg.click('.choice >> text=Kruti Dev')
    pg.click('.choice >> text=Choose passage')
    opts = pg.eval_on_selector_all('.panel select >> nth=0 >> option', 'os=>os.map(o=>[o.value,o.textContent])')
    page10=[v for v,t in opts if 'पृष्ठ 10 ' in t][0]
    check(any('पाठ 1 ' in t for v,t in opts), 'book drills listed'); check(len(opts)>100, f'book passages listed {len(opts)}')
    pg.select_option('.panel select >> nth=0', page10)
    pg.check('.toggle-row >> text=Type from the book')
    pg.click('.pill >> text="2 min"')
    pg.click('text=Start test'); pg.wait_for_timeout(300)
    check(pg.locator('.book-note').count()==1, 'passage hidden in book mode')
    pg.click('text=Show passage'); words=pg.inner_text('.passage').split()
    typed=words[:25]; typed[5]='ZZZ'
    pg.click('.typebox'); pg.keyboard.type(' '.join(typed)+' ', delay=1)
    check(' err' in pg.inner_text('.runner-bar'), 'live errors shown in exam')
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    m0=int(pg.inner_text('.card.bad .val')) if pg.locator('.card.bad').count() else 0
    check(pg.locator('text=Use my word').count()>=1, 'fix button shown')
    pg.click('text=Use my word >> nth=0'); pg.wait_for_timeout(200)
    m1=int(pg.inner_text('.card.bad .val')) if pg.locator('.card.bad').count() else 0
    check(m1==m0-1, f'fix reduces mistakes {m0}->{m1}')
    pg.screenshot(path=S+'result.png', full_page=True)
    # library shows edited
    pg.click('.side nav >> text="Passages"'); pg.fill('.inp.search','पृष्ठ 10 '); pg.wait_for_timeout(200)
    check(pg.locator('.lib-item').count()>=1, 'search by page')
    pg.click('.lib-item >> text=edit'); check(pg.locator('text=Restore original').count()==1, 'edited passage restorable')
    pg.click('text=Restore original'); pg.fill('.inp.search','')
    pg.screenshot(path=S+'library.png', full_page=True)
    # course English
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=English')
    check(pg.locator('.step.locked').count()>10, 'later lessons locked')
    pg.click('.step >> nth=0'); pg.wait_for_timeout(200)
    words=pg.inner_text('.passage').split()
    pg.click('.typebox'); pg.keyboard.type(' '.join(words), delay=0); pg.wait_for_timeout(400)
    if pg.locator('.runner-bar').count(): pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check(pg.locator('text=Next: Lesson 2').count()==1, 'next lesson button')
    pg.click('text=Next: Lesson 2'); pg.wait_for_timeout(200); check('Lesson 2' in pg.inner_text('.runner-bar'), 'next lesson starts')
    pg.click('.runner-bar >> text=Cancel'); pg.wait_for_timeout(200)
    check(pg.locator('.step.passed').count()==1, 'step 1 passed')
    pg.screenshot(path=S+'course.png', full_page=True)
    # repeat drill
    pg.click('text=12 common words'); pg.wait_for_timeout(200)
    w=pg.inner_text('.passage').split(); check(w[0]==w[5] and len(w)==72, 'repeat drill 6x')
    # options menu + sound
    pg.click('summary:has-text("Options")'); pg.check('text=Key sounds'); pg.click('.typebox'); pg.keyboard.type(w[0]+' ', delay=5)
    pg.screenshot(path=S+'options.png')
    pg.click('.runner-bar >> text=Cancel')
    # remington gail alt code typing
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text="Hindi (Remington Gail)"'); pg.click('.step >> nth=0'); pg.wait_for_timeout(200)
    pg.click('.typebox'); pg.keyboard.insert_text('Hk'); pg.keyboard.insert_text('ä')
    check('भक्त' in pg.input_value('.typebox'), f"rg alt code -> {pg.input_value('.typebox')}")
    pg.click('.runner-bar >> text=Cancel')
    # alt codes page
    pg.click('.side nav >> text="Alt codes"'); check(pg.locator('.alt-card').count()>=30+26, f"alt cards {pg.locator('.alt-card').count()}")
    # durations
    pg.click('.side nav >> text="Test"'); o=pg.eval_on_selector_all('.pill','os=>os.map(o=>o.textContent)'); check('30 min' in o and '1 min' in o, f'durations {o}')
    # mobile
    m=b.new_page(viewport={'width':390,'height':844}); m.add_init_script("localStorage.setItem('tbk-guest-ok','1')"); m.goto(URL+'#lessons'); m.wait_for_timeout(400)
    check(m.evaluate('document.documentElement.scrollWidth-innerWidth')<=1,'mobile lessons overflow'); m.screenshot(path=S+'m_lessons.png', full_page=True)
    print('PASS',n,'FAIL',len(fails),'errors',errs); b.close()
