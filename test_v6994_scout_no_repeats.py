"""v6.9.94 — Property Scout: the same house is never saved twice, and an old sold price is never the asking price.
Checks: same link, typed address, share text and a hidden share link all end on the saved house; his own input is never dropped;
two units and two towns stay separate; a repeat is not brought back; AI prices are marked until the listing is read; nearby
homes' photos are not saved. Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9094
SCR = os.environ.get('BP_SHOTS', '/tmp/sh94'); os.makedirs(SCR, exist_ok=True)
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
RF = 'https://www.redfin.com/PA/Philadelphia/%s/home/%s'
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def route(r):
        if 'localhost' in r.request.url: await r.continue_()
        else: await r.abort()
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4500)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutOpen(); 1")
    async def add(t):
        i = await pg.evaluate("bpScoutAdd(%s).id" % json.dumps(t)); await pg.wait_for_timeout(250); return i
    async def n(): return await pg.evaluate("DB.prospects.length")
    async def get(i): return await pg.evaluate("JSON.parse(JSON.stringify(DB.prospects.find(p=>p.id===%r)||null))" % i)
    async def read(i, u, text, html=''): await pg.evaluate("bpScoutFromPage(%r, %s)" % (i, json.dumps(json.dumps({"url": u, "html": html, "text": text})))); await pg.wait_for_timeout(200)
    async def toast(): return await pg.evaluate("document.body.innerText")
    link = RF % ('1216-N-55th-St-19131', '38872875')
    a = await add(link)
    await pg.evaluate("Object.assign(DB.prospects[0],{offer:150000,asking:215000,notes:'my notes'})")
    ok(await add(link + '?utm_source=share') == a and await n() == 1, name + ': same link opens the saved house')
    ok('already in your list' in await toast(), name + ': it says so')
    ok(await add('1216 North 55th Street, Philadelphia, PA 19131') == a and await n() == 1, name + ': typed address, spelled out')
    ok(await add('Check out 1216 N 55th St, Philadelphia, PA 19131 ' + link) == a and await n() == 1, name + ': shared text')
    p = await get(a); ok(p['offer'] == 150000 and p['notes'] == 'my notes' and p['asking'] == 215000, name + ': my offer, notes and price untouched')
    # typed in the box, with a price
    await pg.evaluate("bpScoutOpen(); document.querySelector('#bp-scout [data-a=list]')?.click()"); await pg.wait_for_timeout(200)
    has = await pg.evaluate("(()=>{const z=document.getElementById('sc-z');if(!z)return 0;z.value=%r;const q=document.getElementById('sc-za');if(q)q.value='210000';document.querySelector('#bp-scout [data-a=add]').click();return 1})()" % link)
    await pg.wait_for_timeout(300); p = await get(a); ok(has and await n() == 1 and p['asking'] == 210000 and p.get('askMine') == 1, name + ': Add button opens the saved house and keeps the price I typed')
    await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '.png'))
    # hidden share link: only known once the page is read
    h = await add('https://redf.in/AbC123'); ok(h != a and await n() == 2, name + ': a hidden link waits for the page')
    await read(h, link, '1216 N 55th St, Philadelphia, PA 19131\n$209,000\n4 bd\n4 ba\n2,100 sq ft')
    ok(await n() == 1 and (await get(a)) is not None and (await get(h)) is None, name + ': then folds into the saved house')
    ok(await pg.evaluate("!!(DB.tombstones||{})['prospects:%s']" % h), name + ': the blank copy will not come back from another device')
    await read(h, link, '1216 N 55th St, Philadelphia, PA 19131\n$209,000\n4 bd\n4 ba\n2,100 sq ft'); ok(await n() == 1, name + ': reading again stays on the saved house')
    p = await get(a); ok(p['offer'] == 150000 and p['notes'] == 'my notes', name + ': my input still there')
    # he already worked on the new copy
    h2 = await add('https://redf.in/ZzZ999'); await pg.evaluate("DB.prospects.find(p=>p.id===%r).offer=99000" % h2)
    await read(h2, link, '1216 N 55th St, Philadelphia, PA 19131\n$209,000'); ok((await get(h2) or {}).get('offer') == 99000, name + ': a copy I worked on is never dropped')
    await pg.evaluate("DB.prospects=DB.prospects.filter(p=>p.id!==%r)" % h2)
    k = await n(); u1 = await add('500 Pine St Apt 1, Philadelphia, PA 19106'); u2 = await add('500 Pine St Apt 2, Philadelphia, PA 19106'); u3 = await add('500 Pine St #2, Philadelphia, PA 19106')
    ok(u1 != u2 and u3 == u2 and await n() == k + 2, name + ': units stay separate')
    c1 = await add('77 Main St, Darby, PA 19023'); c2 = await add('77 Main St, Philadelphia, PA 19127'); ok(c1 != c2, name + ': same street in two towns stays separate')
    d1 = await add(RF % ('90-Oak-St-19121', '111')); d2 = await add(RF % ('92-Oak-St-19121', '222')); ok(d1 != d2, name + ': next door stays separate')
    # AI price
    await pg.evaluate("(()=>{const p=DB.prospects.find(p=>p.id===%r);p.asking=57000;p.aiSet={asking:1};p.listing=Object.assign(p.listing||{},{src:'ai'});bpScoutOpen(p.id)})()" % d1); await pg.wait_for_timeout(200)
    ok('AI found this price' in await pg.evaluate("document.getElementById('bp-scout').innerText"), name + ': an AI price is marked')
    await pg.evaluate("(()=>{document.querySelector('#bp-scout [data-sec=price]')?.click();const e=document.querySelector('#bp-scout [data-k=asking]');e.value='$60,000';e.dispatchEvent(new Event('change',{bubbles:true}))})()"); await pg.evaluate("bpScoutOpen(%r)" % d1); await pg.wait_for_timeout(200)
    ok('AI found this price' not in await pg.evaluate("document.getElementById('bp-scout').innerText"), name + ': gone once I type my own')
    # photos of nearby homes
    R = 'https://ssl.cdn-redfin.com/photo/235/%s/%s/%s.jpg'
    html = '<html><head><meta property="og:image" content="' + R % ('bigphoto', '900', 'PAPH2621900_1') + '"></head><body>' + ''.join('<img src="%s">' % x for x in [R % ('mbphotov3', '900', 'genMid.PAPH2621900_1'), R % ('bigphoto', '900', 'PAPH2621900_2_1'), R % ('mbphoto', '260', 'genMid.PAPH2700260_1'), R % ('mbphoto', '466', 'genMid.PAPH2700466_1_1')]) + '</body></html>'
    await read(d2, RF % ('92-Oak-St-19121', '222'), '92 Oak St, Philadelphia, PA 19121\n$150,000', html); ph = ((await get(d2)).get('listing') or {}).get('photos') or []
    ok(ph and all('PAPH2621900' in x for x in ph) and len(ph) == 2, name + ': only this house\'s photos, each once ' + str([x[-32:] for x in ph]))
    # a saved list full of the same picture gives way to the clean one
    await pg.evaluate("(()=>{const p=DB.prospects.find(p=>p.id===%r);p.listing.photos=%s})()" % (d2, json.dumps([R % (f, '900', q + 'PAPH2621900_' + v) for v in ['1', '1_1'] for f, q in [('mbphotov3', 'genMid.'), ('bcsphoto', 'genBcs.'), ('mbpaddedwide', 'genMid.')]])))
    await read(d2, RF % ('92-Oak-St-19121', '222'), '92 Oak St, Philadelphia, PA 19121\n$150,000', html); ph = (await get(d2))['listing']['photos']; ok(len(ph) == 2, name + ': old repeated photos are replaced (%d)' % len(ph))
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '8.1', **phone)
            await run(b, 'Live Mac', 'desktop.html', '8.1', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '8.1', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '8.1', **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
