"""v8.3 — readable in direct sun (Stanley, Jan 2 2027: "this is a field app ... for field conditions").
Made-up data, live and beta, light and dark, phone and Mac, every main screen and every form.
The contrast of each word is measured on the real pixels behind it: 4.5 to 1 or better. Panels are solid, with no picture, gradient or blur behind words."""
import asyncio, io, os, re, subprocess, sys, time
from PIL import Image
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)); PORT = 8183; BASE = 'http://localhost:%d/' % PORT
SEED = re.search(r'SEED = r"""(.*?)"""', open(os.path.join(ROOT, 'test_v81_glass.py')).read(), re.S).group(1)
LIST = r"""()=>{const out=[],w=document.createTreeWalker(document.body,4);let n;
const top=(e,x,y)=>{const h=document.elementFromPoint(x,y);return h&&(h===e||e.contains(h)||h.contains(e))};
while(n=w.nextNode()){const x=n.nodeValue.trim();if(!x)continue;const e=n.parentElement;if(/SCRIPT|STYLE|OPTION|NOSCRIPT/.test(e.nodeName)||e.closest('svg'))continue;const g=document.createRange();g.selectNodeContents(n);const r=g.getBoundingClientRect();if(r.width<3||r.height<5)continue;const Y=r.top+r.height/2;if(r.left<0||r.right>innerWidth||r.top<0||r.bottom>innerHeight)continue;
if(![r.left+1,r.left+r.width/2,r.right-1].every(X=>top(e,X,Y)&&top(e,X,r.top+1)&&top(e,X,r.bottom-1)))continue;const c=getComputedStyle(e);if(c.visibility=='hidden'||e.closest(':disabled'))continue;let o=1;for(let p=e;p;p=p.parentElement)o*=+getComputedStyle(p).opacity;if(o<.05)continue;
const clip=c.webkitBackgroundClip=='text'||c.backgroundClip=='text';out.push({t:x.slice(0,30),c:clip?c.backgroundImage:(c.webkitTextFillColor||c.color),o,b:[r.left,r.top,r.right,r.bottom]})}return out}"""
HIDE = "*:not(#_a):not(#_b):not(#_c),*:not(#_a)::placeholder{color:transparent !important;-webkit-text-fill-color:transparent !important;text-shadow:none !important;box-shadow:none !important;transition:none !important;caret-color:transparent !important}[data-clipd]:not(#_a):not(#_b):not(#_c){background:none !important}"
BLUR = r"""()=>[...document.querySelectorAll('.card,.kpi,.bp-area-box,.job-card,.rt-card,.topbar,.sidebar,.detail-header,.sheet,.modal')].filter(e=>e.offsetParent).filter(e=>{const c=getComputedStyle(e);return (c.backdropFilter||c.webkitBackdropFilter||'none')!='none'}).length"""
PHONE = [('home', "showScreen('s-home')"), ('jobs', "showScreen('s-jobs')"), ('job', "openJobDetail('j1')"), ('spaces', "showScreen('s-rooms')"), ('space', "openRoomDetail('r1')"), ('punch', "showScreen('s-punch')"), ('photos', "showScreen('s-photos')"), ('money', "showScreen('s-finance')"), ('invoices', "setFinanceTab('invoices')"), ('calendar', "showScreen('s-calendar')"), ('time', "showScreen('s-time')"), ('scout', "bpScoutOpen()"), ('rentals', "bpRentOpen()")]
DESK = [(v, "showView('%s')" % v) for v in 'dashboard jobs rooms punchlist photos finance calendar documents estimates eod contacts time'.split()]
bad = []; n = 0; words = 0
def ok(c, t):
    global n; n += 1
    if not c: bad.append(t); print('  FAIL', t)
