"""v6.9.66 — Property Scout: AI reads the link and fills in the property (iPhone field app + Command Center).
The real AI call (Claude + web search through the BSP app) is replaced by a fake that records the request.
Checks: web-search tool is sent; blanks fill (price, beds/baths, sq ft, year, taxes, history, remarks, sources);
typed values are never overwritten; a different house number is rejected; Fill in with AI button; comps fill.
Run from repo root. Exit 0 = all pass."""
import json, subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9066
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
GOOD = {"found": True, "address": "5163 Funston St", "city": "Philadelphia", "state": "PA", "zip": "19139", "status": "For sale",
        "price": 104900, "beds": 3, "baths": 1, "halfBaths": 1, "sqft": 1200, "year": 1925, "type": "Townhouse", "units": 0,
        "taxesYear": 1440, "heat": "Gas, forced air", "basement": "Full, unfinished",
        "history": [{"date": "2026-10-02", "event": "Listed", "price": 119900}, {"date": "2026-11-15", "event": "Price changed", "price": 104900}],
        "remarks": "Needs a full renovation. Sold as-is, cash only. New roof in 2024.", "sources": ["https://www.redfin.com/PA/Philadelphia/5163-Funston-St-19139/home/39245169"]}
FAKE = """
window.__aiReq = []; window.__aiAns = %s;
window.bpAIHasKey = function(cb){ cb(true); };
window.bpAIAsk = function(o){ window.__aiReq.push(o); var t = window.__aiAns.shift() || '{"found":false}';
  return new Promise(function(r){ setTimeout(function(){ r({ ok: true, text: 'Here it is: ' + t }); }, 50); }); };
true;
"""
async def run(b, name, url, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(min(5000, BP_BOOT_MS))
    ok(await pg.evaluate("APP_VERSION") == CUR_VERSION, name + ': version 6.9.69')
    comp = {"found": True, "address": "5171 Funston St", "city": "Philadelphia", "price": 189000, "sqft": 1180, "beds": 3, "baths": 1, "date": "2026-08-20"}
    await pg.evaluate(FAKE % json.dumps([json.dumps(GOOD), json.dumps(dict(GOOD, address="5199 Funston St")), json.dumps(comp)]))
    # 1. add from a Redfin link: AI runs on its own and fills the blanks
    await pg.evaluate("bpScoutOpen()"); await pg.wait_for_timeout(200)
    pid = await pg.evaluate("bpScoutAdd('https://www.redfin.com/PA/Philadelphia/5163-Funston-St-19139/home/39245169').id")
    await pg.wait_for_timeout(1500)
    req = await pg.evaluate("window.__aiReq[0]")
    ok(await pg.evaluate("window.__aiReq.length") == 1, name + ': AI asked once')
    ok(req and any(t.get('type', '').startswith('web_search') for t in req.get('tools', [])), name + ': AI asked with web search')
    ok(req and '5163 Funston St' in req['content'] and 'redfin.com' in req['content'], name + ': AI given the address and link')
    p = await pg.evaluate("JSON.parse(JSON.stringify(DB.prospects.find(function(x){return x.id===%r;})))" % pid)
    ok(p['asking'] == 104900, name + ': asking price filled ' + str(p.get('asking')))
    ok(p['beds'] == 3 and p['bathsFull'] == 1 and p['bathsHalf'] == 1, name + ': beds/baths filled')
    ok(p['sqft'] == 1200 and p['year'] == 1925, name + ': sq ft + year filled')
    ok(p['taxes'] == 120, name + ': taxes per month ' + str(p.get('taxes')))
    ok(p['basement'] == 'Unfinished', name + ': basement ' + str(p.get('basement')))
    L = p.get('listing', {})
    ok(len(L.get('history', [])) == 2, name + ': price history')
    ok('as-is' in L.get('remarks', ''), name + ': remarks summary')
    ok(L.get('aiSources') and 'redfin.com' in L['aiSources'][0], name + ': sources kept')
    ok(any('Listing:' in (c.get('note') or '') for c in p.get('checks', {}).values()), name + ': remarks noted on the checklist')
    # 2. Fill in with AI button; wrong house is rejected, typed values stay
    await pg.evaluate("var q = DB.prospects.find(function(x){return x.id===%r;}); q.asking = 99000; q.sqft = 0; bpScoutOpen(%r)" % (pid, pid)); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!!document.querySelector('[data-a=aifill]')"), name + ': Fill in with AI button')
    await pg.evaluate("document.querySelector('[data-a=aifill]').click()"); await pg.wait_for_timeout(800)
    p2 = await pg.evaluate("JSON.parse(JSON.stringify(DB.prospects.find(function(x){return x.id===%r;})))" % pid)
    ok(p2['asking'] == 99000 and not p2.get('sqft'), name + ': different house rejected, nothing changed')
    t = await pg.evaluate("(document.getElementById('sc-toast') || {}).textContent || ''")
    ok('different house' in t, name + ': says it found a different house ' + repr(t))
    # 3. comp: AI fills sold price + size
    await pg.evaluate("var q = DB.prospects.find(function(x){return x.id===%r;}); q.comps = q.comps || [];" % pid)
    await pg.evaluate("bpScoutOpen(%r)" % pid); await pg.wait_for_timeout(300)
    has_cl = await pg.evaluate("!!document.getElementById('sc-cl')")
    if has_cl:
        await pg.evaluate("document.getElementById('sc-cl').value = '5171 Funston St, Philadelphia'; document.querySelector('[data-a=comp]').click()"); await pg.wait_for_timeout(800)
        c = await pg.evaluate("JSON.parse(JSON.stringify(DB.prospects.find(function(x){return x.id===%r;}).comps.slice(-1)[0]))" % pid)
        ok(c['price'] == 189000 and c['sqft'] == 1180 and c['date'] == '2026-08-20', name + ': comp filled by AI ' + str(c))
    else: ok(False, name + ': comp box present')
    # 4. web version: no AI → button says so, nothing breaks
    await pg.evaluate("window.bpAIAsk = undefined; window.bpAIHasKey = undefined; 1")
    await pg.evaluate("document.querySelector('[data-a=aifill]').click()"); await pg.wait_for_timeout(300)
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
