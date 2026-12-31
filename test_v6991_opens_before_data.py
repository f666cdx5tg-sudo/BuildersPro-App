"""v6.9.91 — the app can open on Property Scout before the device's data has loaded. Checks with the load held back 3 seconds:
Scout says it is loading, then shows every house by itself; a property that was open stays open; leaving the app while it
is still loading does not write an empty copy over the saved data (main copy and second copy); a change saved early is
kept; another device's change redraws the list, but not while he is typing. Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9091
SLOW = """(()=>{ try { if (!/t_slow/.test(document.cookie)) return; } catch(e) { return; } const g = IDBObjectStore.prototype.get, until = Date.now() + 3500;
IDBObjectStore.prototype.get = function(k){ if (k !== 'bp_db_meta' || Date.now() > until || window.t_direct) return g.call(this, k); const db = this.transaction.db, f = {};
 setTimeout(()=>{ const r = g.call(db.transaction('kv','readonly').objectStore('kv'), k); r.onsuccess = ()=>{ f.result = r.result; f.onsuccess && f.onsuccess(); }; }, until - Date.now()); return f; }; })()"""
META = "new Promise(r=>{const o=indexedDB.open('%s');o.onsuccess=()=>{window.t_direct=1;const q=o.result.transaction('kv','readonly').objectStore('kv').get('bp_db_meta');window.t_direct=0;q.onsuccess=()=>{r(q.result?(q.result.prospects||[]).length:-1);o.result.close()}}})"
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, name, url, ver, mac, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); await ctx.add_init_script(SLOW); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def route(r):
        if 'localhost' in r.request.url: await r.continue_()
        else: await r.abort()
    await pg.route('**/*', route)
    u = 'http://localhost:%d/%s' % (PORT, url)
    await pg.goto(u); await pg.wait_for_timeout(4000)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutOpen(); for (let i = 1; i < 12; i++) bpScoutAdd(i + ' Elm St, Philadelphia, PA 19121'); 1")
    await pg.evaluate("bpPersistNow()"); dbn = await pg.evaluate("indexedDB.databases().then(a=>a.map(x=>x.name).find(n=>!/scout/.test(n)&&/bp|pb|build/i.test(n)))")
    n = await pg.evaluate(META % dbn); ok(n == 11, name + ': 11 houses saved on the device (%s in %s)' % (n, dbn))
    items = "document.querySelectorAll('#bp-scout .sc-item').length"
    # close on the list, open again with a slow load
    await pg.evaluate("bpScoutOpen(); bpLeaveSave(); bpPersistNow()"); await pg.evaluate("document.cookie='t_slow=1;path=/'")
    await pg.goto('about:blank'); await pg.goto(u); await pg.wait_for_timeout(1200)
    ok(await pg.evaluate("!window.__bpDbIn"), name + ': data is still loading')
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutPage(); 1")
    ok('Loading your properties' in await pg.evaluate("document.getElementById('bp-scout').innerText"), name + ': says it is loading, not that there are none')
    # leaving now must not save the empty starting shape
    await pg.evaluate("bpLeaveSave(); bpPersist(); 1"); await pg.wait_for_timeout(500)
    ok(await pg.evaluate(META % dbn) == 11, name + ': leaving early leaves the saved data alone')
    ok(await pg.evaluate("(JSON.parse(localStorage.getItem('bp_mirror_v1'))||{meta:{}}).meta.prospects.length") == 11, name + ': and the second copy')
    if mac: await pg.wait_for_timeout(3500); await pg.evaluate("showView('scout')")
    else: await pg.wait_for_timeout(4000)
    ok(await pg.evaluate(items) == 11, name + ': all 11 houses show with no tap (%s)' % await pg.evaluate(items))
    ok(await pg.evaluate("bpPersistNow()") is True and await pg.evaluate(META % dbn) == 11, name + ': saving works after the load')
    # a property left open comes back open
    pid = await pg.evaluate("DB.prospects[4].id"); await pg.evaluate("bpScoutOpen(%r); bpLeaveSave(); bpPersistNow()" % pid)
    await pg.goto('about:blank'); await pg.goto(u); await pg.wait_for_timeout(1200); await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutPage(); 1"); await pg.wait_for_timeout(4000)
    if mac: await pg.evaluate("showView('scout')")
    ok('5 Elm St' in await pg.evaluate("(document.querySelector('#bp-scout .sc-title')||{}).textContent||''"), name + ': the house that was open is open again')
    if not mac:
        # another device's change
        await pg.evaluate("bpScoutOpen(); DB.prospects[0].asking = 77000; bpRefreshCurrentScreen(); 1"); ok('77,000' in await pg.evaluate("document.getElementById('bp-scout').innerText"), name + ": another device's change shows")
        await pg.evaluate("document.getElementById('sc-za').focus(); document.getElementById('sc-za').value = '123'; DB.prospects[0].asking = 66000; bpRefreshCurrentScreen(); 1"); ok(await pg.evaluate("document.getElementById('sc-za').value") == '123', name + ': not while he is typing')
        await pg.evaluate("document.getElementById('sc-za').blur()"); await pg.wait_for_timeout(700); ok('66,000' in await pg.evaluate("document.getElementById('bp-scout').innerText"), name + ': shows once he is done')
        # cold start with no help at all: the app itself goes back to Scout
        await pg.evaluate("bpLeaveSave(); bpPersistNow()"); await pg.goto('about:blank'); await pg.goto(u); await pg.wait_for_timeout(5500)
        ok(await pg.evaluate("document.querySelector('.screen.active').id") == 's-scout' and await pg.evaluate(items) == 11, name + ': cold start goes back to the full list')
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.101', False, **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.101', True, **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.36', False, **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.36', True, **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
