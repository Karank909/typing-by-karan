import os
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
from playwright.sync_api import sync_playwright
n=0; fails=[]
def check(c,m):
    global n
    if c: n+=1
    else: fails.append(m); print('FAIL',m)
with sync_playwright() as p:
    b=p.chromium.launch()
    for w in (1912, 1280, 390):
        c=b.new_context(viewport={'width':w,'height':900}); c.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
        pg=c.new_page(); pg.goto('http://localhost:8766/'); pg.wait_for_timeout(600)
        if w < 600: pg.goto('http://localhost:8766/#practice'); pg.wait_for_timeout(400)
        else: pg.click('.side nav >> text="Test"')
        pg.click('.choice >> text=Kruti Dev'); pg.click('text=Start test'); pg.wait_for_timeout(300)
        ws=pg.inner_text('.passage').split()[:30]; pg.click('.typebox'); pg.keyboard.insert_text(' '.join(x[:-1]+'q' if len(x)>2 else x for x in ws))
        pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(500); pg.goto('http://localhost:8766/#mistakes'); pg.wait_for_timeout(600)
        h=pg.evaluate("Math.max(0, ...[...document.querySelectorAll('.chip.lg')].map(e => e.getBoundingClientRect().height))")
        check(0 < h < 60, f'{w}px: problem-key chips are normal size ({h:.0f}px)')
        check(pg.evaluate('document.documentElement.scrollWidth') <= w + 2, f'{w}px: no sideways scroll')
        c.close()
    b.close()
print('PASS', n, 'FAIL', len(fails))
