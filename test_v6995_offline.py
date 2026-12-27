"""v6.9.95 — opens with no signal and with a weak one. Field app and Command Center, live and beta.
A small server stands in for GitHub Pages so the signal can be slowed, cut half way, or lost.
Run from repo root: python3 test_v6995_offline.py      Exit 0 = all pass."""
import asyncio, os, sys, threading, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.async_api import async_playwright
REPO = os.path.dirname(os.path.abspath(__file__)); PORT = 9695
MODE = {'m': 'good', 'tag': ''}; fails = []
class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=REPO, **k)
    def log_message(self, *a): pass
    def do_GET(self):
        path = self.path.split('?')[0]; page = path.endswith('.html') or path.endswith('/')
        if MODE['m'] == 'none': self.close_connection = True; self.connection.close(); return
        if not page or path.endswith('/'): return super().do_GET()
        body = open(os.path.join(REPO, path.lstrip('/')), 'rb').read() + MODE['tag'].encode()
        self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers()
        try:
            if MODE['m'] == 'good': self.wfile.write(body)
            elif MODE['m'] == 'cut': self.wfile.write(body[:200000]); self.wfile.flush(); self.connection.close()
            else: self.wfile.write(body[:200000]); self.wfile.flush(); time.sleep(9); self.wfile.write(body[200000:])   # weak: starts, then stalls
        except OSError: pass
def ok(c, m):
    print(('  PASS ' if c else '  FAIL ') + m)
    if not c: fails.append(m)
async def one(b, page, label):
    MODE.update(m='good', tag=''); ctx = await b.new_context(viewport={'width': 390, 'height': 844} if 'index' in page else {'width': 1440, 'height': 900})
    await ctx.route(lambda u: 'localhost' not in u, lambda r: r.abort()); pg = await ctx.new_page(); url = 'http://localhost:%d/%s' % (PORT, page)
    ver = lambda: pg.evaluate("typeof APP_VERSION === 'string' ? APP_VERSION : ''")
    await pg.goto(url); v = await ver(); key = url
    await pg.evaluate("navigator.serviceWorker.ready.then(function(){ return 1; })")
    for _ in range(40):
        if await pg.evaluate("(k) => caches.match(k).then(function(h){ return !!h && !!navigator.serviceWorker.controller; })", key): break
        await pg.wait_for_timeout(250)
    MODE['m'] = 'none'; await pg.goto(url); ok(await ver() == v and v, label + ': opens with no signal')
    await pg.goto(url + '?t=123'); ok(await ver() == v, label + ': opens with no signal when the address has a time stamp')
    MODE['m'] = 'cut'; await pg.goto(url); ok(await ver() == v, label + ': signal drops half way: the whole saved copy opens')
    MODE.update(m='weak', tag='<i id="newer"></i>'); t = time.time(); await pg.goto(url, wait_until='commit'); await pg.wait_for_function("typeof APP_VERSION === 'string'"); s = time.time() - t
    ok(s < 8, label + ': weak signal opens the saved copy in %.1f s (was the full 9+ s wait)' % s)
    await pg.wait_for_timeout(6000); MODE['m'] = 'none'; await pg.goto(url); ok(await pg.evaluate("!!document.getElementById('newer')"), label + ': the newer page it kept loading is there next time')
    MODE.update(m='good', tag='<i id="newest"></i>'); await pg.goto(url); ok(await pg.evaluate("!!document.getElementById('newest')"), label + ': good signal always gets the newest page')
    await ctx.close()
async def both(b):
    MODE.update(m='good', tag=''); ctx = await b.new_context(); await ctx.route(lambda u: 'localhost' not in u, lambda r: r.abort()); pg = await ctx.new_page()
    for p in ('index.html', 'beta/index.html'):
        await pg.goto('http://localhost:%d/%s' % (PORT, p)); await pg.evaluate("navigator.serviceWorker.ready.then(function(){ return 1; })"); await pg.wait_for_timeout(1500)
    k = await pg.evaluate('caches.keys()'); ok('bp-app-v1' in k and 'bp-beta-v1' in k, 'live and beta keep their own offline copies (%s)' % k); await ctx.close()
async def main():
    srv = ThreadingHTTPServer(('localhost', PORT), H); srv.daemon_threads = True; threading.Thread(target=srv.serve_forever, daemon=True).start()
    async with async_playwright() as p:
        b = await p.chromium.launch()
        for page, label in (('index.html', 'Live iPhone'), ('desktop.html', 'Live Mac'), ('beta/desktop.html', 'Beta Mac')): await one(b, page, label)
        await both(b); await b.close()
    print('ALL PASS' if not fails else '%d FAILED' % len(fails)); sys.exit(1 if fails else 0)
asyncio.run(main())
