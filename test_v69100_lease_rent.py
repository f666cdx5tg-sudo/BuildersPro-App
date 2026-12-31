"""v6.9.100 — leases attach and say why not, AI fills the boxes from the lease (fake AI), dated rent changes.
Live + beta, iPhone + Mac. Run from the repo root. Exit 0 = all pass."""
import subprocess, time, asyncio, os, sys, json, base64
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9101
SCR = os.environ.get('BP_SHOTS', '/tmp/sh101'); os.makedirs(SCR, exist_ok=True)
VER = {}
for f in ('index.html', 'beta/index.html'):
    VER[f] = [l for l in open(os.path.join(REPO, f), encoding='utf-8') if l.startswith("var APP_VERSION = '")][0].split("'")[1]
SEED = """
DB.jobs.push({id:'rp1',name:'Test House',rental:true,address:'100 Example Ave',city:'Sampletown',state:'NJ'});
DB.rooms.push({id:'ru1',jobId:'rp1',unit:true,name:'Unit A',rent:1200,dueDay:1,deposit:'',tenant:{name:'Pat Sample',first:'Pat',last:'Sample',phone:'(973) 555-0147',moveIn:'2026-10-01'},lease:{},inventory:[],
 rentPays:[{id:'z1',month:'2026-10',amount:1200,date:'2026-09-29',method:'Zelle'},{id:'z2',month:'2026-11',amount:1200,date:'2026-10-31',method:'Zelle'},{id:'z3',month:'2026-12',amount:1200,date:'2026-11-28',method:'Zelle'},{id:'z4',month:'2027-01',amount:1200,date:'2026-12-31',method:'Zelle'}]});
DB.jobs.push({id:'rp2',name:'Demo House',rental:true,address:'200 Demo St'});
DB.rooms.push({id:'ru2',jobId:'rp2',unit:true,name:'#2',rent:1700,dueDay:1,deposit:1700,tenant:{name:'Lee Example',moveIn:'2026-11-09'},lease:{},inventory:[],
 agency:{name:'Demo Agency',amount:1500,from:'2027-01'},rentPays:[{id:'p1',month:'2026-11',amount:1700,date:'2026-11-10'},{id:'p2',month:'2026-12',amount:1700,date:'2026-12-10'}]});
DB.rooms.push({id:'ru3',jobId:'rp2',unit:true,name:'#3',rent:'',dueDay:1,deposit:'',tenant:{},rentPays:[],inventory:[]}); 1"""
AI = {"isLease": True, "address": "100 Example Ave, Sampletown NJ", "tenant": "Pat Sample", "phone": "973-555-0147", "email": "", "start": "2024-05-15", "end": "", "rent": 1000, "dueDay": 1, "deposit": 1000,
      "lateFee": 50, "grace": 0, "residents": 1, "ecName": "sam contact", "ecRel": "", "ecPhone": "917-555-0116", "utilities": {"water": "tenant", "electric": "tenant", "gas": "<b>x</b>"},
      "terms": "Month to month.\nNo pets without consent.", "checks": ["Grace days were left blank.<img src=x onerror=window.__xss=1>"]}
FAKE = """window.__req=[];window.__ans=null;window.bpAIHasKey=function(cb){cb(true);};window.bpAIAsk=function(o){window.__req.push(o);return new Promise(function(r){setTimeout(function(){r(window.__ans);},120);});};1"""
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    if r.request.url.startswith('http://localhost:%d/' % PORT): await r.continue_()
    else: await r.abort()
