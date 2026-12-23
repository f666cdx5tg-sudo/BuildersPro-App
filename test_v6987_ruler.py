"""v6.9.87 — Ruler: camera ruler from a space (iPhone + iPad), ruler on saved scans (snap, square, save, reopen,
delete, zoom), older picture-only scans (set the size once), menu Measure and menu scans unchanged.
Run from repo root: python3 test_v6987_ruler.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, math
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 8987; SHOTS = '/tmp/s87'; os.makedirs(SHOTS, exist_ok=True)
BLOCK = ('open-meteo', 'nominatim', 'bigdatacloud', 'ipapi', 'ipwho', 'api.github', 'apple-cloudkit', 'googleapis', 'gstatic', 'supabase')
IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1 BuildersProShell'
SHELL = ("window.BPShell={version:'t',caps:{ai:true,measure:true,lidar:true,roomScan:true,roomView3D:true,roomGeom:true}};window.__posts=[];"
         "window.webkit={messageHandlers:{bp:{postMessage:function(m){window.__posts.push(m)}}}};")
SEED = """() => { var t = new Date().toISOString();
 DB.jobs = [{ id:'j1', name:'Shedwick', client:'A', address:'1 St', status:'Active', updatedAt:t }];
 DB.rooms = [{ id:'r1', jobId:'j1', name:'Kitchen', type:'Kitchen', updatedAt:t }, { id:'r2', jobId:'j1', name:'Bath', type:'Bathroom', updatedAt:t }];
 DB.punchlist = []; DB.photos = []; try { saveDB(); } catch(e){ try { save(); } catch(e2){} } }"""
IMG = """t => { var c = document.createElement('canvas'); c.width = 1600; c.height = 1800; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0,0,1600,1800);
  g.lineWidth = 16; g.strokeRect(170, 527, 1260, 945); g.fillStyle = '#000'; g.font = '40px sans-serif'; g.fillText(t, 60, 80); return c.toDataURL('image/jpeg', .8); }"""
A = math.radians(20)   # RoomPlan hands back rooms at any angle: a 4 x 3 m room turned 20 degrees
def rot(p): return [round(p[0] * math.cos(A) - p[1] * math.sin(A), 3), round(p[0] * math.sin(A) + p[1] * math.cos(A), 3)]
def s(a, b, h=2.44): return {'a': rot(a), 'b': rot(b), 'h': h, 'sill': 0}
GEOM = {'v': 1, 'kind': 'room', 'rooms': [{'name': '', 'walls': [s([0, 0], [4, 0]), s([4, 0], [4, 3]), s([4, 3], [0, 3]), s([0, 3], [0, 0])],
        'doors': [s([1, 3], [1.9, 3])], 'windows': [s([1.5, 0], [2.5, 0])], 'openings': [], 'floor': []}]}
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
def scan(img, geom=None):
    r = {'tool': 'room', 'ok': True, 'image': img, 'areaSqFt': 129.2, 'ceiling': "8' 0\"", 'perimeter': "45' 11\"", 'perimeterFt': 45.9, 'wallCount': 4, 'doors': 1, 'windows': 1,
         'walls': ["13' 1 1/2\"", "9' 10 1/8\"", "13' 1 1/2\"", "9' 10 1/8\""], 'usdz': 'a.usdz'}
    if geom: r['geom'] = geom
    return r
async def run(b, name, url, zoom=None, **kw):
    print('\n' + name); mac = 'desktop' in url; tag = name.replace(' ', '_')
    ctx = await b.new_context(**kw); await ctx.add_init_script(SHELL); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4000)
    await pg.evaluate("document.getElementById('bp-lock')?.remove()"); await pg.evaluate(SEED); await pg.evaluate("try { bpSetActiveJob('j1') } catch(e){}")
    if zoom: await pg.evaluate("z => { document.body.style.zoom = z }", str(zoom))
    host = '#modal-room-detail' if mac else '#s-room-detail'
    img = await pg.evaluate(IMG, 'plan'); shot = await pg.evaluate(IMG, 'camera')
    async def drag(a, c):
        bx = await pg.locator('#bp-ruler .s').bounding_box(); x, y = bx['x'], bx['y']
        await pg.mouse.move(x + a[0], y + a[1]); await pg.mouse.down(); await pg.mouse.move(x + c[0], y + c[1], steps=8); await pg.mouse.up(); await pg.wait_for_timeout(80)
    scr = lambda p: pg.evaluate("p => __bpRuler.screen(p)", p)
    ends = lambda: pg.evaluate("__bpRuler.ends"); read = lambda: pg.inner_text('#bp-ruler .rd b')
    near = lambda p, q: math.hypot(p[0] - q[0], p[1] - q[1]) < 0.002
    # camera ruler
    await pg.evaluate("openRoomDetail('r1')"); await pg.wait_for_timeout(700)
    ok(await pg.is_visible(host + ' .bp-rl-add'), name + ': Ruler button beside Scan')
    a, c = await pg.locator(host + ' .bp-rl-add').bounding_box(), await pg.locator(host + ' .bp-sc-add').bounding_box()
    ok(a['x'] + a['width'] <= c['x'] and abs(a['y'] - c['y']) < 3, name + ': the two buttons sit in one row, no overlap')
    await pg.click(host + ' .bp-rl-add')
    ok(await pg.evaluate("__posts.some(m => m.kind === 'measure')"), name + ': Ruler opens the camera tape')
    await pg.evaluate("i => bpNativeDone({ tool:'measure', ok:true, image:i, lengths:['3\\' 3 3/8\"','8\\' 0\"'], inches:[39.4,96] })", shot); await pg.wait_for_timeout(600)
    ph = await pg.evaluate("DB.photos.map(p => [p.roomId, p.jobId, p.tags[0], p.measure && p.measure.lengths.length])")
    ok(ph == [['r1', 'j1', 'Measure', 2]] and not await pg.evaluate("!!document.getElementById('bp-tool-save')"), name + ': lengths saved straight into Kitchen ' + str(ph))
    ok(await pg.locator(host + ' .bp-rl-row').count() == 1 and '2 lengths' in await pg.inner_text(host + ' .bp-rl-list'), name + ': listed under Measurements')
    # new scan keeps its walls
    await pg.click(host + ' .bp-sc-add'); await pg.evaluate("r => bpNativeDone(r)", scan(img, GEOM)); await pg.wait_for_timeout(800)
    pid = await pg.evaluate("DB.photos.find(p => p.scan).id")
    ok(await pg.evaluate("DB.photos.find(p => p.scan).scan.geom.rooms[0].walls.length") == 4, name + ': a new scan keeps its wall positions')
    a, c = await pg.locator(host + ' .bp-rl-add').bounding_box(), await pg.locator(host + ' .bp-sc-add').bounding_box()
    ok(abs(a['y'] - c['y']) < 3 and c['x'] + c['width'] <= pg.viewport_size['width'], name + ': buttons still in one row once a scan is listed')
    await pg.click(host + ' .bp-sc-row'); await pg.wait_for_timeout(400); await pg.screenshot(path=SHOTS + '/%s-viewer.png' % tag)
    await pg.click('#bp-scanv .bp-rl-open'); await pg.wait_for_timeout(400)
    ok(await read() == "9' 10 1/8\"", name + ': opens straight across the room, 9\' 10 1/8" (%s)' % await read())
    w = await scr(rot([0, 0])), await scr(rot([4, 0]))
    ok(abs(w[0][1] - w[1][1]) < 1, name + ': a crooked scan is shown square')
    # snap to the window edge and a corner
    e = await ends(); await drag(await scr(e[0]), [(await scr(rot([2.5, 0])))[0] + 5, (await scr(rot([2.5, 0])))[1] + 6])
    e = await ends(); await drag(await scr(e[1]), [(await scr(rot([4, 3])))[0] - 6, (await scr(rot([4, 3])))[1] - 4]); e = await ends()
    ok(near(e[0], rot([2.5, 0])) and near(e[1], rot([4, 3])), name + ': ends snap to the window edge and the corner')
    want = await pg.evaluate("bpRulerMath.fi(Math.hypot(1.5, 3))")
    ok(await read() == want and 'Window edge to corner' in await pg.inner_text('#bp-ruler .rd'), name + ': reads %s, window edge to corner' % want)
    # square across, ending on the wall
    t = await scr(rot([2.5, 3])); await drag(await scr(e[1]), [t[0] + 5, t[1] + 5]); e = await ends()
    ok(near(e[1], rot([2.5, 3])), name + ': squares up and stops on the far wall ' + str(e[1]))
    t = await scr(rot([2.5, 1.7])); await drag(await scr(e[1]), [t[0] + 4, t[1]])
    ok(abs(await pg.evaluate("__bpRuler.meters") - 1.7) < 0.03, name + ': stands square in the open floor')
    await pg.fill('#bp-rl-name', 'Window <b>to island'); await pg.click('#bp-ruler [data-a=save]'); await pg.wait_for_timeout(400)
    sv = await pg.evaluate("DB.photos.find(p => p.scan).scan.rulers")
    ok(len(sv) == 1 and abs(sv[0]['m'] - 1.7) < 0.03 and sv[0]['name'] == 'Window <b>to island', name + ': saved on the scan')
    await pg.screenshot(path=SHOTS + '/%s-ruler.png' % tag)
    ok('saved' in await pg.inner_text('#bp-ruler .msg'), name + ': says it saved, on this screen')
    if mac:
        dots = await pg.evaluate("""() => { var b = document.querySelector('#bp-ruler .go').getBoundingClientRect(); return [0.02, 0.5, 0.98].every(x => document.elementFromPoint(b.left + b.width * x, b.top + b.height / 2).closest('#bp-ruler .go')); }""")
        ok(dots, name + ': nothing covers Save')
    await pg.click('#bp-ruler [data-a=save]'); ok(await pg.evaluate("DB.photos.find(p => p.scan).scan.rulers.length") == 1, name + ': Save again updates it, no double')
    await pg.click('#bp-ruler [data-a=new]'); ok(await read() == "9' 10 1/8\"", name + ': New starts another')
    # move the plan, zoom
    m0 = await scr(rot([0, 0])); await drag([m0[0] + 50, m0[1] + 60], [m0[0] + 90, m0[1] + 85]); m1 = await scr(rot([0, 0]))
    ok(abs(m1[0] - m0[0] - 40) < 2 and abs(m1[1] - m0[1] - 25) < 2, name + ': dragging the plan moves it 1:1')
    L = await pg.evaluate("__bpRuler.meters"); await pg.mouse.wheel(0, -300); await pg.wait_for_timeout(80); m2 = await scr(rot([4, 0])); m3 = await scr(rot([0, 0]))
    ok(m2[0] - m3[0] > (w[1][0] - w[0][0]) * 1.05 and await pg.evaluate("__bpRuler.meters") == L, name + ': zoom makes it bigger, the length stays')
    await pg.click('#bp-ruler [data-a=fit]')
    await pg.click('#bp-ruler [data-a=x]'); await pg.evaluate("document.getElementById('bp-scanv').remove()"); await pg.wait_for_timeout(300)
    # from the space: open again, delete
    ok(await pg.locator(host + ' .bp-rl-row').count() == 2 and 'Window <b>to island' in await pg.inner_text(host + ' .bp-rl-list'), name + ': both measurements listed in the space')
    await pg.locator(host + ' #bp-scan-sec').scroll_into_view_if_needed(); await pg.screenshot(path=SHOTS + '/%s-space.png' % tag)
    await pg.click(host + ' .bp-rl-row[data-m]:not([data-m=""])'); await pg.wait_for_timeout(300)
    ok(await pg.input_value('#bp-rl-name') == 'Window <b>to island', name + ': tapping it opens it on the scan')
    await pg.click('#bp-ruler [data-a=del]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("DB.photos.find(p => p.scan).scan.rulers.length") == 0, name + ': Delete removes it'); await pg.click('#bp-ruler [data-a=x]'); await pg.wait_for_timeout(200)
    ok(await pg.locator(host + ' .bp-rl-row').count() == 1, name + ': and it leaves the list')
    # older scan: picture only
    await pg.evaluate("([i, r]) => { DB.photos = [{ id:'old', src:i, jobId:'j1', roomId:'r1', date:new Date().toISOString(), tags:['Room scan'], scan:{ areaSqFt:129.2, walls:r.walls, doors:1, windows:1 } }]; bpScanView('old'); }", [img, scan(img)])
    await pg.wait_for_timeout(300); await pg.click('#bp-scanv .bp-rl-open'); await pg.wait_for_timeout(400)
    ok(await pg.locator('#bp-ruler .rd').count() == 0 and await pg.locator('#bp-ruler .c button').count() == 2, name + ': an older scan shows no number until its size is set')
    e = await ends(); await drag(await scr(e[0]), await scr([170, 1472])); e = await ends(); await drag(await scr(e[1]), await scr([1430, 1472]))
    await pg.screenshot(path=SHOTS + '/%s-old.png' % tag); await pg.locator('#bp-ruler .c button').first.click(); await pg.wait_for_timeout(300)
    ok(await read() == "13' 1 1/2\"", name + ': size set from the 13\' 1 1/2" wall')
    e = await ends(); await drag(await scr(e[0]), await scr([170, 527])); e = await ends(); await drag(await scr(e[1]), await scr([170, 1472])); m = await pg.evaluate("__bpRuler.meters")
    ok(abs(m - 3.0) < 0.06, name + ': the other wall then reads %.3f m (3.000)' % m)
    await pg.evaluate("document.getElementById('bp-ruler').remove(); document.getElementById('bp-scanv').remove()")
    # menu Measure / menu scan
    if not mac:
        await pg.click(host + ' .bp-rl-add'); await pg.evaluate("bpMeasureOpen()"); await pg.evaluate("i => bpNativeDone({ tool:'measure', ok:true, image:i, lengths:['1\\' 0\"'] })", shot)
        ok(await pg.evaluate("!!document.getElementById('bp-tool-save')"), name + ': Measure from the menu still asks where to save'); await pg.evaluate("document.getElementById('bp-tool-save').remove()")
        await pg.evaluate("r => bpNativeDone(r)", scan(img + '#', GEOM)); await pg.evaluate("bpToolSave()"); await pg.wait_for_timeout(200)
        ok(await pg.evaluate("DB.photos.some(p => p.scan && p.scan.geom)"), name + ': a scan from the menu keeps its walls too')
    ok(not errs, name + ': no script errors ' + str(errs[:2])); await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path=os.environ.get('CHROME') or None)
            await run(b, 'iPhone field app', 'index.html', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
            await run(b, 'iPhone large text', 'index.html', zoom=1.25, viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
            await run(b, 'iPad Command Center', 'desktop.html', viewport={'width': 1180, 'height': 820}, user_agent=IPAD, has_touch=True)
            await b.close()
    finally: srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails))); sys.exit(1 if fails else 0)
asyncio.run(main())