def L(c):
    f = lambda v: v / 255 / 12.92 if v / 255 <= .03928 else ((v / 255 + .055) / 1.055) ** 2.4
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2])
def R(a, b): a, b = L(a), L(b); return (max(a, b) + .05) / (min(a, b) + .05)
async def weak(p, w, h):
    global words
    T = await p.evaluate(LIST); await p.evaluate("css=>{document.querySelectorAll('*').forEach(e=>{const c=getComputedStyle(e);if((c.webkitBackgroundClip||c.backgroundClip)=='text')e.dataset.clipd=1});const s=document.createElement('style');s.id='zz-hide';s.textContent=css;document.head.append(s)}", HIDE); await p.wait_for_timeout(120)
    bg = Image.open(io.BytesIO(await p.screenshot())).convert('RGB'); await p.evaluate("document.getElementById('zz-hide').remove();document.querySelectorAll('[data-clipd]').forEach(e=>delete e.dataset.clipd)"); out = []
    for t in T:
        x0, y0, x1, y1 = t['b']; rs = []
        for i in range(1, 8):
            for j in range(1, 4):
                q = bg.getpixel((min(w - 1, int(x0 + (x1 - x0) * i / 8)), min(h - 1, int(y0 + (y1 - y0) * j / 4))))
                for m in re.findall(r'rgba?\([^)]*\)', t['c']):
                    c = [float(v) for v in re.findall(r'[\d.]+', m)]; a = (c[3] if len(c) > 3 else 1) * t['o']; rs.append(R([c[k] * a + q[k] * (1 - a) for k in range(3)], q))
        if rs: rs.sort(); words += 1; r = rs[len(rs) // 10]; r < 4.5 and out.append('"%s" %.1f %s' % (t['t'], r, t['c'][:40]))
    return out
async def one(b, url, w, h, touch, steps, theme):
    c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); p = await c.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)[:160])); tag = '%s %s ' % (url, theme)
    async def r(x): await (x.continue_() if x.request.url.startswith(BASE) else x.abort())
    await p.route('**/*', r); await p.add_init_script("localStorage.setItem('bp83_sun','1');localStorage.setItem('bp_theme','%s');localStorage.setItem('pb2d_theme','%s');localStorage.setItem('bpDndHint','1')" % (theme, theme))
    await p.goto(BASE + url); await p.wait_for_timeout(3500); await p.evaluate("document.getElementById('bp-lock')?.remove()"); await p.evaluate(SEED); await p.evaluate("t=>document.documentElement.setAttribute('data-theme',t)", theme); await p.wait_for_timeout(500)
    for k, js in steps:
        await p.evaluate('()=>{' + js + '}'); await p.wait_for_timeout(650); q = await weak(p, w, h); ok(not q, tag + k + ': words too weak for the sun %s' % q[:6])
        ok(await p.evaluate("getComputedStyle(document.body).backgroundImage") == 'none' and not await p.evaluate(BLUR), tag + k + ': plain page, solid panels')
    await p.evaluate("document.querySelectorAll('#bp-rent,#bp-scout').forEach(e=>e.remove())")
    for i in await p.evaluate("[...document.querySelectorAll('.sheet-overlay[id],.modal-overlay[id]')].map(e=>e.id)"):
        await p.evaluate("i=>document.getElementById(i).classList.add('open')", i); await p.wait_for_timeout(330); q = await weak(p, w, h); ok(not q, tag + 'form ' + i + ': words too weak for the sun %s' % q[:6]); await p.evaluate("i=>document.getElementById(i).classList.remove('open')", i)
    ok(not errs, tag + 'page errors %s' % errs); await c.close()
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=os.environ.get('CHR') or None)
        await asyncio.gather(*[one(b, d + u, w, h, t, s, th) for d in ('', 'beta/') for th in ('light', 'dark') for u, w, h, t, s in (('index.html', 390, 844, True, PHONE), ('desktop.html', 1440, 900, False, DESK))]); await b.close()
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try: asyncio.run(main())
finally: srv.terminate()
print('%d words measured' % words); print('%d of %d checks pass' % (n - len(bad), n)); sys.exit(1 if bad else 0)
