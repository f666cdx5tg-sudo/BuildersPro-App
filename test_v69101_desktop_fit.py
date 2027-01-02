"""v6.9.101 — Command Center follows the window: Rentals beside the menu, no dead clicks, nothing off the right side. Live + beta."""
import subprocess, time, asyncio, os
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9101
SCR = os.environ.get('BP_SHOTS', '/tmp/sh101'); os.makedirs(SCR, exist_ok=True)
SEED = """window.__bpDbIn=1;
DB.jobs.push({id:'rp1',name:'N. Maple St',rental:true,address:'1236 N. Maple St',client:'Sam Owner'},{id:'rp2',name:'Westwood',rental:true,address:'12 Westwood Ave'},{id:'rp3',name:'Third',rental:true,address:'3 Test St'});
['rp1','rp2','rp3'].forEach((p,i)=>DB.rooms.push({id:'u'+i,jobId:p,unit:true,name:'Unit '+(i+1),rent:1700,dueDay:1,tenant:{name:'Tenant '+i,moveIn:'2026-11-09'},lease:{start:'2026-11-09'},rentPays:[{id:'p'+i,month:'2026-11',amount:1700,date:'2026-11-10'}],inventory:[{id:'k'+i,kind:'appliance',name:'Fridge'}]}));
DB.prospects=[{id:'a',address:'1 Test St',city:'Philadelphia',state:'PA',zip:'19121',asking:99000,status:'Looking',created:'2026-12-01T10:00:00Z',updatedAt:'2026-12-01T10:00:00Z'}]; 1"""
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1; print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
RECT = "(q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})"
async def run(b, name, url, w, h, zoom=None):
    n = '%s %dx%d%s' % (name, w, h, ' text %s' % zoom if zoom else ''); ctx = await b.new_context(viewport={'width': w, 'height': h}); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def route(r): await (r.continue_() if r.request.url.startswith('http://localhost:%d/' % PORT) else r.abort())
    await pg.route('**/*', route); await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4000)
    J = pg.evaluate; await J("document.getElementById('bp-lock')?.remove();" + SEED)
    if zoom: await J("z=>{document.body.style.zoom=z;window.dispatchEvent(new Event('resize'))}", zoom); await pg.wait_for_timeout(400)
    async def shot(k): await pg.screenshot(path=os.path.join(SCR, n.replace(' ', '_') + '_' + k + '.png'))
    async def nav(t):
        if w <= 980:
            await pg.click('#bp-menu-all'); await pg.wait_for_timeout(100)
        await pg.locator('aside.sidebar .ni', has_text=t).first.click(timeout=3000); await pg.wait_for_timeout(350)
    await nav('Rentals'); await shot('rentals')
    r = await J(RECT + "('#bp-rent')"); s = await J(RECT + "('aside.sidebar')")
    if w > 980:
        ok(abs(r[0] - s[2]) <= 2 and abs(r[1] - s[1]) <= 2 and abs(r[2] - w) <= 2 and abs(r[3] - h) <= 2, n + ': Rentals fills the space beside the menu %s %s' % (r, s))
        ok(await J("[...document.querySelectorAll('aside.sidebar .ni.active')].map(e=>e.innerText.trim()).join()") == 'Rentals', n + ': Rentals is lit in the menu')
    else: ok(r[0] == 0 and r[2] == w, n + ': narrow window keeps Rentals full size')
    if w >= 2000: ok(await J("new Set([...document.querySelectorAll('#bp-rent .rt-g')].map(e=>Math.round(e.getBoundingClientRect().left))).size") == 3, n + ': three properties, three columns')
    ok(await J("(b=>b.scrollWidth<=b.clientWidth+1)(document.querySelector('#bp-rent .rt-body'))"), n + ': Rentals has nothing off the side')
    await pg.click('#bp-rent [data-u=u0]'); await pg.wait_for_timeout(200); await shot('unit')
    ok(await J("[...document.querySelectorAll('#bp-rent .rt-g')].every(g=>{const h=g.querySelector('.rt-h');return !h||!!g.querySelector('.rt-card')}) && document.querySelectorAll('#bp-rent .rt-h').length>3"), n + ': each heading stays with its card')
    await pg.click('#bp-rent [data-a=lease] >> nth=0'); ok(await pg.locator('.rt-sh').count() == 1, n + ': lease form opens'); await pg.click('.rt-sh .bp20-no')
    if w > 980:
        await nav('Jobs'); ok(await pg.locator('#bp-rent').count() == 0 and await J("document.getElementById('view-jobs').classList.contains('active')"), n + ': one click on Jobs leaves Rentals')
        ok(await J("document.querySelectorAll('aside.sidebar .ni.active').length") == 1, n + ': one menu item lit')
        await nav('Rentals')
    await pg.click('#bp-rent [data-a=back]') if await J("document.querySelector('#bp-rent [data-a=back]').style.visibility=='visible'") else None
    await pg.click('#bp-rent [data-a=close]'); ok(await J("document.querySelectorAll('aside.sidebar .ni.active').length") == 1, n + ': closing Rentals lights the page behind it')
    await nav('Phone book'); ok(await J("document.getElementById('view-contacts').classList.contains('active')"), n + ': last pages in the menu can be reached')
    ok(await J("[...document.querySelectorAll('.topbar button')].filter(e=>e.offsetWidth).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1})"), n + ': every top button is inside the window')
    await nav('Property Scout'); await shot('scout'); ok(await J("(b=>b.scrollWidth<=b.clientWidth+1)(document.querySelector('#bp-scout .sc-body'))"), n + ': Scout fits')
    await shot('end'); ok(not errs, n + ': no page errors ' + str(errs[:2])); await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(); L = ('Live', 'desktop.html'); B = ('Beta', 'beta/desktop.html')
            res = await asyncio.gather(run(b, *L, 5120, 1300), run(b, *L, 2560, 1300), run(b, *L, 1440, 900), run(b, *L, 1440, 900, '1.25'), return_exceptions=True)
            res += await asyncio.gather(run(b, *L, 1048, 660), run(b, *L, 800, 700), run(b, *L, 560, 700), run(b, *B, 1440, 900), return_exceptions=True)
            for e in res: ok(e is None, 'run finished ' + str(e or '')[:300])
            await b.close()
    finally: srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
