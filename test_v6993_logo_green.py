"""v6.9.93 — the line under the B logo is dark green on the live apps (Stan, Dec 26: "The underline is should be dark green").
The beta keeps its orange logo. Run from repo root: python3 test_v6993_logo_green.py   (SHOTS=dir saves pictures)"""
import subprocess, time, asyncio, os, sys
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9093; SHOTS = os.environ.get('SHOTS'); fails = []
BARS = "[...document.querySelectorAll('svg rect[y=\"76\"][width=\"46\"]')].map(e => getComputedStyle(e).fill)"
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for name, url, kw in [('iPhone', 'index.html', dict(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)), ('Mac', 'desktop.html', dict(viewport={'width': 1440, 'height': 900}))]:
            for theme in ('dark', 'light'):
                ctx = await b.new_context(device_scale_factor=2, color_scheme=theme, **kw); pg = await ctx.new_page(); errs = []
                pg.on('pageerror', lambda e: errs.append(str(e)))
                async def route(r): await (r.continue_() if 'localhost' in r.request.url else r.abort())
                await pg.route('**/*', route); await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(1200)
                if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, name + '-' + theme + '-lock.png'))
                bars = await pg.evaluate(BARS); ok(bars and set(bars) == {'rgb(20, 128, 60)'}, '%s %s: every logo line is dark green %s' % (name, theme, bars))
                await pg.evaluate("t => { document.getElementById('bp-lock')?.remove(); document.documentElement.setAttribute('data-theme', t) }", theme); await pg.wait_for_timeout(700)
                if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, name + '-' + theme + '.png'))
                ok(not errs, '%s %s: no page errors %s' % (name, theme, errs[:2])); await ctx.close()
        await b.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try: time.sleep(1); asyncio.run(main())
finally: srv.terminate()
print('FAILED %d' % len(fails) if fails else 'ALL PASS'); sys.exit(1 if fails else 0)