def pdf(n=4000, name='SAMPLE LEASE.pdf', mime='application/pdf'): return {'name': name, 'mimeType': mime, 'buffer': b'%PDF-1.4\n' + b'x' * n}
def U(i): return "DB.rooms.find(x=>x.id==='%s')" % i
async def run(b, name, url, ver, **kw):
    print('\n' + name); ctx = await b.new_context(timezone_id='America/New_York', **kw); pg = await ctx.new_page(); errs = []; asked = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def dlg(d): asked.append(d.message); await d.accept()
    pg.on('dialog', dlg); await pg.route('**/*', route); await pg.clock.set_fixed_time('2026-12-31T22:00:00Z')
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(5000)
    await pg.evaluate("document.getElementById('bp-lock')?.remove();" + SEED); J = pg.evaluate
    async def shot(n, full=None): await pg.wait_for_timeout(120); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_' + n + '.png'))
    async def page(): return await J("document.getElementById('bp-rent').innerText")
    async def msg(): return await pg.inner_text('[data-f=filemsg]')
    async def opn(i): await J("document.querySelectorAll('.bp20-ov').forEach(x=>x.remove());bpRentOpen('%s')" % i)
    async def state(i): return await J("(document.querySelector('#bp-rent .rt-st')||{}).textContent")
    ok(await J("APP_VERSION") == ver, name + ': version ' + ver)
    # buttons are at the top and fit
    await opn('ru1'); await shot('unit')
    fit = await J("[...document.querySelectorAll('#bp-rent .rt-ten .rt-add')].every(x=>{const r=x.getBoundingClientRect();return r.right<=innerWidth-12&&x.scrollWidth<=x.clientWidth+1})")
    ok(fit and await pg.locator('#bp-rent .rt-ten [data-a=lease]').count() == 1 and await pg.locator('#bp-rent [data-a=chrent]').count() == 1, name + ': Add lease and Change rent at the top, inside the screen')
    # in a browser, no AI: says so, still saves
    await pg.click('.rt-ten [data-a=lease]'); await pg.set_input_files('[data-f=file]', pdf(name='x.docx', mime='application/msword'))
    ok('Word file' in await msg() and 'PDF' in await msg(), name + ': a Word file is refused with the reason')
    await pg.set_input_files('[data-f=file]', pdf(16 * 1024 * 1024)); ok('16 MB' in await msg() or '17 MB' in await msg(), name + ': too big says so')
    await pg.set_input_files('[data-f=file]', {'name': 'e.pdf', 'mimeType': 'application/pdf', 'buffer': b''}); await pg.wait_for_timeout(200); ok('empty' in await msg(), name + ': empty file says so')
    await shot('refused')
    ok(await J("(()=>{toast('hello');const t=[...document.querySelectorAll('body>div')].find(d=>d.textContent==='hello');const z=+getComputedStyle(t).zIndex;t.remove();return z})()") > 2147481500, name + ': messages show above Rentals')
    await pg.set_input_files('[data-f=file]', pdf(9000000, mime='')); await J("document.querySelector('.bp20-go').click()"); await pg.wait_for_function("!document.querySelector('.rt-sh')", timeout=8000)
    d = await J("(l=>{const d=DB.documents.find(x=>x.id===l.docId);return d&&[d.fileName,d.fileSrc.slice(0,28),d.fileSrc.length>9e6]})(%s.lease)" % U('ru1'))
    ok(d == ['SAMPLE LEASE.pdf', 'data:application/pdf;base64,', True] and 'SAMPLE LEASE.pdf' in await page(), name + ': Save tapped early waits for the file, then keeps it')
    await pg.click('.rt-ten [data-a=lease]'); await pg.click('[data-l=ai]'); await pg.wait_for_timeout(300)
    ok('BuildersPro app' in await pg.inner_text('[data-f=ai]'), name + ': no AI in a browser, and it says so')
    # a sync swaps the record while the form is open; a click outside keeps the form
    await J("(()=>{const i=DB.rooms.findIndex(x=>x.id==='ru1');DB.rooms[i]=JSON.parse(JSON.stringify(DB.rooms[i]))})()"); await pg.fill('[data-f=terms]', 'mine')
    await J("document.querySelector('.bp20-ov').click()"); ok(await pg.locator('.rt-sh').count() == 1, name + ': a stray click does not close the form')
    await pg.click('.bp20-go'); ok(await J(U('ru1') + ".lease.terms") == 'mine' and await J(U('ru1') + ".lease.docId.length") > 3, name + ': save survives a sync, file kept')
    # AI, a unit with a tenant: blanks filled, what he has stays
    await J(FAKE); await J("window.__ans=" + json.dumps({'ok': True, 'text': 'Sure: ' + json.dumps(AI)})); await J(U('ru1') + ".lease={}")
    await opn('ru1'); await pg.click('.rt-ten [data-a=lease]'); await pg.set_input_files('[data-f=file]', pdf()); await pg.wait_for_selector('.rt-air')
    rq = await J("(r=>[r.content[0].type,r.content[0].source.media_type,r.content[0].source.data.slice(0,6),r.content[1].type,r.max])(__req[0])")
    ok(rq == ['document', 'application/pdf', base64.b64encode(b'%PDF-1').decode()[:6], 'text', 16000], name + ': the PDF is sent to the AI ' + str(rq))
    ok([await pg.input_value('[data-f=start]'), await pg.input_value('[data-f=lateFee]'), 'No pets' in await pg.input_value('[data-f=terms]')] == ['2024-05-15', '50.00', True], name + ': lease boxes filled')
    t = await pg.inner_text('[data-f=ai]'); await shot('ai')
    ok('lease says $1,000.00' in t and '$1,200.00' in t and 'Change rent' in t, name + ': different rent is shown, not changed')
    on = await J("[...document.querySelectorAll('.rt-air input[type=checkbox]')].map(c=>c.getAttribute('aria-label').slice(4)+(c.checked?'+':'-'))")
    ok(on == ['Move-in date-', 'Security deposit+', 'Residents+', 'Emergency contact+', 'Emergency cell+', 'Water+', 'Electric+'], name + ': blanks ticked, move-in not ' + str(on))
    ok(not await J("window.__xss") and '<img' in t, name + ': lease text is never run as code')
    await J("document.querySelector('.rt-sh').scrollTop=400"); await shot('ai2')
    await pg.check('[aria-label="Use Move-in date"]'); await pg.click('.bp20-go')
    r = await J("(u=>[u.tenant.moveIn,u.rentFrom,u.rent,u.deposit,u.residents,u.tenant.ecName,u.tenant.phone,u.utilities.water.paidBy,!!u.utilities.gas,u.lease.start,u.lease.lateFee,u.rentPays.length])(%s)" % U('ru1'))
    ok(r == ['2024-05-15', '2026-10', 1200, 1000, 1, 'Sam Contact', '(973) 555-0147', 'tenant', False, '2024-05-15', 50, 4], name + ': saved in the right places ' + str(r))
    ok('Paid' in await state('ru1') and 'counted from Oct 2026' in await page(), name + ': an old move-in date does not make 2 years of false debt'); await shot('unit_after')
    # AI: empty unit gets its tenant; wrong house ticks nothing; errors keep the file
    await J("window.__ans=" + json.dumps({'ok': True, 'text': json.dumps(dict(AI, address='200 Demo St', start='2026-12-01', end='2027-11-30', dueDay=5))}))
    await opn('ru3'); await pg.click('.rt-ten [data-a=lease]'); await pg.set_input_files('[data-f=file]', pdf()); await pg.wait_for_selector('.rt-air'); await pg.click('.bp20-go')
    r = await J("(u=>[u.tenant.name,u.tenant.first,u.tenant.last,u.rent,u.dueDay,u.lease.end])(%s)" % U('ru3')); ok(r == ['Pat Sample', 'Pat', 'Sample', 1000, 5, '2027-11-30'], name + ': a vacant unit gets its tenant from the lease ' + str(r))
    await J(U('ru3') + ".tenant={}; " + U('ru3') + ".rent=''; " + U('ru3') + ".lease={}; __ans=" + json.dumps({'ok': True, 'text': json.dumps(AI)}))
    await opn('ru3'); await pg.click('.rt-ten [data-a=lease]'); await pg.set_input_files('[data-f=file]', pdf()); await pg.wait_for_selector('.rt-air')
    ok(await pg.locator('.rt-warn').count() == 1 and await pg.locator('.rt-air input:checked').count() == 0 and await pg.input_value('[data-f=start]') == '', name + ': a lease for another house fills nothing'); await pg.click('.bp20-no')
    await J("__ans={ok:false,err:'Overloaded'}"); await pg.click('.rt-ten [data-a=lease]'); n = await J("DB.documents.length"); await pg.set_input_files('[data-f=file]', pdf()); await pg.wait_for_timeout(400)
    ok('Overloaded' in await pg.inner_text('[data-f=ai]'), name + ': AI trouble is explained'); await pg.click('.bp20-go'); ok(await J("DB.documents.length") == n + 1, name + ': file still saves without AI')
    # change rent from a month
    st = "bpRentStatement(%s,'%s')"; before = await J(st % (U('ru1'), '2027-01'))
    await opn('ru1'); await pg.click('[data-a=chrent]'); await pg.fill('[data-f=rent]', '1300'); await pg.select_option('[data-f=from]', '2027-03'); await shot('change')
    ok('Months before that do not change' in await pg.inner_text('[data-f=say]'), name + ': says what happens'); await pg.click('.bp20-go')
    ok('goes to $1,300.00 from Mar 2027' in await page() and 'Paid' in await state('ru1') and await J(U('ru1') + ".rent") == 1200, name + ': raise is set, this month stays'); await shot('raised')
    ok(await J(st % (U('ru1'), '2027-01')) == before and '1,300.00' in await J(st % (U('ru1'), '2027-03')), name + ': January statement same, March has the new rent')
    await pg.click('#bp-rent [data-a=pay]'); await pg.select_option('[data-f=month]', '2027-02'); a1 = await pg.input_value('[data-f=amount]'); ok(a1 == '1200.00', name + ': payment amount follows the month ' + a1); await pg.click('.bp20-no')
    await pg.clock.set_fixed_time('2027-04-02T16:00:00Z'); await opn('ru1')
    ok(await J(U('ru1') + ".rent") == 1300 and await J("bpRentSplit.rentAt(%s,'2026-12')" % U('ru1')) == 1200 and '3,800.00' in await state('ru1'), name + ': in April: Feb at old rent, Mar and Apr at new ' + str(await state('ru1')))
    await pg.clock.set_fixed_time('2026-12-31T22:00:00Z'); await opn('ru1'); await pg.click('[data-a=chrent]'); await shot('history'); await pg.click('[data-del]')
    ok(await J("(u=>[u.rent,u.rentChanges.length])(%s)" % U('ru1')) == [1200, 0] and 'goes to' not in await page(), name + ': change can be removed')
    # tenant form: raise vs mistake
    await pg.click('[data-a=tenant]'); await pg.fill('[data-f=rent]', '1225'); ok(await pg.is_visible('[data-f=chg]'), name + ': Edit tenant asks: new rent or mistake'); await shot('edit'); await pg.click('.bp20-go')
    ok(await J("(u=>[u.rent,u.rentChanges.map(c=>c.from+':'+c.rent).join()])(%s)" % U('ru1')) == [1200, ':1200,2027-01:1225'], name + ': new rent starts next month')
    await pg.click('[data-a=tenant]'); await pg.fill('[data-f=rent]', '1190'); await pg.click('[data-v=fix]'); await pg.click('.bp20-go')
    ok(await J("(u=>[u.rent,u.rentChanges.map(c=>c.from+':'+c.rent).join(),u.rentFrom])(%s)" % U('ru1')) == [1190, ':1190,2027-01:1225', '2026-10'], name + ': a mistake is fixed for the months at that rent')
    # move out and put back keep it all
    k0 = await J("JSON.stringify((u=>[u.rentChanges,u.rentFrom,u.rentPays])(%s))" % U('ru1')); await pg.click('[data-a=tenant]'); await pg.click('.bp20-rm:not([data-del])')
    ok(await J("(u=>[u.rentChanges.length,u.rentFrom])(%s)" % U('ru1')) == [0, ''], name + ': next tenant starts clean'); await J("bpRentOpen()"); await pg.click('#bp-rent [data-a=people]'); await pg.click('#bp-rent [data-a=past]'); await pg.click('.bp20-go')
    ok(await J("JSON.stringify((u=>[u.rentChanges,u.rentFrom,u.rentPays])(%s))" % U('ru1')) == k0, name + ': put back restores the rent history')
    # agency split
    b0 = await J(st % (U('ru2'), '2027-01')); await opn('ru2'); await pg.click('[data-a=chrent]'); await pg.fill('[data-f=rent]', '1750'); await pg.fill('[data-f=ag]', '1540'); await pg.select_option('[data-f=from]', '2027-02'); await pg.click('.bp20-go')
    sp = await J("(u=>['2026-12','2027-01','2027-02'].map(k=>[bpRentSplit.agencyDue(u,k),bpRentSplit.tenantDue(u,k)]))(%s)" % U('ru2'))
    ok(sp == [[0, 1700], [1500, 200], [1540, 210]] and await J(st % (U('ru2'), '2027-01')) == b0, name + ': agency and tenant shares change from that month only ' + str(sp))
    await J("window.__txt=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t){__txt.push(String(t));return f.apply(this,arguments)};1")
    await J("bpRentDocs()"); await pg.wait_for_timeout(500); ok(not errs, name + ': no page errors ' + str(errs[:2]))
    # survives a reload of the saved data
    keep = await J("JSON.stringify(JSON.parse(JSON.stringify(%s)).rentChanges)" % U('ru2')); ok('1750' in keep, name + ': change is in the saved record')
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); ph = dict(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); mc = dict(viewport={'width': 1440, 'height': 900})
            await asyncio.gather(*[run(b, *a, **k) for a, k in [(('iPhone', 'index.html', VER['index.html']), ph), (('Mac', 'desktop.html', VER['index.html']), mc), (('Beta iPhone', 'beta/index.html', VER['beta/index.html']), ph), (('Beta Mac', 'beta/desktop.html', VER['beta/index.html']), mc)]])
            await b.close()
    finally: srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails))); [print('  FAIL', f) for f in fails]; sys.exit(1 if fails else 0)
asyncio.run(main())
