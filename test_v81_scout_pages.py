"""v8.1 — Property Scout: the card opens the house, directions inside, a page per section, Run comps, and the mic that answers and goes there.
Live + beta, iPhone + Mac. Run from repo root. Sales: real rows from the City of Philadelphia property file (tools/testdata)."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9181
SCR = os.environ.get('BP_SHOTS', '/tmp/sh81'); os.makedirs(SCR, exist_ok=True)
SALES = open(os.path.join(REPO, 'tools/testdata/phila_sales_2026.json')).read()
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
ATLAS = dict(at='2099-01-01T10:00:00Z', address='1748 N BAMBREY ST', opa='291000000', lat=39.9795, lng=-75.1712, zoning=dict(base='RSA-5'), viol=dict(open=[dict(c='1', t='ROOF DRAINAGE', d='2026-05-01', vs='OPEN', cs='OPEN')], closed=0, recent=[]), permits=[], imm=[], unsafe=[], prop=dict(owner='SMITH JOHN', value=90000, use='SINGLE FAMILY'))
def H(i, a, z, p, **k): return dict(dict(id=i, address=a, city='Philadelphia', state='PA', zip=z, asking=p, status='Looking', created='2026-12-01T10:00:00Z', updatedAt='2026-12-01T10:00:00Z', atlas=dict(ATLAS, viol=dict(open=[], closed=0, recent=[]))), **k)
SEED = [H('a', '1748 N Bambrey St', '19121', 99900, beds=3, bathsFull=1, sqft='1100', year='1920', atlas=ATLAS, notes='Call Maria', units=[dict(id='u', name='Unit 1', rent=1600)],
          checks={'roof': {'r': 'bad', 'note': 'Leaks at rear', 'photos': [], 'cost': 12000}}, listing=dict(price=99900, status='For sale', photos=['https://ssl.cdn-redfin.com/photo/235/bigphoto/%d/PAPH777_%d_0.jpg' % (n, n) for n in range(8)])),
        H('b', '2020 N Bambrey St', '19121', 130000), H('c', '2001 N 52nd St', '19131', 259900), H('d', '3333 Argyle St', '19134', 39000)] + [H('x%d' % n, '%d Elm St' % (500 + n), '19140', 50000 + n) for n in range(8)]
STUB = """(()=>{ window.__said=[]; const syn={speak:u=>{if(u.text.trim())window.__said.push(u.text)},cancel(){},getVoices:()=>[]}; Object.defineProperty(window,'speechSynthesis',{value:syn,configurable:true}); window.SpeechSynthesisUtterance=function(t){this.text=t};
 window.__sr='hear'; window.__words=''; const SR=function(){}; SR.prototype.start=function(){ if(window.__sr==='deny') return setTimeout(()=>this.onerror&&this.onerror({error:'service-not-allowed'}),20); if(window.__sr==='dead') return; setTimeout(()=>{this.onstart&&this.onstart(); if(window.__words) setTimeout(()=>{const r=[{transcript:window.__words}]; r.isFinal=true; this.onresult&&this.onresult({resultIndex:0,results:[r]})},60)},20)}; SR.prototype.abort=SR.prototype.stop=function(){}; window.SpeechRecognition=window.webkitSpeechRecognition=SR; })()"""
async def run(b, name, url, ver, **kw):
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []; sql = []; J = pg.evaluate
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def route(r):
        u = r.request.url
        if 'localhost' in u: await r.continue_()
        elif 'carto.com' in u and 'ST_DWithin' in u: sql.append(u); await r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body=SALES)
        else: await r.abort()
    await pg.route('**/*', route); await pg.add_init_script(STUB)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4500)
    await J("s=>{document.getElementById('bp-lock')?.remove(); window.__bpDbIn=1; DB.prospects=s; bpScoutOpen(); 1}", SEED); await pg.wait_for_timeout(300)
    T = lambda m: name + ': ' + m
    title = lambda: J("document.querySelector('#bp-scout .sc-title')?.textContent||'LIST'")
    phone = 'viewport' in kw and kw['viewport']['width'] < 500
    ok(await J("APP_VERSION") == ver, T('version ' + ver))
    # the whole card opens the house
    for sel in ['.t b', '.t span', 'img', '.sc-pill']:
        await pg.click('#bp-scout .sc-item[data-open=a] ' + sel, force=True); ok(await title() == '1748 N Bambrey St' and len(ctx.pages) == 1, T('tap ' + sel + ' opens the house, not maps')); await J("bpScoutOpen()")
    await J("document.querySelector('#bp-scout .sc-item[data-open=x5]').scrollIntoView({block:'center'})"); y = await J("document.querySelector('#bp-scout .sc-body').scrollTop")
    await pg.click('#bp-scout .sc-item[data-open=x5] .t b'); ok(await J("document.querySelector('#bp-scout .sc-body').scrollTop") == 0, T('a house opens at its top'))
    await pg.click('#bp-scout [data-a=list]'); ok(y > 100 and abs(await J("document.querySelector('#bp-scout .sc-body').scrollTop") - y) < 3, T('Back returns to the same place in the list'))
    await J("bpScoutOpen('a')"); await pg.wait_for_timeout(200)
    href = await J("document.querySelector('#bp-scout a[data-map]').href"); ok(href.startswith('https://www.google.com/maps/dir/?api=1&destination=1748%20N%20Bambrey'), T('Directions is inside the house'))
    fit = await J("(()=>{const b=document.querySelector('#bp-scout .sc-body'),g=document.querySelector('#bp-scout .sc-go').getBoundingClientRect(),d=document.getElementById('bp-dock')?.getBoundingClientRect();return [b.scrollWidth<=b.clientWidth+1,Math.round(g.bottom),d&&d.height?Math.round(d.top):innerHeight,g.left>innerWidth/2]})()")
    ok(fit[0] and fit[1] <= fit[2] + 2 and fit[3], T('the whole house page shows without scrolling, Directions low on the right ' + str(fit)))
    cut = await J("[...document.querySelectorAll('#bp-scout .sc-tile b,#bp-scout .sc-tile span,#bp-scout .sc-sum b')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)"); ok(not cut, T('no tile or number is cut off ' + str(cut)))
    small = await J("[...document.querySelectorAll('#bp-scout .sc-tile')].filter(e=>e.getBoundingClientRect().height<44).length"); ok(not small, T('every tile is thumb size'))
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_house.png'))
    for k, t in [('city', 'City records'), ('listing', 'Listing'), ('rooms', 'Rooms'), ('photos', 'Photos'), ('rental', 'Rental'), ('flip', 'Flip numbers'), ('price', 'Price & repairs'), ('comps', 'Comps'), ('run', 'Run comps'), ('check', 'Checklist'), ('visit', 'My visit'), ('edit', 'Edit property')]:
        await pg.click('#bp-scout .sc-tiles [data-sec=%s]' % k); w = await J("(()=>{const b=document.querySelector('#bp-scout .sc-body');return b.scrollWidth<=b.clientWidth+1&&b.innerText.trim().length>20})()")
        ok(await title() == t and w, T(t + ' opens its own page'))
        if phone: await pg.click('#bp-dock-back')
        else: await pg.keyboard.press('Escape')
        ok(await title() == '1748 N Bambrey St', T('Back from ' + t + ' goes to the house'))
    # edits on a section page save and stay there
    await pg.click('#bp-scout [data-sec=check]'); await pg.click('#bp-scout [data-grp="1"]'); await pg.click('#bp-scout [data-rate="windows|fair"]')
    ok(await J("DB.prospects[0].checks.windows.r") == 'fair' and await title() == 'Checklist' and await J("!!document.querySelector('[data-rate=\"roof|bad\"].on')"), T('checklist saves and stays on Building'))
    await J("bpScoutOpen('a')")
    await pg.click('#bp-scout [data-sec=price]'); await pg.fill('#bp-scout [data-k=offer]', '80000'); await pg.press('#bp-scout [data-k=offer]', 'Tab'); ok(await J("DB.prospects[0].offer") == 80000 and await title() == 'Price & repairs', T('my offer saves on its page')); await J("DB.prospects[0].offer=''; 1")
    await pg.evaluate("showView ? 0 : 0") if False else None
    # report stays a PDF
    await J("bpScoutOpen('a')"); await pg.click('#bp-scout .sc-tiles [data-a=pdf]'); ok('Report ready' in await J("document.getElementById('sc-pdf').innerText") and await J("(async()=>{const r=bpScoutReport('a');return r.pages>=1})()"), T('Report is still a PDF')); await pg.click('#sc-pdf [data-x=close]')
    # run comps
    await pg.click('#bp-scout [data-sec=run]'); await pg.click('#bp-scout [data-a=runc]'); await pg.wait_for_timeout(500)
    R = await J("DB.prospects[0].runc"); ok(len(sql) == 1 and len(R['rows']) > 10 and R['bundle'] == 18, T('sales found, 18 bundled sales left out'))
    ok(all(abs(r['s'] - 1100) <= 330 and r['p'] >= 15000 for r in R['rows']) and '2229 Cecil B Moore Ave' not in [r['a'] for r in R['rows']], T('only homes like this one'))
    ok(not await J("(DB.prospects[0].comps||[]).length"), T('nothing counts until he picks it'))
    o = R['rows'][0]['o']; await pg.click('#bp-scout [data-rc="%s|arv"]' % o); c = await J("DB.prospects[0].comps"); ok(len(c) == 1 and c[0]['kind'] == 'arv' and c[0]['price'] == R['rows'][0]['p'], T('After rehab adds the comp'))
    await pg.click('#bp-scout [data-rc="%s|asis"]' % o); ok(await J("DB.prospects[0].comps.map(c=>c.kind).join()") == 'asis', T('As-is changes it, no second copy')); await pg.click('#bp-scout [data-rc="%s|asis"]' % o); ok(await J("DB.prospects[0].comps.length") == 0, T('tap again takes it out'))
    await pg.click('#bp-scout [data-a=runbest]'); N = await J("bpScoutNumbers('a')"); ok(N['asis']['n'] == 3 and N['arvC']['n'] == 3 and N['maxOffer'] is not None, T('best matches fill both values and the max offer'))
    await pg.click('#sc-toast button'); ok(await J("DB.prospects[0].comps.length") == 0, T('Undo takes them back')); await pg.click('#bp-scout [data-a=runbest]')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_run.png'))
    await pg.click('#bp-scout [data-ro="mi|1"]'); await pg.wait_for_timeout(400); ok(len(sql) == 2 and '1609' in sql[1], T('1 mile searches again'))
    # the mic
    async def ask(w, wait=900):
        await J("w=>{window.__words=w;window.__said=[]}", w); await pg.click('#bp-voice-fab'); await pg.wait_for_timeout(wait); return [' '.join(await J("window.__said")), await title(), await J("document.querySelector('#bp-scout .sc-flash')?.innerText||''")]
    await J("bpScoutOpen('a')")
    s = await ask("What's my max offer?"); mo = '{:,.0f}'.format(int(N['maxOffer'])); ok('max offer is $' + mo[:4] in s[0] and s[1] == 'Flip numbers' and 'Max offer' in s[2], T('max offer: says it, goes there ' + str(s)))
    s = await ask('how is the roof'); ok('marked bad' in s[0] and '$12,000' in s[0] and 'Leaks at rear' in s[0] and s[1] == 'Checklist' and 'Roof' in s[2], T('roof ' + str(s[:2])))
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_ask.png'))
    s = await ask('are there any violations'); ok('1 open violation' in s[0] and s[1] == 'City records', T('violations ' + str(s[:2])))
    s = await ask('who owns it'); ok('Smith John' in s[0], T('owner ' + s[0]))
    s = await ask('how much are the repairs'); ok('$13,200' in s[0] and s[1] == 'Price & repairs', T('repairs ' + str(s[:2])))
    s = await ask('is this a good deal'); ok('max offer' in s[0] and s[1] == 'Flip numbers', T('good deal ' + s[0]))
    s = await ask('what is the cash flow'); ok('a month' in s[0] and s[1] == 'Rental', T('cash flow ' + s[0]))
    s = await ask('how many square feet'); ok('1,100 square feet' in s[0] and s[1] == 'Rooms', T('size ' + s[0]))
    s = await ask('read my notes'); ok('Call Maria' in s[0] and s[1] == 'My visit', T('notes ' + s[0]))
    s = await ask('run comps', 1400); ok('I found 57 sales' in s[0] and s[1] == 'Run comps', T('run comps by voice ' + s[0]))
    s = await ask('give me directions'); ok('ready' in s[0] and 'maps/dir' in await J("document.querySelector('#sc-ask a.go').href"), T('directions button'))
    s = await ask('what about 2020 north bambrey'); ok(s[1] == '2020 N Bambrey St', T('names another house ' + str(s[:2])))
    s = await ask('what is the asking price on argyle'); ok('3333 Argyle St. Asking $39,000' in s[0] and s[1] == 'Price & repairs', T('another house and a question ' + str(s[:2])))
    s = await ask('show the list'); ok(s[1] == 'LIST', T('back to the list'))
    s = await ask('bambrey'); ok('2 houses' in s[0], T('two on one street: asks which ' + s[0]))
    s = await ask('how many houses do i have'); ok('12 houses' in s[0], T('how many ' + s[0]))
    s = await ask('what is the cheapest'); ok('$39,000' in s[0] and s[1] == '3333 Argyle St', T('cheapest opens it ' + s[0]))
    s = await ask('what color is the sky'); ok('don’t have an answer' in s[0], T('does not make things up ' + s[0]))
    await J("window.__words=''"); await pg.click('#bp-voice-fab'); await pg.wait_for_timeout(200); ok(await J("document.body.classList.contains('sc-listen')"), T('listening shows')); await pg.click('#bp-voice-fab'); ok(not await J("document.body.classList.contains('sc-listen')"), T('tap again stops'))
    # AI only gets what the page can't answer, and its section is used
    await J("window.bpAIHasKey=cb=>cb(true);window.bpAIAsk=o=>{window.__ai=o;return Promise.resolve({ok:true,text:'{\"say\":\"The remarks do not say.\",\"section\":\"listing\"}'})};bpScoutOpen('a');1")
    s = await ask('does it have a skylight'); ok(s[0] == 'The remarks do not say.' and s[1] == 'Listing' and '1748 N Bambrey' in await J("window.__ai.content"), T('AI answers the rest ' + str(s[:2])))
    # no live mic on this device: keyboard box
    await J("window.__sr='deny'"); await pg.click('#bp-voice-fab'); await pg.wait_for_timeout(200); ok(await J("document.activeElement.closest('#sc-ask')!==null"), T('no live mic: the box opens for the keyboard mic')); await pg.keyboard.type('year built'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(400); ok(await title() == 'Rooms' and '1920' in await J("document.querySelector('#sc-ask .an').textContent"), T('typed question works'))
    await pg.click('#sc-ask [data-x=note]'); ok(await J("!!document.getElementById('bp-voice') && !document.getElementById('sc-ask')"), T('voice notes are still one tap away')); await J("bpVoiceClose()")
    await pg.click('#bp-voice-fab'); await J(("showScreen('s-home')" if phone or 's-home' in url else "showView('dashboard')") if phone else "showView('dashboard')"); ok(not await J("!!document.getElementById('sc-ask')"), T('leaving Scout closes it')); await pg.click('#bp-voice-fab'); ok(await J("!!document.getElementById('bp-voice') && !document.getElementById('sc-ask')"), T('outside Scout the mic works as before'))
    ok(not errs, T('no page errors ' + str(errs[:3]))); await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); phone = dict(viewport={'width': 390, 'height': 844}, has_touch=True); mac = dict(viewport={'width': 1400, 'height': 900})
            await asyncio.gather(run(b, 'Live iPhone', 'index.html', '8.1', **phone), run(b, 'Live Mac', 'desktop.html', '8.1', **mac), run(b, 'Beta iPhone', 'beta/index.html', '8.1', **phone), run(b, 'Beta Mac', 'beta/desktop.html', '8.1', **mac)); await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
