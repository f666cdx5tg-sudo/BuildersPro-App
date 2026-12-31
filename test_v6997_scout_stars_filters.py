"""v6.9.97 — Property Scout: half-star ratings, filters for price, area and stars, address opens Google Maps, one filter button, My visit notes and photos.
Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9097
SCR = os.environ.get('BP_SHOTS', '/tmp/sh97'); os.makedirs(SCR, exist_ok=True)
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
    st = lambda i: pg.evaluate("i=>DB.prospects.find(p=>p.id===i).stars", i)
    star = lambda i, k: pg.locator('#bp-scout [data-star="%s|%s"]' % (i, k))
    line = lambda: pg.evaluate("document.querySelector('#bp-scout .sc-fline span')?.innerText||''")
    SEED[3]['like'] = 2   # d: two hearts from v6.9.96
    await boot(); await pick('g', 'none')
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    ok(await pg.evaluate("document.querySelector('#bp-scout .sc-item[data-open=d] .sc-starn').innerText") == '3.5 stars', name + ': old hearts became stars')
    before = await ids()
    await star('a', 4).click(); ok(await st('a') == 3.5, name + ': one tap = half star')
    await pg.wait_for_timeout(600); await star('b', 4).dblclick(); ok(await st('b') == 4, name + ': double tap = full star')
    await star('c', 5).dblclick(); ok(await st('c') == 5, name + ': up to 5 stars')
    await star('f', 1).click(); ok(await st('f') == 0.5, name + ': half of the first star')
    await pg.wait_for_timeout(600); await star('c', 5).click(); ok(await st('c') == 4.5, name + ': one tap on a full star = the half')
    await pg.wait_for_timeout(600); await star('c', 5).click(); ok(await st('c') == 5, name + ': a slow second tap fills it')
    await star('c', 5).dblclick(); ok(await st('c') == 5, name + ': double tap on a full star keeps it full')
    await star('f', 0).click(); ok(await st('f') == 0, name + ': Clear')
    ok(await ids() == before and await pg.evaluate("!document.querySelector('#bp-scout .sc-title')"), name + ': rows stay put, no house opens')
    await pick('s', 'like'); ok((await ids())[:4] == 'cbda' or (await ids())[:4] == 'cbad', name + ': most stars first ' + await ids())
    # filters
    await pick('p', '0-100000'); ok(sorted(await ids()) == list('behi') and await line() == 'Showing 4 of 9', name + ': up to $100K ' + await ids() + ' ' + await line())
    await pick('z', '19131'); ok(await ids() == 'i', name + ': price and area together')
    await pg.click('#bp-scout [data-a=fclear]'); ok(len(await ids()) == 9 and await line() == '', name + ': Show all')
    await pick('r', '4'); ok(await ids() == 'cb', name + ': 4+ stars ' + await ids())
    await pick('r', 'none'); ok(sorted(await ids()) == list('efghi'), name + ': not rated')
    await pick('r', '5'); await pick('z', '19140'); ok(await ids() == '' and 'No houses match' in await pg.evaluate("document.querySelector('#bp-scout .sc-body').innerText"), name + ': nothing matches says so')
    await pg.click('#bp-scout [data-a=fclear]')
    await pick('p', 'own'); await pg.fill('#sc-sheet [data-ek=lo]', '$110,000'); await pg.fill('#sc-sheet [data-ek=hi]', '130000'); await pg.click('#sc-sheet [data-x=ok]'); await pg.wait_for_timeout(200)
    ok(sorted(await ids()) == list('acf'), name + ': my own price range ' + await ids())
    await pg.evaluate("bpScoutCompare()"); ok('3 houses that match' in await pg.evaluate("document.querySelector('#bp-scout .sc-body').innerText"), name + ': Compare follows the filters')
    await pg.evaluate("bpScoutOpen()"); await pg.click('#bp-scout [data-a=fclear]'); await pick('g', 'zip')
    # Google Maps
    href = lambda s: pg.evaluate("s=>document.querySelector(s)?.href||''", s)
    ok(await href('#bp-scout .sc-item[data-open=a] a[data-map]') == 'https://www.google.com/maps/search/?api=1&query=2413%20Cecil%20B%20Moore%20Ave%2C%20Philadelphia%2C%20PA%2019121', name + ': address goes to Google Maps')
    async with ctx.expect_page() as pop: await pg.click('#bp-scout .sc-item[data-open=a] a[data-map]')
    await (await pop.value).close(); ok(await pg.evaluate("!document.querySelector('#bp-scout .sc-title')"), name + ': the list stays open behind it')
    fit = await pg.evaluate("(()=>{const b=document.querySelector('#bp-scout .sc-body');return b.scrollWidth<=b.clientWidth+1&&[...document.querySelectorAll('#bp-scout .sc-item')].every(e=>e.scrollWidth<=e.clientWidth+1)})()"); ok(fit, name + ': nothing runs off the side')
    await pick('p', '0-150000'); await pg.evaluate("document.querySelector('#bp-scout .sc-fbar').scrollIntoView()"); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '.png'))
    await pg.click('#bp-scout .sc-item[data-open=b] .t span'); ok('1748 N Bambrey' in await pg.evaluate("document.querySelector('#bp-scout .sc-title').innerText"), name + ': the rest of the row opens the house')
    ok('1748%20N%20Bambrey' in await href('#bp-scout a.sc-mapcard'), name + ': map link on the house page')
    await star('b', 3).click(); ok(await st('b') == 2.5, name + ': stars on the house page'); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_house.png'))
    # my visit
    async def photos(key, n):
        async with pg.expect_file_chooser() as fc: await pg.click('#bp-scout [data-lib=%s]' % key)
        await (await fc.value).set_files([os.path.join(REPO, x) for x in ['scout-list.png', 'scout-list-light.png'][:n]]); await pg.wait_for_timeout(1500)
    chk = lambda k: pg.evaluate("k=>{const c=DB.prospects.find(p=>p.id==='b').checks[k];return [c.note,c.photos.length]}", k)
    await pg.locator('#bp-scout [data-note=myLike]').press_sequentially('Big kitchen'); await pg.wait_for_timeout(900)
    ok((await chk('myLike'))[0] == 'Big kitchen', name + ': note saved while typing')
    await photos('myLike', 2); await photos('myDislike', 1)
    ok((await chk('myLike')) == ['Big kitchen', 2] and (await chk('myDislike'))[1] == 1, name + ': my photos kept under like and do not like')
    await pg.fill('#bp-scout [data-note=myStandout]', 'Corner lot'); await pg.fill('#bp-scout [data-k=notes]', 'Call the agent'); await pg.wait_for_timeout(900)
    await pg.evaluate("document.querySelector('#bp-scout .sc-visit').scrollIntoView()"); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_visit.png'))
    # reading the listing again leaves his notes and photos alone
    await pg.evaluate("t=>bpScoutFromPage('b', t)", json.dumps({'url': 'https://www.redfin.com/PA/Philadelphia/1748-N-Bambrey-St-19121/home/38872875', 'html': '', 'text': '1748 N Bambrey St, Philadelphia, PA 19121\n$88,000\n3 bd\n1 ba\n980 sq ft'})); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("DB.prospects.find(p=>p.id==='b').beds") == 3, name + ': the listing was read again')
    ok((await chk('myLike')) == ['Big kitchen', 2] and await pg.evaluate("DB.prospects.find(p=>p.id==='b').notes") == 'Call the agent', name + ': notes and photos survive')
    await pg.click('#bp-scout [data-mine="myDislike|0"]'); ok("3 of 3" in await pg.evaluate("document.getElementById('sc-phv').innerText"), name + ': tap a photo to see it big')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_photo.png'))
    await pg.click('#sc-phv [data-v=rm]'); ok((await chk('myDislike'))[1] == 0, name + ': remove a photo')
    await pg.click('#sc-toast button'); await pg.wait_for_timeout(200); ok((await chk('myDislike'))[1] == 1, name + ': undo brings it back')
    await pg.click('#sc-phv [data-v=x]')
    ok(await pg.evaluate("(()=>{const o={};bpSplitBlobs(DB,o);return Object.keys(o).length>=2})()"), name + ': photos go through the normal photo sync')
    ok(await pg.evaluate("bpScoutReport('b').pages") >= 1, name + ': report still builds')
    fit = await pg.evaluate("(()=>{const b=document.querySelector('#bp-scout .sc-body');return b.scrollWidth<=b.clientWidth+1})()"); ok(fit, name + ': house page fits')
    await pg.evaluate("bpScoutOpen()")
    await boot(); ok(await line() == '' and len(await ids()) == 9, name + ': filters start clear when the app opens')
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await asyncio.gather(run(b, 'Live iPhone', 'index.html', '6.9.101', **phone), run(b, 'Live Mac', 'desktop.html', '6.9.101', **mac), run(b, 'Beta iPhone', 'beta/index.html', '7.0.36', **phone), run(b, 'Beta Mac', 'beta/desktop.html', '7.0.36', **mac))
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
