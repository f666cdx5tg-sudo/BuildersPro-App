"""v6.9.84 — Mac X app: password boxes are dotted text boxes (macOS AutoFill made the page reload).
  · Mac X (BPShell + Mac, no touch): Supabase sign-in password box is type=text, dotted, AutoFill off;
    typing goes in, and Sign in sends exactly that password.
  · iPad X (Mac platform but touch), iPhone X, and the web version: real password boxes, untouched.
Run from repo root: python3 test_v6984_mac_password.py     Exit 0 = all pass."""
import subprocess, time, asyncio, sys, os, json
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9184
SHELL = "window.BPShell={version:'6.9.100',caps:{drive:true}};window.webkit={messageHandlers:{bp:{postMessage:function(){}}}};"
fails = []
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def run(b, page, label, shell, platform, touch):
    T = '%s %s: ' % (page, label)
    ctx = await b.new_context(viewport={'width':1440,'height':900})
    await ctx.add_init_script("Object.defineProperty(navigator,'platform',{get:()=>%s});Object.defineProperty(navigator,'maxTouchPoints',{get:()=>%d});" % (json.dumps(platform), touch))
    if shell: await ctx.add_init_script(SHELL)
    await ctx.add_init_script("try{localStorage.setItem('bp_sb_on','1');localStorage.removeItem('bp_sb_session');}catch(e){}")
    pg = await ctx.new_page(); errs = []; sent = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    async def sb(route):
        r = route.request; H = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'*','Content-Type':'application/json'}
        if r.method == 'OPTIONS': return await route.fulfill(status=200, headers=H)
        if 'grant_type=password' in r.url:
            sent.append(json.loads(r.post_data or '{}').get('password'))
            return await route.fulfill(status=200, headers=H, body=json.dumps({'access_token':'at','refresh_token':'rt','expires_in':3600,'user':{'id':'u1','email':'stan@x.com'}}))
        return await route.fulfill(status=200, headers=H, body='[]')
    await pg.route('**/*', lambda r: r.abort() if not r.request.url.startswith('http://localhost') else r.continue_())
    await pg.route('**/*.supabase.co/**', sb)
    await pg.goto('http://localhost:%d/%s' % (PORT, page)); await pg.wait_for_timeout(3500)
    await pg.evaluate("""() => { var l = document.getElementById('bp-lock'); if (l) l.remove();
        var a = document.getElementById('bp-cksync-card'); if (!a) { a = document.createElement('div'); a.id = 'bp-cksync-card'; document.body.appendChild(a); }
        var c = document.getElementById('bp937'); if (c) c.remove(); }""")
    await pg.wait_for_timeout(700)
    await pg.evaluate("() => { var c = document.getElementById('bp937'); var hold = document.createElement('div'); hold.id = 'bp-test-holder'; document.body.appendChild(hold); var a = document.getElementById('bp-cksync-card'); hold.appendChild(a); hold.appendChild(c); c.style.cssText = 'position:fixed;top:0;left:0;width:420px;z-index:2147483647;display:block;background:#222'; }")
    info = await pg.evaluate("""() => { var e = document.getElementById('bp937-pw'); return e && { type: e.type, sec: getComputedStyle(e).webkitTextSecurity, ac: e.getAttribute('autocomplete'),
        any: document.querySelectorAll('input[type=password]').length }; }""")
    mac = label == 'Mac X'
    if mac:
        ok(info and info['type'] == 'text' and info['sec'] == 'disc' and info['ac'] == 'off', T + 'password box is a dotted text box, AutoFill off ' + str(info))
        ok(info['any'] == 0, T + 'no password-type boxes left anywhere on the page (%s)' % info['any'])
    else:
        ok(info and info['type'] == 'password', T + 'real password box kept ' + str(info))
    await pg.evaluate("() => { window.__rb = 0; new MutationObserver(function(){ window.__rb++; }).observe(document.getElementById('bp937'), { childList: true }); window.__fo=[]; document.addEventListener('focusout', function(e){ window.__fo.push((e.target.id||e.target.tagName)+'>'+((e.relatedTarget&&(e.relatedTarget.id||e.relatedTarget.tagName))||'none')); }, true); }")
    await pg.focus('#bp937-em'); await pg.keyboard.type('stan@x.com')
    await pg.focus('#bp937-pw'); await pg.keyboard.type('Plumb3r!2026')
    v = await pg.evaluate("() => document.getElementById('bp937-pw').value")
    if v != 'Plumb3r!2026': print('    debug', await pg.evaluate("() => [document.activeElement && (document.activeElement.id || document.activeElement.tagName), document.getElementById('bp937-em').value, !!document.getElementById('bp937-pw').offsetParent, window.__rb, window.__fo.slice(0,5), (function(){var e=document.getElementById('bp937-pw'); var c=document.getElementById('bp937'); return [e.disabled, e.getClientRects().length, getComputedStyle(e).visibility, getComputedStyle(e).display, c.parentElement.tagName, c.parentElement.id, getComputedStyle(c.parentElement).display, !!e.closest('[inert]')]})()]"))
    ok(v == 'Plumb3r!2026', T + 'typing goes into the box')
    await pg.evaluate("() => document.getElementById('bp937-in').click()"); await pg.wait_for_timeout(1500)
    ok(sent and sent[-1] == 'Plumb3r!2026', T + 'Sign in sends exactly what was typed')
    if mac:
        await pg.evaluate("() => { var d = document.createElement('div'); d.innerHTML = '<input id=\"later\" type=\"password\">'; document.body.appendChild(d); }")
        await pg.wait_for_timeout(200)
        t = await pg.evaluate("() => document.getElementById('later').type")
        ok(t == 'text', T + 'boxes added later are changed too (%s)' % t)
    ok(not errs, T + 'no page errors ' + str(errs[:2]))
    await ctx.close()
async def main():
    srv = subprocess.Popen(['python3','-m','http.server',str(PORT),'--directory',REPO],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL); time.sleep(1)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch()
            for page in ('desktop.html', 'index.html', 'beta/desktop.html'):
                for label, shell, plat, touch in (('Mac X', True, 'MacIntel', 0), ('iPad X', True, 'MacIntel', 5), ('iPhone X', True, 'iPhone', 5), ('Mac W', False, 'MacIntel', 0)):
                    await run(b, page, label, shell, plat, touch)
            await b.close()
    finally: srv.terminate()
    print('\n%d failure(s)' % len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
