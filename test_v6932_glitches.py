"""v6.9.32 — the 7 glitches from the 6.9.31 recheck, fixed in both apps.
 1. Command Center: Print end-of-day no longer crashes when a browser blocks the pop-up.
 2. Field Time Clock lists and totals only the On Site job (Show all jobs to see the rest).
 3. Command Center Photos, Punch, Documents, Spaces and Estimates follow On Site.
 4. One meaning per money word: Money left (contract - costs), Still owed (client), You owe (sub).
 5. Money colors follow Stan's key: green done/left, orange still coming, red costs/owed, no purple.
 6. Names stay on one line (end in ... instead of wrapping).
 7. No trash/edit icons on rows: slide (field), right-click / hold / slide (Command Center) for options.
    The verbal agreement amount starts at the job's contract.
Run from repo root: python3 test_v6932_glitches.py      Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, re
from playwright.async_api import async_playwright
CUR_VERSION = __import__('re').search(r"var APP_VERSION = '([^']+)'", open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)), 'index.html'), encoding='utf-8').read()).group(1)   # the app's own version, so a release never needs test edits
BP_BOOT_MS = int(__import__('os').environ.get('BP_BOOT_MS', '2700'))   # wait after a page loads: just past the app's last start-up timer (2.5 s); was 3-6 s
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 8932
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','jsdelivr')
SEED = """() => { var t = new Date().toISOString(), d = t.slice(0,10), h = 3600000, n = Date.now();
 DB.jobs = [{id:'jA',name:'N. Peach Street Full Gut Renovation',status:'Active',client:'Alexandria Montgomery-Washington',address:'1536 N Peach St',contract:85000,created:t,updatedAt:t},
            {id:'jB',name:'ZZOTHER Oak Ave',status:'Active',client:'ZZOTHER Client',address:'12 Oak Ave',contract:40000,created:t,updatedAt:t}];
 DB.rooms = [{id:'rA',jobId:'jA',name:'Unit 2 Bedroom - Level 2',type:'Bedroom',kind:'room',created:t,updatedAt:t},{id:'rB',jobId:'jB',name:'ZZOTHER Room',type:'Other',kind:'room',created:t,updatedAt:t}];
 DB.punchlist = [{id:'pA',jobId:'jA',roomId:'rA',text:'Hang door',done:false,created:t,updatedAt:t},{id:'pB',jobId:'jB',roomId:'rB',text:'ZZOTHER punch',done:false,created:t,updatedAt:t}];
 DB.documents = [{id:'dA',jobId:'jA',name:'Plans A.pdf',category:'Plans',created:t,updatedAt:t},{id:'dB',jobId:'jB',name:'ZZOTHER doc.pdf',category:'Plans',created:t,updatedAt:t}];
 DB.photos = [{id:'phA',jobId:'jA',roomId:'rA',src:'data:image/gif;base64,R0lGODlhAQABAAAAACw=',date:t,caption:'A',created:t},{id:'phB',jobId:'jB',src:'data:image/gif;base64,R0lGODlhAQABAAAAACw=',date:t,caption:'ZZOTHER photo',created:t}];
 DB.estimates = [{id:'eA',jobId:'jA',title:'Basement',client:'A',status:'Draft',lineItems:[],created:t,updatedAt:t},{id:'eB',jobId:'jB',title:'ZZOTHER estimate',client:'ZZOTHER Client',status:'Draft',lineItems:[],created:t,updatedAt:t}];
 DB.expenses = [{id:'xA',jobId:'jA',desc:'Lumber',amount:1000,date:d,category:'Materials',created:t,updatedAt:t}];
 DB.invoices = [{id:'iA',jobId:'jA',desc:'Draw 1',amount:20000,status:'Paid',date:d,created:t,updatedAt:t},{id:'iA2',jobId:'jA',desc:'Draw 2',amount:10000,status:'Sent',date:d,created:t,updatedAt:t}];
 DB.contractors = [{id:'cA',jobId:'jA',name:'Ace Plumbing',trade:'Plumbing',value:5000,created:t,updatedAt:t}];
 DB.payments = [{id:'pyA',contractorId:'cA',jobId:'jA',amount:2000,date:d,created:t}];
 DB.timeEntries = [{id:'tA',jobId:'jA',date:d,clockIn:new Date(n-3*h).toISOString(),clockOut:new Date(n-1*h).toISOString(),rate:50,userName:'Stan'},
                   {id:'tB',jobId:'jB',date:d,clockIn:new Date(n-8*h).toISOString(),clockOut:new Date(n-4*h).toISOString(),rate:50,userName:'Stan'}];
 DB.reports = [{id:'rep1',jobId:'jA',date:d,summary:'Framing',created:t}];
 try { (typeof save === 'function' ? save : saveDB)(); } catch(e) {} }"""
EMOJI = re.compile('[\U0001F300-\U0001FAFF☀-➿]')
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)

async def page(b, url, **kw):
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: asyncio.ensure_future(d.dismiss()))
    await pg.route('**/*', lambda r: r.abort() if any(x in r.request.url for x in BLOCK) else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(min(3500, BP_BOOT_MS))
    await pg.evaluate("document.getElementById('bp-lock') && document.getElementById('bp-lock').remove()")
    await pg.evaluate(SEED); await pg.wait_for_timeout(200)
    return ctx, pg, errs

RED = 'rgb(255, 69, 58)'; GREEN = 'rgb(48, 209, 88)'; ORANGE = 'rgb(255, 149, 0)'

async def field(b):
    name = 'iPhone'; print('\n' + name)
    ctx, pg, errs = await page(b, 'index.html', viewport={'width':390,'height':844}, has_touch=True, is_mobile=True)
    ok(await pg.evaluate("APP_VERSION") == CUR_VERSION, name + ': on v6.9.32')
    await pg.evaluate("()=>{bpSetActiveJob('jA',true); window.__bpTimeAll=false; showScreen('s-time'); bpRenderTimeLog();}"); await pg.wait_for_timeout(500)
    tx = await pg.inner_text('#s-time-body')
    ok('ZZOTHER' not in tx, name + ': Time Clock hides the other job')
    ok('Showing only' in tx and 'N. Peach Street' in tx, name + ': Time Clock says it shows only the On Site job')
    ok(re.search(r'2 hrs\s*TODAY', tx, re.I) is not None, name + ': Today counts only the On Site job (2 hrs)')
    ok(not EMOJI.search(tx), name + ': no emoji on the Time Clock')
    ok(await pg.evaluate("[...document.querySelectorAll('#s-time-body button[onclick^=\"bpDeleteTimeEntry\"]')].every(b=>!b.offsetParent)"), name + ': no trash icon on time rows')
    await pg.evaluate("document.querySelector('#bp-time-os-bar button').click()"); await pg.wait_for_timeout(300)
    ok('ZZOTHER' in await pg.inner_text('#s-time-body'), name + ': Show all jobs brings the other job back')
    await pg.evaluate("()=>{window.__bpTimeAll=false;}")
    # slide a time row left -> Delete pill
    box = await pg.evaluate("()=>{bpRenderTimeLog(); var rows=[...document.querySelectorAll('#s-time-body > div')].filter(d=>d.querySelector('button[onclick^=\"bpDeleteTimeEntry\"]')); var r=rows[0].getBoundingClientRect(); return {x:r.left+r.width*0.7,y:r.top+r.height/2};}")
    await pg.evaluate("""(p)=>{ var el=document.elementFromPoint(p.x,p.y); function T(type,x){ var t=new Touch({identifier:1,target:el,clientX:x,clientY:p.y}); el.dispatchEvent(new TouchEvent(type,{bubbles:true,cancelable:true,touches:type==='touchend'?[]:[t],changedTouches:[t]})); }
        T('touchstart',p.x); T('touchmove',p.x-20); T('touchmove',p.x-60); T('touchmove',p.x-110); T('touchend',p.x-110); }""", box)
    await pg.wait_for_timeout(400)
    ok(await pg.evaluate("!!document.querySelector('#s-time-body .bp-sw-del .bp-pill-del')"), name + ': sliding a time row shows Delete')
    # money words + colors on the job page
    await pg.evaluate("openJobDetail('jA')"); await pg.wait_for_timeout(900)
    jt = await pg.evaluate("document.querySelector('.screen.active').innerText")
    ok('money left' in jt.lower(), name + ': job page says Money left')
    ok(not re.search(r'\bBalance\b', jt), name + ': job page no longer says Balance')
    col = await pg.evaluate("""()=>{ var o={}; [...document.querySelectorAll('.screen.active *')].forEach(e=>{ var t=(e.childNodes[0]&&e.childNodes[0].nodeValue||'').trim(); if(/^(Money left|Time Logged|Sub Costs)$/.test(t)&&!o[t]){ var v=e.parentElement.querySelector('[style*="color"]'); var k=[...e.parentElement.querySelectorAll('*')].find(x=>x!==e&&/\\$/.test(x.textContent)&&x.children.length===0); o[t]=k?getComputedStyle(k).color:''; } }); return o; }""")
    ok(col.get('Money left') == GREEN, name + ': Money left is green (%s)' % col.get('Money left'))
    ok(col.get('Sub Costs') == RED, name + ': Sub Costs is red (%s)' % col.get('Sub Costs'))
    # verbal agreement starts at the contract
    await pg.evaluate("bspVerbalContract('jA')"); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("(document.querySelector('[data-f=\"amount\"]')||{}).value") == '85000.00', name + ': verbal agreement amount starts at the contract')
    await pg.evaluate("document.querySelector('.bp20-no') && document.querySelector('.bp20-no').click()")
    # jobs list: Still owed in orange, one-line names
    await pg.evaluate("showScreen('s-jobs')"); await pg.wait_for_timeout(900)
    jl = await pg.inner_text('#s-jobs')
    ok('Still owed' in jl and 'Balance owed' not in jl, name + ': jobs list says Still owed')
    nm = await pg.evaluate("()=>{ var e=[...document.querySelectorAll('#s-jobs .job-name')].find(x=>/Peach/.test(x.textContent)); if(!e) return null; var c=getComputedStyle(e); return {ws:c.whiteSpace, h:e.getBoundingClientRect().height, lh:parseFloat(c.lineHeight)||parseFloat(c.fontSize)*1.3}; }")
    ok(nm and nm['ws'] == 'nowrap' and nm['h'] <= nm['lh'] * 1.6, name + ': job name stays on one line (%s)' % nm)
    await pg.evaluate("openJobDetail('jA')"); await pg.wait_for_timeout(1500)
    wr = await pg.evaluate("[...document.querySelectorAll('.screen.active *')].filter(e=>e.offsetParent&&/Alexandria Montgomery-Washington/.test([...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.nodeValue).join(''))&&getComputedStyle(e).whiteSpace!=='nowrap').length")
    ok(wr == 0, name + ': client name never wraps (%s wrapping)' % wr)
    ok(not errs, name + ': no page errors %s' % errs[:2])
    await ctx.close()

async def mac(b):
    name = 'Mac'; print('\n' + name)
    ctx, pg, errs = await page(b, 'desktop.html', viewport={'width':1366,'height':900})
    ok(await pg.evaluate("APP_VERSION") == CUR_VERSION, name + ': on v6.9.32')
    # 1. print with the pop-up blocked
    r = await pg.evaluate("()=>{ var o=window.open; window.open=function(){return null;}; var err=''; try{ printEOD('rep1'); }catch(e){ err=String(e); } window.open=o; return err; }")
    ok(r == '', name + ': Print end-of-day with a blocked pop-up does not crash (%s)' % r)
    # 3. On Site screens
    await pg.evaluate("bpSetActiveJob('jA', true)")
    for v in ['photos', 'punchlist', 'documents', 'rooms', 'estimates']:
        await pg.evaluate("showView('%s')" % v); await pg.wait_for_timeout(500)
        t = await pg.evaluate("document.getElementById('view-%s').innerText" % v)
        ok('ZZOTHER' not in t and 'Showing only' in t, name + ': %s shows only the On Site job' % v)
    await pg.evaluate("bpOnSiteShowAll()"); await pg.evaluate("showView('punchlist')"); await pg.wait_for_timeout(500)
    ok('ZZOTHER' in await pg.evaluate("document.getElementById('view-punchlist').innerText"), name + ': Show all jobs brings the other job back')
    # 4/5. words and colors
    ok(await pg.evaluate("getComputedStyle(Object.assign(document.body.appendChild(document.createElement('span')),{className:'badge badge-green'})).color") == GREEN, name + ': Paid badge is green')
    await pg.evaluate("showView('finance')"); await pg.wait_for_timeout(500)
    ok((await pg.evaluate("document.getElementById('fin-balance').nextElementSibling.textContent")).startswith('Money left'), name + ': Money screen says Money left')
    await pg.evaluate("showView('jobs')"); await pg.wait_for_timeout(700)
    jt = await pg.evaluate("document.getElementById('view-jobs').innerText")
    ok('Still owed' in jt and 'Balance owed' not in jt, name + ': Jobs table says Still owed')
    nm = await pg.evaluate("()=>{var e=document.querySelector('#view-jobs .bp-jt-name'); return e?getComputedStyle(e).whiteSpace:null}")
    ok(nm == 'nowrap', name + ': Jobs table names stay on one line (%s)' % nm)
    # 7. rows: no trash/edit icons, right-click for options
    vis = await pg.evaluate("[...document.querySelectorAll('#view-jobs table.tbl tbody tr button')].filter(b=>b.offsetParent&&(b.querySelector('[aria-label=trash],[aria-label=pencil]')||/[🗑✏]/.test(b.textContent))).length")
    ok(vis == 0, name + ': no trash or edit icons on job rows (%s)' % vis)
    has = await pg.evaluate("()=>{ var tr=document.querySelector('#view-jobs table.tbl tbody tr[data-bp-opts]'); if(!tr) return null; var r=tr.getBoundingClientRect(); tr.cells[0].dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+40,clientY:r.top+10})); var m=document.getElementById('bp6919-menu'); return m?[...m.querySelectorAll('.bp-pill')].map(p=>p.getAttribute('data-act')):[]; }")
    ok(has and 'del' in has, name + ': right-click a job row shows its options %s' % has)
    await pg.evaluate("document.body.click()")
    await pg.evaluate("()=>{ showView('time'); }"); await pg.wait_for_timeout(600)
    vis = await pg.evaluate("[...document.querySelectorAll('#view-time button')].filter(b=>b.offsetParent&&(b.querySelector('[aria-label=trash]')||/🗑/.test(b.textContent))).length")
    ok(vis == 0, name + ': no trash icons on time rows (%s)' % vis)
    ok(not errs, name + ': no page errors %s' % errs[:2])
    await ctx.close()

async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT), '--directory', REPO], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            await field(b); await mac(b)
            await b.close()
    finally:
        srv.terminate()
    print('\n%d checks, %d failed' % (checks, len(fails)))
    sys.exit(1 if fails else 0)
asyncio.run(main())
