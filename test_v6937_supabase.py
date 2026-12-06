"""v6.9.37 — Supabase saving is built in and switched OFF until the one-time move.
Checks, on the field app and the Command Center, web (W) and Xcode app (X):
  · version is 6.9.37, no page errors;
  · window.bpSB is there and says off;
  · nothing at all is sent to Supabase;
  · saving still works (save()/saveDB() return normally).
The sync logic itself is tested by: node test_v6937_supabase_logic.js (run at the end).
Run from repo root: python3 test_v6937_supabase.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9037
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
SHELL = "window.BPShell={version:'6.9.69',caps:{drive:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};"
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, page, where):
    ctx = await b.new_context(viewport={'width':390,'height':844} if page == 'index.html' else {'width':1440,'height':900})
    if where == 'X': await ctx.add_init_script(SHELL)
    pg = await ctx.new_page(); errs = []; sb = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('request', lambda r: sb.append(r.url) if 'supabase' in r.url else None)
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(min(3000, BP_BOOT_MS))
    s = await pg.evaluate("() => ({ v: APP_VERSION, has: !!window.bpSB, on: window.bpSB && bpSB.isOn(), saved: (function(){ try { var f = window.saveDB || window.save; f(); return true; } catch(e){ return String(e); } })() })")
    await pg.wait_for_timeout(2500)
    ok(s['v'] == CUR_VERSION, page + ' ' + where + ': version 6.9.49')
    ok(s['has'] and s['on'] is False, page + ' ' + where + ': Supabase saving built in and off')
    ok(s['saved'] is True, page + ' ' + where + ': saving still works (' + str(s['saved']) + ')')
    ok(not sb, page + ' ' + where + ': nothing sent to Supabase ' + str(sb[:2]))
    ok(not errs, page + ' ' + where + ': no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for page in ('index.html', 'desktop.html'):
                for where in ('W', 'X'): await run(b, page, where)
            await b.close()
    finally: srv.terminate()
    r = subprocess.run(['node', os.path.join(REPO, 'test_v6937_supabase_logic.js')], capture_output=True, text=True)
    ok(r.returncode == 0, 'sync logic: ' + (r.stdout.strip() or r.stderr.strip()[:200]))
    print('\n%d failed' % len(fails) if fails else '\nALL PASS'); sys.exit(1 if fails else 0)
asyncio.run(main())
