"""v6.9.80 — cost estimator inside Estimates: photo → estimate (AI, stubbed), material / labor lines, markups,
price book (learns from edited prices, prices room-scan lines), add-ons as options, bid PDF in the reader,
invoice from an accepted estimate. Live field app, live Command Center, beta field app, beta Command Center.
Run from repo root: python3 test_v6980_estimator.py"""
import subprocess, time, asyncio, os, json, base64
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9080
SCR = os.environ.get('BP_SHOTS', '/tmp/sh80'); os.makedirs(SCR, exist_ok=True)
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase','tesseract','accounts.google','cdnjs','jsdelivr')
EST = {"title": "Hall bath vanity", "scope": "Remove the old vanity and set a new 30 in. vanity with top and faucet.",
       "lines": [{"desc": "Demo and haul away old vanity", "qty": 1, "unit": "ls", "mat": 0, "lab": 250, "trade": "General"},
                 {"desc": "30 in. vanity with top", "qty": 1, "unit": "ea", "mat": 450, "lab": 300, "trade": "Carpentry"},
                 {"desc": "Install vanity faucet", "qty": 1, "unit": "ea", "mat": 60, "lab": 90, "trade": "Plumbing"}],
       "checks": ["Check the shutoffs hold before demo"]}
UP = {"addons": [{"desc": "Replace both angle stops", "why": "Old stops often leak once they are turned.", "qty": 2, "unit": "ea", "mat": 18, "lab": 45},
                 {"desc": "Soft-close drawer slides", "why": "Quieter drawers.", "qty": 1, "unit": "set", "mat": 40, "lab": 30}]}
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    if any(x in r.request.url for x in BLOCK): return await r.abort()
    await r.continue_()
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    mac = 'desktop' in url
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4500)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    SAVE = 'saveEstimateModalDesktop()' if mac else 'saveEstimateModal()'
    NEW = 'openNewEstimateDesktop()' if mac else 'openNewEstimate()'
    EDIT = 'openEditEstimateDesktop' if mac else 'openEditEstimate'
    MOD = 'modal-estimate' if mac else 'estimate-modal'
    await pg.evaluate("""document.getElementById('bp-lock')?.remove();
      DB.priceBook=[{id:'pb1',desc:'Install vanity faucet',unit:'ea',mat:85,lab:120,uses:3,created:'2026-12-01',updatedAt:'2026-12-01'}];
      DB.estimates=DB.estimates||[]; DB.estimates.push({id:'old1',title:'Old style estimate',client:'Ann',status:'Draft',lineItems:[{desc:'Paint room',qty:2,price:150.5}],created:'2026-11-01'});
      (typeof save==='function'?save():saveDB()); 1""")
    ok(await pg.evaluate("bpEstTotal(DB.estimates.find(e=>e.id==='old1').lineItems)") == 301, name + ': older estimates keep their plain total')
    # new estimate opens the estimator
    await pg.evaluate(NEW); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("!!document.querySelector('#est-items .e80-bar')"), name + ': estimator panel inside the estimate')
    ok(await pg.evaluate("getComputedStyle(document.querySelector('#%s button[onclick=\"bpEstAddLine()\"]')).display==='none'" % MOD), name + ': old bare Add Line button hidden')
    ok(await pg.evaluate("[...document.querySelectorAll('#est-items [data-mk]')].map(i=>i.value).join(',')") == '10,10,0', name + ': new estimate starts at 10% overhead, 10% profit')
    # photo → estimate (AI stubbed)
    await pg.evaluate("window.bpAIAsk=function(o){ window.__aiSent=o; return Promise.resolve({ok:true,text:%r}); }" % json.dumps(EST))
    await pg.click('#est-items [data-a=ai]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!!document.querySelector('.e80-ov textarea')"), name + ': Photo → estimate sheet opens')
    async with pg.expect_file_chooser() as fc:
        await pg.click('.e80-ov [data-a=pick]')
    ch = await fc.value
    img = os.path.join(SCR, 'vanity.jpg')
    if not os.path.exists(img):
        from PIL import Image; Image.new('RGB', (2000, 1500), (200, 180, 160)).save(img)
    await ch.set_files([img]); await pg.wait_for_timeout(800)
    ok(await pg.evaluate("document.querySelectorAll('.e80-ov .e80-thumbs img').length") == 1, name + ': photo shows as a thumbnail')
    await pg.fill('.e80-ov textarea', 'Swap the vanity'); await pg.fill('.e80-ov [data-z]', '19143')
    await pg.click('.e80-ov [data-a=go]'); await pg.wait_for_timeout(500)
    sent = await pg.evaluate("({img:window.__aiSent.content.filter(c=>c.type==='image').length, t:window.__aiSent.content.slice(-1)[0].text, sys:window.__aiSent.system})")
    ok(sent['img'] == 1 and '19143' in sent['t'] and 'Install vanity faucet | ea | 85 | 120' in sent['t'], name + ': AI gets the photo, ZIP and price book')
    ok('Do NOT include overhead' in sent['sys'], name + ': AI told to leave markup to the app')
    ok(await pg.evaluate("document.querySelectorAll('.e80-ov .e80-ck').length") == 3, name + ': review lists 3 lines to tick')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_review.png'))
    await pg.click('.e80-ov [data-a=add]'); await pg.wait_for_timeout(300)
    L = await pg.evaluate("_estLineItems.map(l=>[l.desc,l.src,l.mat,l.lab,l.price])")
    ok(len(L) == 3 and L[2] == ['Install vanity faucet', 'book', 85, 120, 205], name + ': price book beats the AI price ' + str(L[2]))
    ok(L[0][1] == 'ai', name + ': AI-priced lines are marked')
    ok(await pg.evaluate("document.getElementById('est-title').value") == 'Hall bath vanity', name + ': title filled from the AI')
    tot = await pg.evaluate("document.getElementById('e80-tot').textContent")
    ok('$1,458.05' in tot and 'Margin on the job' in tot, name + ': client total $1,458.05 with 10/10 markup')
    # tax on materials
    await pg.fill('#est-items [data-mk=tx]', '6.625'); await pg.wait_for_timeout(200)
    ok('$1,493.49' in await pg.evaluate("document.getElementById('e80-tot').textContent"), name + ': sales tax on materials added ($1,493.49)')
    # edit a line → becomes "mine", goes to the price book on save
    await pg.click('#est-items .e80-li[data-i="1"]'); await pg.wait_for_timeout(250)
    await pg.fill('.e80-ov [data-w=mat]', '500'); await pg.click('.e80-ov [data-a=ok]'); await pg.wait_for_timeout(250)
    ok(await pg.evaluate("_estLineItems[1].src==='mine' && _estLineItems[1].price===800"), name + ': edited line is yours, price = material + labor')
    # add a line by hand using the units picker
    await pg.click('#est-items [data-a=add]'); await pg.wait_for_timeout(250)
    await pg.fill('.e80-ov [data-w=desc]', 'Caulk and clean'); await pg.click('.e80-ov [data-a=unit]'); await pg.wait_for_timeout(150)
    await pg.click('.e80-ov [data-u="hr"]'); await pg.fill('.e80-ov [data-w=lab]', '0'); await pg.fill('.e80-ov [data-w=qty]', '0')
    await pg.click('.e80-ov [data-a=ok]'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("_estLineItems.length===4 && _estLineItems[3].unit==='hr'"), name + ': hand line added with picked unit')
    await pg.click('#est-items .e80-li[data-i="3"]'); await pg.wait_for_timeout(200); await pg.click('.e80-ov [data-a=del]'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("_estLineItems.length") == 3, name + ': line deleted')
    # add-ons → options
    await pg.evaluate("window.bpAIAsk=function(o){ window.__aiSent=o; return Promise.resolve({ok:true,text:%r}); }" % json.dumps(UP))
    await pg.click('#est-items [data-a=up]'); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("document.querySelectorAll('.e80-ov .e80-ck').length") == 2, name + ': 2 add-ons suggested')
    await pg.click('.e80-ov .e80-ck[data-k="1"]'); await pg.click('.e80-ov [data-a=opt]'); await pg.wait_for_timeout(250)
    ok(await pg.evaluate("_estLineItems.length===4 && _estLineItems[3].opt===true && _estLineItems[3].desc==='Replace both angle stops'"), name + ': ticked add-on added as an option')
    tot = await pg.evaluate("document.getElementById('e80-tot').textContent")
    ok('$1,557.31' in tot and 'Options (not in total)' in tot, name + ': options not in the total ($1,557.31)')
    ok(await pg.evaluate("[...document.querySelectorAll('#est-items .e80-li b')].every(e=>getComputedStyle(e).whiteSpace==='nowrap')"), name + ': line names never wrap')
    await pg.evaluate("document.querySelector('#%s').scrollTop=0" % MOD)
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_editor.png'), full_page=False)
    await pg.fill('#est-client', 'Dana Price'); await pg.fill('#est-client-email', 'dana@example.com')
    await pg.evaluate(SAVE); await pg.wait_for_timeout(400)
    e = await pg.evaluate("(()=>{const e=DB.estimates.find(x=>x.title==='Hall bath vanity');return e&&{id:e.id,mk:e.markup,scope:e.scope,total:e.total,n:e.lineItems.length,ed:e.lineItems.some(l=>l.edited)}})()")
    ok(e and e['mk']['tx'] == 6.625 and e['total'] == 1557.31 and e['scope'] and e['n'] == 4 and not e['ed'], name + ': saved with markup, scope, total ' + str(e and e['total']))
    pb = await pg.evaluate("DB.priceBook.map(b=>b.desc+'|'+b.mat+'|'+b.lab)")
    ok('30 in. vanity with top|500|300' in pb and not any(x.startswith('Demo') for x in pb), name + ': your edited price saved to the price book, untouched AI price not ' + str(pb))
    ok(await pg.evaluate("bpEstTotal(DB.estimates.find(x=>x.title==='Hall bath vanity').lineItems)") == 1557.31, name + ': bpEstTotal = client total everywhere')
    # list shows the total + Bid PDF
    if mac: await pg.evaluate("showView('estimates')")
    else: await pg.evaluate("showScreen('s-jobs'); setJobsTab('estimates')")
    await pg.wait_for_timeout(500)
    ok(await pg.evaluate("!!document.querySelector('[data-e80=\"%s\"] [data-e80b=bid]')" % e['id']), name + ': Bid PDF button on the estimate')
    ok('$1,557.31' in await pg.evaluate("document.body.innerText"), name + ': list shows the client total')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_list.png'))
    # bid PDF in the reader
    await pg.click('[data-e80="%s"] [data-e80b=bid]' % e['id']); await pg.wait_for_timeout(1500)
    ok(await pg.evaluate("!!document.getElementById('bp-pdfr')"), name + ': bid opens in the PDF reader')
    num = await pg.evaluate("DB.estimates.find(x=>x.id==='%s').num" % e['id'])
    ok(num and num > 1000, name + ': estimate gets a number E-' + str(num))
    if name == 'Live iPhone':
        u = await pg.evaluate("document.querySelector('#bp-pdfr img') && document.querySelector('#bp-pdfr img').src")
        if u and u.startswith('data:image'):
            open(os.path.join(SCR, 'bid_page1.jpg'), 'wb').write(base64.b64decode(u.split(',')[1]))
    await pg.evaluate("document.getElementById('bp-pdfr').remove()")
    # email goes through the PDF too
    await pg.evaluate(("emailEstimateDesktop" if mac else "emailEstimate") + "('%s')" % e['id']); await pg.wait_for_timeout(1200)
    ok(await pg.evaluate("!!document.getElementById('bp-pdfr')"), name + ': Email opens the bid PDF first')
    await pg.evaluate("document.getElementById('bp-pdfr').remove()")
    # convert → contract = client total, then invoice
    await pg.evaluate(("convertEstimateToJobDesktop" if mac else "convertEstimateToJob") + "('%s')" % e['id']); await pg.wait_for_timeout(600)
    c = await pg.evaluate("(()=>{const e=DB.estimates.find(x=>x.id==='%s');const j=DB.jobs.find(j=>j.id===e.convertedJobId);return j&&j.contract})()" % e['id'])
    ok(c == 1557.31, name + ': job contract = client total (' + str(c) + ')')
    await pg.evaluate("bspEstInvoice('%s')" % e['id']); await pg.wait_for_timeout(300)
    await pg.click('.e80-ov [data-l="50% deposit"]'); await pg.wait_for_timeout(300)
    inv = await pg.evaluate("(DB.invoices||[]).filter(i=>i.estimateId==='%s').map(i=>[i.amount,i.status,!!i.jobId])" % e['id'])
    ok(len(inv) == 1 and abs(inv[0][0] - 778.66) < 0.011 and inv[0][1] == 'Draft' and inv[0][2], name + ': 50% deposit invoice on the job ' + str(inv))
    await pg.evaluate("bspEstInvoice('%s')" % e['id']); await pg.wait_for_timeout(300)
    t = await pg.evaluate("document.querySelector('.e80-ov').textContent")
    ok('Left to invoice' in t and '$778.65' in t and 'Balance' in t, name + ': second time shows what is left ($778.65) and a Balance button')
    await pg.evaluate("document.querySelector('.e80-ov').remove()")
    # room-scan style line gets priced from the price book
    await pg.evaluate("""DB.estimates.push({id:'scan1',title:'Scan',status:'Draft',lineItems:[{desc:'Install vanity faucet',qty:2,unit:'ea',price:0}],created:'2026-12-15'}); 1""")
    await pg.evaluate(EDIT + "('scan1')"); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("_estLineItems[0].price===205 && _estLineItems[0].src==='book'"), name + ': quantity-only line priced from the price book')
    await pg.evaluate("document.getElementById('%s').remove()" % MOD)
    # price book + bid settings sheet
    await pg.evaluate(NEW); await pg.wait_for_timeout(300)
    await pg.click('#est-items [data-a=book]'); await pg.wait_for_timeout(250)
    ok(await pg.evaluate("document.querySelectorAll('.e80-ov [data-pb]').length") == 2, name + ': price book lists 2 prices')
    await pg.click('.e80-ov [data-t=bid]'); await pg.wait_for_timeout(200)
    await pg.fill('.e80-ov [data-s=company]', 'STM Unlimited Inc.'); await pg.wait_for_timeout(700)
    ok(await pg.evaluate("DB.estSettings.find(s=>s.id==='defaults').company") == 'STM Unlimited Inc.', name + ': bid settings save as you type')
    await pg.evaluate("document.querySelectorAll('.e80-ov').forEach(o=>o.remove()); document.getElementById('%s').remove()" % MOD)
    # survives reopening
    await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_timeout(4500)
    k = await pg.evaluate("[(DB.priceBook||[]).length, ((DB.estSettings||[])[0]||{}).company, (DB.estimates.find(x=>x.title==='Hall bath vanity')||{}).total]")
    ok(k == [2, 'STM Unlimited Inc.', 1557.31], name + ': price book, settings and estimate still there after reopening ' + str(k))
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=False)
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
