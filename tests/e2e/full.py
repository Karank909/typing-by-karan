import os, re
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
from playwright.sync_api import sync_playwright
S='./shots/f_'
URL='http://localhost:8766/'
fails=[]; passes=0
def check(cond, msg):
    global passes
    if cond: passes+=1
    else: fails.append(msg); print('FAIL', msg)
with sync_playwright() as p:
    b=p.chromium.launch()
    ctx=b.new_context(viewport={'width':1280,'height':900}, accept_downloads=True)
    ctx.add_init_script("localStorage.setItem('tbk-guest-ok','1')"); pg=ctx.new_page()
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: m.type=='error' and errs.append(m.text))
    dialog={'accept':True,'seen':0}
    def on_dialog(d):
        dialog['seen']+=1
        d.accept() if dialog['accept'] else d.dismiss()
    pg.on('dialog', on_dialog)
    pg.goto(URL); pg.wait_for_timeout(500)
    h1=lambda: pg.inner_text('main h1')
    # 1 nav to every page
    pages={'Test':'New test','Lessons':'Lessons','My mistakes':'My mistakes','Passages':'Passages','Progress':'Progress','Alt codes':'Alt codes & special keys','Settings':'Settings','Home':None}
    hashes={'Test':'#practice','Lessons':'#lessons','My mistakes':'#mistakes','Passages':'#library','Progress':'#progress','Alt codes':'#altcodes','Settings':'#settings','Home':'#home'}
    for n,t in pages.items():
        pg.click(f'.side nav >> text="{n}"'); pg.wait_for_timeout(150)
        if t: check(h1()==t, f'nav {n} heading {h1()}')
        check(pg.url.endswith(hashes[n]), f'hash for {n}: {pg.url}')
        check(pg.locator('.side nav button.on').inner_text().strip()==n, f'active nav {n}')
    check('Home' in pg.title(), 'title home')
    # 2 back button
    pg.click('.side nav >> text="Progress"'); pg.click('.seg >> text=Speed'); pg.click('.side nav >> text="Settings"')
    pg.go_back(); pg.wait_for_timeout(200); check(h1()=='Progress', 'back -> progress')
    pg.go_forward(); pg.wait_for_timeout(200); check(h1()=='Settings', 'forward -> settings')
    # 3 deep link
    pg.goto(URL+'#library'); pg.wait_for_timeout(300); check(h1()=='Passages', 'deep link library')
    pg.goto(URL); pg.wait_for_timeout(300)
    # 4 home hero buttons + tiles
    for label, lang in [('Kruti Dev test','Kruti Dev'),('Remington Gail','Remington'),('English','English')]:
        pg.click('.side nav >> text="Home"'); pg.click(f'.hero >> text="{label}"'); pg.wait_for_timeout(200)
        check(lang in pg.inner_text('.runner-bar'), f'hero {label} lang')
        check(pg.locator('.side nav button.on').inner_text().strip()=='Home', 'highlight Home during test from home')
        pg.click('.runner-bar >> text=Cancel'); pg.wait_for_timeout(150)
        check(pg.url.endswith('#home'), f'cancel returns home {pg.url}')
    for tile, head in [('Lessons','Lessons'),('Fix my mistakes','My mistakes'),('Type from the book','Passages'),('My progress','Progress')]:
        pg.click('.side nav >> text="Home"'); pg.click(f'.tile2 >> text="{tile}"'); pg.wait_for_timeout(150)
        check(h1()==head, f'tile {tile}')
    pg.screenshot(path=S+'home.png', full_page=True)
    # 5/6 leave mid-test guard
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=English'); pg.click('.step >> nth=0'); pg.wait_for_timeout(200)
    check(pg.locator('.side nav button.on').inner_text().strip()=='Lessons', 'highlight Lessons during lesson')
    pg.click('.typebox'); pg.keyboard.type('asd fgh ', delay=5)
    dialog['accept']=False; pg.click('.side nav >> text="Progress"'); pg.wait_for_timeout(200)
    check(pg.locator('.runner').count()==1, 'dismiss confirm stays in test')
    dialog['accept']=False; pg.go_back(); pg.wait_for_timeout(300)
    check(pg.locator('.runner').count()==1, 'back button guarded mid-test')
    dialog['accept']=True; pg.click('.side nav >> text="Progress"'); pg.wait_for_timeout(200)
    check(h1()=='Progress', 'accept confirm leaves test')
    # returning to Test should show setup, not old test
    pg.click('.side nav >> text="Test"'); pg.wait_for_timeout(150); check(h1()=='New test', 'Test shows setup after leaving')
    # 7 finish lesson -> back to lessons
    pg.click('.side nav >> text="Lessons"'); pg.click('.step >> nth=0'); pg.wait_for_timeout(200)
    passage=pg.inner_text('.passage').split()
    pg.click('.typebox'); pg.keyboard.type(' '.join(passage[:8])+' xx ', delay=2)
    pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check(pg.locator('.result').count()==1, 'result shown')
    check(pg.locator('text=Back to Lessons').count()==1, 'back to lessons button')
    pg.screenshot(path=S+'result.png', full_page=True)
    pg.click('text=Back to Lessons'); pg.wait_for_timeout(200); check(h1()=='Lessons', 'back to lessons works')
    # retry + new test from Test page
    pg.click('.side nav >> text="Test"'); pg.click('text=Start test'); pg.wait_for_timeout(200)
    pg.click('.typebox'); pg.keyboard.type('the quick ', delay=2); pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(300)
    check(pg.locator('text=Back to').count()==0, 'no back button when started from Test')
    pg.click('text=Retry'); pg.wait_for_timeout(200); check(pg.locator('.runner').count()==1, 'retry')
    dialog['accept']=True; pg.click('.runner-bar >> text=Cancel'); pg.wait_for_timeout(200); check(h1()=='New test', 'cancel from Test -> setup')
    # 8 shared language
    pg.click('.side nav >> text="Lessons"'); pg.click('.seg >> text=Remington Gail')
    for n in ['My mistakes','Passages','Progress','Test']:
        pg.click(f'.side nav >> text="{n}"'); pg.wait_for_timeout(100)
        if n == 'Progress': pg.click('text=Speed & tests'); pg.wait_for_timeout(100)
        check(pg.locator('.seg button.on:has-text("Remington"), .choice.on:has-text("Remington")').count() >= 1, f'lang shared on {n}')
    # 9 setup sources
    for opt in ['random','pick','words']:
        pg.click('.side nav >> text="Test"'); pg.click('.choice >> text=' + {'random':'Random passage','pick':'Choose passage','words':'Common words'}[opt])
        if opt=='pick': pg.select_option('.panel select >> nth=0', index=2)
        pg.click('text=Start test'); pg.wait_for_timeout(150)
        check(len(pg.inner_text('.passage'))>50, f'source {opt} passage')
        pg.click('.runner-bar >> text=Cancel')
    # drill from mistakes
    pg.click('.seg >> text=English') if pg.locator('.seg >> text=English').count() else None
    pg.click('.side nav >> text="My mistakes"'); pg.click('.seg >> text=English'); pg.wait_for_timeout(150)
    check(pg.locator('text=Start personal drill').count()==1, 'mistakes recorded for English')
    pg.screenshot(path=S+'mistakes.png', full_page=True)
    pg.click('text=Start personal drill'); pg.wait_for_timeout(150)
    check(pg.locator('.side nav button.on').inner_text().strip()=='My mistakes', 'highlight mistakes during drill')
    pg.click('.runner-bar >> text=Cancel'); pg.wait_for_timeout(150); check(h1()=='My mistakes', 'drill cancel -> mistakes')
    # 10 library
    pg.click('.side nav >> text="Passages"'); pg.click('.seg >> text=Remington Gail')
    pg.click('.lib-group[open] .lib-item >> nth=0 >> button.link.strong'); check(pg.locator('.lib .passage').count()==1, 'passage preview')
    pg.fill('input[placeholder="Title (optional)"]', 'Test passage'); pg.fill('textarea.inp >> nth=0', 'dkuwu dk ikyu djuk gekjk drZO; gSA')
    check('कानून' in pg.inner_text('.panel >> nth=0'), 'kd->uni preview in rg add')
    pg.click('text=Save passage'); pg.wait_for_timeout(100)
    check(pg.locator('.lib-item >> text=Test passage').count()==1, 'custom passage saved')
    pg.click('.lib-item:has-text("Test passage") >> text=Learn'); pg.wait_for_timeout(150)
    check('कानून' in pg.inner_text('.passage'), 'custom passage runs'); pg.click('.runner-bar >> text=Cancel'); pg.wait_for_timeout(150)
    check(h1()=='Passages', 'cancel -> passages')
    pg.click('.lib-item:has-text("Test passage") >> text=delete'); check(pg.locator('.lib-item >> text=Test passage').count()==0, 'custom deleted')
    pg.fill('textarea.inp >> nth=1', 'कानून का पालन'); check('dkuwu' in pg.inner_text('.panel >> nth=1'), 'uni->kd converter')
    pg.fill('textarea.inp >> nth=2', 'dkuwu dk'); check('कानून' in pg.inner_text('.panel >> nth=2'), 'kd->uni converter')
    pg.screenshot(path=S+'library.png', full_page=True)
    # 11 progress
    pg.click('.side nav >> text="Progress"'); pg.click('.seg >> text=Speed'); pg.click('.seg >> text=English'); pg.click('.seg >> text=All')
    check(pg.locator('.chart, .chart-empty').count()==1, 'chart (or why it is empty) visible'); 
    with pg.expect_download() as d: pg.click('text=Export CSV')
    check(d.value.suggested_filename=='typing-results.csv', 'csv download')
    n0=pg.locator('.tbl tbody tr').count(); pg.click('.tbl >> text=delete >> nth=0'); check(pg.locator('.tbl tbody tr').count()==n0-1, 'delete result')
    pg.screenshot(path=S+'progress.png', full_page=True)
    # 12 settings
    pg.click('.side nav >> text="Settings"')
    pg.fill('input[placeholder="New profile name"]', 'Ravi'); pg.click('.panel >> text="Add"'); pg.wait_for_timeout(100)
    check(pg.input_value('#profile-select')!='p1', 'new profile active')
    pg.click('text=switch'); check(pg.input_value('#profile-select')=='p1', 'switch profile')
    dialog['accept']=True; pg.click('.panel >> text=delete'); pg.wait_for_timeout(100); check(pg.locator('#profile-select option').count() in (0,1), 'delete profile')
    with pg.expect_download() as d: pg.click('text=Download backup')
    check(d.value.suggested_filename.startswith('typing-backup'), 'backup download')
    pg.check('text=Hide typing in lessons and learning mode by default')
    pg.click('.side nav >> text="Lessons"'); check(pg.is_checked('text=Hide my typing in lessons'), 'setting synced to lessons')
    pg.click('.step >> nth=0'); pg.wait_for_timeout(150); check(pg.locator('.typebox.hidden-text').count()==1, 'lesson hidden')
    pg.click('text=Show typing'); check(pg.locator('.typebox.hidden-text').count()==0, 'show typing toggle')
    pg.click('summary:has-text("Options")'); pg.click('.tools-menu >> text=Highlight right'); check(pg.locator('.passage span.w-cur, .passage span.w-ok').count()==0, 'highlight off')
    pg.click('.tools-menu >> text=Highlight right'); check(pg.locator('.passage span').count()>0, 'highlight on')
    pg.click('.runner-bar >> text=Cancel')
    # 13 alt codes
    pg.click('.side nav >> text="Alt codes"'); pg.fill('.inp.search', 'rupee'); check(pg.locator('.alt-card').count()==1, 'alt search')
    pg.fill('.inp.search', ''); check(pg.locator('.alt-card').count()>30, 'alt search reset')
    # logo
    pg.click('.side nav >> text="Settings"'); pg.click('button.logo'); check(h1()!='Settings' and pg.url.endswith('#home'), 'logo -> home')
    # banner dismiss persists
    if pg.locator('.banner').count():
        pg.click(".banner >> text=Don't show again"); pg.reload(); pg.wait_for_timeout(400); check(pg.locator('.banner').count()==0, 'banner dismissed persists')
    # 15 mobile
    m=b.new_page(viewport={'width':390,'height':844}); m.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
    m.on('pageerror', lambda e: errs.append('mobile '+str(e)))
    for h in ['#home','#practice','#lessons','#mistakes','#library','#progress','#altcodes','#settings']:
        m.goto(URL+h); m.wait_for_timeout(300)
        over=m.evaluate('document.documentElement.scrollWidth - window.innerWidth')
        check(over<=1, f'mobile overflow {h}: {over}px')
        m.screenshot(path=S+'m'+h[1:]+'.png', full_page=True)
    m.goto(URL+'#lessons'); m.click('.step >> nth=0'); m.wait_for_timeout(200)
    check(m.evaluate('document.documentElement.scrollWidth - window.innerWidth')<=1, 'mobile runner overflow')
    m.screenshot(path=S+'m_runner.png', full_page=True)
    print('PASS', passes, 'FAIL', len(fails)); print('errors', errs)
    b.close()
