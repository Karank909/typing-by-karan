src = open('./cloud.py').read()
exec(src[:src.index('with sync_playwright() as p:')])
fails = []
def ck(c, m): print(('PASS ' if c else 'FAIL ') + m); c or fails.append(m)
with sync_playwright() as p:
    b = p.chromium.launch()
    for W in (1300, 1000, 390):
        c = b.new_context(viewport={'width': W, 'height': 900}); photos(c); c.route(re.compile(r'https://sqvkswfvcqbjggchiixw\.supabase\.co/.*'), handle)
        sp = c.new_page(); errs = []; sp.on('pageerror', lambda e: errs.append(str(e)))
        sp.goto(URL + '#login'); sp.wait_for_timeout(500)
        sp.fill('input[autocomplete=username]', 'priya'); sp.fill('input[type=password]', 'pw-stu'); sp.click('button.lg-btn'); sp.wait_for_timeout(1500)
        sp.goto(URL + '#library'); sp.wait_for_timeout(800); sp.evaluate("document.querySelectorAll('details').forEach(d=>d.open=true)")
        sp.locator('.lib-item', has_text='पृष्ठ 10 ·').first.locator('button:has-text("Exam")').click(); sp.wait_for_timeout(1000)
        broken, sizes = [], []
        for fs in range(18, 46):
            sp.evaluate(f"document.querySelector('.passage').style.fontSize='{fs}px'"); sp.wait_for_timeout(60); sizes.append(str(fs))
            broken += sp.evaluate("""()=>[...document.querySelectorAll('.passage > span')].filter(s=>{const r=[...s.getClientRects()]; return r.length>1 && Math.abs(r[0].top-r[r.length-1].top)>4}).map(s=>s.textContent).slice(0,3)""")
        hasq = sp.evaluate("[...document.querySelectorAll('.passage > span')].some(s=>/[?\\/!]./.test(s.textContent))")
        ck(hasq, f'{W}px: passage has words with ? or / inside')
        ck(not broken, f'{W}px: no word split over two lines at sizes {sorted(set(sizes), key=int)} {broken[:3]}')
        ck(not errs, f'{W}px: no page errors')
        c.close()
    b.close()
print('FAILS', fails)
