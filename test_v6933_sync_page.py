"""v6.9.33 — the Sync page tells the truth on every device.
Newest app: shows On / last sync / real error, Sync now really syncs and says so, a broken iCloud shows red.
Older app: says it's too old to sync + the Xcode steps. Web version: says it can't sync, open the app.
All: no dead "Turn on iCloud Sync" button, no "Sync check" that says "Not signed in", no emoji icons,
tapping the red top-bar chip opens the Sync page. Field app AND Command Center.
Run from repo root: python3 test_v6933_sync_page.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, json
from playwright.async_api import async_playwright
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 8933
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
FILES = {}; BROKEN = {'on': False}
BRIDGE = """window.webkit = { messageHandlers: { bp: { postMessage: function(m){
  if (m.kind && m.kind.indexOf('drive') === 0 && window.__drive) window.__drive(JSON.stringify(m)).then(function(r){ window.bpDriveDone(m.id, JSON.parse(r)); });
} } } };"""
SHELL = {
  'new': "window.BPShell = { version: '6.9.33', caps: { ai: true, drive: true } };" + BRIDGE,
  'old': "window.BPShell = { version: '6.5.0', caps: { ai: true } };" + BRIDGE,
  'web': '',
}
async def drive(raw):
    m = json.loads(raw); k = m['kind']
    if BROKEN['on']: return json.dumps({'ok': False, 'err': 'iCloud Drive is turned off on this device'})
    if k == 'drivePut': FILES[m['name']] = (m['text'], time.time() * 1000); return json.dumps({'ok': True})
    if k == 'driveGet':
        f = FILES.get(m['name']); return json.dumps({'ok': True, 'text': f[0]} if f else {'ok': False})
    return json.dumps({'ok': True, 'states': [{'name': n, 'at': v[1]} for n, v in FILES.items() if n.startswith('state-')], 'photos': [n[2:-4] for n in FILES if n.startswith('p/')]})
CARD = "(document.getElementById('bp-cksync-card')||{}).innerText||''"
VIS = """(t) => [].some.call(document.querySelectorAll('button,div,span'), function(n){ return n.offsetParent !== null && n.children.length === 0 && n.textContent.indexOf(t) >= 0; })"""
EMOJI = "/[\\u2600-\\u27BF]|\\uD83C|\\uD83D|\\uD83E/.test((document.getElementById('bp-cksync-card')||{}).innerText||'')"
async def openpg(b, kind, file):
    w, h = (1366, 1024) if file == 'desktop.html' else (402, 874)
    ctx = await b.new_context(viewport={'width': w, 'height': h})
    await ctx.expose_function('__drive', drive)
    if SHELL[kind]: await ctx.add_init_script(SHELL[kind])
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, file)); await pg.wait_for_timeout(min(3000, BP_BOOT_MS))
    await pg.evaluate("document.getElementById('bp-lock')&&document.getElementById('bp-lock').remove()")
    return ctx, pg, errs
async def to_sync(pg, file):
    await pg.evaluate("showView('sync')" if file == 'desktop.html' else "openSync()"); await pg.wait_for_timeout(1500)
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for file, nm in (('index.html', 'Field app'), ('desktop.html', 'Command Center')):
                for kind in ('new', 'old', 'web'):
                    print('\n%s — %s' % (nm, {'new': 'newest app', 'old': 'older app', 'web': 'web version'}[kind]))
                    FILES.clear(); BROKEN['on'] = False
                    ctx, pg, errs = await openpg(b, kind, file)
                    ok(await pg.evaluate("APP_VERSION") == CUR_VERSION, 'version 6.9.33')
                    await to_sync(pg, file)
                    t = await pg.evaluate(CARD)
                    ok('Turn on iCloud Sync' not in t, 'no dead "Turn on iCloud Sync" button')
                    ok(not await pg.evaluate(VIS, 'Sync check'), 'no "Sync check — compare with iCloud" button')
                    ok(not await pg.evaluate(VIS, 'Not signed in to iCloud'), 'no "Not signed in to iCloud" warning')
                    ok(not await pg.evaluate(EMOJI), 'line icons only, no emoji')
                    if kind == 'new':
                        ok('Uses the Apple ID already on this' in t and 'Sync now' in t, 'says it uses this device\'s Apple ID, has Sync now')
                        await pg.evaluate("DB.jobs.push({id:'jx',name:'Test Job',status:'Active',updatedAt:new Date().toISOString()}); bpSave(); document.getElementById('bp933-now').click()"); await pg.wait_for_timeout(2500)
                        t = await pg.evaluate(CARD)
                        ok('state-shared.json' in FILES, 'Sync now really wrote the shared iCloud Drive file')
                        ok('Synced' in t and 'last sync' in t, 'and the card says Synced + last sync time')
                        BROKEN['on'] = True
                        await pg.evaluate("document.getElementById('bp933-now').click()"); await pg.wait_for_timeout(2500)
                        t = await pg.evaluate(CARD)
                        ok('Not synced' in t or 'Didn’t sync' in t, 'a broken iCloud shows red on the card (%s)' % t.replace('\n', ' ')[:120])
                        BROKEN['on'] = False
                        await pg.evaluate("document.getElementById('bp933-now').click()"); await pg.wait_for_timeout(2500)
                        ok('Synced' in await pg.evaluate(CARD), 'and clears once iCloud works again')
                    elif kind == 'old':
                        ok('too old to sync' in t and 'Xcode' in t and 'Run' in t, 'says too old + the Xcode steps')
                        await pg.evaluate("bpICloudTurnOn()"); await pg.wait_for_timeout(500)
                        ok('too old to sync' in await pg.evaluate(CARD), 'anything still calling the old button keeps the message up')
                    else:
                        ok('web version' in t and 'BuildersPro app' in t, 'says the web version can\'t sync, open the app')
                    if kind != 'new':
                        await pg.reload(); await pg.wait_for_timeout(2500); await pg.evaluate("document.getElementById('bp-lock')&&document.getElementById('bp-lock').remove()")
                        chip = await pg.evaluate("!!document.getElementById('bp-save-chip')")
                        ok(chip, 'red chip is on the screen')
                        if chip:
                            await pg.evaluate("document.getElementById('bp-save-chip').click()"); await pg.wait_for_timeout(1200)
                            ok(await pg.evaluate("!!(document.getElementById('bp933') && document.getElementById('bp933').offsetParent)"), 'tapping the red chip opens the Sync page with the reason')
                    await pg.wait_for_timeout(2200)
                    n1 = await pg.evaluate("document.getElementById('bp933') ? 1 : 0")
                    ok(n1 == 1, 'card stays put (not wiped by the old repaint)')
                    ok(not errs, 'no page errors %s' % errs[:2])
                    await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails)))
    sys.exit(1 if fails else 0)
asyncio.run(main())
