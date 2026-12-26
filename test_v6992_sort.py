"""v6.9.92 — punch lists and jobs sorted by date, open above complete. iPhone + Mac, live + beta.
Run from repo root: python3 test_v6992_sort.py   (SHOTS=dir saves pictures)"""
import subprocess, time, asyncio, os, sys
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9092; SHOTS = os.environ.get('SHOTS')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
# list order in DB is deliberately not date order
SEED = """() => { var D = function(d){ return '2026-12-' + d + 'T15:00:00.000Z'; }, t = D('26');
  DB.jobs = [{ id:'j1', name:'Main St', client:'A', address:'1 Main St', status:'Active', startDate:'2026-12-01', created:D('01'), updatedAt:t },
    { id:'j2', name:'Oak Ave', status:'Complete', completionDate:'2026-12-05', created:D('02'), updatedAt:t },
    { id:'j3', name:'Pine Rd', status:'Pending', startDate:'', created:D('10'), updatedAt:t },
    { id:'j4', name:'Elm Ct', status:'Complete', completionDate:'2026-12-12', created:D('01'), updatedAt:t }];
  DB.rooms = [{ id:'r1', jobId:'j1', name:'Kitchen', type:'Kitchen', level:'Level 1', updatedAt:t }, { id:'r2', jobId:'j1', name:'Bath', type:'Bathroom', level:'Level 1', updatedAt:t }];
  var p = function(id, r, text, c, d){ return { id:id, jobId:'j1', roomId:r, text:text, trade:'Painting', done:!!d, created:D(c), completedAt:d ? D(d) : undefined, updatedAt:t }; };
  DB.punchlist = [ p('a','r1','OPEN mid','15'), p('b','r1','DONE old','03','08'), p('c','r2','OPEN new','20'), p('d','r1','OPEN old','05'), p('e','r1','DONE new','02','22'), p('f','r2','DONE mid','10','11') ];
  DB.punchlist.push({ id:'g', jobId:'j1', roomId:'r1', text:'OPEN nodate', trade:'Painting', done:false });
  try { bpSave(); } catch(e){ try { saveDB(); } catch(e2){} } try { bpSetActiveJob('j1', true); } catch(e){} }"""
SEEN = """(sel) => { var o = [], w = document.createTreeWalker(document.querySelector(sel), NodeFilter.SHOW_TEXT), n;
  while ((n = w.nextNode())) { var v = n.nodeValue.trim(); if (!/^(OPEN|DONE) (old|mid|new|nodate)$/.test(v)) continue; if (n.parentElement.getClientRects().length) o.push(v); } return o; }"""
async def shot(pg, name):
    if SHOTS: await pg.screenshot(path=os.path.join(SHOTS, name + '.png'))
async def start(b, url, **kw):
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    async def route(r):
        if 'localhost' in r.request.url: await r.continue_()
        else: await r.abort()
    await pg.route('**/*', route); await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(3500)
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); window.bpICloudSync = undefined;"); await pg.evaluate(SEED); return ctx, pg, errs
ON, DN = ['OPEN new', 'OPEN mid', 'OPEN old', 'OPEN nodate'], ['DONE new', 'DONE mid', 'DONE old']
OO = ['OPEN old', 'OPEN mid', 'OPEN new', 'OPEN nodate']
async def field(b, name, url):
    print('\n' + name); ctx, pg, errs = await start(b, url, viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
    see = lambda s: pg.evaluate(SEEN, s)
    await pg.evaluate("showScreen('s-punch')"); await pg.wait_for_timeout(500); await pg.tap('#punch-count .bp-pc.o'); await pg.wait_for_timeout(500)
    ok(await see('#pn-groups') == ON, name + ': Punch, whole job: open, newest to oldest %s' % await see('#pn-groups'))
    ok('Kitchen' in await pg.inner_text('#pn-groups'), name + ': each row names its space')
    await shot(pg, name + '-punch'); await pg.tap('#pn-groups .bp-sort-fold'); await pg.wait_for_timeout(400)
    ok(await see('#pn-groups') == ON + DN, name + ': Complete unfolds under open, newest finished first %s' % await see('#pn-groups')); await shot(pg, name + '-punch-all')
    await pg.select_option('#pn-groups select.bp-sort', 'old'); await pg.wait_for_timeout(400)
    ok(await see('#pn-groups') == OO + DN[::-1], name + ': Oldest first flips both %s' % await see('#pn-groups'))
    await pg.select_option('#pn-groups select.bp-sort', 'space'); await pg.wait_for_timeout(400); s = await see('#pn-groups')
    ok(sorted(s[:4]) == sorted(ON) and s[4:] and all(x.startswith('DONE') for x in s[4:]), name + ': By space keeps open above complete %s' % s); await shot(pg, name + '-space')
    await pg.select_option('#pn-groups select.bp-sort', 'new'); await pg.wait_for_timeout(300)
    await pg.evaluate("bpClosePunchArea(); openRoomDetail('r1')"); await pg.wait_for_timeout(600)
    K = ['OPEN mid', 'OPEN old', 'OPEN nodate', 'DONE new', 'DONE old']; ok(await see('#rd-cl-items') == K, name + ': space page, same order, fold remembered %s' % await see('#rd-cl-items')); await shot(pg, name + '-room')
    await pg.evaluate("toggleChecklistItem('a')"); await pg.wait_for_timeout(1800)
    ok(await see('#rd-cl-items') == K, name + ': a ticked item stays put while he is there %s' % await see('#rd-cl-items'))
    await pg.evaluate("toggleChecklistItem('a')"); await pg.wait_for_timeout(1800)
    await pg.evaluate("bpSortDoneToggle(); bpSpaceShow('done','room','r1')"); await pg.wait_for_timeout(400)
    ok(await see('#rd-cl-items') == ['DONE new', 'DONE old'], name + ': Complete button shows finished only')
    await pg.evaluate("toggleChecklistItem('e')"); await pg.wait_for_timeout(1800); ok(await see('#rd-cl-items') == ['DONE new', 'DONE old'], name + ': an un-ticked item does not jump')
    await pg.evaluate("toggleChecklistItem('e'); bpSpaceShow('open','room','r1'); closeRoomDetail(); openJobDetail('j1')"); await pg.wait_for_timeout(700)
    ok(await see('#jd-punch-groups') == ON, name + ': job page, open first, complete folded %s' % await see('#jd-punch-groups'))
    await pg.evaluate("showScreen('s-jobs')"); await pg.wait_for_timeout(500)
    J = "[...document.querySelectorAll('#jobs-list .job-name')].map(e=>e.textContent.trim())"
    ok(await pg.evaluate(J) == ['Pine Rd', 'Main St', 'Elm Ct', 'Oak Ave'], name + ': jobs: open then complete, newest first %s' % await pg.evaluate(J)); await shot(pg, name + '-jobs')
    await pg.select_option('#jobs-list select.bp-sort', 'old'); ok(await pg.evaluate(J) == ['Main St', 'Pine Rd', 'Oak Ave', 'Elm Ct'], name + ': jobs oldest first')
    ok(await pg.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), name + ': nothing runs off the side'); ok(not errs, name + ': no page errors %s' % errs[:2]); await ctx.close()
