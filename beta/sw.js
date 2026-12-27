/* BuildersPro service worker (v6.9.95)
   Good signal: you always get the newest app, as before.
   No signal (a basement, a crawlspace): the last copy you opened still launches.
   Weak signal: waits WAIT ms for the whole page, then opens the saved copy. The newest one
   keeps loading behind it and is used the next time the app opens.
   Only this app's own files are touched; sync, weather and other sites go straight through. */
var CACHE = 'bp-beta-v1';
var CORE = ['./', './index.html', './desktop.html', './manifest.webmanifest'];   /* the Command Center opens offline too */
var WAIT = 5000;
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){
    return Promise.all(CORE.map(function(f){ return c.add(new Request(f, { cache: 'no-cache' })).catch(function(){}); }));   /* one missing file no longer loses the rest */
  }).then(function(){ return self.skipWaiting(); }));
});
/* only this app's own older copies are cleared: live and beta share one website, and used to erase each other's */
var MINE = CACHE.replace(/v\d+$/, '');
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== CACHE && k.indexOf(MINE) === 0; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); }));
});
function keyFor(req){ var u = new URL(req.url); u.search = ''; u.hash = ''; return u.toString(); }
function saved(req){ return caches.open(CACHE).then(function(c){ return c.match(keyFor(req)); }); }
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* v6.3.1: always check GitHub for a newer copy, never reuse its 10-minute cache */
  var fresh = fetch(req, { cache: 'no-cache' }).then(function(res){
    if (!(res && res.ok && res.type === 'basic')) return { res: res, stored: Promise.resolve() };
    var copy = res.clone();
    return { res: res, stored: caches.open(CACHE).then(function(c){ return c.put(keyFor(req), copy); }) };   /* a download that breaks off part way is never saved */
  });
  if (req.mode !== 'navigate') {   /* small files: 3 seconds, then the saved copy (the 7.0 beta's rule) */
    var part = fresh.then(function(f){ f.stored.catch(function(){}); return f.res; });
    e.respondWith(Promise.race([part, new Promise(function(ok){ setTimeout(function(){ ok(null); }, 3000); })]).catch(function(){ return null; }).then(function(res){
      return res || saved(req).then(function(hit){ return hit || part; });
    }).catch(function(){ return Response.error(); }));
    return;
  }
  /* a page: use the new one only when all of it has arrived, so a weak signal can't leave it half loaded */
  e.waitUntil(fresh.then(function(f){ return f.stored; }).catch(function(){}));
  e.respondWith(saved(req).then(function(hit){
    if (!hit) return fresh.then(function(f){ f.stored.catch(function(){}); return f.res; }).catch(function(){
      return caches.open(CACHE).then(function(c){ return c.match(new URL(/desktop/.test(url.pathname) ? './desktop.html' : './index.html', self.location).toString()); }).then(function(h){ return h || Response.error(); });
    });
    var full = fresh.then(function(f){ return f.res.ok ? f.stored.then(function(){ return f.res; }) : hit; });
    var late = new Promise(function(ok){ setTimeout(function(){ ok(hit); }, WAIT); });
    return Promise.race([full, late]).catch(function(){ return hit; });
  }));
});
