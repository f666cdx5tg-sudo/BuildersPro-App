"""v6.9.81 — Property Scout keeps the listing's photos. Picks only this house's photos from a Zillow, Redfin or
Realtor.com page (not nearby homes), largest size, main photo first; saves them on the property; photo card on the
property page, thumbnail in the list, full-screen viewer with next / previous / swipe, remove with Undo; photos
from the share-link reader too. Live + beta, iPhone + Mac. Run from repo root."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9081
SCR = os.environ.get('BP_SHOTS', '/tmp/sh81'); os.makedirs(SCR, exist_ok=True)
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','tesseract','accounts.google','cdnjs','jsdelivr','zillowstatic','rdcpix','cdn-redfin','phila.gov','carto.com','arcgis')
H = ['a' * 31 + str(i) for i in range(3)]; NEAR = ['b' * 31 + str(i) for i in range(2)]
def zp(h, s): return 'https://photos.zillowstatic.com/fp/%s-cc_ft_%d.jpg' % (h, s)
ZHTML = ('<html><head><meta property="og:image" content="%s"></head><body><script id="__NEXT_DATA__">' % zp(H[0], 576)
  + json.dumps({"gdp": {"responsivePhotos": [{"mixedSources": {"jpeg": [{"url": zp(h, 384)}, {"url": zp(h, 960)}, {"url": zp(h, 1536)}]}} for h in H],
                        "nearbyHomes": [{"miniCardPhotos": [{"url": zp(h, 384)}]} for h in NEAR]}}).replace('/', '\\u002F')
  + '</script></body></html>')
def rf(mls, n, kind='bigphoto'): return 'https://ssl.cdn-redfin.com/photo/235/%s/654/%s_%d_0.jpg' % (kind, mls, n)
RHTML = ('<meta property="og:image" content="%s">' % rf('PAPH100', 0) + ''.join('<img src="%s"><img src="%s">' % (rf('PAPH100', i, 'mbphoto'), rf('PAPH100', i)) for i in range(4))
  + ''.join('<img src="%s">' % rf('PAPH999', i) for i in range(3)) + '<img src="https://maps.googleapis.com/maps/api/staticmap?x.jpg">')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    u = r.request.url
    if 'functions/v1/listing-link' in u:
        return await r.fulfill(status=200, content_type='application/json', headers={'Access-Control-Allow-Origin': '*'},
            body=json.dumps({"final": "https://www.redfin.com/PA/Philadelphia/77-Oak-St-19143/home/123", "image": "https://ssl.cdn-redfin.com/photo/235/bigphoto/1/PAPH777_0_0.jpg", "details": {"beds": 3}}))
    if any(x in u for x in BLOCK) or 'supabase' in u: return await r.abort()
    await r.continue_()
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4500)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    z = await pg.evaluate("bpScoutPhotosFrom(%s, 'https://www.zillow.com/homedetails/1-Main-St/1_zpid/')" % json.dumps(ZHTML))
    ok(len(z) == 3 and z[0] == zp(H[0], 1536) and all('cc_ft_1536' in x for x in z), name + ': Zillow — 3 photos of this home, largest size, main first')
    ok(not any('b' * 31 in x for x in z), name + ': Zillow — nearby homes left out')
    r = await pg.evaluate("bpScoutPhotosFrom(%s, 'https://www.redfin.com/PA/Philadelphia/x/home/1')" % json.dumps(RHTML))
    ok(len(r) == 4 and all('PAPH100' in x and 'bigphoto' in x for x in r), name + ': Redfin — 4 photos, same MLS only, big size ' + str(len(r)))
    ok(not any('staticmap' in x for x in r), name + ': map images left out')
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutOpen(); 1"); await pg.wait_for_timeout(200)
    await pg.evaluate("bpScoutAdd('1 Main St, Philadelphia, PA 19143')"); await pg.wait_for_timeout(600)
    pid = await pg.evaluate("DB.prospects[DB.prospects.length-1].id")
    n = await pg.evaluate("bpScoutFromPage(%r, %s)" % (pid, json.dumps(json.dumps({"url": "https://www.zillow.com/homedetails/1-Main-St-Philadelphia-PA-19143/1_zpid/", "title": "", "html": ZHTML, "text": ""}))))
    ph = await pg.evaluate("(DB.prospects.find(p=>p.id===%r).listing||{}).photos||[]" % pid)
    ok(len(ph) == 3, name + ': View listing saves the 3 photos on the property')
    await pg.evaluate("bpScoutOpen(%r)" % pid); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("!!document.querySelector('[data-a=phview]') && /3 listing photos/.test(document.querySelector('[data-a=phview]').textContent)"), name + ': photo card on the property says 3 listing photos')
    ok(await pg.evaluate("(()=>{const a=document.querySelector('[data-a=phview]'), b=[...document.querySelectorAll('.sc-h')].find(e=>e.textContent==='Property'); return a && b && (a.compareDocumentPosition(b) & 4) })()") > 0, name + ': photos sit above the Property card')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_prop.png'))
    await pg.click('[data-a=phview]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!!document.getElementById('sc-phv') && /1 of 3/.test(document.getElementById('sc-phv').textContent)"), name + ': viewer opens on 1 of 3')
    await pg.click('#sc-phv [data-v=next]'); await pg.wait_for_timeout(150)
    ok('2 of 3' in await pg.evaluate("document.getElementById('sc-phv').textContent"), name + ': next goes to 2 of 3')
    await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(150)
    ok('1 of 3' in await pg.evaluate("document.getElementById('sc-phv').textContent"), name + ': arrow key goes back')
    await pg.evaluate("""(()=>{const o=document.getElementById('sc-phv');const t=(type,x)=>{const e=new Event(type,{bubbles:true});e.touches=[{clientX:x,clientY:300}];e.changedTouches=[{clientX:x,clientY:300}];o.dispatchEvent(e)};t('touchstart',300);t('touchend',100)})()""")
    await pg.wait_for_timeout(150)
    ok('2 of 3' in await pg.evaluate("document.getElementById('sc-phv').textContent"), name + ': swipe left goes to the next photo')
    ok(await pg.evaluate("parseInt(getComputedStyle(document.querySelector('#sc-phv > div')).paddingTop)") >= 10, name + ': top bar clears the status bar')
    await pg.click('#sc-phv [data-v=rm]'); await pg.wait_for_timeout(200)
    ok('of 2' in await pg.evaluate("document.getElementById('sc-phv').textContent"), name + ': remove takes the photo out (2 left)')
    await pg.click('#sc-toast button'); await pg.wait_for_timeout(200)
    ok('of 3' in await pg.evaluate("document.getElementById('sc-phv').textContent"), name + ': Undo brings it back')
    await pg.click('#sc-phv [data-v=rm]'); await pg.wait_for_timeout(150); await pg.click('#sc-phv [data-v=x]'); await pg.wait_for_timeout(200)
    ok('2 listing photos' in await pg.evaluate("document.querySelector('[data-a=phview]').textContent"), name + ': removed photo stays gone')
    await pg.evaluate("bpScoutFromPage(%r, %s)" % (pid, json.dumps(json.dumps({"url": "https://www.zillow.com/homedetails/1/1_zpid/", "html": ZHTML, "text": ""}))))
    ok(await pg.evaluate("(()=>{const L=DB.prospects.find(p=>p.id===%r).listing;return L.photos.filter(x=>!(L.photosOff||[]).includes(x)).length})()" % pid) == 2, name + ': reading the listing again does not bring a removed photo back')
    # list thumbnail
    await pg.evaluate("bpScoutOpen()"); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!!document.querySelector('[data-open=\"%s\"] img')" % pid), name + ': thumbnail on the property in the list')
    ok(await pg.evaluate("getComputedStyle(document.querySelector('[data-open=\"%s\"] .t b')).whiteSpace" % pid) in ('nowrap',), name + ': address still on one line next to the thumbnail')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_list.png'))
    # share link (W app) brings the main photo
    r2 = await pg.evaluate("bpScoutResolve('https://redf.in/abc').then(z=>z&&z.details&&z.details.photos)")
    ok(r2 == ['https://ssl.cdn-redfin.com/photo/235/bigphoto/1/PAPH777_0_0.jpg'], name + ': share-link reader brings the main photo ' + str(r2))
    # property with no photos: no empty card
    await pg.evaluate("bpScoutAdd('9 Empty St, Philadelphia, PA 19143')"); await pg.wait_for_timeout(500)
    await pg.evaluate("bpScoutOpen(DB.prospects[DB.prospects.length-1].id)"); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!document.querySelector('[data-a=phview]')"), name + ': no photo card when there are no photos')
    await pg.wait_for_timeout(1200); await pg.reload(); await pg.wait_for_timeout(4500)
    k = await pg.evaluate("(()=>{const L=DB.prospects.find(p=>p.id===%r).listing;return [L.photos.length,(L.photosOff||[]).length]})()" % pid)
    ok(k == [3, 1], name + ': photos and the removed one survive reopening ' + str(k))
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True)
            mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.100', **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.100', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.35', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.35', **mac)
            await b.close()
    finally:
        srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
