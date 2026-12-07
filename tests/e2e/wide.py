src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
S='./shots/wide_'
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={'width': 1912, 'height': 910})
    ctx.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(500)
    to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
    for t in ['Home','Test','CTSP','Lessons','My mistakes','Passages','Progress','Alt codes','Settings','Admin']:
        pg.click(f'.side nav >> text="{t}"'); pg.wait_for_timeout(350)
        w = pg.evaluate("document.querySelector('main').getBoundingClientRect().width")
        ow = pg.evaluate('document.documentElement.scrollWidth')
        check(w > 1500 and ow <= 1912, f'{t}: main {w:.0f}px, page {ow}')
        pg.screenshot(path=S + t.replace(' ', '_') + '.png')
    b.close()
print('PASS', n, 'FAIL', len(fails))
