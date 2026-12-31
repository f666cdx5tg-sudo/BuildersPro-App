"""v6.9.96 — Property Scout: houses grouped by zip code, with a sort inside each group. Stars and filters: test_v6997.
Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9096
SCR = os.environ.get('BP_SHOTS', '/tmp/sh96'); os.makedirs(SCR, exist_ok=True)
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
H = [('a', '2413 Cecil B Moore Ave', '19121', 119000, 1), ('b', '1748 N Bambrey St', '19121', 99900, 2), ('c', '2020 N Bambrey St', '19121', 130000, 3),
     ('d', '2001 N 52nd St', '19131', 259900, 9), ('e', '3333 Argyle St', '19134', 39000, 5), ('f', '3862 N 6th St', '19140-1234', 124900, 6),
     ('g', '3716 N Carlisle St', '19140', '', 8), ('h', '77 Main St', '', 50000, 7), ('i', '12 Oak St, Philadelphia, PA 19131', '', 60000, 4)]
SEED = [dict(id=i, address=a, city='Philadelphia', state='PA', zip=z, asking=p, status='Passed' if i == 'e' else 'Looking', created='2026-12-%02dT10:00:00Z' % (20 - n), updatedAt='2026-12-%02dT10:00:00Z' % (10 + n)) for i, a, z, p, n in H]
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def route(r):
        if 'localhost' in r.request.url: await r.continue_()
        else: await r.abort()
    await pg.route('**/*', route)
    async def boot(): 
        await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4500)
        await pg.evaluate("s=>{document.getElementById('bp-lock')?.remove(); window.__bpDbIn=1; DB.prospects=s; bpScoutOpen(); 1}", SEED); await pg.wait_for_timeout(300)
    zips = lambda: pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-zip')].map(e=>e.innerText.replace(/\\s+/g,' ').trim())")
    ids = lambda: pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-item[data-open]')].map(e=>e.dataset.open).join('')")
    async def pick(k, v):
        if not await pg.locator('#bp-scout .sc-fmenu').count(): await pg.click('#bp-scout .sc-fbar [data-a=fmenu]')
        await pg.select_option('#bp-scout [data-arr=%s]' % k, v); await pg.wait_for_timeout(150)
    await boot()
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    z = await zips(); ok(z == ['19121 3 houses', '19131 2 houses', '19134 1 house', '19140 2 houses', 'No zip code 1 house'], name + ': grouped by zip from the start ' + str(z))
    ok(await ids() == 'cbadiegfh', name + ': last updated first inside a zip ' + await ids())
    await pick('s', 'low'); ok(await ids() == 'bacidefgh', name + ': price low to high, no price last ' + await ids())
    await pick('s', 'high'); ok(await ids() == 'cabdiefgh', name + ': price high to low, no price last ' + await ids())
    await pick('s', 'street'); ok(await ids() == 'bcadiefgh', name + ': street A to Z ' + await ids())
    await pick('s', 'new'); ok(await ids() == 'abcidefgh', name + ': newest added ' + await ids())
    fit = await pg.evaluate("(()=>{const b=document.querySelector('#bp-scout .sc-body');return b.scrollWidth<=b.clientWidth+1&&[...document.querySelectorAll('#bp-scout .sc-arr')].every(e=>e.getBoundingClientRect().height>=44)})()"); ok(fit, name + ': nothing runs off the side')
    await pick('s', 'like'); await pg.evaluate("document.querySelector('#bp-scout .sc-fbar').scrollIntoView()"); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '.png'))
    await pg.click('#bp-scout [data-f=Looking]'); ok('19134 1 house' not in await zips() and 'e' not in await ids(), name + ': status filter drops an empty zip')
    await pg.click('#bp-scout [data-f=All]')
    await pick('s', 'low'); await pg.evaluate("bpScoutCompare()"); cmp = await pg.evaluate("[...document.querySelectorAll('#bp-scout th[data-open]')].map(e=>e.dataset.open).join('')"); ok(cmp == 'bacidefgh', name + ': Compare follows the same order')
    await pg.evaluate("bpScoutOpen()"); await pg.click('#bp-scout .sc-item[data-open=b] .t'); ok('1748 N Bambrey' in await pg.evaluate("document.querySelector('#bp-scout .sc-title').innerText"), name + ': a house opens')
    await pg.evaluate("bpScoutOpen()"); await pick('g', 'none'); ok(await zips() == [] and await ids() == 'ehibafcdg', name + ': groups off, one list ' + await ids())
    await boot(); ok(await zips() == [] and await ids() == 'ehibafcdg', name + ': choice kept after closing the app')
    ok(json.dumps(sorted(await pg.evaluate("DB.prospects.map(p=>p.id+p.updatedAt+p.zip)"))) == json.dumps(sorted(x['id'] + x['updatedAt'] + x['zip'] for x in SEED)), name + ': saved houses untouched')
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.100', **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.100', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.35', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.35', **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
