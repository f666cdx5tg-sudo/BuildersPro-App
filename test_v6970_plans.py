"""v6.9.70 — Plans (blueprints) on every job: add a PDF / photo, view, draw, notes, pins that make punch
items, AI read → spaces + checklist items, delete. Live field app, live Command Center, beta field app,
beta Command Center. Run from repo root. pdf.js is served from a local copy (npm i pdfjs-dist@3.11.174
in /tmp/pdfjs) because the test box has no internet."""
import subprocess, time, asyncio, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9070
SCR = os.environ.get('BP_SHOTS', '/tmp/sh'); os.makedirs(SCR, exist_ok=True)
PDFJS = os.environ.get('PDFJS_DIR', '/tmp/pdfjs/node_modules/pdfjs-dist/build')
PDF = os.path.join(SCR, 'plan.pdf'); PHOTO = os.path.join(SCR, 'paper.jpg')
if not os.path.exists(PDF):
    from reportlab.pdfgen import canvas
    c = canvas.Canvas(PDF, pagesize=(1728, 1296))
    for t in ['A-101 FIRST FLOOR', 'A-102 SECOND FLOOR']:
        c.setLineWidth(6); c.rect(100, 100, 1528, 1096); c.setFont('Helvetica-Bold', 40); c.drawString(300, 900, 'KITCHEN'); c.drawString(1000, 300, t); c.showPage()
    c.save()
if not os.path.exists(PHOTO):
    from PIL import Image; Image.new('RGB', (2400, 1800), (240, 240, 255)).save(PHOTO)
BLOCK = ('open-meteo','nominatim','bigdatacloud','ipapi','ipwho','api.github','apple-cloudkit','googleapis','gstatic','supabase','tesseract','accounts.google')
AI = {"sheet": "A-101", "rooms": [{"name": "Kitchen", "type": "Kitchen", "level": "Level 1", "space": "Interior", "items": [{"text": "Install 4 recessed lights", "trade": "Electrical"}, {"text": "New 20A GFCI at counter", "trade": "Electrical"}]},
      {"name": "Bath", "type": "Bathroom", "level": "Level 1", "space": "Interior", "items": [{"text": "Set new toilet", "trade": "Plumbing"}]}], "notes": ["Verify header over kitchen opening"]}
fails = []; checks = 0
def ok(c, m):
    global checks; checks += 1
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def route(r):
    u = r.request.url
    if 'pdf.js/3.11.174/' in u or 'pdfjs-dist@3.11.174' in u:
        f = os.path.join(PDFJS, u.split('/')[-1])
        return await r.fulfill(path=f, content_type='application/javascript') if os.path.exists(f) else await r.abort()
    if any(x in u for x in BLOCK): return await r.abort()
    await r.continue_()