async def mac(b, name, url, w=1440, h=900):
    print('\n' + name); ctx, pg, errs = await start(b, url, viewport={'width': w, 'height': h}); T = '#punchlist-table-wrap'
    see = lambda s: pg.evaluate(SEEN, s)
    await pg.evaluate("showView('punchlist')"); await pg.wait_for_timeout(500); await pg.click('#punchlist-sub .bp-pc >> nth=0'); await pg.wait_for_timeout(500)
    ok(await see(T) == ON, name + ': open, newest to oldest %s' % await see(T)); await pg.evaluate("document.querySelector('#punchlist-table-wrap').scrollIntoView()"); await shot(pg, name + '-open')
    ok(await pg.evaluate("[...document.querySelectorAll('#punchlist-table-wrap select.bp-sort, #punchlist-table-wrap .bp-sort-fold i')].every(e => e.getBoundingClientRect().right < innerWidth)"), name + ': Sort and Show are on screen without sliding the table')
    await pg.click(T + ' .bp-sort-fold'); await pg.wait_for_timeout(400)
    ok(await see(T) == ON + DN, name + ': Complete unfolds below %s' % await see(T)); await shot(pg, name + '-punch')
    await pg.select_option(T + ' select.bp-sort', 'old'); await pg.wait_for_timeout(300); ok(await see(T) == OO + DN[::-1], name + ': oldest first')
    await pg.select_option(T + ' select.bp-sort', 'space'); await pg.wait_for_timeout(300); s = await see(T); ok(s[0] == 'OPEN new' and s[4] == 'DONE mid', name + ': by space, Bath first %s' % s)
    await pg.select_option(T + ' select.bp-sort', 'new'); await pg.select_option('#punch-status-sel', 'done'); await pg.wait_for_timeout(300); ok(await see(T) == DN, name + ': Status Complete shows finished only')
    await pg.select_option('#punch-status-sel', 'open'); await pg.evaluate("bpSortDoneToggle(); openRoomDetail('r1')"); await pg.wait_for_timeout(500)
    ok(await see('#bp-desk-checklist') == ['OPEN mid', 'OPEN old', 'OPEN nodate'], name + ': space window sorted %s' % await see('#bp-desk-checklist'))
    await pg.evaluate("document.getElementById('modal-room-detail').remove(); showView('jobs')"); await pg.wait_for_timeout(400)
    J = "[...document.querySelectorAll('#jobs-table-wrap .bp-jt-name')].map(e=>e.textContent.trim())"
    ok(await pg.evaluate(J) == ['Pine Rd', 'Main St', 'Elm Ct', 'Oak Ave'], name + ': jobs open then complete %s' % await pg.evaluate(J)); await shot(pg, name + '-jobs')
    ok(not errs, name + ': no page errors %s' % errs[:2]); await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            await field(b, 'iPhone', 'index.html'); await mac(b, 'Mac', 'desktop.html'); await mac(b, 'iPad', 'desktop.html', 1180, 820)
            await field(b, 'Beta iPhone', 'beta/index.html'); await mac(b, 'Beta Mac', 'beta/desktop.html'); await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks)); sys.exit(1 if fails else 0)
asyncio.run(main())
