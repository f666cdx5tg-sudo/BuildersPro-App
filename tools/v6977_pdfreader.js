<script id="v6977">
/* ══ v6.9.77 — PDF READER INSIDE THE APP ════════════════════════════════════════════════════════════
   Stan (Dec 15, 2026): "i want to be able to see the statement prior to it going out. add a pdf reader
   into the app."
   • window.bpPdfReader({ name, imgs | blob | src, sub, actions:[{label, color, primary, run}] })
     full-screen reader: every page, pinch or − / + to zoom, double-tap to zoom in/out, page x of y,
     buttons along the bottom (Email, Text, Share…).
   • PDFs the app makes (rent statements, owner ledgers) hand over their page pictures, so they open
     instantly with no signal. Any other PDF (leases, documents) is drawn with pdf.js (cdnjs; needs signal
     the first time it loads).
   • openDocSrc (tapping a PDF in Documents, a lease file…) now opens PDFs here instead of a new tab;
     pictures still open the old way.
   Same block on the iPhone field app and the Command Center, live and beta. ════════════════════════ */
(function(){
  'use strict';
  if (window.__bp6977) return; window.__bp6977 = 1;
  var MAC = !document.getElementById('s-home');
  var PDFJS = ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'];
  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function svg(p, s){ return '<svg viewBox="0 0 24 24" style="width:' + (s || 20) + 'px;height:' + (s || 20) + 'px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0">' + p + '</svg>'; }
  var pdfReady = null;
  function loadPdf(){
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfReady) return pdfReady;
    pdfReady = new Promise(function(res, rej){
      var i = 0;
      (function next(){
        if (i >= PDFJS.length) { pdfReady = null; return rej(new Error('Could not load the PDF reader — check your signal and try again')); }
        var url = PDFJS[i++], s = document.createElement('script'); s.src = url; s.async = true;
        s.onload = function(){ if (!window.pdfjsLib) return next(); try { pdfjsLib.GlobalWorkerOptions.workerSrc = url.replace('pdf.min.js', 'pdf.worker.min.js'); } catch(e){} res(window.pdfjsLib); };
        s.onerror = next; document.head.appendChild(s);
      })();
    });
    return pdfReady;
  }
  function toBuf(o){
    if (o.blob) return o.blob.arrayBuffer ? o.blob.arrayBuffer() : new Response(o.blob).arrayBuffer();
    var src = String(o.src || '');
    if (/^data:/.test(src)) { var b = atob(src.split(',')[1] || ''), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return Promise.resolve(a.buffer); }
    return fetch(src).then(function(r){ return r.arrayBuffer(); });
  }

  var CSS = document.createElement('style'); CSS.id = 'bp-v6977-css';
  CSS.textContent = '#bp-pdfr{position:fixed;inset:0;z-index:2147482550;background:#2c2c2e;color:#fff;display:flex;flex-direction:column;font-family:inherit}'
    + '#bp-pdfr .pr-top{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 10px 8px;background:#1c1c1e;border-bottom:1px solid #3a3a3c;flex:none}'
    + '#bp-pdfr .pr-ib{min-width:44px;height:44px;border-radius:22px;border:1px solid #3a3a3c;background:transparent;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer;font:inherit;font-weight:800;padding:0 10px;flex:none}'
    + '#bp-pdfr .pr-t{flex:1;min-width:0;line-height:1.2}#bp-pdfr .pr-t b{display:block;font-size:16px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#bp-pdfr .pr-t small{display:block;font-size:12.5px;font-weight:700;color:#aeaeb2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-pdfr .pr-body{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:14px 0 18px;touch-action:pan-x pan-y}'
    + '#bp-pdfr .pr-pages{margin:0 auto;padding:0 12px;box-sizing:border-box}'
    + '#bp-pdfr .pr-pg{display:block;width:100%;height:auto;background:#fff;margin:0 auto 14px;box-shadow:0 4px 18px rgba(0,0,0,.45);border-radius:3px}'
    + '#bp-pdfr .pr-msg{padding:40px 20px;text-align:center;font-weight:800;color:#d1d1d6;line-height:1.5}'
    + '#bp-pdfr .pr-bot{display:flex;gap:8px;flex-wrap:wrap;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));background:#1c1c1e;border-top:1px solid #3a3a3c;flex:none}'
    + '#bp-pdfr .pr-b{flex:1 1 30%;min-height:50px;border-radius:14px;border:1px solid #3a3a3c;background:transparent;color:#0A84FF;font:inherit;font-size:15px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;padding:0 10px;white-space:nowrap}'
    + '#bp-pdfr .pr-b.go{background:#0A84FF;border-color:#0A84FF;color:#fff;flex-basis:100%}';
  document.head.appendChild(CSS);
  var IC = { back: '<path d="M15 5l-7 7 7 7"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M12 5v14M5 12h14"/>' };

  window.bpPdfReader = function(o){
    o = o || {};
    var old = document.getElementById('bp-pdfr'); if (old) old.remove();
    var R = document.createElement('div'); R.id = 'bp-pdfr'; R.className = 'bp-fit-skip'; R.setAttribute('data-bp-wrap', '1');
    var acts = o.actions || [];
    R.innerHTML = '<div class="pr-top"><button class="pr-ib" data-r="close" aria-label="Back">' + svg(IC.back, 22) + '</button>'
      + '<div class="pr-t"><b>' + E(o.name || 'PDF') + '</b><small class="pr-n">' + E(o.sub || '') + '</small></div>'
      + '<button class="pr-ib" data-r="out" aria-label="Zoom out">' + svg(IC.minus, 20) + '</button><button class="pr-ib" data-r="in" aria-label="Zoom in">' + svg(IC.plus, 20) + '</button></div>'
      + '<div class="pr-body"><div class="pr-pages"><div class="pr-msg">Opening…</div></div></div>'
      + (acts.length ? '<div class="pr-bot">' + acts.map(function(a, i){ return '<button class="pr-b' + (a.primary ? ' go' : '') + '" data-act="' + i + '"' + (a.color ? ' style="color:' + a.color + '"' : '') + '>' + (a.icon ? svg(a.icon, 18) : '') + E(a.label) + '</button>'; }).join('') + '</div>' : '');
    document.body.appendChild(R);
    var body = R.querySelector('.pr-body'), box = R.querySelector('.pr-pages'), zoom = 1, n = 0;
    var maxW = function(){ return Math.min(body.clientWidth, MAC ? 900 : 9999); };
    function setZoom(z, cx, cy){
      z = Math.max(1, Math.min(4, z)); var k = z / zoom; if (Math.abs(k - 1) < 0.001) return;
      cx = cx == null ? body.clientWidth / 2 : cx; cy = cy == null ? body.clientHeight / 2 : cy;
      var sx = body.scrollLeft + cx, sy = body.scrollTop + cy; zoom = z; box.style.width = Math.round(maxW() * zoom) + 'px';
      body.scrollLeft = sx * k - cx; body.scrollTop = sy * k - cy;
    }
    box.style.width = maxW() + 'px';
    function pageLabel(){ if (!n) return; var top = body.scrollTop + 60, pgs = box.querySelectorAll('.pr-pg'), i = 0; for (var j = 0; j < pgs.length; j++) if (pgs[j].offsetTop <= top) i = j;
      R.querySelector('.pr-n').textContent = (o.sub ? o.sub + ' · ' : '') + 'page ' + (i + 1) + ' of ' + n; }
    body.addEventListener('scroll', pageLabel, { passive: true });
    function show(list){ n = list.length; box.innerHTML = ''; list.forEach(function(el){ el.className = 'pr-pg'; box.appendChild(el); }); pageLabel(); }
    if (o.imgs && o.imgs.length) show(o.imgs.map(function(u){ var im = new Image(); im.src = u; im.alt = 'page'; return im; }));
    else toBuf(o).then(function(buf){ return loadPdf().then(function(lib){ return lib.getDocument({ data: new Uint8Array(buf) }).promise; }); }).then(function(doc){
      var count = Math.min(doc.numPages, 80), out = [], W = Math.min(1600, Math.round((window.devicePixelRatio || 2) * maxW() * 1.5));
      function one(i){ if (i > count || !R.isConnected) { show(out); if (doc.numPages > count) box.insertAdjacentHTML('beforeend', '<div class="pr-msg">Showing the first ' + count + ' of ' + doc.numPages + ' pages.</div>'); return; }
        box.innerHTML = '<div class="pr-msg">Opening page ' + i + ' of ' + count + '…</div>';
        return doc.getPage(i).then(function(pg){ var v1 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: W / v1.width }), c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
          var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
          return pg.render({ canvasContext: g, viewport: vp }).promise.then(function(){ c.style.aspectRatio = c.width + ' / ' + c.height; out.push(c); return one(i + 1); }); }); }
      return one(1);
    }).catch(function(e){ box.innerHTML = '<div class="pr-msg">' + E((e && e.message) || 'This PDF could not be opened') + '</div>'; });
    /* pinch + double-tap zoom */
    var p0 = null, lastTap = 0;
    function dist(t){ var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
    body.addEventListener('touchstart', function(e){ if (e.touches.length === 2) { var r = body.getBoundingClientRect(); p0 = { d: dist(e.touches), z: zoom, x: (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left, y: (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top }; } }, { passive: true });
    body.addEventListener('touchmove', function(e){ if (p0 && e.touches.length === 2) { e.preventDefault(); setZoom(p0.z * dist(e.touches) / p0.d, p0.x, p0.y); } }, { passive: false });
    body.addEventListener('touchend', function(e){ if (e.touches.length < 2) p0 = null;
      if (e.changedTouches.length === 1 && !e.touches.length) { var t = Date.now(); if (t - lastTap < 300) { var r = body.getBoundingClientRect(), c = e.changedTouches[0]; setZoom(zoom > 1.2 ? 1 : 2.2, c.clientX - r.left, c.clientY - r.top); lastTap = 0; } else lastTap = t; } }, { passive: true });
    body.addEventListener('dblclick', function(e){ var r = body.getBoundingClientRect(); setZoom(zoom > 1.2 ? 1 : 2.2, e.clientX - r.left, e.clientY - r.top); });
    function close(){ R.remove(); window.removeEventListener('resize', onRs); try { if (o.onClose) o.onClose(); } catch(e){} }
    function onRs(){ box.style.width = Math.round(maxW() * zoom) + 'px'; }
    window.addEventListener('resize', onRs);
    R.addEventListener('click', function(e){ var b = e.target.closest('[data-r],[data-act]'); if (!b) return;
      var r = b.getAttribute('data-r');
      if (r === 'close') return close();
      if (r === 'in') return setZoom(zoom * 1.5);
      if (r === 'out') return setZoom(zoom / 1.5);
      var a = acts[+b.getAttribute('data-act')]; if (a && a.run) { try { a.run({ close: close }); } catch(err){ console.error(err); } }
    });
    return { close: close };
  };

  /* PDFs anywhere in the app (Documents, lease files) open in the reader instead of a new tab */
  var prevOpen = window.openDocSrc;
  if (typeof prevOpen === 'function') window.openDocSrc = function(src){
    if (src && /^data:application\/pdf/i.test(String(src))) { var nm = 'PDF'; try { var d = (window.DB && DB.documents || []).find(function(x){ return x && x.fileSrc === src; }); if (d) nm = d.name || d.title || nm; } catch(e){}
      return window.bpPdfReader({ src: src, name: nm, actions: [{ label: 'Open outside the app', run: function(){ prevOpen(src); } }] }); }
    return prevOpen.apply(this, arguments);
  };
  console.log('[BP' + (MAC ? ' Mac' : '') + '] v6.9.77 — PDF reader in the app');
})();
</script>
