"""v6.9.99 — Tenants & clients: add, edit, delete, put back; first and last name. Live + beta, iPhone + Mac."""
import subprocess, time, asyncio, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9099
SCR = os.environ.get('BP_SHOTS', '/tmp/sh'); os.makedirs(SCR, exist_ok=True)
SEED = """
DB.jobs.push({id:'rp1',name:'N. Peach St',rental:true,address:'1536 N. Peach St',client:'Sam Owner',clientPhone:'2155550100',clientEmail:'sam@example.com'});
DB.jobs.push({id:'jb2',name:'No Client Job',address:'9 Elm St'});
DB.rooms.push({id:'ru2',jobId:'rp1',unit:true,name:'#2',rent:1700,dueDay:1,deposit:1700,tenant:{name:'Delia Avery',email:'delia@example.com',phone:'2155550101',moveIn:'2026-11-09',ecName:'Charlene Wallace'},lease:{start:'2026-11-09'},
 agency:{name:'Dignity Housing',contact:'Mike',email:'mike@example.org',amount:1581,from:'2027-01'},rentPays:[{id:'p1',month:'2026-11',amount:1700,date:'2026-11-10'},{id:'p2',month:'2026-12',amount:1700,date:'2026-12-10'}]});
DB.rooms.push({id:'ru3',jobId:'rp1',unit:true,name:'Little House',rent:'',dueDay:1,deposit:'',tenant:{},rentPays:[],inventory:[]});
DB.contacts=(DB.contacts||[]).concat([{id:'c1',type:'Client',jobId:'rp1',name:'Sam Owner',phone:'2155550100',email:'sam@example.com'},{id:'c1b',type:'Client',jobId:'rp1',name:'Sam Owner'},{id:'k9',type:'Contractor',name:'Ali'}]); 1"""
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    if r.request.url.startswith('http://localhost:%d/' % PORT): await r.continue_()
    else: await r.abort()
