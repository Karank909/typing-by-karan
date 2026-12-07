import os
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
S='./shots/fit_'
with sync_playwright() as p:
    b = p.chromium.launch()
    for (w,h) in [(1366,657),(1280,600),(1536,730),(1920,960),(1024,600)]:
        ctx = b.new_context(viewport={'width': w, 'height': h})
        ctx.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
        pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(500)
        to_login(pg, 'karan'); pg.fill('input[autocomplete=username]', 'karan'); pg.fill('input[type=password]', 'pw-admin'); pg.click('button.lg-btn'); pg.wait_for_timeout(1000)
        pg.click('.side nav >> text="CTSP"'); pg.wait_for_timeout(300)
        bb = pg.locator('.side-foot >> text=Log out').bounding_box()
        check(bb and bb['y'] + bb['height'] <= h, f'{w}x{h}: Log out visible ({bb and bb["y"]+bb["height"]})')
        foot_scroll = pg.evaluate("(() => { const s = document.querySelector('.side'); return s.scrollHeight - s.clientHeight })()")
        print(w, h, 'side overflow', foot_scroll)
        btn = pg.locator('text=Add my own paper')
        clipped = btn.evaluate('e => e.scrollWidth > e.clientWidth + 1')
        check(not clipped, f'{w}x{h}: Add my own paper not cut')
        pg.screenshot(path=S+f'{w}x{h}.png'); btn.scroll_into_view_if_needed(); pg.screenshot(path=S+f'{w}x{h}_btn.png')
        ctx.close()
    b.close()
print('PASS', n, 'FAIL', len(fails))
