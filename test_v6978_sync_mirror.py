"""v6.9.79 — Delia's payments kept flipping back on the Mac (Dec 15 2026). Cause: a change pulled from Supabase
went into the app's data but not into the "second copy" (bp_mirror_v1). When the app reopened with an unconfirmed
save (bp_dirty_at set), it restored the second copy — without the pulled change — and then sent that old copy back
up. This replays it: unconfirmed local save → change arrives from Supabase → reopen. The pulled change must survive
and nothing old may be queued to send. Live + beta, iPhone + Mac."""
import subprocess, time, asyncio, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9078
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase','tesseract','accounts.google','cdn.jsdelivr','cdnjs')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    if any(x in r.request.url for x in BLOCK): return await r.abort()
    await r.continue_()
SEED = """(()=>{ document.getElementById('bp-lock')?.remove();
  DB.jobs.push({id:'sj1',name:'Peach',rental:true});
  DB.rooms.push({id:'su1',jobId:'sj1',unit:true,name:'#2',rent:1700,tenant:{name:'Delia'},rentPays:[{id:'p1',month:'2026-11',amount:3400,method:'Zelle'}],updatedAt:'2026-12-15T21:06:55.949Z'});
  (typeof saveDB==='function'?saveDB:save)(); return 1; })()"""
SHELL = "window.BPShell={version:'x',caps:{drive:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};"
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    shell = kw.pop('shell', False)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    if shell: await ctx.add_init_script(SHELL)
    kw['shell'] = shell
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(3500)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    await pg.evaluate(SEED); await pg.wait_for_timeout(1500)
    # the Mac's 21:06 save never confirmed: dirty flag left on, second copy holds the 21:06 data
    await pg.evaluate("localStorage.setItem('bp_dirty_at', new Date(Date.parse(JSON.parse(localStorage.getItem('bp_mirror_v1')).at) - 1000).toISOString())")
    await pg.evaluate("bpSB.scan()"); await pg.wait_for_timeout(300)
    await pg.evaluate("localStorage.removeItem('bp_one_dirty')")   # iCloud has nothing to send before the pull
    await pg.evaluate("""bpSB.applyRows([{kind:'rooms', id:'su1', data:Object.assign(JSON.parse(JSON.stringify(DB.rooms.find(x=>x.id==='su1'))), {rentPays:[{id:'p1',month:'2026-11',amount:1700,method:'Check'}], updatedAt:'2026-12-15T22:36:42.133Z'}),
      updated_at: new Date(Date.now()+60000).toISOString(), server_at: new Date().toISOString(), deleted_at: null}])""")
    await pg.wait_for_timeout(2500)
    ok(await pg.evaluate("DB.rooms.find(x=>x.id==='su1').rentPays[0].amount") == 1700, name + ': change from Supabase is in the app')
    ok(await pg.evaluate("JSON.parse(localStorage.getItem('bp_mirror_v1')).meta.rooms.find(x=>x.id==='su1').rentPays[0].amount") == 1700, name + ': the second copy has the pulled change too')
    if kw.get('shell'): ok(bool(await pg.evaluate("localStorage.getItem('bp_one_dirty')")), name + ': iCloud file sync is told this device has a change to send')
    # reopen
    await pg.reload(); await pg.wait_for_timeout(4000)
    amt = await pg.evaluate("(DB.rooms.find(x=>x.id==='su1')||{rentPays:[{}]}).rentPays[0].amount")
    ok(amt == 1700, name + ': after reopening, the pulled change is still there (' + str(amt) + ')')
    await pg.evaluate("bpSB._reset()"); n = await pg.evaluate("bpSB.scan()")
    out = await pg.evaluate("new Promise(r=>idbGet('bp_sb_outbox', o=>r(Object.values(o||{}).filter(x=>x.kind==='rooms'&&x.id==='su1').map(x=>x.data.rentPays[0].amount))))")
    ok(3400 not in out, name + ': nothing old waiting to be sent back up ' + str(out))
    ok(not errs, name + ': no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}); mac = dict(viewport={'width': 1400, 'height': 900})
            live = open(os.path.join(REPO, 'index.html'), encoding='utf-8').read().split("var APP_VERSION = '")[1].split("'")[0]
            beta = open(os.path.join(REPO, 'beta/index.html'), encoding='utf-8').read().split("var APP_VERSION = '")[1].split("'")[0]
            await run(b, 'Live Mac', 'desktop.html', live, **mac)
            await run(b, 'Live Mac app (X)', 'desktop.html', live, shell=True, **mac)
            await run(b, 'Live iPhone app (X)', 'index.html', live, shell=True, **phone)
            await run(b, 'Live iPhone', 'index.html', live, **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', beta, **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', beta, **phone)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
