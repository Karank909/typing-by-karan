"""Alt code hints while typing: learning only, off by default, from Settings."""
import os, re, json
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
from playwright.sync_api import sync_playwright
n=0; fails=[]
def check(c,m):
    global n
    if c: n+=1
    else: fails.append(m); print('FAIL',m)
KD = 'ge dke Øe djrs gS ¼oS|d½ vkSj Hkä yksx vc vc vc vc vc'
RG = 'हम काम क्रम करते हैं और सब लोग अब अब अब'
EN = 'Price is ₹500 and “good” too ok ok ok'
def start(pg, lang, mode, title):
    pg.goto('http://localhost:8766/#practice'); pg.wait_for_timeout(400)
    pg.click(f'.choice >> text={lang}'); pg.click(f'.choice >> text={mode}')
    pg.locator('.choice', has_text='Choose').first.click(); pg.wait_for_timeout(100)
    pg.select_option('.setup-grid select.inp', label=title + ' ★'); pg.click('text=No limit'); pg.click('text=Start test'); pg.wait_for_timeout(300)
    pg.click('.typebox')
def hint(pg): return pg.inner_text('.alt-hint') if pg.locator('.alt-hint').count() else ''
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    c=b.new_context(viewport={'width':1280,'height':900}); c.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
    pg=c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8766/#settings'); pg.wait_for_timeout(500)
    pg.locator('.toggle-row', has_text='Key sounds').locator('input').click(); pg.wait_for_timeout(200)
    pg.locator('.toggle-row', has_text='Key sounds').locator('input').click(); pg.wait_for_timeout(300)
    pg.evaluate("""([kd, rg, en]) => { const s = JSON.parse(localStorage.karan_typing_v1); s.customPassages = [
      { id: 'c-kd', lang: 'hi', title: 'AltKD', text: kd, custom: true }, { id: 'c-rg', lang: 'rg', title: 'AltRG', text: rg, custom: true },
      { id: 'c-en', lang: 'en', title: 'AltEN', text: en, custom: true }]; localStorage.karan_typing_v1 = JSON.stringify(s) }""", [KD, RG, EN])
    pg.reload(); pg.wait_for_timeout(500)
    start(pg, 'Kruti Dev', 'Learning mode', 'AltKD')
    pg.keyboard.insert_text('ge dke '); pg.wait_for_timeout(150)
    check(hint(pg) == '', 'off by default')
    pg.click('.runner-bar button[title="Cancel test"]'); pg.wait_for_timeout(200)
    pg.goto('http://localhost:8766/#settings'); pg.wait_for_timeout(400)
    t = pg.locator('.toggle-row', has_text='Show Alt codes while typing')
    check(t.count() == 1, 'setting in Settings'); t.locator('input').check(); pg.wait_for_timeout(200)
    start(pg, 'Kruti Dev', 'Learning mode', 'AltKD')
    check(hint(pg) == '', 'nothing for words without Alt letters')
    pg.keyboard.insert_text('ge '); pg.wait_for_timeout(150); h = hint(pg)
    check('next word' in h.lower() and '0216' in h.replace(' ', ''), f'next word Øe (क्र) previewed ({h!r})')
    pg.keyboard.insert_text('dke '); pg.wait_for_timeout(150); h = hint(pg)
    check('0216' in h.replace(' ', '') and 'क्र' in h and 'next word' not in h.lower().split('0216')[0], f'current word Øe: Alt + 0216 (क्र) ({h!r})')
    pg.locator('.alt-hint').screenshot(path='shots/alt_hint.png')
    pg.keyboard.insert_text('Øe djrs '); pg.wait_for_timeout(150); h = hint(pg).replace(' ', '')
    check('0188' in h and '0189' in h, f'brackets ¼ ½ show 0188 and 0189 ({h!r})')
    pg.keyboard.insert_text('gS ¼oS|d½ vkSj '); pg.wait_for_timeout(150); h = hint(pg).replace(' ', '')
    check('0228' in h, f'क्त in Hkä: Alt + 0228 ({h!r})')
    pg.keyboard.insert_text('Hkä yksx '); pg.wait_for_timeout(150)
    check(hint(pg) == '', 'gone when no word needs one')
    pg.screenshot(path='shots/alt_full.png')
    pg.click('.runner-bar button[title="Cancel test"]'); pg.wait_for_timeout(200)
    start(pg, 'Remington', 'Learning mode', 'AltRG')
    pg.keyboard.type('ge dke ', delay=5); pg.wait_for_timeout(150); h = hint(pg).replace(' ', '')
    check('0216' in h, f'Remington: क्रम shows Alt + 0216 ({h!r})')
    pg.click('.runner-bar button[title="Cancel test"]'); pg.wait_for_timeout(200)
    start(pg, 'English', 'Learning mode', 'AltEN')
    pg.keyboard.insert_text('Price is '); pg.wait_for_timeout(150); h = hint(pg)
    check('Ctrl' in h and 'Alt' in h and '4' in h, f'English: ₹ shows Ctrl + Alt + 4 ({h!r})')
    pg.click('.runner-bar button[title="Cancel test"]'); pg.wait_for_timeout(200)
    start(pg, 'Kruti Dev', 'Exam mode', 'AltKD')
    pg.keyboard.insert_text('ge dke '); pg.wait_for_timeout(150)
    check(hint(pg) == '', 'never in exam mode')
    pg.click('.runner-bar button[title="Cancel test"]'); pg.wait_for_timeout(200)
    check(not errs, f'no errors {errs}')
    b.close()
print('PASS', n, 'FAIL', len(fails))
