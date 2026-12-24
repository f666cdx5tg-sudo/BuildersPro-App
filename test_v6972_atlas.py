"""v6.9.72 — Atlas city records in Property Scout: zoning, owner/value, OPEN L&I violations first, permits,
Imminently Dangerous / Unsafe, overlays; saved on the property; in Compare and the PDF; bad address;
no signal. City answers are stand-ins shaped like the real phl.carto.com / api.phila.gov / ArcGIS replies
(this test box can't reach the city). Live + beta, iPhone + Mac."""
import subprocess, time, asyncio, os, json, urllib.parse
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9072
SCR = os.environ.get('BP_SHOTS', '/tmp/sh'); os.makedirs(SCR, exist_ok=True)
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase','tesseract','accounts.google','zillow','redfin')
AIS = {"features": [{"match_type": "exact", "properties": {"street_address": "2413 CECIL B MOORE AVE", "opa_account_num": "291261900", "zip_code": "19121", "zoning": "RM-1", "historic_district": "", "historic_site": "No", "council_district_2024": "5"}, "geometry": {"type": "Point", "coordinates": [-75.1744966, 39.9810204]}}]}
OPA = {"rows": [{"parcel_number": "291261900", "location": "2413 CECIL B MOORE AVE", "owner_1": "GAMBLE GARY L SR", "owner_2": None, "market_value": 263500, "taxable_land": 52700, "taxable_building": 110800, "homestead_exemption": 100000,
       "sale_date": "1986-05-24T04:00:00Z", "sale_price": 1, "year_built": "1915", "total_livable_area": 2232, "total_area": 1280, "frontage": 16, "depth": 80, "number_stories": 3, "number_of_bedrooms": 0, "number_of_bathrooms": 0,
       "category_code_description": "SINGLE FAMILY", "building_code_description_new": "ROW TYPICAL", "exterior_condition": "4", "interior_condition": "4", "zoning": "RM1", "mailing_street": "500 OTHER RD", "mailing_city_state": "CHERRY HILL NJ", "lat": 39.98102, "lng": -75.17449}]}
VIOL = {"rows": [
  {"casenumber": "CF-2025-100", "casestatus": "IN VIOLATION", "caseprioritydesc": "STANDARD", "violationnumber": "V1", "violationdate": "2025-09-02T12:00:00Z", "violationcode": "PM15-304.13", "violationcodetitle": "WINDOW GLAZING", "violationstatus": "OPEN", "mostrecentinvestigation": "2025-10-01T12:00:00Z", "underappeal": "N"},
  {"casenumber": "CF-2025-100", "casestatus": "IN VIOLATION", "caseprioritydesc": "STANDARD", "violationnumber": "V2", "violationdate": "2025-09-02T12:00:00Z", "violationcode": "PM15-304.7", "violationcodetitle": "ROOF REPAIR", "violationstatus": "OPEN", "mostrecentinvestigation": "2025-10-01T12:00:00Z", "underappeal": "N"},
  {"casenumber": "CF-2024-900", "casestatus": "IN VIOLATION - COURT", "caseprioritydesc": "HAZARDOUS", "violationnumber": "V3", "violationdate": "2024-03-10T12:00:00Z", "violationcode": "PM15-108.1", "violationcodetitle": "UNSAFE STRUCTURE", "violationstatus": "OPEN", "mostrecentinvestigation": "2024-04-01T12:00:00Z", "underappeal": "N"},
  {"casenumber": "129266", "casestatus": "CLOSED", "caseprioritydesc": "CONSTRUCTION SERVICES", "violationnumber": "963979", "violationdate": "2007-09-24T08:00:00Z", "violationcode": "A-301.1/64", "violationcodetitle": "PERMZ- CONST REMOV CHANGE", "violationstatus": "COMPLIED", "underappeal": "N"},
  {"casenumber": "555", "casestatus": "COMPLIED, BALANCE DUE", "caseprioritydesc": "STANDARD", "violationnumber": "9", "violationdate": "2019-01-01T08:00:00Z", "violationcode": "X", "violationcodetitle": "HIGH WEEDS", "violationstatus": "COMPLIED", "underappeal": "N"}]}
