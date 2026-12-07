"""Passage auto-scroll: one line at a time, current line stays 2nd from top."""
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
    for w, lang in ((1280, 'English'), (1280, 'Kruti Dev'), (390, 'English')):
        c=b.new_context(viewport={'width':w,'height':900}); c.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
        pg=c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8766/#practice'); pg.wait_for_timeout(600)
        pg.click(f'.choice >> text={lang}'); pg.click('text=Start test'); pg.wait_for_timeout(400)
        words = pg.inner_text('.passage').split()
        lh = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.passage')).lineHeight)")
        pg.click('.typebox')
        steps = []; prev_line = None; page_y = []
        for i, wd in enumerate(words[:70]):
            pg.keyboard.insert_text(wd + ' '); 
            if True:
                pg.wait_for_timeout(380)
                info = pg.evaluate("""() => { const b = document.querySelector('.passage'), c = b.querySelector('[data-cur]'); if (!c) return null
                  const br = b.getBoundingClientRect(), cr = c.getBoundingClientRect(); return { st: b.scrollTop, rel: cr.top - br.top, h: b.clientHeight } }""")
                if info: steps.append(info); page_y.append(pg.evaluate('window.scrollY'))
        sts = [s['st'] for s in steps]
        jumps = [round(b2 - a2) for a2, b2 in zip(sts, sts[1:]) if abs(b2 - a2) > 2]
        check(len(jumps) > 3, f'{w}/{lang}: passage scrolled ({len(jumps)} times)')
        check(all(abs(j) <= lh * 1.6 for j in jumps), f'{w}/{lang}: every scroll is about one line ({lh:.0f}px): {jumps[:12]}')
        rels = [s['rel'] for s in steps if s['st'] > 0]
        print(w, lang, 'lh', lh, 'rels', sorted(set(round(r) for r in rels)))
        check(all(lh * 0.6 < r < lh * 2.6 for r in rels), f'{w}/{lang}: current line stays 2nd line ({[round(r) for r in rels[:10]]})')
        check(max(page_y) - min(page_y) < 5, f'{w}/{lang}: page itself does not move')
        check(not errs, f'no errors {errs}')
        c.close()
    b.close()
print('PASS', n, 'FAIL', len(fails))
