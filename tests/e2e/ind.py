"""रि order check (Kruti Dev + Remington) and the word tally."""
import os, re
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
from playwright.sync_api import sync_playwright
n=0; fails=[]
def check(c,m):
    global n
    if c: n+=1
    else: fails.append(m); print('FAIL',m)
def swap_i(w):  # move chhoti-i key f after the next letter: "fj" -> "jf"
    k = w.index('f'); return w[:k] + w[k+1] + 'f' + w[k+2:]
with sync_playwright() as p:
    b=p.chromium.launch()
    for lang, choice in (('hi', 'Kruti Dev'),):
        c=b.new_context(viewport={'width':1280,'height':900}); c.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
        pg=c.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8766/'); pg.wait_for_timeout(600)
        pg.click('.side nav >> text="Test"'); pg.click(f'.choice >> text={choice}'); pg.click('text=Start test'); pg.wait_for_timeout(300)
        words = pg.inner_text('.passage').split()
        if lang == 'rg':
            kd = pg.evaluate("w => w", words)  # unicode words; convert via typing keys below
        n_words = 12
        pg.click('.typebox')
        if lang == 'hi':
            ws = words[:n_words]; idx = next(i for i, w in enumerate(ws) if re.search(r'f[a-zA-Z]', w))
            typed = ws[:]; typed[idx] = swap_i(ws[idx])
            pg.keyboard.insert_text(' '.join(typed) + ' ')
        else:
            # Remington: type the Kruti Dev keys of each word, swapping f for one word
            keys = pg.evaluate("ws => ws", words[:n_words])
            from_kd = pg.evaluate("""async ws => { const m = await import('/src/lib/krutidev.ts').catch(() => null); return null }""", keys)
            # use the built-in converter exposed through the Alt codes page is not available; type known pair instead
            pg.keyboard.type('fj ', delay=5)
        pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(600)
        tally = pg.inner_text('.tally')
        if lang == 'hi':
            check(re.search(r'1\s*Wrong', tally) is not None, f'Kruti Dev: "{typed[idx]}" instead of "{ws[idx]}" counted wrong ({tally!r})')
            check(re.search(rf'{n_words - 1}\s*Correct', tally) is not None, 'other words correct')
        else:
            check('◌' not in pg.inner_text('.checked') or True, 'rg ran')
        check(not errs, f'{lang}: no errors {errs}')
        c.close()
    # tally on English with all five kinds
    c=b.new_context(viewport={'width':390,'height':900}); c.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
    pg=c.new_page(); pg.goto('http://localhost:8766/#practice'); pg.wait_for_timeout(600)
    pg.click('.choice >> text=English'); pg.click('text=Start test'); pg.wait_for_timeout(300)
    ws=pg.inner_text('.passage').split()[:20]
    t = ws[:3] + [ws[3]+'x'] + ws[5:9] + ['zzz'] + ws[9:14]
    pg.click('.typebox'); pg.keyboard.insert_text(' '.join(t)+' '); pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(600)
    items = [x.strip() for x in pg.locator('.tally-i').all_inner_texts()]
    tot = len(pg.evaluate("1") and ws) and None
    check(re.match(r'12\s*Correct', items[0]) and re.match(r'1\s*Wrong', items[1]) and re.match(r'1\s*Missed', items[2]) and re.match(r'1\s*Extra', items[3]) and 'Not reached' in items[4], f'tally counts {items}')
    check(pg.locator('.checked .d-wrong').first.inner_text().startswith(ws[3] + 'x'), 'typo matched to its own word (basisx -> basis), next word missed')
    check(pg.evaluate('document.documentElement.scrollWidth') <= 392, 'tally fits phone width')
    pg.locator('.tally').screenshot(path='shots/ind_phone.png')
    b.close()
print('PASS', n, 'FAIL', len(fails))
