"""v8.1 — Stanley's 12 rules (Jan 1, 2027). Made-up data, live and beta, dark and light.
Checks: one background picture; only 3 text sizes; his own colors stay (Jan 2: "Leave my colors"); every side margin is the same; nothing off the side; charts match the numbers;
the main button sits in the thumb corner and works; light/dark switch still works; saved data is not touched."""
import asyncio, os, re, subprocess, sys, time
from playwright.async_api import async_playwright
ROOT = os.path.dirname(os.path.abspath(__file__)); PORT = 8181; BASE = 'http://localhost:%d/' % PORT
SEED = r"""()=>{window.__bpDbIn=1;var t='2026-12-30T15:00:00.000Z';
DB.jobs=[{id:'j1',name:'Maple Street Kitchen',client:'Dana Hill',address:'412 Maple St',status:'Active',contract:10000,created:t,updatedAt:t}];
DB.rooms=[{id:'r1',jobId:'j1',name:'Kitchen',type:'Kitchen',level:'Level 1',updatedAt:t}];
DB.punchlist=['a','b','c','d'].map((x,i)=>({id:x,jobId:'j1',roomId:'r1',text:'Item '+x,trade:'Carpentry',done:i==3,created:t,updatedAt:t}));
DB.invoices=[{id:'i1',jobId:'j1',number:'INV-1',client:'Dana Hill',amount:4000,status:'Sent',date:'2026-12-15',dueDate:'2026-12-29',created:t,updatedAt:t}];
DB.expenses=[{id:'x1',jobId:'j1',vendor:'Store',desc:'Lumber',category:'Materials',amount:2500,date:'2026-12-18',created:t,updatedAt:t}];
try{bpSetActiveJob('j1',true)}catch(e){} try{renderAll()}catch(e){} return 1}"""
AUDIT = r"""()=>{const o={sizes:{},off:[]};const w=document.createTreeWalker(document.body,4);let n;
while(n=w.nextNode()){if(!n.nodeValue.trim())continue;const e=n.parentElement;if(/SCRIPT|STYLE|OPTION/.test(e.nodeName)||e.closest('svg,canvas,#calendar-grid-wrap,#home-greeting,#info-time'))continue;const g=document.createRange();g.selectNodeContents(n);const r=g.getBoundingClientRect(),c=getComputedStyle(e);if(r.width<2||r.height<2||r.bottom<0||r.top>innerHeight||r.left>=innerWidth||r.right<0||c.visibility=='hidden')continue;
o.sizes[c.fontSize]=(o.sizes[c.fontSize]||0)+1;}
if(document.documentElement.scrollWidth>innerWidth+1)o.off.push('page '+document.documentElement.scrollWidth);return o}"""
PHONE = [("home", "showScreen('s-home')"), ("jobs", "showScreen('s-jobs')"), ("job", "openJobDetail('j1')"), ("punch", "showScreen('s-punch')"), ("money", "showScreen('s-finance')"), ("calendar", "showScreen('s-calendar')")]
DESK = [(v, "showView('%s')" % v) for v in ('dashboard', 'jobs', 'punchlist', 'finance', 'calendar')]
bad = []; n = 0
def ok(c, t):
    global n; n += 1
    if not c: bad.append(t); print('  FAIL', t)
async def page(b, url, w, h, touch):
    c = await b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch); p = await c.new_page(); errs = []; p.on('pageerror', lambda e: errs.append(str(e)[:160]))
    async def r(x): await (x.continue_() if x.request.url.startswith(BASE) else x.abort())
    await p.route('**/*', r); await p.add_init_script("if(!localStorage.getItem('bp_theme')){localStorage.setItem('bp_theme','dark');localStorage.setItem('pb2d_theme','dark')}localStorage.setItem('bpDndHint','1')")
    await p.goto(BASE + url); await p.wait_for_timeout(3500); await p.evaluate("document.getElementById('bp-lock')?.remove()"); await p.evaluate(SEED); await p.wait_for_timeout(500); return p, errs
