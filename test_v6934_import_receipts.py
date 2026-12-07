"""v6.9.34 — Import receipts: pick a bsp-import JSON, review, add the new ones as itemized expenses.
Run from repo root: python3 test_v6934_import_receipts.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, json
from playwright.async_api import async_playwright
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9034
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
PKG = {'bspImport': 1, 'source': 'Test receipts', 'job': '12 Oak Ave', 'expenses': [
  {'ref': 'A100001', 'desc': 'Store A100001', 'vendor': 'Store', 'date': '2026-09-01', 'amount': 50.00, 'paidBy': 'me', 'items': [{'name': 'Screws', 'cost': 46.30}, {'name': 'Sales tax', 'cost': 3.70}]},
  {'ref': 'A100002', 'desc': 'Store A100002', 'vendor': 'Store', 'date': '2026-09-03', 'amount': 20.00, 'paidBy': 'me', 'items': [{'name': 'Tape', 'cost': 20.00}]},
  {'ref': 'A100003', 'desc': 'Store A100003', 'vendor': 'Store', 'date': '2026-09-05', 'amount': 900.00, 'paidBy': 'client', 'items': [{'name': 'Vanity', 'cost': 900.00}]},
  {'ref': 'A100003 (return)', 'desc': 'Store refund A100003', 'vendor': 'Store', 'date': '2026-09-09', 'amount': -100.00, 'paidBy': 'client', 'items': [{'name': 'Returned: top', 'cost': -100.00}]},
  {'ref': 'A100003 (return)', 'desc': 'Store refund A100003', 'vendor': 'Store', 'date': '2026-09-12', 'amount': -40.00, 'paidBy': 'client', 'items': [{'name': 'Returned: knobs', 'cost': -40.00}]},
  {'ref': 'A100004', 'desc': 'Store A100004', 'vendor': 'Store', 'date': '2026-09-15', 'amount': 75.00, 'paidBy': 'me', 'items': [{'name': 'Paint', 'cost': 75.00}]}]}
SEED = """(pkg) => { DB.jobs=[{id:'jO',name:'12 Oak Ave',status:'Active'},{id:'jE',name:'Elm',status:'Active'}];
  DB.expenses=[{id:'x1',desc:'Store A100001 screws',jobId:'jO',amount:50,date:'2026-09-01'},{id:'x2',desc:'tape',jobId:'jO',amount:20,date:'2026-09-04'}];
  DB.tombstones=DB.tombstones||{}; DB.tombstones['expenses:imp_A100004_20260915_7500']='2026-10-01'; bpSave(); window.__pkg=pkg; }"""
async def run(b, file, vp):
    pg = await b.new_page(viewport=vp); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, file)); await pg.wait_for_timeout(min(2500, BP_BOOT_MS))
    await pg.evaluate("document.getElementById('bp-lock')&&document.getElementById('bp-lock').remove()")
    await pg.evaluate(SEED, PKG)
    tag = file.split('.')[0] + ': '
    if file == 'desktop.html':
        names = await pg.evaluate("[].map.call(document.querySelectorAll('#view-finance .view-actions button'), function(b){ return b.textContent.trim(); })")
        ok(names[names.index('+ Expense') + 1] == 'Import receipts', tag + 'Finance has Import receipts right after + Expense')
    else:
        await pg.evaluate("bpOpenAddMenu()"); await pg.wait_for_timeout(100)
        rows = await pg.evaluate("[].map.call(document.querySelectorAll('#bp-addm button .nm'), function(x){ return x.textContent; })")
        ok(rows[-1] == 'Import receipts', tag + 'Add menu ends with Import receipts (%s)' % rows)
        await pg.evaluate("bpCloseAddMenu()")
    await pg.evaluate("bpImportReceiptsOpen(window.__pkg)")
    s = await pg.evaluate("document.querySelector('#bp-imp .sum').textContent")
    ok('3 to add' in s and '2 already in' in s and '1 deleted before' in s, tag + 'summary %s' % s)
    ok(await pg.evaluate("document.querySelector('#bp-imp select').value") == 'jO', tag + 'job picked from the file')
    await pg.click('#bp-imp .go'); await pg.wait_for_timeout(300)
    imp = await pg.evaluate("DB.expenses.filter(function(e){ return e.importRef; })")
    ok(len(imp) == 3 and all(e['jobId'] == 'jO' and e['items'] for e in imp), tag + 'added 3 itemized expenses on the job')
    ok(sorted(e['amount'] for e in imp) == [-100, -40, 900], tag + 'both returns on one order kept, as minus amounts')
    ok(all('client paid' in e['desc'] and e['paidBy'] == 'client' for e in imp), tag + 'client-paid marked')
    await pg.evaluate("bpImportReceiptsOpen(window.__pkg)")
    ok('0 to add' in await pg.evaluate("document.querySelector('#bp-imp .sum').textContent"), tag + 'importing again adds nothing')
    ok(not errs, tag + 'no page errors %s' % errs[:2])
    await pg.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            await run(b, 'index.html', {'width': 402, 'height': 874})
            await run(b, 'desktop.html', {'width': 1440, 'height': 900})
            await b.close()
    finally:
        srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails)))
    sys.exit(1 if fails else 0)
asyncio.run(main())
