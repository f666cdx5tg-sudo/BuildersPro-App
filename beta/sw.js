/* BuildersPro service worker (v3.64)
   Network first, saved copy as fallback: when you have signal you always get the
   newest app (so updates behave exactly as before); with no signal — a basement,
   a crawlspace — the last copy you opened still launches. Only this app's own
   files are touched; sync (GitHub), weather and other sites go straight through. */
var CACHE = 'bp-beta-v1';
var CORE = ['./', './index.html', './desktop.html', './manifest.webmanifest'];   /* v7.0: Command Center opens offline too */
self.addEventListener('install', function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){ return c.addAll(CORE).catch(function(){}); }).then(function(){ return self.skipWaiting(); }));
});
self.addEventListener('activate', function(e){
  e.waitUntil(caches.keys().then(function(ks){ return Promise.all(ks.filter(function(k){ return k !== CACHE; }).map(function(k){ return caches.delete(k); })); }).then(function(){ return self.clients.claim(); }));
});
function keyFor(req){ var u = new URL(req.url); u.search = ''; return u.toString(); }
self.addEventListener('fetch', function(e){
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  /* v7.0: one weak bar in a basement used to hang the app for up to a minute waiting on the network.
     Now the network gets 3 seconds; after that the saved copy opens and the fresh copy still saves for next time. */
  var net = fetch(req, { cache: 'no-cache' }).then(function(res){
      if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(CACHE).then(function(c){ c.put(keyFor(req), copy); }); }
      return res;
    });
  var page = url.pathname.split('/').pop() || 'index.html';
  var saved = function(){ return caches.match(keyFor(req)).then(function(hit){ return hit || (req.mode === 'navigate' ? caches.match(/desktop/.test(page) ? './desktop.html' : './index.html') : undefined); }); };
  e.respondWith(
    Promise.race([net.catch(function(){ return null; }), new Promise(function(r){ setTimeout(function(){ r('slow'); }, 3000); })]).then(function(first){
      if (first && first !== 'slow') return first;
      return saved().then(function(hit){ return hit || net; });
    }).catch(function(){ return saved().then(function(hit){ return hit || Response.error(); }); })
  );
  return;
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then(function(res){   /* v6.3.1: always check GitHub for a newer copy, never reuse its 10-minute cache */
      if (res && res.ok && res.type === 'basic') { var copy = res.clone(); caches.open(CACHE).then(function(c){ c.put(keyFor(req), copy); }); }
      return res;
    }).catch(function(){
      return caches.match(keyFor(req)).then(function(hit){
        return hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined) || Response.error();
      });
    })
  );
});
