"""v6.9.49/50 — Property Scout (iPhone field app + Command Center).
Checks: menu entry; Zillow link → address/city/state/zip; counts; Good/Fair/Bad checks; comps from a Zillow link
+ comp value and deal; 'Bought it' makes a job with spaces from the counts and punch items from Fair/Bad checks;
data saved in DB.prospects; delete; no page errors. Run from repo root.  Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9049
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
Z = 'https://www.zillow.com/homedetails/1536-N-Peach-St-Philadelphia-PA-19131/10181231_zpid/'
C = 'https://www.zillow.com/homedetails/1540-N-Peach-St-Philadelphia-PA-19131/10181299_zpid/?x=1'
async def run(b, name, url, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    async def fn(route):
        body = route.request.post_data or ''
        if 'redf.in' in body: res = '{"final":"https://www.redfin.com/PA/Philadelphia/5163-Funston-St-19139/home/39245169?utm_source=ios_share","title":""}'
        else: res = '{"final":"https://www.realtor.com/x","ogTitle":"22 Elm Ave, Bergenfield, NJ 07621 | realtor.com","price":"$389,000"}'
        await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}, body=res)
    await pg.route('**/functions/v1/listing-link', fn)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(5000)
    ok(await pg.evaluate("APP_VERSION") == '6.9.53', name + ': version 6.9.49')
    ok(await pg.evaluate("!!document.getElementById('nav-scout')"), name + ': Property Scout in the menu')
    z = await pg.evaluate("bpScoutParseZillow(%r)" % Z)
    ok(z and z['address'] == '1536 N Peach St' and z['city'] == 'Philadelphia' and z['state'] == 'PA' and z['zip'] == '19131' and z['zpid'] == '10181231', name + ': Zillow link parsed ' + str(z))
    r = await pg.evaluate("bpScoutParseZillow('https://www.redfin.com/PA/Philadelphia/5163-Funston-St-19139/home/39245169?utm_source=ios_share')")
    ok(r and r['address'] == '5163 Funston St' and r['city'] == 'Philadelphia' and r['state'] == 'PA' and r['zip'] == '19139', name + ': Redfin link parsed ' + str(r))
    s2 = await pg.evaluate("bpScoutParseZillow('https://redf.in/e9jOSQ')")
    ok(s2 and s2['link'] == 'https://redf.in/e9jOSQ' and s2['address'] == '', name + ': Redfin short link kept')
    for u, want in (('https://www.realtor.com/realestateandhomes-detail/5163-Funston-St_Philadelphia_PA_19139_M41234-56789', ('5163 Funston St','Philadelphia','PA','19139')),
                    ('https://www.trulia.com/home/5163-funston-st-philadelphia-pa-19139-39245169', ('5163 Funston St','Philadelphia','PA','19139')),
                    ('https://www.homes.com/property/5163-funston-st-philadelphia-pa/abc123xyz/', ('5163 Funston St','Philadelphia','PA','')),
                    ('https://www.compass.com/listing/5163-funston-street-philadelphia-pa-19139/1234567890/', ('5163 Funston St','Philadelphia','PA','19139'))):
        r3 = await pg.evaluate("bpScoutParseZillow(%r)" % u)
        ok(r3 and (r3['address'], r3['city'], r3['state'], r3['zip']) == want, name + ': parsed ' + u.split('/')[2] + ' ' + str(r3 and (r3['address'], r3['city'], r3['state'], r3['zip'])))
    await pg.evaluate("bpScoutOpen()"); await pg.wait_for_timeout(200)
    await pg.fill('#sc-z', 'https://redf.in/e9jOSQ'); await pg.click('[data-a=add]'); await pg.wait_for_timeout(1200)
    q = await pg.evaluate("DB.prospects[DB.prospects.length-1]")
    ok(q['address'] == '5163 Funston St' and q['zip'] == '19139' and 'redfin.com/PA/Philadelphia' in q['zillow'], name + ': short redf.in link opened and filled — ' + str((q['address'], q['zillow'])))
    await pg.fill('[data-k=zillow]', 'https://realtor.app.link/AbCdEf'); await pg.dispatch_event('[data-k=zillow]', 'change'); await pg.wait_for_timeout(300)
    await pg.evaluate("bpScoutAdd('https://realtor.app.link/XyZ')"); await pg.wait_for_timeout(1200)
    q2 = await pg.evaluate("DB.prospects[DB.prospects.length-1]")
    ok(q2['address'] == '22 Elm Ave' and q2['city'] == 'Bergenfield' and q2['state'] == 'NJ', name + ': Realtor.com app link filled from the page title — ' + str((q2['address'], q2['city'])))
    share = 'Check out this 3 bed, 2 bath, 1,200 sq ft home for sale at 5163 Funston St, Philadelphia, PA 19139 listed for $104,900 on Redfin https://redf.in/e9jOSQ'
    await pg.evaluate("bpScoutAdd(%r)" % share); await pg.wait_for_timeout(1200)
    q3 = await pg.evaluate("DB.prospects[DB.prospects.length-1]")
    ok(q3['asking'] == 104900 and q3['beds'] == 3 and q3['bathsFull'] == 2 and q3['sqft'] == 1200 and q3['address'] == '5163 Funston St' and 'redfin.com/PA' in q3['zillow'], name + ': Redfin share text fills price, beds, baths, size — ' + str((q3['asking'], q3['beds'], q3['bathsFull'], q3['sqft'], q3['address'])))
    zs = 'Check out this home I found on Zillow. 22 Elm Ave, Bergenfield, NJ 07621 $389K 4 bds 2.5 ba https://www.zillow.com/homedetails/22-Elm-Ave-Bergenfield-NJ-07621/1_zpid/'
    await pg.evaluate("bpScoutAdd(%r)" % zs); await pg.wait_for_timeout(300)
    q4 = await pg.evaluate("DB.prospects[DB.prospects.length-1]")
    ok(q4['asking'] == 389000 and q4['beds'] == 4 and q4['bathsFull'] == 2 and q4['bathsHalf'] == 1 and q4['address'] == '22 Elm Ave', name + ': Zillow share text $389K, 4 bd, 2.5 ba')
    ok(await pg.evaluate("bpScoutFacts('Rent $1,650/mo nearby, 3 beds').price") is None, name + ': rent per month is not taken as a price')
    await pg.evaluate("bpScoutClose()")
    await pg.evaluate("bpScoutOpen()"); await pg.wait_for_timeout(200)
    await pg.fill('#sc-z', Z); await pg.fill('#sc-za', '$149,500'); await pg.click('[data-a=add]'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("DB.prospects[DB.prospects.length-1].asking") == 149500, name + ': asking price typed with the link')
    top = await pg.inner_text('#bp-scout .sc-top b')
    ok(top == '1536 N Peach St', name + ': property opened from the link — ' + top)
    for k, n in (('beds', 3), ('bathsFull', 2), ('bathsHalf', 1), ('halls', 1)):
        for _ in range(n): await pg.click('[data-inc=%s]' % k)
    await pg.click('[data-base=Unfinished]')
    await pg.click('[data-rate="electrical|bad"]'); await pg.click('[data-rate="gas|good"]'); await pg.click('[data-rate="structural|fair"]')
    await pg.fill('[data-note=electrical]', 'Old fuse box'); await pg.dispatch_event('[data-note=electrical]', 'change')
    await pg.fill('[data-k=asking]', '150000'); await pg.dispatch_event('[data-k=asking]', 'change')
    await pg.fill('[data-k=sqft]', '1200'); await pg.dispatch_event('[data-k=sqft]', 'change')
    await pg.fill('[data-k=repairs]', '20000'); await pg.dispatch_event('[data-k=repairs]', 'change')
    await pg.fill('#sc-cl', C); await pg.fill('#sc-cp', '210000'); await pg.fill('#sc-cs', '1400'); await pg.click('[data-a=comp]')
    p = await pg.evaluate("DB.prospects[DB.prospects.length-1]")
    ok(p['beds'] == 3 and p['bathsFull'] == 2 and p['bathsHalf'] == 1 and p['halls'] == 1 and p['basement'] == 'Unfinished', name + ': counts saved')
    ok(p['checks']['electrical']['r'] == 'bad' and p['checks']['electrical']['note'] == 'Old fuse box' and p['checks']['gas']['r'] == 'good', name + ': checks saved')
    ok(len(p['comps']) == 1 and p['comps'][0]['address'].startswith('1540 N Peach St') and p['comps'][0]['price'] == 210000, name + ': comp from Zillow link')
    body = await pg.inner_text('#bp-scout .sc-sum')
    # 210000/1400 = 150 $/sqft * 1200 = 180,000 value; deal = 180000 - 150000 - 20000 = +10,000
    ok('$180,000.00' in body and '+$10,000.00' in body, name + ': comp value and deal — ' + body.replace('\n', ' '))
    pid = p['id']; nj = await pg.evaluate("DB.jobs.length")
    pg.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.click('[data-a=buy]'); await pg.wait_for_timeout(500)
    j = await pg.evaluate("DB.jobs.find(function(j){ return j.fromProspect === %r; })" % pid)
    ok(j and j['name'] == '1536 N Peach St' and j['city'] == 'Philadelphia', name + ': job made')
    rooms = await pg.evaluate("DB.rooms.filter(function(r){ return r.jobId === %r; }).map(function(r){ return r.name; })" % j['id'])
    ok(sorted(rooms) == sorted(['Bedroom 1','Bedroom 2','Bedroom 3','Bathroom 1','Bathroom 2','Half bath','Hallway','Basement']), name + ': spaces from counts ' + str(rooms))
    pun = await pg.evaluate("DB.punchlist.filter(function(x){ return x.jobId === %r; }).map(function(x){ return x.text + '|' + x.trade; })" % j['id'])
    ok(len(pun) == 2 and any('Electrical — Old fuse box|Electrical' == x for x in pun), name + ': punch items from Fair/Bad ' + str(pun))
    ok(await pg.evaluate("DB.prospects.find(function(x){return x.id===%r;}).status" % pid) == 'Bought', name + ': marked Bought')
    ok(not await pg.evaluate("!!document.getElementById('bp-scout')"), name + ': opened the job')
    await pg.evaluate("bpScoutOpen(%r)" % pid); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("!!document.querySelector('[data-a=job]')"), name + ': Open the job button after buying')
    pg.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.click('[data-a=del]'); await pg.wait_for_timeout(300)
    ok(not await pg.evaluate("DB.prospects.some(function(x){return x.id===%r;})" % pid), name + ': deleted')
    ok(not errs, name + ': no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            await run(b, 'iPhone field app', 'index.html', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
            await run(b, 'Mac Command Center', 'desktop.html', viewport={'width': 1440, 'height': 900})
            await b.close()
    finally: srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails))); sys.exit(1 if fails else 0)
asyncio.run(main())