U = "DB.rooms.find(x=>x.id==='ru2')"
async def run(b, name, url, ver, **kw):
    print('\n' + name); ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []; asked = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def dlg(d): asked.append(d.message); await d.accept()
    pg.on('dialog', dlg); await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(5000)
    await pg.evaluate("document.getElementById('bp-lock')?.remove();" + SEED)
    J = pg.evaluate; txt = lambda: J("document.getElementById('bp-rent').innerText")
    async def shot(n): await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_' + n + '.png'))
    ok(await J("APP_VERSION") == ver, name + ': version ' + ver)
    await J("bpRentOpen()"); await shot('rentals'); await pg.click('#bp-rent [data-a=people]'); await shot('people')
    t = await txt(); ok('Delia Avery' in t and t.count('Sam Owner') == 1 and 'Ali' not in t, name + ': lists tenants and clients, repeats shown once, no subs')
    # edit tenant
    before = await J("JSON.stringify([%s.rentPays,%s.agency,%s.lease])" % (U, U, U))
    await pg.click('#bp-rent button[data-a=editten]'); await shot('edit_tenant')
    ok([await pg.input_value('[data-f=first]'), await pg.input_value('[data-f=last]')] == ['Delia', 'Avery'], name + ': old name splits into first and last')
    await pg.fill('[data-f=last]', ''); await pg.fill('[data-f=first]', ''); await pg.click('.bp20-go')
    ok(await J(U + ".tenant.name") == 'Delia Avery' and await pg.locator('.rt-sh').count() == 1, name + ': blank name is refused')
    await pg.fill('[data-f=first]', 'mary ann'); await pg.fill('[data-f=last]', "O'Brien"); await pg.click('.bp20-go')
    ok(await J("(t=>[t.name,t.first,t.last,t.phone,t.ecName])(%s.tenant)" % U) == ["Mary Ann O'Brien", 'Mary Ann', "O'Brien", '2155550101', 'Charlene Wallace'], name + ': rename saves, the rest stays')
    ok(await J("JSON.stringify([%s.rentPays,%s.agency,%s.lease])" % (U, U, U)) == before, name + ': payments, agency split and lease untouched')
    ok("Mary Ann O'Brien" in await J("bpRentStatement(%s,'2027-01')" % U), name + ': statement uses the new name')
    # delete + put back
    await pg.click('#bp-rent button[data-a=delten]')
    ok('2 rent payments' in asked[-1] and await J("(u=>[u.tenant.name||'',u.rentPays.length,u.pastTenants.length,(u.depReturns||[]).length])(%s)" % U) == ['', 0, 1, 0], name + ': delete asks first, empties the unit, no deposit alarm')
    ok('Deleted' in await txt(), name + ': deleted tenant is under Past tenants'); await shot('deleted')
    await pg.click('#bp-rent [data-a=past]'); await pg.click('.bp20-go')
    ok(await J("JSON.stringify([%s.rentPays,%s.agency,%s.lease])" % (U, U, U)) == before and await J("(u=>[u.tenant.name,u.deposit,u.pastTenants.length])(%s)" % U) == ["Mary Ann O'Brien", 1700, 0], name + ': put back restores everything')
    # moved out keeps its deposit reminder; put back clears it
    await pg.click('#bp-rent button[data-a=editten]'); await pg.click('.bp20-rm:not([data-del])')
    ok(await J("(u=>[u.tenant.name||'',u.depReturns.length])(%s)" % U) == ['', 1], name + ': moved out still starts the deposit clock')
    await pg.click('#bp-rent [data-a=past]'); await pg.click('.bp20-go'); ok(await J(U + ".depReturns.length") == 0, name + ': put back clears it')
    # add tenant to a vacant unit
    await pg.click('#bp-rent [data-a=addten]'); await shot('add_tenant'); await pg.click('.bp20-go')
    await pg.fill('[data-f=first]', 'Ashley'); await pg.fill('[data-f=last]', 'Osborne'); await pg.fill('[data-f=rent]', '1250'); await pg.click('.bp20-go')
    ok(await J("(u=>[u.tenant.name,u.rent])(DB.rooms.find(x=>x.id==='ru3'))") == ['Ashley Osborne', 1250] and 'Ashley Osborne' in await txt(), name + ': add tenant to a vacant unit')
    # new unit path
    await pg.click('#bp-rent [data-a=addten]'); await pg.select_option('[data-f=where]', 'p:rp1'); await pg.click('.bp20-go'); await pg.click('.bp20-go')
    await pg.fill('[data-f=first]', 'New'); await pg.fill('[data-f=last]', 'Person'); await pg.click('.bp20-go'); ok('New Person' in await txt(), name + ': add tenant in a new unit')
    await pg.click('#bp-rent button[data-a=delten][aria-label="Delete New Person"]'); await pg.click('#bp-rent [data-a=past]'); await pg.click('.bp20-rm')
    ok('Past tenants'.upper() not in (await txt()).upper(), name + ': delete for good')
    # clients
    await pg.click('#bp-rent button[data-a=editcli]'); await shot('edit_client'); await pg.fill('[data-f=last]', 'Newname'); await pg.fill('[data-f=phone]', '9735550000'); await pg.click('.bp20-go')
    ok(await J("[DB.jobs.find(x=>x.id==='rp1').client,DB.jobs.find(x=>x.id==='rp1').clientPhone.replace(/\\D/g,''),DB.contacts.filter(c=>c.name==='Sam Newname').length]") == ['Sam Newname', '9735550000', 2], name + ': edit client also updates the job and the repeat card')
    await pg.click('#bp-rent [data-a=addcli]'); await pg.click('.bp20-go'); ok(await pg.locator('.rt-sh').count() == 1, name + ': client needs a name')
    await pg.fill('[data-f=first]', 'Jane'); await pg.fill('[data-f=last]', 'Doe'); await pg.select_option('[data-f=job]', 'jb2'); await pg.click('.bp20-go')
    ok(await J("[DB.jobs.find(x=>x.id==='jb2').client,DB.contacts.filter(c=>c.name==='Jane Doe'&&c.first==='Jane'&&c.jobId==='jb2').length]") == ['Jane Doe', 1], name + ': add client with first and last, tied to a job')
    await pg.click('#bp-rent button[data-a=delcli][aria-label="Delete Sam Newname"]')
    ok(await J("[DB.contacts.filter(c=>c.name==='Sam Newname').length,DB.jobs.find(x=>x.id==='rp1').client,DB.recycle.filter(e=>e.coll==='contacts').length]") == [0, 'Sam Newname', 2], name + ': delete client: card gone, job keeps the name, copy in Recycle Bin')
    ok(await J("(j=>[bspSyncClientContact(j),(j.client='Pat Next',bspSyncClientContact(j).name)])(DB.jobs.find(x=>x.id==='rp1'))") == [None, 'Pat Next'], name + ': saving the job does not bring the card back; a new client gets one')
    ok(await J("document.documentElement.scrollWidth<=innerWidth"), name + ': nothing runs off the side')
    await pg.click('#bp-rent [data-a=back]'); ok(await J("document.querySelector('#bp-rent .rt-top b').textContent") == 'Rentals', name + ': back goes to Rentals')
    await J("bpRentOpen('ru2')"); ok("Mary Ann O'Brien" in await txt(), name + ': unit page still opens')
    # still there after a reload
    await pg.wait_for_timeout(2500); await pg.reload(); await pg.wait_for_timeout(5000)
    ok(await J("[(%s||{tenant:{}}).tenant.name,DB.contacts.some(c=>c.name==='Jane Doe'),DB.contacts.some(c=>c.name==='Sam Newname')]" % U) == ["Mary Ann O'Brien", True, False], name + ': all kept after a restart')
    ok(not errs, name + ': no page errors ' + str(errs[:3])); await ctx.close()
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