async def run(b, name, url, ver, **kw):
    print('\n' + name)
    mac = 'desktop' in url
    ctx = await b.new_context(**kw); pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', route)
    await pg.goto('http://localhost:%d/%s' % (PORT, url)); await pg.wait_for_timeout(4500)
    ok(await pg.evaluate("APP_VERSION") == ver, name + ': version ' + ver)
    await pg.evaluate("""document.getElementById('bp-lock')?.remove();
      DB.jobs.push({id:'jp1',name:'Plan Test Job',status:'Active',client:'Bob',address:'1 Main St'});
      DB.jobs.push({id:'jp2',name:'Other Job',status:'Active'});
      DB.rooms.push({id:'rk1',kind:'room',name:'Kitchen',type:'Kitchen',jobId:'jp1',level:'Level 1',space:'Interior',order:0});
      (typeof save==='function'?save():saveDB()); openJobDetail('jp1'); 1""")
    await pg.wait_for_timeout(900)
    ok(await pg.evaluate("!!document.querySelector('#jd-plans-section .pl-jrow')"), name + ': Plans row on the job page')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_job.png'))
    await pg.click('#jd-plans-section .pl-jrow'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("!!document.getElementById('bp-plans') && /No plans/.test(document.getElementById('bp-plans').textContent)"), name + ': empty Plans screen')
    async with pg.expect_file_chooser() as fc:
        await pg.click('#bp-plans .pl-hd [data-pl=add]')
    ch = await fc.value
    ok(ch.is_multiple(), name + ': can pick several files')
    await ch.set_files([PDF, PHOTO])
    for _ in range(60):
        await pg.wait_for_timeout(500)
        if await pg.evaluate("(DB.plans||[]).filter(p=>p.jobId==='jp1').length") >= 3 and not await pg.evaluate("!!document.querySelector('#bp-plans .pl-busy')"): break
    n = await pg.evaluate("(DB.plans||[]).filter(p=>p.jobId==='jp1').length")
    ok(n == 3, name + ': PDF pages + photo became 3 sheets (' + str(n) + ')')
    info = await pg.evaluate("(DB.plans||[]).filter(p=>p.jobId==='jp1').map(p=>({n:p.name,w:p.w,h:p.h,src:p.src.slice(0,15),len:p.src.length,th:p.thumb.length}))")
    print('   ', [(i['n'], i['w'], i['h'], i['len'] // 1024, 'KB') for i in info])
    ok(all(i['src'] == 'data:image/jpeg' and max(i['w'], i['h']) <= 3000 and max(i['w'], i['h']) >= 1500 for i in info), name + ': sheets stored as sharp JPEGs (≤3000px)')
    ok(info and info[0]['n'].startswith('plan') and info[0]['n'].endswith('p1'), name + ': PDF pages named by file + page')
    ok(await pg.evaluate("!!document.querySelector('#bp-plans .pl-stage') && /1 of 3/.test(document.querySelector('#bp-plans .pl-title span').textContent)"), name + ': first plans open straight to sheet 1 of 3')
    await pg.click('#bp-plans [data-pl=list]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("document.querySelectorAll('#bp-plans .pl-card').length") == 3, name + ': back shows 3 sheet cards')
    ok(await pg.evaluate("[...document.querySelectorAll('#bp-plans .pl-card .nm')].every(e=>getComputedStyle(e).whiteSpace==='nowrap')"), name + ': sheet names never wrap')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_list.png'))
    await pg.click('#bp-plans .pl-card'); await pg.wait_for_timeout(500)
    ok(await pg.evaluate("!!document.querySelector('#bp-plans .pl-stage img')"), name + ': sheet opens in the viewer')
    s0 = await pg.evaluate("document.querySelector('#bp-plans .pl-pz').style.transform")
    box = await pg.evaluate("(()=>{const r=document.querySelector('#bp-plans .pl-stage').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()")
    cx, cy = box['x'] + box['w'] / 2, box['y'] + box['h'] / 2
    # double-tap zoom
    await pg.mouse.click(cx, cy); await pg.wait_for_timeout(80); await pg.mouse.click(cx, cy); await pg.wait_for_timeout(300)
    s1 = await pg.evaluate("document.querySelector('#bp-plans .pl-pz').style.transform")
    ok(s0 != s1, name + ': double-tap zooms in')
    await pg.mouse.click(cx, cy); await pg.wait_for_timeout(80); await pg.mouse.click(cx, cy); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("document.querySelector('#bp-plans .pl-pz').style.transform") == s0, name + ': double-tap again fits the sheet')
    ok(await pg.evaluate("[...document.querySelectorAll('#bp-plans .pl-tool')].every(b=>{const r=b.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=40})"), name + ': every tool button fits on screen')
    # draw
    await pg.click('#bp-plans [data-mode=draw]'); await pg.wait_for_timeout(200)
    box = await pg.evaluate("(()=>{const r=document.querySelector('#bp-plans .pl-stage').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}})()")
    cx, cy = box['x'] + box['w'] / 2, box['y'] + box['h'] / 2
    await pg.mouse.move(cx - 60, cy - 30); await pg.mouse.down()
    for i in range(12): await pg.mouse.move(cx - 60 + i * 10, cy - 30 + i * 5)
    await pg.mouse.up(); await pg.wait_for_timeout(200)
    marks = await pg.evaluate("DB.plans.filter(p=>p.jobId==='jp1').sort((a,b)=>a.order-b.order)[0].marks")
    ok(len(marks) == 1 and marks[0]['t'] == 'pen' and len(marks[0]['p']) > 3, name + ': drawing saved on the sheet')
    ok(all(0 <= q[0] <= 1 and 0 <= q[1] <= 1 for q in marks[0]['p']), name + ': marks stored as 0–1 positions')
    ok(await pg.evaluate("document.querySelectorAll('#bp-plans .pl-pz svg polyline').length") == 1, name + ': drawing shows on the plan')
    # note
    await pg.click('#bp-plans [data-mode=text]'); await pg.wait_for_timeout(200)
    await pg.mouse.click(cx + 40, cy + 40); await pg.wait_for_timeout(200)
    await pg.fill('#pl-ntext', 'Verify header'); await pg.click('.pl-sheet [data-a=ok]'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("[...document.querySelectorAll('#bp-plans .pl-pz svg text')].some(t=>t.textContent==='Verify header')"), name + ': text note on the plan')
    await pg.click('#bp-plans [data-pl=undo]'); await pg.wait_for_timeout(150)
    ok(await pg.evaluate("DB.plans.filter(p=>p.jobId==='jp1').sort((a,b)=>a.order-b.order)[0].marks.length") == 1, name + ': Undo removes the last mark')
    # pin
    await pg.click('#bp-plans [data-mode=pin]'); await pg.wait_for_timeout(200)
    await pg.mouse.click(cx + 20, cy - 20); await pg.wait_for_timeout(250)
    ok(await pg.evaluate("[...document.querySelectorAll('#pl-proom option')].map(o=>o.textContent).join('|')") == 'No space|Kitchen', name + ': space list is this job only')
    await pg.fill('#pl-ptext', 'Move outlet 12 in. left'); await pg.select_option('#pl-proom', 'rk1'); await pg.click('.pl-sheet [data-a=ok]'); await pg.wait_for_timeout(250)
    it = await pg.evaluate("DB.punchlist.find(x=>x.text==='Move outlet 12 in. left')")
    ok(bool(it) and it['jobId'] == 'jp1' and it['roomId'] == 'rk1' and not it['done'] and it.get('planId'), name + ': pin made a punch item in the job + space')
    ok(await pg.evaluate("document.querySelector('#bp-plans [data-pin] circle').getAttribute('fill')") == '#FF3B30', name + ': open pin is red')
    await pg.click('#bp-plans [data-mode=view]'); await pg.wait_for_timeout(200)
    await pg.evaluate("document.querySelector('#bp-plans [data-pin]').dispatchEvent(new MouseEvent('click',{bubbles:true}))"); await pg.wait_for_timeout(200)
    await pg.click('.pl-sheet [data-a=done]'); await pg.wait_for_timeout(200)
    ok(await pg.evaluate("DB.punchlist.find(x=>x.text==='Move outlet 12 in. left').done") is True, name + ': Mark done ticks the punch item')
    ok(await pg.evaluate("document.querySelector('#bp-plans [data-pin] circle').getAttribute('fill')") == '#30D158', name + ': done pin turns green')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_sheet.png'))
    # next sheet
    await pg.click('#bp-plans [data-pl=next]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("/2 of 3/.test(document.querySelector('#bp-plans .pl-title span').textContent)"), name + ': › goes to sheet 2 of 3')
    # AI read (answer stubbed)
    await pg.evaluate("window.bpAIAsk=function(o){ window.__aiSent=o; return Promise.resolve({ok:true,text:%r}); }" % json.dumps(AI))
    await pg.click('#bp-plans [data-pl=ai]'); await pg.wait_for_timeout(800)
    sent = await pg.evaluate("window.__aiSent && window.__aiSent.content[0].type==='image' && window.__aiSent.content[0].source.data.length>1000")
    ok(bool(sent), name + ': AI gets the sheet picture')
    ok(await pg.evaluate("document.querySelectorAll('.pl-ai-room').length") == 2, name + ': AI review lists 2 spaces')
    ok(await pg.evaluate("/in job/.test(document.querySelector('.pl-ai-room').textContent) && /new space/.test(document.querySelectorAll('.pl-ai-room')[1].textContent)"), name + ': Kitchen matched, Bath is new')
    await pg.screenshot(path=os.path.join(SCR, name.replace(' ', '_') + '_ai.png'))
    await pg.click('.pl-ai-room .it[data-k="1"]'); await pg.wait_for_timeout(100)   # untick GFCI
    await pg.click('.pl-sheet [data-a=ok]'); await pg.wait_for_timeout(300)
    r = await pg.evaluate("({rooms:DB.rooms.filter(x=>x.jobId==='jp1').map(x=>x.name), items:DB.punchlist.filter(x=>x.jobId==='jp1').map(x=>x.text)})")
    ok(r['rooms'] == ['Kitchen', 'Bath'], name + ': AI added the Bath space (no duplicate Kitchen)')
    ok('Install 4 recessed lights' in r['items'] and 'Set new toilet' in r['items'] and 'New 20A GFCI at counter' not in r['items'], name + ': only ticked AI items added')
    ok(await pg.evaluate("DB.punchlist.filter(x=>x.jobId==='jp2').length") == 0, name + ': other job untouched')
    # delete sheet 3
    await pg.click('#bp-plans [data-pl=next]'); await pg.wait_for_timeout(200)
    pg.once('dialog', lambda d: asyncio.ensure_future(d.accept()))
    await pg.click('#bp-plans [data-pl=menu]'); await pg.wait_for_timeout(150); await pg.click('.pl-sheet [data-a=del]'); await pg.wait_for_timeout(300)
    ok(await pg.evaluate("DB.plans.filter(p=>p.jobId==='jp1').length") == 2, name + ': delete sheet')
    await pg.click('#bp-plans [data-pl=close]'); await pg.wait_for_timeout(400)
    ok(await pg.evaluate("!document.getElementById('bp-plans') && /Plans \\(2\\)/.test(document.querySelector('#jd-plans-section').textContent)"), name + ': back on the job page, Plans (2)')
    await pg.evaluate("openJobDetail('jp2')"); await pg.wait_for_timeout(500)
    ok(await pg.evaluate("!/\\(2\\)/.test(document.querySelector('#jd-plans-section').textContent)"), name + ': other job shows none of these plans')
    # saved on the device
    await pg.wait_for_timeout(1500); await pg.reload(); await pg.wait_for_timeout(4500)
    k = await pg.evaluate("(DB.plans||[]).filter(p=>p.jobId==='jp1').map(p=>p.src.slice(0,10)+'|'+(p.marks||[]).length+'|'+(p.pins||[]).length)")
    ok(len(k) == 2 and all(x.startswith('data:image') for x in k) and k[0].endswith('|1|1'), name + ': plans, drawing and pin still there after reopening ' + str(k))
    ok(not errs, name + ': no page errors ' + str(errs[:3]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3', '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            phone = dict(viewport={'width': 390, 'height': 844}, has_touch=False)
            mac = dict(viewport={'width': 1400, 'height': 900})
            await run(b, 'Live iPhone', 'index.html', '6.9.101', **phone)
            await run(b, 'Live Mac', 'desktop.html', '6.9.101', **mac)
            await run(b, 'Beta iPhone', 'beta/index.html', '7.0.36', **phone)
            await run(b, 'Beta Mac', 'beta/desktop.html', '7.0.36', **mac)
            await b.close()
    finally:
        srv.terminate()
    print('\n%d of %d checks pass' % (checks - len(fails), checks))
    if fails: raise SystemExit(1)
asyncio.run(main())
