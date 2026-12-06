"""v6.9.69 — Property Scout checklist takes many photos at once.
Each check row has a camera button (camera only, one shot) and a library button (pick many).
Picked photos are added one at a time, shrunk, saved on the check; the row shows them all. Run from repo root."""
import subprocess, time, asyncio, sys, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9069
SCR = os.environ.get('BP_SHOTS', '/tmp')
PICS = [os.path.join(SCR, 'p%d.jpg' % i) for i in range(4)]
from PIL import Image
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
for i, c in enumerate([(200,40,40),(40,200,40),(40,40,200),(200,200,40)]): Image.new('RGB', (1600, 1200), c).save(PICS[i])
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, name, url, **kw):
    print('\n' + name)
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(min(5000, BP_BOOT_MS))
    ok(await pg.evaluate("APP_VERSION") == CUR_VERSION, name + ': version 6.9.69')
    await pg.evaluate("document.getElementById('bp-lock')?.remove(); bpScoutOpen(); 1"); await pg.wait_for_timeout(200)
    await pg.evaluate("bpScoutAdd('12 Test St, Philadelphia, PA 19121')"); await pg.wait_for_timeout(800)
    pid = await pg.evaluate("DB.prospects[DB.prospects.length-1].id")
    await pg.evaluate("bpScoutOpen(%r)" % pid); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!!document.querySelector('[data-cam=electrical]') && !!document.querySelector('[data-lib=electrical]')"), name + ': camera + library buttons on a check')
    async with pg.expect_file_chooser() as fc:
        await pg.click('[data-lib=electrical]')
    ch = await fc.value
    ok(ch.is_multiple(), name + ': library lets you pick many')
    await ch.set_files(PICS); await pg.wait_for_timeout(2500)
    n = await pg.evaluate("DB.prospects.find(function(x){return x.id===%r;}).checks.electrical.photos.length" % pid)
    ok(n == 4, name + ': 4 photos saved on Electrical (' + str(n) + ')')
    w = await pg.evaluate("(function(){ var s = DB.prospects.find(function(x){return x.id===%r;}).checks.electrical.photos[0]; return s.slice(0, 15); })()" % pid)
    ok(w == 'data:image/jpeg', name + ': saved as small JPEG')
    ok(await pg.evaluate("document.querySelectorAll('[data-pic^=\"electrical|\"]').length") == 4, name + ': row shows all 4')
    async with pg.expect_file_chooser() as fc2:
        await pg.click('[data-cam=electrical]')
    c2 = await fc2.value
    ok(not c2.is_multiple() and await c2.element.get_attribute('capture') == 'environment', name + ': camera button opens the camera')
    await c2.set_files(PICS[:1]); await pg.wait_for_timeout(1200)
    ok(await pg.evaluate("DB.prospects.find(function(x){return x.id===%r;}).checks.electrical.photos.length" % pid) == 5, name + ': camera shot adds to the same check (5)')
    pg.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.click('[data-pic="electrical|0"]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("DB.prospects.find(function(x){return x.id===%r;}).checks.electrical.photos.length" % pid) == 4, name + ': tap a photo to remove it (4)')
    over = await pg.evaluate("""(function(){ var r = document.querySelector('[data-lib=electrical]').getBoundingClientRect(); return r.right <= window.innerWidth && r.width >= 34; })()""")
    ok(over, name + ': buttons fit on screen')
    await pg.locator('[data-lib=electrical]').scroll_into_view_if_needed()
    await pg.screenshot(path=os.path.join(SCR, name.split()[0] + '-scout-photos.png'))
    ok(not errs, name + ': no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            await run(b, 'iPhone field app', 'index.html', viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True)
            await run(b, 'Mac Command Center', 'desktop.html', viewport={'width': 1440, 'height': 900})
            await b.close()
    finally: srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails))); sys.exit(1 if fails else 0)
asyncio.run(main())