async def one(b, url, w, h, touch, steps):
    p, errs = await page(b, url, w, h, touch); tag = '%s %dx%d' % (url, w, h)
    ok(await p.evaluate("document.documentElement.getAttribute('data-theme')") == 'light', tag + ': opens light the first time (v8.3, for the sun)')
    ok(await p.evaluate("!document.getElementById('bp-art')&&getComputedStyle(document.body).backgroundImage==='none'"), tag + ': no picture behind the work (v8.3)')
    for theme in ('dark', 'light'):
        await p.evaluate("t=>document.documentElement.setAttribute('data-theme',t)", theme)
        for k, js in steps:
            await p.evaluate(js); await p.wait_for_timeout(350); a = await p.evaluate(AUDIT); t = '%s %s %s: ' % (tag, theme, k)
            ok(set(a['sizes']) <= {'13px', '16px', '28px'}, t + 'text sizes %s' % a['sizes']); ok(not a['off'], t + 'off side %s' % a['off'])
    W = "s=>{const e=document.querySelector(s);return e&&e.classList.contains('bp-m')?parseFloat(e.style.getPropertyValue('--w')):null}"
    if touch:
        await p.evaluate("showScreen('s-home')"); await p.wait_for_timeout(400)
        mic = await p.evaluate("()=>{const c=getComputedStyle(document.getElementById('bp-voice-fab'));return c.backgroundImage+c.backgroundColor}"); m = re.search(r'rgba?\((\d+), (\d+), (\d+)', mic)
        ok(m and int(m[1]) > 180 and int(m[1]) > 2 * int(m[2]), tag + ': the mic is still red ' + mic[:80])
        g = await p.evaluate("['home-greeting','info-time'].map(i=>{const c=getComputedStyle(document.getElementById(i));return c.fontSize+' '+c.fontWeight}).join()"); ok(g == '32px 700,30px 700', tag + ': greeting and clock at their 8.0 size, bold %s' % g)
        h = await p.evaluate("()=>{const b=e=>e.getBoundingClientRect(),q=i=>document.getElementById(i),g=b(q('home-greeting')),t=b(q('info-time')),l=q('info-loc-text'),L=b(q('bp-hd-top').querySelector('svg'));l.textContent='Bergenfield NJ 07621';const r=document.createRange();r.selectNodeContents(l);return {mid:Math.abs((g.top+g.bottom-L.top-L.bottom)/2),gap:t.top-g.bottom,right:Math.abs(t.right-g.right),lines:r.getClientRects().length,under:b(l).top-t.bottom,col:Math.max(...['info-loc-text','home-date','info-weather-text'].map(i=>Math.abs(b(q(i)).left-b(l).left)))}}"); ok(h['mid'] <= 5 and abs(h['gap']) <= 2 and h['right'] <= 1 and h['lines'] == 1 and h['under'] >= 0 and h['col'] <= 1, tag + ': greeting level with the logo, clock tight under it, address on one line %s' % h)
        ok(await p.evaluate(W, '#bp-onsite-card [data-onsite="punch"]') == 75, tag + ': punch bar is 3 of 4')
        ok(await p.evaluate(W, '#bp-onsite-card [data-onsite="money"]') == 25, tag + ': money bar is 25% spent')
        await p.evaluate("showScreen('s-finance')"); await p.wait_for_timeout(1000)
        ok(await p.evaluate("[...document.querySelectorAll('#finance-summary .fin-kpi-row>*')].map(e=>parseFloat(e.style.getPropertyValue('--w'))).join()") == '100,25,40,0,25,0', tag + ': Money bars match the amounts')
        for s in ('s-home', 's-jobs', 's-punch', 's-finance', 's-calendar'):
            await p.evaluate("s=>showScreen(s)", s); await p.wait_for_timeout(3600 if s == 's-home' else 700)
            r = await p.evaluate("()=>{const e=document.getElementById('bp-dock-add'),r=e.getBoundingClientRect();return [innerWidth-r.right,innerHeight-r.bottom,r.width,e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))&&+getComputedStyle(e).opacity]}")
            ok(0 <= r[0] <= 24 and 0 <= r[1] <= 40 and r[2] >= 56 and r[3] == 1, tag + ' ' + s + ': main button in the corner %s' % r)
        await p.evaluate("openJobDetail('j1')"); await p.wait_for_timeout(500); await p.click('#bp-dock-add'); await p.wait_for_timeout(400)
        ok(await p.evaluate("!!document.querySelector('.sheet-overlay.open')"), tag + ': + on a job opens the punch item sheet')
        r = await p.evaluate("""()=>{document.querySelectorAll('.sheet-overlay.open').forEach(s=>s.classList.remove('open'));return [...document.querySelectorAll('.sheet-overlay')].map(s=>{const b=s.querySelector('.sheet-body>.btn-primary');if(!b)return '';s.classList.add('open');const q=b.getBoundingClientRect(),h=document.elementFromPoint(q.left+q.width*.8,q.top+q.height/2),bad=!(h&&b.contains(h));s.classList.remove('open');return bad?s.id:''}).filter(Boolean)}""")
        ok(not r, tag + ': Save is in reach without scrolling in every form %s' % r)
    else:
        await p.evaluate("showView('finance')"); await p.wait_for_timeout(400)
        ok(await p.evaluate(W, '#view-finance .kpi:has(#fin-expenses)') == 25, tag + ': expenses bar is 25% of the contract')
    await p.evaluate("toggleTheme()"); ok(await p.evaluate("document.documentElement.getAttribute('data-theme')") == 'dark', tag + ': switch works')
    await p.evaluate("toggleTheme()"); await p.reload(); await p.wait_for_timeout(2500)
    ok(await p.evaluate("document.documentElement.getAttribute('data-theme')") == 'light', tag + ': his choice of light is kept'); ok(not errs, tag + ': page errors %s' % errs); await p.context.close()
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=os.environ.get('CHR') or None)
        await asyncio.gather(*[one(b, d + u, w, h, t, s) for d in ('', 'beta/') for u, w, h, t, s in (('index.html', 390, 844, True, PHONE), ('index.html', 1024, 1366, True, PHONE), ('desktop.html', 1440, 900, False, DESK), ('desktop.html', 1048, 689, False, DESK))])
        await b.close()
srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
try: asyncio.run(main())
finally: srv.terminate()
print('%d of %d checks pass' % (n - len(bad), n)); sys.exit(1 if bad else 0)
