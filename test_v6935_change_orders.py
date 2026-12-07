"""v6.9.35 — tapping Change orders shows change orders (On Site row, job page button, Home tile, Money menu).
Run from repo root: python3 test_v6935_change_orders.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9035
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
SEED = """() => { DB.jobs=[{id:'jP',name:'Peach',status:'Active',contractValue:45000},{id:'jE',name:'Elm',status:'Active'}];
  DB.changeOrders=[{id:'c1',jobId:'jP',title:'Bath fan',amount:3000,status:'Approved',date:'2026-11-10'},
                   {id:'c2',jobId:'jP',title:'Move sink',amount:800,status:'Submitted',date:'2026-11-20'},
                   {id:'c3',jobId:'jE',title:'Elm deck',amount:500,status:'Submitted',date:'2026-11-21'}]; bpSave(); }"""
ST = """() => ({ screen: (document.querySelector('.screen.active')||{}).id, tab: window._financeTab,
  txt: (document.getElementById('finance-content')||{}).textContent || '', job: (document.getElementById('finance-job-filter')||{}).value,
  modal: !!document.getElementById('co-modal') })"""
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            pg = await b.new_page(viewport={'width':390,'height':844}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
            await pg.goto('http://localhost:%d/index.html' % PORT); await pg.wait_for_timeout(min(2500, BP_BOOT_MS))
            await pg.evaluate("document.getElementById('bp-lock')&&document.getElementById('bp-lock').remove()")
            await pg.evaluate(SEED)
            ok(await pg.evaluate("APP_VERSION") == CUR_VERSION, 'version 6.9.35')
            await pg.evaluate("bpSetActiveJob('jP');showScreen('s-home');renderHome()"); await pg.wait_for_timeout(400)
            row = await pg.evaluate("(document.querySelector('#s-home [data-onsite=\"co\"]')||{}).textContent||''")
            ok('Change orders' in row and '+ Change order' not in row, 'On Site row reads Change orders')
            await pg.click('#s-home [data-onsite="co"] > span'); await pg.wait_for_timeout(500); s = await pg.evaluate(ST)
            ok(s['screen']=='s-finance' and s['tab']=='changeorders' and s['job']=='jP' and 'Move sink' in s['txt'] and 'Elm deck' not in s['txt'] and not s['modal'], 'On Site row opens the job\'s change orders')
            await pg.evaluate("showScreen('s-home');renderHome()"); await pg.wait_for_timeout(300)
            await pg.click('#s-home [data-onsite="co-add"]'); await pg.wait_for_timeout(300); s = await pg.evaluate(ST)
            ok(s['modal'] and s['screen']=='s-home', 'On Site + opens New change order')
            await pg.evaluate("document.getElementById('co-modal').remove();showScreen('s-home');renderHome()"); await pg.wait_for_timeout(300)
            await pg.click('#s-home [data-tile="co"]'); await pg.wait_for_timeout(500); s = await pg.evaluate(ST)
            ok(s['screen']=='s-finance' and s['tab']=='changeorders' and not s['modal'], 'Home tile opens change orders')
            await pg.evaluate("openJobDetail('jE')"); await pg.wait_for_timeout(400)
            ok('Change Orders' in await pg.evaluate("document.getElementById('jd-act-co').textContent"), 'job page button says Change Orders')
            await pg.click('#jd-act-co'); await pg.wait_for_timeout(500); s = await pg.evaluate(ST)
            ok(s['tab']=='changeorders' and s['job']=='jE' and 'Elm deck' in s['txt'] and not s['modal'], 'job page button opens that job\'s change orders')
            lab = await pg.evaluate("[].map.call(document.querySelectorAll('#bp-fin-hm .bp-hm-it'),function(x){return x.textContent})")
            ok(any('Change orders' in x for x in lab) and not any(x.strip()=='Changes' for x in lab), 'Money menu says Change orders')
            ok(not errs, 'no page errors ' + str(errs[:2]))
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
print('ALL PASS' if not fails else '%d FAIL' % len(fails)); sys.exit(1 if fails else 0)
