"""v6.9.90 — Property Scout: the asking price follows the listing, and Pending / Sold / Off market show on screen.
Checks: a new listing price replaces the asking price and the old one is shown; a price he typed stays until the listing
price changes; "Use it"; the web-search AI and pasted text never replace an asking price; off market leaves it alone;
tags on the list, the property page and Compare; For sale gets no tag. Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9090
SCR = os.environ.get('BP_SHOTS', '/tmp/sh90'); os.makedirs(SCR, exist_ok=True)
def page(price, status='Active'):
    off = status == 'Off market'
    info = {"priceInfo": {"amount": price, "label": "Last Sold Price" if off else "Price"}, "sqFt": {"displayLevel": 1, "value": 1400}, "beds": 3, "baths": 1.0, "numFullBaths": 1, "yearBuilt": 1915, "lotSize": 1280}
    if not off: info.update({"status": {"displayValue": status}, "timeOnRedfin": 6572834498, "cumulativeDaysOnMarket": 77})
    d = {"listingId": 224247442, "addressSectionInfo": info, "propertyHistoryInfo": {"displayTimeZone": "US/Eastern", "events": [{"eventDescription": "Listed", "eventDate": 1791442800000, "price": price}]}, "mlsId": "PAPH2679228"}
    return '<html><body><script>var x = "' + json.dumps(d).replace('": ', '":').replace('"', '\\"') + '"</script></body></html>', '10 Elm St, Philadelphia, PA 19121\n$%s\n3 bd\n1 ba\n1,400 sq ft' % format(price, ',')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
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
    async def add(addr, pre='{}'):
        await pg.evaluate("bpScoutAdd(%r)" % addr); await pg.wait_for_timeout(300)
        return await pg.evaluate("(()=>{const p=DB.prospects[DB.prospects.length-1];Object.assign(p,%s);return p.id})()" % pre)
    async def get(pid): return await pg.evaluate("JSON.parse(JSON.stringify(DB.prospects.find(p=>p.id===%r)))" % pid)
    async def read(pid, h, t): await pg.evaluate("bpScoutFromPage(%r, %s)" % (pid, json.dumps(json.dumps({"url": "https://www.redfin.com/PA/Philadelphia/10-Elm-St-19121/home/1", "html": h, "text": t})))); return await get(pid)
    async def show(pid): await pg.evaluate("bpScoutOpen(%r)" % pid); await pg.wait_for_timeout(300); return await pg.evaluate("document.getElementById('bp-scout').innerText")
    async def typed(v): await pg.evaluate("(()=>{document.querySelector('#bp-scout [data-sec=price]')?.click();const e=document.querySelector('#bp-scout [data-k=asking]');e.value=%r;e.dispatchEvent(new Event('change',{bubbles:true}))})()" % v)
    p1 = await add('10 Elm St, Philadelphia, PA 19121', '{"asking":230000,"offer":180000}'); p = await read(p1, *page(215000)); body = await show(p1)
    ok(p['asking'] == 215000 and p['offer'] == 180000, name + ': asking follows the listing, my offer untouched')
    ok('was $230,000' in body and 'down $15,000' in body, name + ': shows what it was')
    ok(not await pg.evaluate("document.querySelectorAll('#bp-scout .sc-mkt').length"), name + ': for sale has no tag')
    await typed('$205,000'); p = await get(p1); body = await show(p1)
    ok(p['asking'] == 205000 and 'The listing says $215,000' in body and 'was $230,000' not in body, name + ': his typed price is used and the listing price is offered')
    p = await read(p1, *page(215000)); ok(p['asking'] == 205000, name + ': same listing price — his typed price stays')
    await show(p1); await pg.evaluate("document.querySelector('#bp-scout [data-a=askuse]').click()"); p = await get(p1); ok(p['asking'] == 215000, name + ': Use it')
    await typed('205000'); p = await read(p1, *page(199000, 'Pending')); body = await show(p1)
    ok(p['asking'] == 199000 and p['listing']['status'] == 'Pending', name + ': the listing price changed — asking follows it')
    ok('Pending' in body and 'under contract' in body, name + ': Pending on the property page'); await pg.wait_for_timeout(3500); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_page.png'))
    await pg.evaluate("bpScoutApply(%r, '10 Elm St $150,000 3 bd 1 ba 1,400 sq ft')" % p1); p = await get(p1); ok(p['asking'] == 199000, name + ': pasted text does not replace the asking price')
    p2 = await add('11 Elm St, Philadelphia, PA 19121', '{"asking":149900}'); p = await read(p2, *page(260000, 'Off market')); ok(p['asking'] == 149900, name + ': off market — asking left alone')
    p3 = await add('12 Elm St, Philadelphia, PA 19121'); p = await read(p3, *page(120000)); ok(p['asking'] == 120000 and 'askWas' not in p['listing'], name + ': a blank asking price fills in')
    p4 = await add('13 Elm St, Philadelphia, PA 19121', '{"asking":90000,"listing":{"status":"Sold"}}')
    await pg.evaluate("document.querySelector('#bp-scout [data-a=list]').click()"); await pg.wait_for_timeout(400)
    tags = await pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-item')].map(x=>x.querySelector('.t b').textContent.slice(0,2)+':'+[...x.querySelectorAll('.sc-mkt')].map(y=>y.textContent).join())")
    ok(sorted(tags) == ['10:Pending', '11:Off market', '12:', '13:Sold'], name + ': tags on the list ' + str(tags))
    over = await pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-item')].every(x=>x.scrollWidth<=x.clientWidth+1&&x.querySelector('.t').getBoundingClientRect().right<=x.querySelector('.sc-pill').getBoundingClientRect().left+1)"); ok(over, name + ': tags do not overlap the row')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_list.png'))
    await pg.evaluate("document.querySelector('#bp-scout [data-a=cmp]').click()"); await pg.wait_for_timeout(300)
    row = await pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-tbl tr')].find(r=>r.cells[0].textContent==='Listing').innerText"); ok(all(x in row for x in ['Pending', 'Off market', 'Sold', 'For sale']), name + ': Compare has the listing row')
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '8.5', **phone)
            await run(b, 'Live Mac', 'desktop.html', '8.5', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '8.5', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '8.5', **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
