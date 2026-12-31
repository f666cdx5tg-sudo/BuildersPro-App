"""v6.9.89 — Property Scout reads only this house from a listing page. A Redfin page also shows nearby homes and nearby
sales; their sold prices, days, units, cooling, baths and MLS numbers used to be saved as this house's own. Checks: Redfin's own
sale history (Eastern dates, no nearby sales), days on market in days, real parking, MLS number, units, pending status,
off-market estimate is not a price, what the old reader saved wrong is cleared, typed units stay, pasted text, and the
server copy (tools/listing-link.ts) carries the same lines. Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9089
SCR = os.environ.get('BP_SHOTS', '/tmp/sh89'); os.makedirs(SCR, exist_ok=True)
U = 'https://www.redfin.com/PA/Philadelphia/10-Elm-St-19121/home/%d'
def amen(k, *v): return {"referenceName": k, "accessLevel": 1, "displayLevel": 1, "amenityValues": list(v)}
def ev(ms, what, price=None): return dict({"eventDescription": what, "source": "BRIGHT MLS", "dataSourceDisplay": {"dataSourceId": 235, "logo": {"x": 1}}, "eventDate": ms}, **({"price": price} if price else {}))
def page(status='Active', off=False, dom=6572834498):
    info = {"priceInfo": {"amount": 249900 if off else 119000, "label": "Last Sold Price" if off else "Price"}, "sqFt": {"displayLevel": 1, "value": 2232}, "beds": 6, "baths": 2.0, "numFullBaths": 2, "yearBuilt": 1915, "lotSize": 1280}
    if not off: info.update({"status": {"displayValue": status}, "timeOnRedfin": dom, "cumulativeDaysOnMarket": 77})
    d = {"listingId": 224247442, "nearbyFirst": {"timeOnRedfin": 15466550, "numPartialBaths": 1}, "addressSectionInfo": info, "amen": [amen('PARKING_TYPES', 'On Street'), amen('NUMBER_OF_UNITS_TOTAL', '1'), amen('TWO_BEDROOM_UNITS', '3'), amen('HEATING', 'Other')],
         "propertyHistoryInfo": {"displayTimeZone": "US/Eastern", "events": [ev(1793416000000, 'Price Changed', 119000), ev(1791442800000, 'Listed', 139000), ev(1772524800000, 'Listing Removed'), ev(1700000000000, 'Price Changed', 1675), ev(872146800000, 'Sold (Public Records)', 18000)]},
         "mlsId": "PAPH2679228", "nearby": [{"timeOnRedfin": 1, "sashTypeName": "Sold", "lastSaleDate": "OCT 30, 2026", "mlsId": "PAPH111111"}]}
    html = '<html><body><script>var x = "' + json.dumps(d).replace('": ', '":').replace('"', '\\"') + '"</script></body></html>'
    text = '\n'.join(['For sale', '$222,977' if off else '$119,000', '6', 'bd', '2 ba', '2,232', 'sq ft', '10 Elm St, Philadelphia, PA 19121', 'About this home', 'A home that needs a full renovation, sold as-is to a builder who can finish the work and add value.', 'Show more',
        'Open houses', 'No upcoming open houses.', 'Nearby open houses (10)', '$375,000', '3 beds1.5 baths1,500 sq ft', '2853 S Fairhill St, Philadelphia, PA 19148', 'Parking • Built 1925', 'Around this home',
        'Property details', 'Parking', 'On-street parking', 'Heating & cooling', 'Other heating', 'Sale and tax history for 10 Elm St', 'Oct 30, 2026', 'Price Changed', '$119,000', 'Redfin Estimate for 10 Elm St',
        'Nearby comparable homes', 'SOLD OCT 30, 2026', '$150,000 Last sold price', '2 beds1 bath1,105 sq ft', '1908 N Croskey St, Philadelphia, PA 19121', 'SOLD APR 29, 2026', '$140,000 Last sold price', 'View comparables on map',
        'We may share info about parking, utilities, exterior, etc.', 'Early Access listings', 'COMING SOON', '$699,000', '5 beds3 baths3,000 sq ft', 'Nearby similar homes', '$310,000', 'Multifamily duplex • Central air • Gas heating'])
    return html, text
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
    async def read(pid, h, t): await pg.evaluate("bpScoutFromPage(%r, %s)" % (pid, json.dumps(json.dumps({"url": U % 1, "html": h, "text": t})))); return await pg.evaluate("JSON.parse(JSON.stringify(DB.prospects.find(p=>p.id===%r)))" % pid)
    # a house the old reader had filled wrong
    old = json.dumps({"units": [{"id": "a", "name": "Unit 1", "beds": "", "rent": ""}, {"id": "b", "name": "Unit 2", "beds": "", "rent": ""}], "listing": {"dom": 6572641895, "parking": ", utilities, exterior, etc", "mls": "224247442", "units": 2, "status": "For sale", "history": [{"date": "2026-10-30", "event": "SOLD", "price": 699000}, {"date": "2015", "event": "Sold (as 4 units)", "price": 100000}]}})
    p1 = await add('10 Elm St, Philadelphia, PA 19121', old); p = await read(p1, *page()); L = p['listing']
    ok([(h['date'], h['event'], h['price']) for h in L['history']] == [('2026-10-30', 'Price Changed', 119000), ('2026-10-08', 'Listed', 139000), ('2026-03-03', 'Listing Removed', 0), ('2023-11-14', 'Rent changed', 1675), ('2015', 'Sold (as 4 units)', 100000), ('1997-08-21', 'Sold (Public Records)', 18000)], name + ': own history only, nearby $699,000 sale gone, own note kept ' + str(L['history']))
    ok(L['dom'] == 76, name + ': 76 days on market ' + str(L.get('dom')))
    ok(L['parking'] == 'On Street' and L['mls'] == 'PAPH2679228' and L['price'] == 119000, name + ': parking, MLS number, price')
    ok(L['units'] == 3 and len(p['units']) == 3, name + ': 3 units; the empty wrong pair made again')
    ok(not L.get('cooling') and not L.get('heat') and p['bathsFull'] == 2 and not p.get('bathsHalf'), name + ': no cooling, heat or half bath from nearby homes')
    await pg.evaluate("bpScoutOpen(%r)" % p1); await pg.wait_for_timeout(300)
    body = await pg.evaluate("document.getElementById('bp-scout').innerText")
    ok('699,000' not in body and '6572' not in body and 'utilities, exterior' not in body and 'PAPH2679228' in body, name + ': the property page shows the right values')
    await pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-row label')].find(x=>x.textContent==='Days on market').scrollIntoView({block:'start'})"); await pg.wait_for_timeout(3500); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '.png'))
    # units he filled in are never remade; pending shows; a page with no days clears the bad number
    p2 = await add('11 Elm St, Philadelphia, PA 19121', '{"units":[{"id":"a","name":"Unit 1","beds":2,"rent":900}],"listing":{"dom":15295483}}'); q = await read(p2, *page('Pending', dom=None))
    ok(q['units'] == [{"id": "a", "name": "Unit 1", "beds": 2, "rent": 900}] and q['listing']['status'] == 'Pending' and 'dom' not in q['listing'], name + ': typed units stay, pending, no false days')
    p3 = await add('12 Elm St, Philadelphia, PA 19121'); q = await read(p3, *page(off=True))
    ok(q['listing']['status'] == 'Off market' and not q.get('asking') and not q['listing'].get('price'), name + ': off market — the estimate is not an asking price')
    r = await pg.evaluate("bpScoutRead('SOLD OCT 30, 2026\\n$150,000 Last sold price\\nSOLD APR 29, 2026\\n$140,000 Last sold price\\nSOLD MAY 2, 2026\\n$130,000')")
    ok(not r.get('history'), name + ': pasted nearby sale cards are not history ' + str(r.get('history')))
    r = await pg.evaluate("bpScoutRead('We share info about parking, utilities, exterior, etc.\\nample street parking and a front porch').parking"); ok(not r, name + ': a sentence is not a parking value')
    r = await pg.evaluate("bpScoutRead('Heating: Gas. Parking: 2 car garage. 12/1/2026 Price change $149,900').parking"); ok(r == '2 car garage', name + ': pasted Parking: 2 car garage ' + str(r))
    r = await pg.evaluate("bpScoutPageDetails('<script>{\"daysOnMarket\":45,\"mlsNumber\":\"PAPH5\\u0030123\"}</script>')"); ok(r.get('dom') == 45, name + ': other sites: 45 days stays 45')
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
def block(f):
    s = open(os.path.join(REPO, f), encoding='utf-8').read(); return s[s.index('/* OWN-HOUSE:BEGIN'):s.index('/* OWN-HOUSE:END */')]
async def main():
    ok(block('tools/v6949_scout.js') == block('tools/listing-link.ts'), 'app and server readers carry the same lines')
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.101', **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.101', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.36', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.36', **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
