"""v6.9.76 / Beta 7.0.11 — room scanner upgrade (beta) + owner ledger fixes (all apps).
Scanner: scan choices, whole-house / corner / outdoor results, plan editor (set length, split, remove, heights,
undo), walls table, 3D, PDF floor plan, materials → shopping list and estimate, hand-entered plans.
Ledger: every payment per unit (not only this month's), repairs from any space, each tied to a unit.
Run from repo root: python3 test_v6976_scanner.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 8976
BLOCK = ('open-meteo', 'nominatim', 'bigdatacloud', 'ipapi', 'ipwho', 'api.github', 'apple-cloudkit', 'googleapis', 'gstatic', 'supabase')
def shell(scan):
    on = 'true' if scan else 'false'
    return ("window.BPShell={version:'t',caps:{ai:true,measure:true,lidar:%s,roomScan:%s,roomHouse:%s,cornerScan:%s,roomGeom:true,roomView3D:%s,channel:true}};window.__posts=[];"
            "window.webkit={messageHandlers:{bp:{postMessage:function(m){window.__posts.push(m)}}}};") % (on, on, on, on, on)
SEED = """() => { var t = new Date().toISOString();
 DB.jobs = [{ id:'j1', name:'Shedwick', client:'Ann Client', address:'1 Shedwick St', status:'Active', updatedAt:t }];
 DB.rooms = [{ id:'r1', jobId:'j1', name:'Kitchen', type:'Kitchen', updatedAt:t }, { id:'r2', jobId:'j1', name:'Deck', type:'Outdoor', updatedAt:t }];
 DB.punchlist = []; DB.photos = []; DB.shopping = []; DB.estimates = [];
 try { saveDB(); } catch(e){ try { save(); } catch(e2){} } }"""
def W(a, b, h=2.44): return {'a': a, 'b': b, 'h': h, 'sill': 0}
# two rooms side by side: 4 m x 3 m (door + window) and 3 m x 3 m
HOUSE = {'v': 1, 'kind': 'house', 'rooms': [
  {'name': 'Room 1', 'walls': [W([0, 0], [4, 0]), W([4.0, 0.0], [4, 3]), W([4, 3], [0, 3]), W([0, 3], [0.0, 0.0])],
   'doors': [{'a': [1, 3], 'b': [1.9, 3], 'h': 2.03, 'sill': 0}], 'windows': [{'a': [1.5, 0], 'b': [2.5, 0], 'h': 1.2, 'sill': 0.9}], 'openings': [],
   'floor': [[0, 0], [4, 0], [4, 3], [0, 3]]},
  {'name': 'Room 2', 'walls': [W([4, 0], [7, 0]), W([7, 0], [7, 3]), W([7, 3], [4, 3]), W([4, 3], [4, 0])],
   'doors': [], 'windows': [], 'openings': [], 'floor': [[4, 0], [7, 0], [7, 3], [4, 3]]}]}
CORNERS = {'v': 1, 'kind': 'outdoor', 'rooms': [{'name': '', 'walls': [W([0, 0], [5, 0], 0), W([5, 0], [5, 4], 0), W([5, 4], [0, 4], 0), W([0, 4], [0, 0], 0)],
   'doors': [], 'windows': [], 'openings': [], 'floor': [[0, 0], [5, 0], [5, 4], [0, 4]]}]}
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
SQ = 10.7639104

async def scanner(b, name, url, scan, **kw):
    print('\n' + name)
    mac = 'desktop' in url
    ctx = await b.new_context(**kw); await ctx.add_init_script(shell(scan))
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4000)
    ok(await pg.evaluate("APP_VERSION") == '8.1', name + ': beta 7.0.12')
    await pg.evaluate("document.getElementById('bp-lock') && document.getElementById('bp-lock').remove()")
    await pg.evaluate(SEED); await pg.evaluate("try { bpSetActiveJob('j1') } catch(e){}")
    # feet-inches reading
    pf = await pg.evaluate("""() => ['12\\' 6"', '12 6', '12.5', '150"', '12 6 1/2', "8'", 'x'].map(function(s){ var m = bpParseFI(s); return m == null ? null : Math.round(m / 0.0254 * 100) / 100; })""")
    ok(pf == [150, 150, 150, 150, 150.5, 96, None], name + ': reads feet and inches ' + str(pf))
    host = '#modal-room-detail' if mac else '#s-room-detail'
    await pg.evaluate("openRoomDetail('r1')"); await pg.wait_for_timeout(700)
    btn = host + ' .bp-sc-add'
    ok(await pg.is_visible(btn), name + ': space has a Scan / Add plan button')
    ok((await pg.inner_text(btn)).strip() == ('Scan' if scan else 'Add plan'), name + ': button reads Scan (%s)' % (await pg.inner_text(btn)).strip())
    await pg.click(btn); await pg.wait_for_timeout(300)
    opts = await pg.evaluate("[].map.call(document.querySelectorAll('#bp-pl-sheet .bp-pl-opt'), function(b){ return [b.getAttribute('data-k'), b.disabled]; })")
    want = [['room', not scan], ['house', not scan], ['corners', not scan], ['outdoor', not scan], ['manual', False]]
    ok(opts == want, name + ': five ways to add a plan ' + str(opts))
    await pg.screenshot(path='/tmp/s76/%s-choices.png' % name.replace(' ', '_'))
    if scan:
        await pg.click('#bp-pl-sheet [data-k=house]'); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("window.__posts.some(function(m){ return m.kind === 'roomScan' && m.house === true; })"), name + ': Whole house asks the app for a house scan')
        await pg.evaluate("g => bpNativeDone({ tool:'room', ok:true, geom:g, usdz:'House scan.usdz' })", HOUSE); await pg.wait_for_timeout(1200)
        ph = await pg.evaluate("DB.photos.map(function(p){ return { room:p.roomId, rooms:p.plan && p.plan.rooms.length, walls:p.plan && p.plan.rooms.reduce(function(s,r){ return s + r.walls.length; }, 0), pts:p.plan && p.plan.rooms[0].pts.length, ops:p.plan && p.plan.rooms[0].ops.length, img:(p.src||'').slice(0,15), area:p.scan && p.scan.areaSqFt, usdz:p.scan && p.scan.usdz }; })")
        ok(len(ph) == 1 and ph[0]['room'] == 'r1' and ph[0]['rooms'] == 2 and ph[0]['walls'] == 8 and ph[0]['pts'] == 4 and ph[0]['ops'] == 2, name + ': house scan saved in the space with its plan ' + str(ph))
        ok(ph and ph[0]['img'] == 'data:image/jpeg' and abs(ph[0]['area'] - 21 * SQ) < 0.2 and ph[0]['usdz'] == 'House scan.usdz', name + ': plan picture drawn, area %s sq ft, 3D file kept' % (ph and ph[0]['area']))
        pid = await pg.evaluate("DB.photos[0].id")
    else:
        await pg.click('#bp-pl-sheet [data-k=manual]'); await pg.wait_for_timeout(200)
        await pg.fill('#pl-m-l', "13' 1 1/2\""); await pg.fill('#pl-m-w', '9 10 1/8'); await pg.fill('#pl-m-h', '8 0')
        await pg.click('#bp-pl-sheet [data-a=ok]'); await pg.wait_for_timeout(800)
        pid = await pg.evaluate("(DB.photos[0] || {}).id")
        ok(bool(pid) and await pg.evaluate("DB.photos[0].plan.kind") == 'manual', name + ': hand-entered plan saved')
        ok(await pg.is_visible('#bp-plan'), name + ': it opens in the plan editor')
        await pg.evaluate("document.querySelector('#bp-plan [data-a=close]').click()")
        await pg.evaluate("DB.photos = []"); await pg.wait_for_timeout(100)
        # a whole-house scan made on the iPhone, synced to this device
        await pg.evaluate("g => { var p = bpPlanFromGeom(g); DB.photos.push({ id:'ph1', jobId:'j1', roomId:'r1', date:new Date().toISOString(), src:bpPlanJpeg(p,'House'), tags:['Room scan'], scan:{ areaSqFt:226 }, plan:p }); }", HOUSE)
        pid = 'ph1'
    # editor
    await pg.evaluate("pid => bpScanView(pid)", pid); await pg.wait_for_timeout(700)
    ok(await pg.is_visible('#bp-plan .pl-stage svg'), name + ': plan editor opens')
    chips = await pg.evaluate("[].map.call(document.querySelectorAll('#bp-plan .pl-rooms button'), function(b){ return b.textContent; })")
    ok(chips == ['All rooms', 'Room 1', 'Room 2'], name + ': room chips ' + str(chips))
    ok(await pg.locator('#bp-plan .pl-stage circle[data-v]').count() == 8, name + ': a handle on every corner')
    txt = await pg.inner_text('#bp-plan .pl-foot')
    ok('226.0 sq ft' in txt and '8 walls · 1 doors · 1 windows' in txt, name + ': totals ' + repr(txt[:120]))
    await pg.screenshot(path='/tmp/s76/%s-plan.png' % name.replace(' ', '_'))
    # tap a wall label → wall panel
    await pg.locator('#bp-plan g[data-w="0:0"]').click(); await pg.wait_for_timeout(300)
    ok(await pg.is_visible('#pl-len'), name + ': tapping a wall opens its size panel')
    ok(await pg.input_value('#pl-len') == "13' 1 1/2\"", name + ': wall 1 length %s' % await pg.input_value('#pl-len'))
    await pg.fill('#pl-len', '15 0'); await pg.click('#bp-plan [data-a=setlen]'); await pg.wait_for_timeout(200)
    L = await pg.evaluate("bpPlanEdit.stats(__bpPlan.plan.rooms[0]).rows[0].len / 0.0254")
    ok(abs(L - 180) < 0.01, name + ': Set length → 15\' 0" (%.2f in)' % L)
    closed = await pg.evaluate("bpPlanEdit.stats(__bpPlan.plan.rooms[0]).closed")
    ok(closed, name + ': the walls next to it followed (outline still closed)')
    await pg.screenshot(path='/tmp/s76/%s-wall.png' % name.replace(' ', '_'))
    await pg.click('#bp-plan [data-a=split]'); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("__bpPlan.plan.rooms[0].walls.length") == 5, name + ': Split makes two walls')
    await pg.click('#bp-plan [data-a=undo]'); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("__bpPlan.plan.rooms[0].walls.length") == 4, name + ': Undo puts it back')
    await pg.evaluate("__bpPlan.select(0, 2)"); await pg.wait_for_timeout(100)
    await pg.click('#bp-plan [data-a=rmwall]'); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("__bpPlan.plan.rooms[0].walls.length") == 3 and await pg.evaluate("__bpPlan.plan.rooms[0].ops.length") == 1, name + ': Remove takes the wall and its door out')
    ok('Outline is open' in await pg.inner_text('#bp-plan .pl-foot'), name + ': open outline is pointed out')
    await pg.click('#bp-plan [data-a=undo]'); await pg.wait_for_timeout(150)
    await pg.evaluate("__bpPlan.select(0, 0)"); await pg.wait_for_timeout(100)
    await pg.fill('#pl-h', '9 0'); await pg.click('#bp-plan [data-a=sethall]'); await pg.wait_for_timeout(150)
    hs = await pg.evaluate("__bpPlan.plan.rooms.flatMap(function(r){ return r.walls.map(function(w){ return Math.round(w.h / 0.0254); }); })")
    ok(set(hs) == {108}, name + ': All sets every wall to 9\' ' + str(hs))
    # drag a corner
    before = await pg.evaluate("__bpPlan.plan.rooms[1].pts[1].slice()")
    c = pg.locator('#bp-plan circle[data-v="1:1"]'); bb = await c.bounding_box()
    await pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); await pg.mouse.down()
    await pg.mouse.move(bb['x'] + 60, bb['y'] + 20, steps=6); await pg.mouse.up(); await pg.wait_for_timeout(150)
    after = await pg.evaluate("__bpPlan.plan.rooms[1].pts[1].slice()")
    ok(after[0] > before[0] + 0.1, name + ': dragging a corner moves it %s → %s' % (before, after))
    # walls tab
    await pg.click('#bp-plan [data-t=walls]'); await pg.wait_for_timeout(200)
    rows = await pg.locator('#bp-plan tr[data-w]').count()
    ok(rows == 8, name + ': walls table lists every wall (%d)' % rows)
    net = await pg.evaluate("(function(){ var s = bpPlanEdit.stats(__bpPlan.plan.rooms[0]); return [s.gross, s.net]; })()")
    ok(net[1] < net[0] - 2, name + ': net wall area takes out the door and window %s' % net)
    await pg.screenshot(path='/tmp/s76/%s-walls.png' % name.replace(' ', '_'))
    await pg.click('#bp-plan [data-t="3d"]'); await pg.wait_for_timeout(300)
    ok(await pg.locator('#bp-plan .pl-stage polygon').count() >= 10, name + ': 3D view draws the walls')
    await pg.screenshot(path='/tmp/s76/%s-3d.png' % name.replace(' ', '_'))
    await pg.click('#bp-plan [data-t=plan]'); await pg.wait_for_timeout(200)
    old = await pg.evaluate("pid => DB.photos.find(function(p){ return p.id === pid; }).src.length", pid)
    await pg.click('#bp-plan [data-a=save]'); await pg.wait_for_timeout(500)
    sv = await pg.evaluate("pid => { var p = DB.photos.find(function(x){ return x.id === pid; }); return [p.plan.rooms[0].walls[0].h, p.scan.areaSqFt, p.src.length, p.caption]; }", pid)
    ok(abs(sv[0] - 108 * 0.0254) < 0.001 and sv[2] != old and 'sq ft' in sv[3], name + ': Save keeps the edits and redraws the picture ' + str(sv[1]))
    # PDF
    pdf = await pg.evaluate("pid => { var d = bpPlanPdf(pid); return d.blob.slice(0, 5).text().then(function(h){ return [h, d.blob.size, d.pages, d.name]; }); }", pid)
    ok(pdf[0] == '%PDF-' and pdf[1] > 40000 and pdf[2] >= 2, name + ': PDF floor plan %s' % pdf)
    await pg.click('#bp-plan [data-a=pdf]'); await pg.wait_for_timeout(400)
    # materials → shopping list
    await pg.click('#bp-plan [data-a=mat]'); await pg.wait_for_timeout(300)
    mats = await pg.evaluate("[].map.call(document.querySelectorAll('#bp-pl-sheet [data-m]'), function(c){ return c.checked; })")
    ok(mats == [True, True, True, True, False, False], name + ': materials list (drywall off by default) ' + str(mats))
    await pg.screenshot(path='/tmp/s76/%s-materials.png' % name.replace(' ', '_'))
    await pg.click('#bp-pl-sheet [data-a=shop]'); await pg.wait_for_timeout(300)
    sh = await pg.evaluate("DB.shopping.map(function(x){ return [x.jobId, x.unit, x.qty, x.text]; })")
    ok(len(sh) == 4 and all(x[0] == 'j1' for x in sh) and sh[0][1] == 'sq ft' and sh[2][1] == 'gal', name + ': 4 items on the job\'s shopping list ' + str(sh[:2]))
    await pg.click('#bp-plan [data-a=mat]'); await pg.wait_for_timeout(200)
    await pg.click('#bp-pl-sheet [data-a=est]'); await pg.wait_for_timeout(200)
    await pg.click('#bp-pl-sheet [data-e=new]'); await pg.wait_for_timeout(200)
    est = await pg.evaluate("DB.estimates.map(function(e){ return [e.title, e.status, e.lineItems.length, e.client]; })")
    ok(est == [['Shedwick · Kitchen', 'Draft', 4, 'Ann Client']], name + ': new estimate with the quantities ' + str(est))
    await pg.evaluate("document.querySelector('#bp-plan [data-a=close]').click()"); await pg.wait_for_timeout(200)
    ok(not await pg.is_visible('#bp-plan'), name + ': editor closes')
    # outdoor from the iPhone (corner scan, no picture from the app)
    if scan:
        await pg.evaluate("openRoomDetail('r2')"); await pg.wait_for_timeout(500)
        await pg.click(host + ' .bp-sc-add'); await pg.wait_for_timeout(200)
        await pg.click('#bp-pl-sheet [data-k=outdoor]'); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("window.__posts.some(function(m){ return m.kind === 'cornerScan' && m.outdoor === true; })"), name + ': Outdoor asks the app for a corner walk')
        await pg.evaluate("g => bpNativeDone({ tool:'room', ok:true, mode:'outdoor', geom:g, areaSqFt:215.3, perimeter:\"59' 0\\\"\", perimeterFt:59, walls:[], wallCount:4, doors:0, windows:0 })", CORNERS); await pg.wait_for_timeout(1200)
        op = await pg.evaluate("(DB.photos.find(function(p){ return p.roomId === 'r2'; }) || {})")
        ok(op.get('plan', {}).get('kind') == 'outdoor' and (op.get('src') or '').startswith('data:image/jpeg'), name + ': outdoor plan saved in Deck with a drawn picture')
        mk = await pg.evaluate("bpPlanMaterials(DB.photos.find(function(p){ return p.roomId === 'r2'; }).plan).map(function(m){ return [m.key, m.qty, m.unit]; })")
        ok([m[0] for m in mk] == ['surf', 'edge', 'conc'] and mk[0][1] == 237 and mk[1][1] == 63, name + ': outdoor materials ' + str(mk))
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()

