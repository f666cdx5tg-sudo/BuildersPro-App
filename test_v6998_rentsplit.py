"""v6.9.98 — an agency pays part of the rent: tenant statement shows only the tenant's share, the agency gets an
invoice + ledger with only its share (never the client's share or the full rent), payments go to the right side,
the owner ledger still counts the whole rent. Clock fixed at Dec 30 2026 / Feb 10 2027. Live + beta, iPhone + Mac."""
import subprocess, time, asyncio, os, datetime, base64
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9098
SCR = os.environ.get('BP_SHOTS', '/tmp/sh'); os.makedirs(SCR, exist_ok=True)
SEED = """
DB.jobs.push({id:'rp1',name:'N. Peach St',rental:true,address:'1536 N. Peach St',landlord:'HRLM2PHILLY LLC'});
DB.rooms.push({id:'ru2',jobId:'rp1',unit:true,name:'#2',rent:1700,dueDay:1,tenant:{name:'Delia Avery',email:'delia@example.com',phone:'2155550101',moveIn:'2026-11-09'},lease:{start:'2026-11-09'},
 agency:{name:'Dignity Housing',contact:'Michael Coates',email:'mike@example.org',amount:1581,from:'2027-01'},
 rentPays:[{id:'p1',month:'2026-11',amount:1700,date:'2026-11-10',method:'Check'},{id:'p2',month:'2026-12',amount:1700,date:'2026-12-10',method:'Check'}]});
DB.rooms.push({id:'ru3',jobId:'rp1',unit:true,name:'#3',rent:1000,dueDay:1,tenant:{name:'Bob Whole',moveIn:'2026-12-01'},lease:{},rentPays:[]}); 1"""
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    if r.request.url.startswith('http://localhost:%d/' % PORT): await r.continue_()
    else: await r.abort()
# every word drawn on a PDF page (the pages are pictures)
SPY = "window.__w=[];const _f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(s){window.__w.push(String(s));return _f.apply(this,arguments)};"
async def start(b, url, when, **kw):
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); pg.errs = []; pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    await pg.clock.install(time=when); await pg.add_init_script(SPY); await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.clock.run_for(5000)
    await pg.evaluate("document.getElementById('bp-lock')?.remove();" + SEED); return ctx, pg
