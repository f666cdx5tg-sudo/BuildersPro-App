"""v6.9.83 — the daily backup file waits for Supabase first (Stan, Dec 17: "what about GitHub backup" -> go).
Field app + Command Center, live + beta, in the Xcode app (X):
  · with Supabase on and signed in, a Supabase round runs and finishes BEFORE the file starts;
  · the file records the Supabase state ("supabase": synced, sent, got);
  · the Sync card says the file includes the newest Supabase data;
  · with Supabase off the file is still written, marked "device only"; no page errors.
Run from repo root: python3 test_v6983_backup_after_supabase.py      Exit 0 = all pass."""
import subprocess, asyncio, sys, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9083
SHELL = """window.BPShell={version:'x',caps:{drive:true}};window.__log=[];window.__chunks=[];
window.webkit={messageHandlers:{bp:{postMessage:function(m){ if(!m||!/^backup/.test(m.kind)) return;
  window.__log.push(m.kind); if(m.kind==='backupChunk') window.__chunks.push(m.text);
  if(m.kind==='backupEnd') setTimeout(function(){ window.bpBackupDone({ok:true,where:'iCloud Drive › BuildersPro › Backups',name:'t.json',bytes:2048}); },50); }}}};"""
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, page, on):
    T = '%s (Supabase %s): ' % (page, 'on' if on else 'off')
    ctx = await b.new_context(viewport={'width':390,'height':844} if 'index' in page else {'width':1440,'height':900})
    await ctx.add_init_script(SHELL)
    await ctx.add_init_script("try{localStorage.setItem('bp_daily_file_at','2099-01-01');}catch(e){}")  # keep the 20 s auto run quiet
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.route('**/*', lambda r: r.abort() if not r.request.url.startswith('http://localhost') else r.continue_())
    await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(1500)
    await pg.evaluate("""(on) => { window.bpSB = { isOn: () => on, status: () => ({ signedIn: true, err: '', last: '2026-12-17T19:40:00Z' }),
        syncNow: () => new Promise(r => setTimeout(() => { window.__log.push('sbDone'); r({ sent: 2, got: 5 }); }, 300)) }; }""", on)
    r = await pg.evaluate("() => bpDailyFileNow()")
    log = await pg.evaluate("() => window.__log")
    ok(r and r.get('ok'), T + 'backup file written')
    if on: ok(log[:2] == ['sbDone', 'backupBegin'], T + 'Supabase round finished before the file started %s' % log[:3])
    else: ok('sbDone' not in log and log[0] == 'backupBegin', T + 'no Supabase round when off, file still written')
    head = await pg.evaluate("() => window.__chunks.join('')")
    try: sb = json.loads(head).get('supabase')
    except Exception as e: sb = 'parse error %s' % e
    if on: ok(isinstance(sb, dict) and sb.get('synced') is True and sb.get('got') == 5 and sb.get('sent') == 2, T + 'file records Supabase state %s' % sb)
    else: ok(isinstance(sb, dict) and sb.get('synced') is False and sb.get('err') == 'Supabase off', T + 'file marked device only %s' % sb)
    await pg.evaluate("() => { if (!document.getElementById('storage-wrap')) { var w = document.createElement('div'); var s = document.createElement('div'); s.id='storage-wrap'; w.appendChild(s); document.body.appendChild(w); } if (window.openSync) try { openSync(); } catch(e){} }")
    await pg.wait_for_timeout(300)
    await pg.evaluate("() => bpBackupDone({ok:true,where:'iCloud Drive › BuildersPro › Backups',name:'t.json',bytes:2048})")
    card = await pg.evaluate("() => (document.getElementById('bp-daily-file')||{}).innerText || ''")
    want = 'Includes the newest Supabase data' if on else 'Made from this device only'
    ok(want in card, T + 'Sync card says "%s"' % want)
    ok(not errs, T + 'no page errors %s' % errs[:2])
    await ctx.close()
async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT)], cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    await asyncio.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for page in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
                for on in [True, False]: await run(b, page, on)
            await b.close()
    finally: srv.terminate()
    print('\n%d failed' % len(fails) if fails else '\nALL PASS'); sys.exit(1 if fails else 0)
asyncio.run(main())
