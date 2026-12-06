"""v6.9.49/50 — Turn on Supabase saving from the Sync card. A stand-in Supabase answers in the browser.
Checks on the Command Center (X and W) and the field app:
  · signed in + switch off: the green "Turn on Supabase saving" button shows;
  · tapping it removes the sample rows, turns the switch on, sends every job (3 jobs incl. a rental) and expense up;
  · sample rows never enter the app's data; the card says how many went up; no page errors.
Run from repo root: python3 test_v6945_supabase_on.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, json
from urllib.parse import urlparse, parse_qs
from playwright.async_api import async_playwright
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9045
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic')
SHELL = "window.BPShell={version:'6.9.69',caps:{drive:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};"
SESSION = json.dumps({'access_token':'at','refresh_token':'rt','expires_at':4102444800000,'user':{'id':'u1','email':'t@x'}})
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, page, where):
    rows = {('test.expenses','t1'): {'kind':'test.expenses','id':'t1','data':{'id':'t1','amount':1,'sample':True},'updated_at':'2026-12-03T00:00:00Z','server_at':'2026-12-03T00:00:00Z','deleted_at':None,'device':'x','source':'app'}}
    ctx = await b.new_context(viewport={'width':390,'height':844} if page == 'index.html' else {'width':1440,'height':900})
    if where == 'X': await ctx.add_init_script(SHELL)
    seed = {'jobs':[{'id':'j1','name':'Westside','status':'Active'},{'id':'j2','name':'Shedwick','status':'Active'},{'id':'j3','name':'N. Peach St','status':'Active','rental':True}],
            'expenses':[{'id':'e1','jobId':'j1','amount':10,'description':'Pipe'}]}
    await ctx.add_init_script("try{localStorage.setItem('bp_sb_session',%s);localStorage.setItem('bp_seed_t',%s);}catch(e){}" % (json.dumps(SESSION), json.dumps(json.dumps(seed))))
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def sb(route):
        req = route.request; u = urlparse(req.url); q = parse_qs(u.query)
        if req.method == 'OPTIONS': return await route.fulfill(status=200, headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*'})
        H = {'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}
        if u.path == '/rest/v1/bsp_items' and req.method == 'POST':
            for r in json.loads(req.post_data):
                r = dict(r); r['server_at'] = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()); rows[(r['kind'], r['id'])] = r
            return await route.fulfill(status=201, headers=H, body='')
        if u.path == '/rest/v1/bsp_items':
            out = list(rows.values())
            if 'kind' in q: out = [r for r in out if r['kind'] == q['kind'][0].replace('eq.','')]
            if 'deleted_at' in q: out = [r for r in out if not r.get('deleted_at')]
            if 'offset' in q and int(q['offset'][0]) > 0: out = []
            return await route.fulfill(status=200, headers=H, body=json.dumps(out))
        return await route.fulfill(status=200, headers=H, body='{}')
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.route('**/*.supabase.co/**', sb)   # registered last = checked first
    await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(min(2500, BP_BOOT_MS))
    await pg.evaluate("""() => { var s = JSON.parse(localStorage.getItem('bp_seed_t')); DB.jobs = s.jobs; DB.expenses = s.expenses; }""")
    v = await pg.evaluate("() => APP_VERSION")
    ok(v == CUR_VERSION, page + ' ' + where + ': version 6.9.49')
    await pg.evaluate("""() => { var a = document.getElementById('bp-cksync-card'); if (!a) { a = document.createElement('div'); a.id = 'bp-cksync-card'; document.body.appendChild(a); } }""")
    await pg.wait_for_timeout(600)
    btn = await pg.query_selector('#bp945-on')
    ok(btn is not None, page + ' ' + where + ': Turn on button shows when signed in and off')
    if btn:
        await pg.evaluate("() => document.getElementById('bp945-on').click()")
        await pg.wait_for_timeout(4000)
        st = await pg.evaluate("() => ({ on: bpSB.isOn(), card: document.getElementById('bp937').innerText, test: !!DB['test.expenses'] })")
        ok(st['on'], page + ' ' + where + ': switch on')
        live = {k: r for k, r in rows.items() if not r.get('deleted_at')}
        ok(all(('jobs', j) in live for j in ('j1','j2','j3')), page + ' ' + where + ': all 3 jobs (rental too) sent up')
        ok(('expenses','e1') in live, page + ' ' + where + ': expense sent up')
        ok(rows[('test.expenses','t1')].get('deleted_at'), page + ' ' + where + ': sample row removed')
        ok(not st['test'], page + ' ' + where + ': sample rows kept out of the app data')
        ok('sent up' in st['card'], page + ' ' + where + ': card says how many went up — ' + st['card'].replace('\n',' | ')[-120:])
    ok(not errs, page + ' ' + where + ': no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for page in ('desktop.html', 'index.html'):
                for where in ('X', 'W'): await run(b, page, where)
            await b.close()
    finally: srv.terminate()
    print('\n%d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