async def words(pg, js): return ' | '.join(await pg.evaluate("(()=>{window.__w=[];" + js + ";return window.__w})()"))
U = "DB.rooms.find(x=>x.id==='ru2')"
async def run(b, name, url, ver, **kw):
    print('\n' + name); ctx, pg = await start(b, url, datetime.datetime(2026, 12, 30, 14, 0), **kw)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    s = await words(pg, "bpRentDocsData.statementPdf(%s,'2027-01')" % U)
    ok('$119.00' in s and '1,700' not in s and '1,581' not in s, name + ': tenant statement shows $119 only')
    i = await words(pg, "bpRentDocsData.invoicePdf(%s,'2027-01')" % U)
    ok('$1,581.00' in i and '1,700' not in i and '119' not in i, name + ': agency invoice shows $1,581 only')
    ok('Dignity Housing' in i and 'Michael Coates' in i and 'INV-2027-01-1536-2' in i and 'Account ledger' .upper() in i.upper(), name + ': invoice has bill-to, number and ledger')
    d = await words(pg, "bpRentDocsData.statementPdf(%s,'2026-12')" % U)
    ok('$1,700.00' in d and 'share' not in d, name + ': December statement is as it was')
    w = await words(pg, "bpRentDocsData.statementPdf(DB.rooms.find(x=>x.id==='ru3'),'2027-01')")
    ok('$2,000.00' in w and 'share' not in w, name + ': a unit with no agency is unchanged')
    B = await pg.evaluate("bpRentDocsBuild('stmt','2027-01').then(r=>r.items.map(x=>[x.type,x.to,x.subject,x.body,x.pdf.slice(0,8)]))")
    ok([x[0] for x in B] == ['stmt', 'inv', 'stmt'] and B[1][1] == 'mike@example.org' and '1,581' in B[1][3] and '119' in B[0][3] and '119' not in B[1][3] and '1,700' not in B[0][3] + B[1][3], name + ': monthly build = statement to tenant + invoice to agency')
    t = await pg.evaluate("bpRentStatement(%s,'2027-01')" % U)
    ok('$119.00' in t and '1,700' not in t, name + ': text statement is $119')
    ok(await pg.evaluate("bpRentDocsData.stmtData(%s,'2027-01').total" % U) == 119, name + ': total 119')
    L = await pg.evaluate("(()=>{const L=bpRentDocsData.ledgerData(DB.jobs.find(x=>x.id==='rp1'),'2026-12');return [L.collected,L.units[0].bal]})()")
    ok(L == [1700, 0], name + ': December owner ledger unchanged ' + str(L))
    await pg.evaluate("bpRentOpen();bpRentDocs()"); await pg.clock.run_for(300)
    x = await pg.evaluate("document.getElementById('bp-rd').innerText")
    ok('Dignity Housing' in x and '$1,581.00' in x and '$119.00' in x, name + ': both on the Statements screen')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_split.png'))
    await pg.click('#bp-rd [data-a=ipdf]'); await pg.clock.run_for(500)
    ok('Rent Invoice January 2027' in await pg.evaluate("document.getElementById('bp-pdfr').innerText"), name + ': invoice opens in the reader')
    await pg.click('#bp-pdfr [data-r=close]'); await pg.click('#bp-rd [data-a=close]')
    # tenant form keeps the agency
    await pg.evaluate("bpRentOpen('ru2')"); await pg.clock.run_for(200)
    ok('Dignity Housing pays $1,581.00' in await pg.evaluate("document.getElementById('bp-rent').innerText"), name + ': unit page says who pays what')
    ok(not pg.errs, name + ': no page errors ' + str(pg.errs[:3])); await ctx.close()
    # February: each side pays; one side late
    ctx, pg = await start(b, url, datetime.datetime(2027, 1, 20, 14, 0), **kw)
    await pg.evaluate("bpRentOpen('ru2')"); await pg.clock.run_for(200)
    await pg.click('#bp-rent [data-a=paymonth][data-m="2027-01"]'); await pg.clock.run_for(200)
    ok(await pg.input_value('[data-f=amount]') == '1581.00', name + ': payment form starts with the agency share')
    await pg.click('[data-f=by] [data-v=tenant]'); ok(await pg.input_value('[data-f=amount]') == '119.00', name + ': Tenant fills $119')
    await pg.click('[data-f=by] [data-v=agency]'); await pg.click('.bp20-go'); await pg.clock.run_for(200)
    r = await pg.evaluate("(()=>{const D=bpRentDocsData,u=%s,L=D.ledgerData(DB.jobs.find(x=>x.id==='rp1'),'2027-01');return [u.rentPays[2].by,D.stmtData(u,'2027-02').total,D.stmtData(u,'2027-02',\'agency\').total,L.units[0].paid,L.units[0].bal]})()" % U)
    ok(r == ['agency', 238, 1581, 1581, 119], name + ': agency paid Jan: tenant owes 2 x $119, agency only Feb, owner ledger owes $119 ' + str(r))
    i = await words(pg, "bpRentDocsData.invoicePdf(%s,'2027-02')" % U)
    ok('−$1,581.00' in i and '119' not in i and '1,700' not in i, name + ': February invoice ledger shows the payment received')
    f = await pg.evaluate("(()=>{const u=%s;u.lease.lateFee=50;u.lease.grace=5;const D=bpRentDocsData;return [D.stmtData(u,'2027-02').total,D.stmtData(u,'2027-02','agency').total]})()" % U)
    ok(f == [338, 1581], name + ': late fees (December paid late, January unpaid) go to the tenant side only ' + str(f))
    v = await pg.evaluate("(()=>{const u=%s;u.lease.lateFee='';const D=bpRentDocsData;u.rentPays[2]={id:'q',month:'2027-01',amount:1700,date:'2027-01-05'};const a=[D.stmtData(u,'2027-01').total,D.stmtData(u,'2027-01','agency').total];u.rentPays[2].amount=119;return a.concat([D.stmtData(u,'2027-01').total,D.stmtData(u,'2027-01','agency').total])})()" % U)
    ok(v == [0, 0, 0, 1581], name + ': payments with no payer are matched by amount ' + str(v))
    ok(not pg.errs, name + ': no page errors (2) ' + str(pg.errs[:3])); await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); phone = dict(viewport={'width': 390, 'height': 844}); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.101', **phone); await run(b, 'Live Mac', 'desktop.html', '6.9.101', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.36', **phone); await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.36', **mac)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
