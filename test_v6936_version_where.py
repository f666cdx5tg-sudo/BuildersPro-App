"""v6.9.36 — the version number ends in X in the Xcode app and W in the web version.
Stan (Dec 2, 2026): "put an X or a W. X is for Xcode and W for web version. Then I know which one I'm using."
The Xcode app slips window.BPShell into the page before it loads; the web version (Safari or a Home Screen link) has none.
Run from repo root: python3 test_v6936_version_where.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9036
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
SHELL = "window.BPShell={version:'6.9.36',caps:{drive:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};"
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
READ = """() => { var g = function(i){ var e = document.getElementById(i); return e ? e.textContent : null; };
  return { v: APP_VERSION, boot: g('bp-boot-ver'), home: g('home-version-badge'), side: g('sidebar-version-badge'), foot: g('app-version-display'), lock: g('bp-lock-version') }; }"""
async def run(b, page, where):
    ctx = await b.new_context(viewport={'width':390,'height':844} if page == 'index.html' else {'width':1440,'height':900})
    if where == 'X': await ctx.add_init_script(SHELL)
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(min(2500, BP_BOOT_MS))
    s = await pg.evaluate(READ); want = CUR_VERSION + ' ' + where
    ok(s['v'] == CUR_VERSION, page + ' ' + where + ': number stays ' + CUR_VERSION)
    ok(s['foot'] == want, page + ' ' + where + ': footer shows ' + want + ' (' + str(s['foot']) + ')')
    badge = s['home'] if page == 'index.html' else s['side']
    ok(badge == 'v' + want, page + ' ' + where + ': badge shows v' + want + ' (' + str(badge) + ')')
    if s['boot'] is not None: ok(s['boot'] == 'Build v' + want, page + ' ' + where + ': start screen shows Build v' + want)
    if where == 'W' and s['lock'] is not None: ok(s['lock'] == 'v' + want, page + ' W: lock screen shows v' + want)
    bid = '#home-version-badge' if page == 'index.html' else '#sidebar-version-badge'
    h = await pg.evaluate("(function(e){ if(!e) return 0; var r=e.getBoundingClientRect(); return r.height; })(document.querySelector('%s'))" % bid)
    fs = await pg.evaluate("(function(e){ return e ? parseFloat(getComputedStyle(e).fontSize) : 0; })(document.querySelector('%s'))" % bid)
    ok(h == 0 or h < fs * 2, page + ' ' + where + ': badge stays on one line')
    ok(not errs, page + ' ' + where + ': no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for page in ('index.html', 'desktop.html'):
                for where in ('X', 'W'): await run(b, page, where)
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
print('ALL PASS' if not fails else '%d FAIL' % len(fails)); sys.exit(1 if fails else 0)