LEDGER = """
DB.jobs.push({id:'rp1',name:'N. Peach St',rental:true,address:'1536 N Peach St',status:'Active'});
DB.rooms.push({id:'ru2',jobId:'rp1',unit:true,name:'#2',rent:1700,dueDay:1,tenant:{name:'Delia Avery',moveIn:'2026-11-09'},lease:{start:'2026-11-09'},rentPays:[{id:'p1',month:'2026-11',amount:3400,date:'2026-11-10',method:'Zelle'},{id:'p2',month:'2026-12',amount:1700,date:'2026-12-10',method:'Check'}]});
DB.rooms.push({id:'ru3',jobId:'rp1',unit:true,name:'#3',rent:1000,dueDay:1,rentPays:[{id:'p3',month:'2026-10',amount:900,date:'2026-10-02',method:'Cash'}]});
DB.rooms.push({id:'rk',jobId:'rp1',name:'Kitchen'});
DB.punchlist = (DB.punchlist||[]).concat([{id:'k1',roomId:'rk',jobId:'rp1',text:'Faucet',value:180,created:'2026-12-04T10:00:00Z'},{id:'k2',roomId:'ru2',jobId:'rp1',text:'Outlet',value:60,created:'2026-12-05T10:00:00Z'}]);
"""
async def ledger(b, name, url):
    print('\n' + name)
    ctx = await b.new_context(viewport={'width': 1280, 'height': 900} if 'desktop' in url else {'width': 390, 'height': 844})
    pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(3500)
    await pg.evaluate("document.getElementById('bp-lock') && document.getElementById('bp-lock').remove();" + LEDGER)
    L = await pg.evaluate("""(() => { var p = DB.jobs.find(function(j){ return j.id === 'rp1'; }), L = bpRentDocsData.ledgerData(p, '2026-12');
      return { units: L.units.map(function(x){ return [x.u.name, x.allPays.map(function(r){ return r.amount; }), x.toDate, x.rep.length]; }), noUnit: L.noUnit.length }; })()""")
    u2 = [u for u in L['units'] if u[0] == '#2'][0]; u3 = [u for u in L['units'] if u[0] == '#3'][0]
    ok(u2[1] == [3400, 1700] and u2[2] == 5100, name + ': December ledger lists every payment for #2 (Nov + Dec) ' + str(u2))
    ok(u3[1] == [900], name + ': a unit with no tenant still shows its payments ' + str(u3))
    # repairs: the kitchen repair is on the property but not in a unit — pick it, it needs a unit
    items = await pg.evaluate("""(() => { var p = DB.jobs.find(function(j){ return j.id === 'rp1'; });
      DB.punchlist.forEach(function(r){ if (r.id === 'k1' || r.id === 'k2') r.ownerLedger = '2026-12'; });
      var L = bpRentDocsData.ledgerData(p, '2026-12'); return [L.exp.map(function(x){ return [x.id, x.unit]; }), L.noUnit.length]; })()""")
    ok(len(items[0]) == 2 and ['k2', 'ru2'] in items[0], name + ': repairs from any space count; one logged in #2 is tied to #2 ' + str(items))
    ok(items[1] == 1, name + ': the kitchen repair waits for a unit')
    await pg.evaluate("DB.punchlist.find(function(r){ return r.id === 'k1'; }).ledgerUnit = 'ru3'")
    r = await pg.evaluate("""(() => { var p = DB.jobs.find(function(j){ return j.id === 'rp1'; }), L = bpRentDocsData.ledgerData(p, '2026-12');
      var d = bpRentDocsData.ledgerPdf(p, '2026-12'); return [L.units.map(function(x){ return [x.u.name, x.repSum]; }), L.noUnit.length, d.pages, d.blob.size]; })()""")
    ok(['#3', 180] in r[0] and ['#2', 60] in r[0] and r[1] == 0, name + ': repairs show under their units ' + str(r[0]))
    ok(r[2] >= 1 and r[3] > 20000, name + ': owner ledger PDF builds (%d pages)' % r[2])
    # v6.9.78: spaces belong to a unit or the building; shared repairs show once, as Building
    await pg.evaluate("""DB.rooms.push({id:'rb',jobId:'rp1',name:'Basement'}); DB.rooms.find(function(r){ return r.id === 'rk'; }).unitId = 'ru3';
      DB.punchlist.find(function(r){ return r.id === 'k1'; }).ledgerUnit = '';
      DB.punchlist.push({id:'b1',roomId:'rb',jobId:'rp1',text:'Sump pump',value:400,created:'2026-12-06T10:00:00Z',ownerLedger:'2026-12'});""")
    r2 = await pg.evaluate("""(() => { var p = DB.jobs.find(function(j){ return j.id === 'rp1'; }); DB.rooms.find(function(r){ return r.id === 'rb'; }).unitId = 'building';
      var L = bpRentDocsData.ledgerData(p, '2026-12'); var d = bpRentDocsData.ledgerPdf(p, '2026-12');
      return [L.units.map(function(x){ return [x.u.name, x.repSum]; }), L.buildingSum, L.noUnit.length, L.spent, d.blob.size > 20000]; })()""")
    ok(['#3', 180] in r2[0] and r2[1] == 400 and r2[2] == 0 and r2[3] == 640 and r2[4], name + ': space→unit sets its repairs; Building line counts in the total ' + str(r2))
    host = '#modal-room-detail' if 'desktop' in url else '#s-room-detail'
    await pg.evaluate("openRoomDetail('rk')"); await pg.wait_for_timeout(700)
    chips = await pg.evaluate("[].map.call(document.querySelectorAll('%s #rd-sp-unit [data-su]'), function(b){ return [b.textContent, b.style.background.indexOf('rgb(10, 132, 255)') >= 0 || b.style.background === '#0A84FF' || /--hot/.test(b.style.background)]; })" % host)
    ok([c[0] for c in chips] == ['#2', '#3', 'Building'] and chips[1][1], name + ': space shows Belongs to #2 · #3 · Building (#3 picked) ' + str(chips))
    await pg.click(host + ' #rd-sp-unit [data-su=building]'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("DB.rooms.find(function(r){ return r.id === 'rk'; }).unitId") == 'building', name + ': tapping Building moves the space to the building')
    await pg.screenshot(path='/tmp/s76/%s-space-unit.png' % name.replace(' ', '_'))
    await pg.evaluate("window.bpRentOpen && window.bpRentOpen()"); await pg.wait_for_timeout(300)
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()

async def main():
    os.makedirs('/tmp/s76', exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
            await scanner(b, 'Beta iPhone', 'beta/index.html', True, **phone)
            await scanner(b, 'Beta Mac', 'beta/desktop.html', False, viewport={'width': 1280, 'height': 900})
            for n, u in [('Live iPhone', 'index.html'), ('Live Mac', 'desktop.html'), ('Beta iPhone', 'beta/index.html'), ('Beta Mac', 'beta/desktop.html')]:
                await ledger(b, n + ' ledger', u)
            await b.close()
    finally: srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails)))
    for f in fails: print('  - ' + f)
    sys.exit(1 if fails else 0)
asyncio.run(main())