PERMITS = {"rows": [{"permitnumber": "885894", "permitdescription": "USE PERMIT", "typeofwork": "ENTSTR", "approvedscopeofwork": "USE OF AN EXISTING BUILDING AS A MULTI-FAMILY (TWO UNITS AS PER ZBA PROVISO).", "permitissuedate": "2018-11-26T20:39:36Z", "status": "COMPLETED", "contractorname": None, "certificateofoccupancydate": None}]}
UNSAFE = {"rows": [{"casenumber": "CF-2024-900", "violationdate": "2024-03-10T12:00:00Z", "violationcodetitle": "UNSAFE STRUCTURE"}]}
EMPTY = {"rows": []}
BASE = {"features": [{"attributes": {"long_code": "RM-1", "zoninggroup": "Residential/Multi-Family/Residential Mixed-Use", "pending": "No", "pendingbill": "N/A"}}]}
OVER = {"features": [{"attributes": {"overlay_name": "/VDO Fifth District Overlay District"}}, {"attributes": {"overlay_name": "/NIS Narcotics Injection Sites Overlay District"}}]}
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
calls = []
async def route(r):
    u = r.request.url
    if 'api.phila.gov/ais' in u:
        calls.append('ais')
        q = urllib.parse.unquote(u.split('/search/')[1]).lower()
        if 'cecil' in q: return await r.fulfill(json=AIS, headers={'access-control-allow-origin': '*'})
        return await r.fulfill(status=404, json={"status": 404}, headers={'access-control-allow-origin': '*'})
    if 'phl.carto.com' in u:
        q = urllib.parse.unquote(u.split('q=', 1)[1]).lower(); calls.append(q[:40])
        body = EMPTY
        if 'from opa_properties_public' in q and '291261900' in q: body = OPA
        elif 'from violations' in q: body = VIOL
        elif 'from permits' in q: body = PERMITS
        elif 'from unsafe' in q: body = UNSAFE
        return await r.fulfill(json=body, headers={'access-control-allow-origin': '*'})
    if 'services.arcgis.com' in u:
        return await r.fulfill(json=BASE if 'BaseDistricts' in u else OVER, headers={'access-control-allow-origin': '*'})
    if any(x in u for x in BLOCK): return await r.abort()
    await r.continue_()
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(5000)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutOpen(); 1"); await pg.wait_for_timeout(200)
    await pg.evaluate("bpScoutAdd('2413 Cecil B. Moore Ave, Philadelphia, PA 19121')"); await pg.wait_for_timeout(500)
    pid = await pg.evaluate("DB.prospects[DB.prospects.length-1].id")
    await pg.evaluate("bpScoutOpen(%r)" % pid)
    for _ in range(30):
        await pg.wait_for_timeout(300)
        if await pg.evaluate("!!(DB.prospects.find(x=>x.id===%r).atlas||{}).at && !document.querySelector('#sc-atlas [data-a=atlas][disabled]')" % pid): break
    A = await pg.evaluate("DB.prospects.find(x=>x.id===%r).atlas" % pid)
    ok(bool(A) and not A.get('err'), name + ': Atlas ran by itself when the property opened')
    ok(A and A.get('opa') == '291261900', name + ': found the OPA account from the address')
    ok(A and len(A['viol']['open']) == 3 and A['viol']['closed'] == 2, name + ': 3 open + 2 closed violations sorted right')
    ok(A and A['viol']['court'] and A['viol']['balance'], name + ': court case + balance due flagged')
    ok(A and A['zoning']['base'] == 'RM-1' and len(A['zoning']['overlays']) == 2, name + ': zoning RM-1 + 2 overlays')
    ok(A and len(A['unsafe']) == 1 and len(A['permits']) == 1, name + ': unsafe list + permits')
    txt = await pg.evaluate("document.getElementById('sc-atlas').innerText")
    ok('3 OPEN VIOLATIONS' in txt, name + ': card leads with 3 OPEN VIOLATIONS')
    ok('UNSAFE building' in txt and 'ROOF REPAIR' in txt and 'WINDOW GLAZING' in txt, name + ': unsafe banner + each open violation listed')
    ok('in court' in txt.lower() and 'balance due' in txt.lower(), name + ': court and balance-due warnings')
    ok('RM-1' in txt and 'Multi-family allowed' in txt, name + ': zoning with plain-English meaning')
    ok('GAMBLE GARY L SR' in txt and '$263,500.00' in txt and 'owner lives elsewhere' in txt, name + ': owner, market value, absentee owner')
    ok('nominal' in txt, name + ': $1 sale marked as not a market sale')
    ok(await pg.evaluate("[...document.querySelectorAll('#sc-atlas a')].map(a=>a.href).join(' ').includes('atlas.phila.gov') && [...document.querySelectorAll('#sc-atlas a')].some(a=>a.href.includes('property.phila.gov/?p=291261900'))"), name + ': Atlas + taxes-owed links')
    al = await pg.evaluate("(document.querySelector('[data-a=atlgo]')||{}).innerText||''")
    ok('UNSAFE' in al and '3 open L&I violations' in al, name + ': red alert line at the top of the property')
    P = await pg.evaluate("(()=>{const p=DB.prospects.find(x=>x.id===%r);return {year:p.year,sqft:p.sqft,zip:p.zip}})()" % pid)
    ok(P['year'] == '1915' and P['sqft'] == '2232', name + ': blank year + sq ft filled from the city file')
    order = await pg.evaluate("[...document.querySelectorAll('#bp-scout .sc-card .sc-h')].map(e=>e.textContent.split(' ')[0]).slice(0,3).join('|')")
    ok(order.startswith('Property|Atlas'), name + ': Atlas card sits right under Property (' + order + ')')
    ok(await pg.evaluate("[...document.querySelectorAll('#sc-atlas .sc-arow .v')].every(e=>{const r=e.getBoundingClientRect();return r.right<=innerWidth+1})"), name + ': no city value runs off the screen')
    await pg.evaluate("document.getElementById('sc-atlas').scrollIntoView()"); await pg.wait_for_timeout(200)
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_atlas.png'))
    # saved offline: reload → still there, no new lookup
    await pg.wait_for_timeout(1200); n0 = len(calls)
    await pg.reload(); await pg.wait_for_timeout(5000)
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutOpen(%r); 1" % pid); await pg.wait_for_timeout(800)
    ok(await pg.evaluate("/3 OPEN VIOLATIONS/.test((document.getElementById('sc-atlas')||{}).innerText||'')"), name + ': records still there after reopening')
    ok(len(calls) == n0, name + ': no new lookup while records are fresh')
    # compare + pdf
    await pg.evaluate("bpScoutAdd('1 Nowhere Lane, Philadelphia, PA 19121')"); await pg.wait_for_timeout(400)
    pid2 = await pg.evaluate("DB.prospects[DB.prospects.length-1].id")
    await pg.evaluate("bpScoutOpen(%r)" % pid2)
    for _ in range(30):
        await pg.wait_for_timeout(300)
        if await pg.evaluate("!!(DB.prospects.find(x=>x.id===%r).atlas||{}).at" % pid2): break
    t2 = await pg.evaluate("(document.getElementById('sc-atlas')||{}).innerText||''")
    ok('no record' in t2.lower() and 'Atlas' in t2, name + ': unknown address explains itself + Atlas link')
    ok(await pg.evaluate("DB.prospects.find(x=>x.id===%r).address" % pid2) == '1 Nowhere Lane', name + ': unknown address left as typed')
    await pg.evaluate("document.querySelector('[data-a=list]').click()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.querySelector('[data-a=cmp]').click()"); await pg.wait_for_timeout(400)
    ct = await pg.evaluate("document.getElementById('bp-scout').innerText")
    ok('Open violations' in ct and 'Zoning' in ct and 'RM-1' in ct, name + ': Compare shows zoning + open violations')
    # offline refresh keeps good data
    await pg.evaluate("bpScoutOpen(%r)" % pid); await pg.wait_for_timeout(400)
    await ctx.set_offline(True)
    await pg.evaluate("window.dispatchEvent(new Event('offline'))")
    await pg.evaluate("document.querySelector('#sc-atlas [data-a=atlas]').click()"); await pg.wait_for_timeout(1500)
    ok(await pg.evaluate("/3 OPEN VIOLATIONS/.test(document.getElementById('sc-atlas').innerText)"), name + ': Refresh with no signal keeps the saved records')
    await ctx.set_offline(False)
    # pdf report includes city records
    has = await pg.evaluate("""(async()=>{ try { var p=DB.prospects.find(x=>x.id===%r); var t=[]; var orig=CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText=function(s){t.push(String(s));return orig.apply(this,arguments)};
      document.querySelector('[data-a=pdf]').click(); await new Promise(r=>setTimeout(r,1500)); CanvasRenderingContext2D.prototype.fillText=orig; return t.join('|'); } catch(e){ return 'ERR '+e.message } })()""" % pid)
    ok('CITY RECORDS (ATLAS)' in has and 'Open L&I violations' in has and 'ROOF REPAIR' in has, name + ': PDF report has the city records')
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.90', **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.90', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.25', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.25', **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
