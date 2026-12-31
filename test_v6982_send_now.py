"""v6.9.82 — Supabase "Send now", steps on the card, and an honest waiting line (Stan's iPhone, Dec 17: "3507 waiting").
A stand-in Supabase answers in the browser. Field app + Command Center, X and W:
  · a device that never joined does not pile its data into the line when it goes to the background;
  · a never-joined device with an old pile joins cleanly: Supabase's copy wins, the pile is dropped,
    only what this device alone has is sent, and the line ends empty;
  · the card shows "Send now"; tapping it says "Done. N sent up, M brought in.";
  · a Supabase error says which step it stopped at; no page errors.
Run from repo root: python3 test_v6982_send_now.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9082
SHELL = "window.BPShell={version:'6.9.101',caps:{drive:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};"
SESSION = json.dumps({'access_token':'at','refresh_token':'rt','expires_at':4102444800000,'user':{'id':'u1','email':'t@x'}})
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, page, where):
    T = page + ' ' + where + ': '
    rows = {('jobs','j1'): {'kind':'jobs','id':'j1','data':{'id':'j1','name':'Westside FROM SUPABASE','status':'Active'},'updated_at':'2026-12-15T00:00:00Z','server_at':'2026-12-15T00:00:00Z','deleted_at':None,'device':'mac','source':'app'}}
    mode = {'fail': False}
    ctx = await b.new_context(viewport={'width':390,'height':844} if page == 'index.html' else {'width':1440,'height':900})
    if where == 'X': await ctx.add_init_script(SHELL)
    await ctx.add_init_script("try{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('bp_sb_session',%s);localStorage.setItem('bp_sb_on','1');}}catch(e){}" % json.dumps(SESSION))
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def sb(route):
        req = route.request; H = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*','Content-Type':'application/json'}
        if req.method == 'OPTIONS': return await route.fulfill(status=200, headers=H)
        if mode['fail'] and req.method == 'POST': return await route.fulfill(status=500, headers=H, body='{"message":"boom"}')
        if '/rest/v1/bsp_items' in req.url and req.method == 'POST':
            for r in json.loads(req.post_data):
                r = dict(r); r['server_at'] = time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime()); rows[(r['kind'], r['id'])] = r
            return await route.fulfill(status=201, headers=H, body='')
        if '/rest/v1/bsp_items' in req.url:
            return await route.fulfill(status=200, headers=H, body=json.dumps([] if 'offset=0' not in req.url else list(rows.values())))
        return await route.fulfill(status=200, headers=H, body='{}')
    await pg.route('**/*', lambda r: r.abort() if not r.request.url.startswith('http://localhost') else r.continue_())
    await pg.route('**/*.supabase.co/**', sb)
    # hold the first round until the seed is in: block the 3-second start round by keeping the switch off a moment
    await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(500)
    await pg.evaluate("() => { localStorage.setItem('bp_sb_on','0'); }")
    await pg.wait_for_timeout(3500)
    await pg.evaluate("""() => { DB.jobs = [{id:'j1',name:'Westside OLD ON PHONE',status:'Active'},{id:'j9',name:'Only on phone',status:'Active'}];
        DB.expenses = []; for (var i = 0; i < 300; i++) DB.expenses.push({id:'e'+i, jobId:'j1', amount:i, description:'x'+i});
        localStorage.removeItem('bp_sb_joined'); localStorage.removeItem('bp_sb_first'); localStorage.setItem('bp_sb_on','1'); }""")
    # going to the background on a device that never joined: nothing piles up
    await pg.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }")
    await pg.wait_for_timeout(800)
    w = await pg.evaluate("() => bpSB.status().waiting")
    ok(w == 0, T + 'background does not pile a never-joined device into the line (waiting %s)' % w)
    # now simulate the old build's pile (what Stan's phone has): scan as if joined, then un-join
    await pg.evaluate("async () => { localStorage.setItem('bp_sb_joined','1'); await bpSB.scan(); localStorage.removeItem('bp_sb_joined'); }")
    w = await pg.evaluate("() => bpSB.status().waiting")
    ok(w >= 300, T + 'old pile reproduced (%s waiting)' % w)
    await pg.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); }")
    await pg.evaluate("() => { var a = document.getElementById('bp-cksync-card'); if (!a) { a = document.createElement('div'); a.id = 'bp-cksync-card'; document.body.appendChild(a); } var c = document.getElementById('bp937'); if (c) c.remove(); }")
    await pg.wait_for_timeout(600)
    btn = await pg.query_selector('#bp982-now')
    ok(btn is not None, T + 'Send now button on the card')
    await pg.evaluate("() => document.getElementById('bp982-now').click()")
    await pg.wait_for_timeout(5000)
    st = await pg.evaluate("() => ({ s: bpSB.status(), card: document.getElementById('bp937').innerText, j1: (DB.jobs.find(j => j.id === 'j1') || {}).name, joined: localStorage.getItem('bp_sb_joined') })")
    ok(st['j1'] == 'Westside FROM SUPABASE', T + 'Supabase copy wins over the old pile (' + str(st['j1']) + ')')
    ok(rows[('jobs','j1')]['data']['name'] == 'Westside FROM SUPABASE', T + 'old pile did not overwrite Supabase')
    ok(('jobs','j9') in rows and ('expenses','e299') in rows, T + 'what only this device has went up')
    ok(st['s']['waiting'] == 0 and st['joined'] == '1' and not st['s']['err'], T + 'joined, line empty, no error ' + str(st['s']))
    ok('Done.' in st['card'] and 'sent up' in st['card'], T + 'card says Done — ' + st['card'].replace('\n', ' | ')[-90:])
    # an error names the step
    mode['fail'] = True
    await pg.evaluate("() => { DB.expenses.push({id:'e-new', jobId:'j1', amount:5, description:'new'}); }")
    await pg.evaluate("() => document.getElementById('bp982-now').click()")
    await pg.wait_for_timeout(2500)
    card = await pg.evaluate("() => document.getElementById('bp937').innerText")
    ok('Stopped at: Sending 1 of 1' in card and '500' in card, T + 'error names the step — ' + card.replace('\n', ' | ')[-120:])
    ok(not errs, T + 'no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for page in ('index.html', 'desktop.html'):
                for where in ('X', 'W'): await run(b, page, where)
            await b.close()
    finally: srv.terminate()
    print('\n%d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
