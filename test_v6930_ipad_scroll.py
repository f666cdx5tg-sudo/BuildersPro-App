"""v6.9.30 / v6.9.31 — iPad Command Center scrolls at every Text Size, and the last row of every screen
clears the mic and ••• buttons. Run from repo root: python3 test_v6930_ipad_scroll.py   Exit 0 = pass."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 8993
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
SHELL = "window.BPShell={version:'t',caps:{ai:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};Object.defineProperty(navigator,'maxTouchPoints',{get:function(){return 5;}});"
IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 BuildersProShell'
M = """(()=>{var m=document.querySelector('.main'),v=document.querySelector('.view.active');
 m.scrollTop=99999; var r=m.getBoundingClientRect(), lb=0;
 [...v.querySelectorAll('*')].forEach(e=>{if(!e.offsetParent)return;var b=e.getBoundingClientRect();if(b.height>2&&b.bottom>lb)lb=b.bottom});
 var tops=['bp-voice-fab','bp-master'].map(id=>document.getElementById(id)).filter(Boolean).map(e=>e.getBoundingClientRect().top);
 var D=document.scrollingElement||document.documentElement; window.scrollTo(0,500); var pageMoved=D.scrollTop;
 return {pageMoved:pageMoved,docH:D.scrollHeight,vh:innerHeight,mainBottom:r.bottom,lastBottom:lb,fabTop:Math.min.apply(null,tops.concat([1e9])),scrolls:m.scrollHeight>m.clientHeight}})()"""
fails = []; checks = 0
def ok(c, msg):
    global checks; checks += 1; print(('  PASS ' if c else '  FAIL ') + msg)
    if not c: fails.append(msg)
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for w, h in ((1376, 1032), (1180, 820), (1032, 1376)):
                for z in (100, 140, 180):
                    ctx = await b.new_context(viewport={'width': w, 'height': h}, user_agent=IPAD, has_touch=True)
                    await ctx.add_init_script(SHELL); await ctx.add_init_script("localStorage.setItem('bp_zoom_d','%d')" % z)
                    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
                    await pg.goto('http://localhost:%d/desktop.html' % PORT); await pg.wait_for_timeout(min(4500, BP_BOOT_MS))
                    for view in ('dashboard', 'calendar', 'punchlist', 'jobs'):
                        await pg.evaluate("v=>{try{showView(v)}catch(e){}}", view); await pg.wait_for_timeout(500)
                        r = await pg.evaluate(M)
                        tag = 'iPad %dx%d text %d%% %s' % (w, h, z, view)
                        ok(r['mainBottom'] <= r['vh'] + 1, '%s: pane ends on screen (%d <= %d)' % (tag, r['mainBottom'], r['vh']))
                        ok(r['docH'] <= r['vh'] + 1 and r['pageMoved'] == 0, '%s: the page itself can not be pulled (page %d tall, moved %d)' % (tag, r['docH'], r['pageMoved']))
                        ok(r['lastBottom'] <= r['fabTop'] + 1, '%s: last row clears mic / ••• when scrolled down (%d <= %d)' % (tag, r['lastBottom'], r['fabTop']))
                    if w == 1376 and z == 140:
                        await pg.evaluate("showView('dashboard')"); await pg.screenshot(path=os.path.join(os.environ.get('SHOTS','/tmp'), 'v6930_home_140.png'))
                        await pg.evaluate("showView('calendar')"); await pg.wait_for_timeout(400); await pg.screenshot(path=os.path.join(os.environ.get('SHOTS','/tmp'), 'v6930_cal_140.png'))
                    await pg.evaluate("document.body.style.zoom='1.6'"); await pg.wait_for_timeout(700)
                    r = await pg.evaluate(M)
                    ok(r['mainBottom'] <= r['vh'] + 1 and r['docH'] <= r['vh'] + 1, 'iPad %dx%d: changing Text Size live re-fits (pane %d, page %d, screen %d)' % (w, h, r['mainBottom'], r['docH'], r['vh']))
                    ok(not errs, 'iPad %dx%d text %d%%: no page errors %s' % (w, h, z, errs[:1]))
                    await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails))); sys.exit(1 if fails else 0)
asyncio.run(main())
