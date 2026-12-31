"""v6.9.73 / v6.9.74 / v6.9.77 (in-app PDF reader) — Rentals › Statements & ledgers: tenant statement PDFs with balance + automatic late fee,
owner ledgers (rent per unit, only the repairs Stan picks for the month (v6.9.74), net), owner info,
waive a late fee, sent log, auto-send switch, and the build used by the monthly Gmail send.
Clock fixed at Dec 15 2026. Live + beta, iPhone + Mac."""
import subprocess, time, asyncio, os, datetime, base64
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9073
SCR = os.environ.get('BP_SHOTS', '/tmp/sh'); os.makedirs(SCR, exist_ok=True)
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase','tesseract','accounts.google','cdn.jsdelivr')
SEED = """
DB.jobs.push({id:'rp1',name:'N. Peach St',rental:true,address:'1536 N Peach St',city:'Philadelphia',state:'PA',zip:'19121',status:'Active',payInfo:'Zelle to 201-555-0123',landlord:'STM Unlimited Inc'});
DB.rooms.push({id:'ru2',jobId:'rp1',unit:true,name:'#2',rent:1700,dueDay:1,tenant:{name:'Delia Avery',email:'delia@example.com',phone:'2155550101',moveIn:'2026-11-09'},lease:{start:'2026-11-09',lateFee:50,grace:5},rentPays:[{id:'p1',month:'2026-11',amount:3400,date:'2026-11-10',method:'Zelle'}]});
DB.rooms.push({id:'ru3',jobId:'rp1',unit:true,name:'#3',rent:1000,dueDay:1,tenant:{name:'Bob Late',phone:'2155550102',moveIn:'2026-10-01'},lease:{start:'2026-10-01',lateFee:75,grace:5},rentPays:[{id:'p2',month:'2026-10',amount:1000,date:'2026-10-02',method:'Cash'},{id:'p3',month:'2026-11',amount:1000,date:'2026-11-20',method:'Cash'}]});
DB.expenses=DB.expenses||[];
DB.expenses.push({id:'x1',jobId:'rp1',date:'2026-08-30',desc:'Refrigerator (renovation)',vendor:'Home Depot',amount:776.23});
DB.expenses.push({id:'x2',jobId:'rp1',date:'2026-11-15',desc:'Toilet flapper + labor',vendor:'Ace Plumbing',amount:250});
DB.expenses.push({id:'x3',jobId:'rp1',date:'2026-12-03',desc:'Smoke detector',vendor:'Lowes',amount:100});
DB.punchlist=DB.punchlist||[]; DB.punchlist.push({id:'r1',jobId:'rp1',roomId:'ru3',text:'Leaky faucet',value:120,done:true,created:'2026-11-20T15:00:00.000Z'});
DB.jobs.push({id:'oj1',name:'Other Job',status:'Active'}); DB.expenses.push({id:'x4',jobId:'oj1',date:'2026-11-15',desc:'Not this property',amount:999});
(typeof save==='function'?save():saveDB()); 1"""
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
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.clock.install(time=datetime.datetime(2026, 12, 15, 10, 0, 0))
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.clock.run_for(5000)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    await pg.evaluate("document.getElementById('bp-lock')?.remove();" + SEED)
    await pg.evaluate("bpRentOpen()"); await pg.clock.run_for(400)
    ok(await pg.evaluate("!!document.querySelector('#bp-rent [data-a=docs]')"), name + ': Statements & ledgers button in Rentals')
    await pg.click('#bp-rent [data-a=docs]'); await pg.clock.run_for(300)
    ok(await pg.evaluate("!!document.getElementById('bp-rd')"), name + ': screen opens')
    D = await pg.evaluate("""(()=>{ const A=bpRentDocsData, u2=DB.rooms.find(x=>x.id==='ru2'), u3=DB.rooms.find(x=>x.id==='ru3'), p=DB.jobs.find(x=>x.id==='rp1');
      const s2=A.stmtData(u2,'2026-12'), s3=A.stmtData(u3,'2026-12'), s2j=A.stmtData(u2,'2027-01'), L=A.ledgerData(p,'2026-11'), L12=A.ledgerData(p,'2026-12');
      return {s2:s2.total, s2due:s2.due, s3:s3.total, s3fees:s3.fees, s2j:s2j.total, s2nov:A.stmtData(u2,'2026-11').due,
        lc:L.collected, ls:L.spent, ln:L.net, lo:L.owed, lex:L.exp.map(x=>x.id), lu:L.units.map(x=>[x.u.name,x.rent,x.late,x.paid,x.bal]), l12ex:L12.exp.map(x=>x.id), ytd:L12.ytd} })()""")
    ok(D['s2nov'] == '2026-11-09', name + ': first month due on move-in day, not before (' + D['s2nov'] + ')')
    ok(abs(D['s2']) < 0.01, name + ': Delia paid ahead — $0 due for December')
    ok(abs(D['s2j'] - 1700) < 0.01, name + ': January statement = $1,700 (credit used up)')
    ok(abs(D['s3'] - 1150) < 0.01 and abs(D['s3fees'] - 150) < 0.01, name + ': Bob owes $1,150 incl. 2 automatic $75 late fees (' + str(D['s3']) + ')')
    ok(D['lex'] == [] and D['l12ex'] == [] and abs(D['ls']) < 0.01, name + ': v6.9.74 no repair cost on a ledger until picked ' + str(D['lex']))
    ok(abs(D['lc'] - 4400) < 0.01 and abs(D['ln'] - 4400) < 0.01, name + ': Nov collected $4,400, net $4,400 with nothing picked')
    ok(abs(D['lo'] - 75) < 0.01 and D['lu'][0][4] == -1700, name + ': Bob owes $75 at month end; Delia shows a $1,700 credit ' + str(D['lu']))
    # Rent card fits (Stan: "the money is not fitting into cell")
    F = await pg.evaluate("""(()=>{ bpRentOpen(); const b=[...document.querySelectorAll('#bp-rent .rt-sum b')]; return {t:b.map(x=>x.textContent), fit:b.every(x=>x.scrollWidth<=x.clientWidth+1)}; })()""")
    ok(F['t'][0] == '$2,700' and F['fit'], name + ': Rent card shows $2,700 and every summary number fits ' + str(F))
    # pick repairs by hand (Stan: "i want to be able to select repair cost if there are any")
    await pg.click('#bp-rd [data-a=pick]'); await pg.clock.run_for(200)
    pt = await pg.evaluate("document.getElementById('rd-pick').innerText")
    ok('Toilet flapper' in pt and 'Leaky faucet' in pt and 'Refrigerator' not in pt and 'Smoke detector' not in pt and 'Not this property' not in pt, name + ': November picker lists the Nov expense + the unit repair only')
    await pg.click('#rd-pick [data-x=older]'); await pg.clock.run_for(100)
    ok('Refrigerator' in await pg.evaluate("document.getElementById('rd-pick').innerText"), name + ': "Show earlier months" reaches older costs')
    await pg.click('#rd-pick [data-t="exp:x2"]'); await pg.click('#rd-pick [data-t="rep:r1"]'); await pg.click('#rd-pick [data-x=close]'); await pg.clock.run_for(200)
    D = await pg.evaluate("(()=>{ const L=bpRentDocsData.ledgerData(DB.jobs.find(x=>x.id==='rp1'),'2026-11'); return {ex:L.exp.map(x=>x.id), s:L.spent, n:L.net}; })()")
    ok(D['ex'] == ['x2', 'r1'] and abs(D['s'] - 370) < 0.01 and abs(D['n'] - 4030) < 0.01, name + ': picked plumber $250 + repair $120 → net $4,030 ' + str(D))
    ok('Repairs 2 ·' in await pg.evaluate("document.getElementById('bp-rd').innerText"), name + ': ledger card shows 2 repairs picked')
    await pg.click('#bp-rd [data-a="m+"][data-w=kl]'); await pg.clock.run_for(100)
    await pg.click('#bp-rd [data-a=pick]'); await pg.click('#rd-pick [data-t="exp:x3"]'); await pg.click('#rd-pick [data-x=close]')
    await pg.click('#bp-rd [data-a="m-"][data-w=kl]'); await pg.clock.run_for(100)
    ok(abs(await pg.evaluate("bpRentDocsData.ledgerData(DB.jobs.find(x=>x.id==='rp1'),'2026-12').ytd.spent") - 470) < 0.01, name + ': Dec pick + year to date $470')
    await pg.click('#bp-rd [data-a=pick]'); await pg.click('#rd-pick [data-t="rep:r1"]'); await pg.click('#rd-pick [data-x=close]')
    ok(abs(await pg.evaluate("bpRentDocsData.ledgerData(DB.jobs.find(x=>x.id==='rp1'),'2026-11').spent") - 250) < 0.01, name + ': tapping again takes a repair off')
    txt = await pg.evaluate("document.getElementById('bp-rd').innerText")
    ok('Delia Avery' in txt and 'Bob Late' in txt and '$1,150.00' in txt, name + ': both tenants listed with balances')
    ok('Add the owner' in txt, name + ': asks for the owner when missing')
    # owner
    await pg.click('#bp-rd [data-a=owner]'); await pg.clock.run_for(200)
    await pg.fill('#rdo-name', 'Maria Owner'); await pg.fill('#rdo-email', 'maria@example.com'); await pg.click('#rd-owner [data-x=ok]'); await pg.clock.run_for(200)
    ok(await pg.evaluate("DB.jobs.find(x=>x.id==='rp1').ownerEmail") == 'maria@example.com', name + ': owner name + email saved on the property')
    # pdfs
    # v6.9.77: Preview opens the statement in the in-app PDF reader before anything goes out
    await pg.click('#bp-rd [data-a=spdf][data-u=ru3]'); await pg.clock.run_for(600)
    R = await pg.evaluate("""(()=>{ const r=document.getElementById('bp-pdfr'); if(!r) return null; const im=r.querySelector('.pr-pg'); return {t:r.innerText, pages:r.querySelectorAll('.pr-pg').length, w:im?im.naturalWidth:0, z:+getComputedStyle(r).zIndex, sent:DB.rentdocs.filter(x=>x.kind==='sent').length}; })()""")
    ok(R and 'Rent Statement December 2026' in R['t'] and R['pages'] >= 1 and R['w'] > 1000, name + ': Preview opens the statement in the in-app reader ' + str(R and R['pages']))
    ok(R and 'page 1 of' in R['t'] and 'Share / Save' in R['t'] and R['sent'] == 0, name + ': reader shows page count + Share, and previewing sends nothing')
    ok(R and 'No email on file' in R['t'], name + ': tenant with no email: reader says so instead of an Email button')
    w0 = await pg.evaluate("document.querySelector('#bp-pdfr .pr-pages').getBoundingClientRect().width")
    await pg.click('#bp-pdfr [data-r=in]'); await pg.clock.run_for(100)
    ok(await pg.evaluate("document.querySelector('#bp-pdfr .pr-pages').getBoundingClientRect().width") > w0 * 1.4, name + ': zoom in makes the page bigger')
    await pg.click('#bp-pdfr [data-r=close]'); await pg.clock.run_for(100)
    ok(await pg.evaluate("!document.getElementById('bp-pdfr') && !!document.getElementById('bp-rd')"), name + ': Back closes the reader, Statements & ledgers still open')
    await pg.click('#bp-rd [data-a=smail][data-u=ru2]'); await pg.clock.run_for(600)
    ok(await pg.evaluate("/Email to delia@example.com/.test(document.getElementById('bp-pdfr').innerText)"), name + ': Email shows the statement first, with "Email to" the tenant')
    await pg.click('#bp-pdfr [data-r=close]')
    await pg.click('#bp-rd [data-a=lmail]'); await pg.clock.run_for(600)
    ok(await pg.evaluate("/Owner Ledger November 2026/.test(document.getElementById('bp-pdfr').innerText)"), name + ': ledger opens in the reader first')
    await pg.click('#bp-pdfr .pr-b.go'); await pg.clock.run_for(200)
    ok(await pg.evaluate("/to maria@example.com/.test(document.getElementById('rd-share').innerText)"), name + ': ledger email addressed to the owner')
    await pg.click('#rd-share [data-x=mark]'); await pg.clock.run_for(200)
    await pg.evaluate("document.getElementById('bp-pdfr') && document.getElementById('bp-pdfr').remove()")
    ok(await pg.evaluate("DB.rentdocs.some(x=>x.kind==='sent'&&x.type==='ledger'&&x.key==='rp1'&&x.month==='2026-11')"), name + ': Mark as sent logs it')
    ok('Sent 12/15/2026' in await pg.evaluate("document.getElementById('bp-rd').innerText"), name + ': sent date shows on the ledger')
    # waive
    await pg.click('#bp-rd [data-a=waive][data-u=ru3]'); await pg.clock.run_for(200)
    await pg.click('#rd-waive [data-w="2026-12"]'); await pg.clock.run_for(200)
    ok(abs(await pg.evaluate("bpRentDocsData.stmtData(DB.rooms.find(x=>x.id==='ru3'),'2026-12').total") - 1075) < 0.01, name + ': waiving December fee drops Bob to $1,075')
    # text kept
    ok(await pg.evaluate("!!document.querySelector('#bp-rd [data-a=stext][data-u=ru2]')"), name + ': Text statement still available')
    # auto switch + build
    ok(await pg.evaluate("bpRentDocsBuild && true") and not await pg.evaluate("DB.rentdocs.find(x=>x.id==='rentdocs-settings').auto"), name + ': automatic email starts OFF')
    await pg.click('#bp-rd [data-a=auto]'); await pg.clock.run_for(200)
    ok(await pg.evaluate("DB.rentdocs.find(x=>x.id==='rentdocs-settings').auto") is True, name + ': switch turns automatic email on')
    B = await pg.evaluate("bpRentDocsBuild('stmt','2027-01').then(r=>({auto:r.settings.auto, items:r.items.map(x=>({to:x.to,who:x.who,f:x.filename,pdf:x.pdf.slice(0,8),len:x.pdf.length,sent:x.sent}))}))")
    ok(B['auto'] and len(B['items']) == 2, name + ': monthly build makes 2 statements')
    ok(all(i['pdf'].startswith('JVBERi') and i['len'] > 20000 for i in B['items']), name + ': each is a real PDF')
    ok(B['items'][0]['to'] == 'delia@example.com' and B['items'][1]['to'] == '', name + ': tenant with no email comes back with no address (skipped)')
    L = await pg.evaluate("bpRentDocsBuild('ledger','2026-11').then(r=>r.items.map(x=>({to:x.to,sent:x.sent,f:x.filename})))")
    ok(len(L) == 1 and L[0]['to'] == 'maria@example.com' and L[0]['sent'], name + ': ledger build knows it was already sent')
    await pg.evaluate("document.getElementById('bp-rd').querySelector('.rd-body').scrollTop=0"); await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_rd.png'))
    # pdf look
    await pg.evaluate("""(()=>{ const d=bpRentDocsData.statementPdf(DB.rooms.find(x=>x.id==='ru3'),'2026-12'); window.__u=URL.createObjectURL(d.blob); })()""")
    G = await pg.evaluate("""(()=>{ const d=bpRentDocsData.ledgerPdf(DB.jobs.find(x=>x.id==='rp1'),'2026-11'); return new Promise(r=>{const f=new FileReader(); f.onload=()=>{ openDocSrc(f.result); setTimeout(()=>r(!!document.getElementById('bp-pdfr')),50); }; f.readAsDataURL(d.blob);}); })()""")
    ok(G, name + ': a PDF from Documents (openDocSrc) opens in the in-app reader')
    await pg.evaluate("document.getElementById('bp-pdfr') && document.getElementById('bp-pdfr').remove()")
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def pdfshots(b):
    ctx = await b.new_context(viewport={'width': 1275, 'height': 1650}); pg = await ctx.new_page()
    await pg.clock.install(time=datetime.datetime(2026, 12, 15, 10, 0, 0)); await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/index.html' % PORT); await pg.clock.run_for(5000)
    await pg.evaluate("document.getElementById('bp-lock')?.remove();" + SEED + ";DB.jobs.find(x=>x.id==='rp1').ownerName='Maria Owner'")
    for nm, js in [('stmt', "bpRentDocsData.statementPdf(DB.rooms.find(x=>x.id==='ru3'),'2026-12')"), ('ledger', "bpRentDocsData.ledgerPdf(DB.jobs.find(x=>x.id==='rp1'),'2026-11')")]:
        b64 = await pg.evaluate("(()=>{ const d=%s; return new Promise(r=>{const f=new FileReader(); f.onload=()=>r(String(f.result).split(',')[1]); f.readAsDataURL(d.blob);}); })()" % js)
        open(os.path.join(SCR, 'sample_' + nm + '.pdf'), 'wb').write(base64.b64decode(b64))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}); mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.100', **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.100', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.35', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.35', **mac)
            await pdfshots(b)
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
