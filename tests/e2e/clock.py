"""Wrong computer clock: the website uses the real time (from the server) and shows a warning."""
import os, re, datetime as dt
os.environ.setdefault('PLAYWRIGHT_BROWSERS_PATH','/opt/pw-browsers')
from playwright.sync_api import sync_playwright
fails = []
def ck(c, m): print(('PASS ' if c else 'FAIL ') + m); c or fails.append(m)
real = dt.datetime.now(dt.timezone.utc)
with sync_playwright() as p:
    b = p.chromium.launch()
    for shift_h, tag in ((-14, 'clock 14 h behind'), (0, 'clock right')):
        c = b.new_context(viewport={'width': 1280, 'height': 900}); c.add_init_script("localStorage.setItem('tbk-guest-ok','1')")
        pg = c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        if shift_h: pg.clock.set_system_time(real + dt.timedelta(hours=shift_h))
        pg.goto('http://localhost:8766/'); pg.wait_for_timeout(1500)
        dev = pg.evaluate("Date.now()")
        ck(abs(dev / 1000 - real.timestamp()) < 120, f'{tag}: Date.now() is the real time (off by {round(dev/1000 - real.timestamp())} s)')
        ck((pg.locator('.clock-banner').count() == 1) == bool(shift_h), f'{tag}: warning shown only when wrong')
        if shift_h: pg.locator('.clock-banner').screenshot(path='shots/clock_banner.png')
        # a test saved now gets today's real date
        pg.click('.side nav >> text="Test"'); pg.click('text=Start test'); pg.wait_for_timeout(300)
        w = pg.inner_text('.passage').split()[:6]
        pg.click('.typebox'); pg.keyboard.type(' '.join(w) + ' ', delay=20); pg.click('.runner-bar >> text=Submit'); pg.wait_for_timeout(600)
        sec = pg.inner_text('.result')
        pg.wait_for_timeout(1200)
        blob = pg.evaluate("Object.keys(localStorage).map(k => localStorage.getItem(k) || '').join(' ')")
        dates = sorted(re.findall(r'"date":"(\d{4}-\d\d-\d\dT[^"]+)"', blob))
        last = dates[-1] if dates else ''
        ck(last[:10] == real.strftime('%Y-%m-%d') or abs(dt.datetime.fromisoformat(last.replace('Z', '+00:00')).timestamp() - real.timestamp()) < 300, f'{tag}: result saved with the real date ({last})')
        ck(not errs, f'{tag}: no page errors {errs[:2]}')
        c.close()
    b.close()
print('FAILS', fails)
