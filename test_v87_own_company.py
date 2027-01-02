"""v8.7 - each person's own company name. A new user's estimate settings start blank; what they type shows on texts,
rent statements and estimates; blank starting settings carry an old date so they never win over filled-in ones.
Run from repo root: python3 test_v87_own_company.py"""
import asyncio, os, subprocess, time
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9087; fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1; print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    await (r.continue_() if 'localhost' in r.request.url or not r.request.url.startswith('http') else r.abort())
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for page in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
            c = await b.new_context(viewport={'width': 393, 'height': 852} if 'index' in page else {'width': 1440, 'height': 900}, service_workers='block')
            await c.route('**/*', route); pg = await c.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(3000)
            ok(await pg.evaluate("bpMyCompany()") == '' and not await pg.evaluate("(DB.estSettings||[]).length"), page + ': a new user has no company, and looking does not save one')
            src = await pg.evaluate("document.documentElement.outerHTML")
            ok('STM Pro Build' not in src and 'STM Unlimited' not in src, page + ': no built-in company')
            stmt = """(own)=>{ const u={id:'u1',jobId:'r1',unit:true,name:'#1',rent:1000,dueDay:1,tenant:{name:'Ann Lee',moveIn:'2026-11-01'},rentPays:[]};
              DB.jobs=[{id:'r1',name:'1 Oak St',rental:true,address:'1 Oak St',landlord:own||undefined}]; DB.rooms=[u]; return bpRentStatement(u,'2026-12'); }"""
            arity = await pg.evaluate("bpRentStatement.toString().split('{')[0]")
            call = stmt if 'u, k' in arity or 'u,k' in arity else stmt.replace("bpRentStatement(u,'2026-12')", "bpRentStatement('r1',u,'2026-12')")
            async def st(own=None):
                v = await pg.evaluate(call, own); return v if isinstance(v, str) else str(v)
            t = await st(); ok('\nLandlord\n' in t, page + ': statement with nothing filled in says Landlord')
            await pg.evaluate("DB.estSettings=[{id:'defaults',company:'Acme Build LLC',tradeName:''}]")
            ok('\nAcme Build LLC\n' in await st(), page + ': statement uses the company typed in')
            await pg.evaluate("DB.estSettings[0].tradeName='Acme Homes'")
            ok('\nAcme Homes\n' in await st(), page + ': the other name wins when there is one')
            ok('\nOak Owner LLC\n' in await st('Oak Owner LLC'), page + ": a property's own name still wins")
            ok(not errs, page + ': no page errors ' + str(errs)[:200]); await c.close()
        await b.close()
srv = subprocess.Popen(['python3', '-m', 'http.server', '9087', '--directory', REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try: asyncio.run(main())
finally: srv.terminate()
print('\n%d checks, %d failed' % (checks, len(fails))); raise SystemExit(1 if fails else 0)
