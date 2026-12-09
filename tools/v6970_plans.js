<script id="v6970">
/* ══ v6.9.70 — PLANS (blueprints) on every job ═══════════════════════════════════════════════
   Stan (Dec 9, 2026): "Add blueprint to the Builderspro". He picked all four: store & view plans,
   mark them up, pin punch items on the plan, and have AI read the plans. Live and beta.
   Model — one new collection DB.plans, one record per sheet:
     { id, jobId, name, order, src (JPEG of the sheet), thumb, w, h, marks:[...], pins:[...], ai }
   It syncs like every other collection (iCloud file + Supabase); sheets are pictures, so a plan
   opens with no signal (basements). Marks and pins are stored as 0–1 positions on the sheet, so
   they land in the same spot on iPhone, iPad and Mac.
   • Add plans: PDF (every page becomes a sheet) or photos of paper plans.
   • Viewer: pinch / scroll to zoom, drag to move, double-tap to zoom, swipe or ‹ › between sheets.
   • Draw: pen + text notes in his meaning colors, Undo.
   • Pin: tap the plan → a punch item is made in that job (and space), with a numbered pin.
     Pin is red while open, green when done (same item as on the Punch list).
   • AI read: Claude reads the sheet and suggests spaces + checklist items; he ticks what to add.
   Strictly inside the job (job isolation rule). Line icons only. Same block in both apps. ═══════ */
(function(){
  'use strict';
  if (window.__bp6970) return; window.__bp6970 = 1;
  var MAC = !document.getElementById('s-home');
  if (window.BP_COLLECTIONS && BP_COLLECTIONS.indexOf('plans') < 0) BP_COLLECTIONS.push('plans');
  var PDFJS = ['https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'];
  var SHEET_MAX = 3000, SHEET_Q = 0.72, THUMB_MAX = 420;
  var COLORS = [['#FF3B30', 'Red'], ['#0A84FF', 'Blue'], ['#30D158', 'Green'], ['#FF9F0A', 'Orange'], ['#BF5AF2', 'Purple'], ['#111111', 'Black']];

  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function nid(){ try { if (typeof uid === 'function') return uid(); } catch(e){} return 'pb' + Date.now() + '_' + Math.random().toString(36).slice(2,7); }
  function iso(){ return new Date().toISOString(); }
  function persist(){ try { if (typeof bpSave === 'function') bpSave(); else if (typeof saveDB === 'function') saveDB(); else save(); } catch(e){ try { saveDB(); } catch(e2){ try { save(); } catch(e3){} } } }
  function say(t){ try { if (typeof toast === 'function') toast(t); } catch(e){} }
  function plans(){ if (!Array.isArray(DB.plans)) DB.plans = []; return DB.plans; }
  function sheetsFor(jobId){ return plans().filter(function(p){ return p && p.jobId === jobId; }).sort(function(a, b){ return (a.order || 0) - (b.order || 0) || String(a.created || '').localeCompare(String(b.created || '')); }); }
  function sheet(id){ return plans().find(function(p){ return p && p.id === id; }); }
  function job(id){ return (DB.jobs || []).find(function(j){ return j && j.id === id; }); }
  function punch(id){ return (DB.punchlist || []).find(function(x){ return x && x.id === id; }); }
  function roomsFor(jobId){ return (DB.rooms || []).filter(function(r){ return r && r.jobId === jobId; }).sort(function(a, b){ return (a.order || 0) - (b.order || 0); }); }
  function touch(s){ s.updatedAt = iso(); persist(); }

  /* ── line icons (tabler style) ── */
  var P = {
    plans: '<path d="M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13"/><path d="M9 4v13"/><path d="M15 7v13"/>',
    plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
    back: '<path d="M15 6l-6 6l6 6"/>',
    next: '<path d="M9 6l6 6l-6 6"/>',
    chev: '<path d="M9 6l6 6l-6 6"/>',
    hand: '<path d="M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5"/><path d="M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5"/><path d="M14 5.5a1.5 1.5 0 0 1 3 0v6.5"/><path d="M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47"/>',
    pen: '<path d="M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4"/><path d="M13.5 6.5l4 4"/>',
    text: '<path d="M6 4h12"/><path d="M12 4v16"/><path d="M9 20h6"/>',
    pin: '<path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/><path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0z"/>',
    undo: '<path d="M9 14l-4 -4l4 -4"/><path d="M5 10h11a4 4 0 1 1 0 8h-1"/>',
    spark: '<path d="M12 3l1.8 5.2l5.2 1.8l-5.2 1.8l-1.8 5.2l-1.8 -5.2l-5.2 -1.8l5.2 -1.8z"/><path d="M19 15l.7 2l2 .7l-2 .7l-.7 2l-.7 -2l-2 -.7l2 -.7z"/>',
    dots: '<path d="M5 12h.01"/><path d="M12 12h.01"/><path d="M19 12h.01"/>',
    x: '<path d="M18 6l-12 12"/><path d="M6 6l12 12"/>',
    file: '<path d="M14 3v4a1 1 0 0 0 1 1h4"/><path d="M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2z"/>',
    camera: '<path d="M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2"/><path d="M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
    check: '<path d="M5 12l5 5l10 -10"/>',
    fit: '<path d="M4 8v-2a2 2 0 0 1 2 -2h2"/><path d="M4 16v2a2 2 0 0 0 2 2h2"/><path d="M16 4h2a2 2 0 0 1 2 2v2"/><path d="M16 20h2a2 2 0 0 0 2 -2v-2"/>'
  };
  function ic(n, px, sw){ return '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:' + (px || 22) + 'px;height:' + (px || 22) + 'px;flex:none;fill:none;stroke:currentColor;stroke-width:' + (sw || 2) + ';stroke-linecap:round;stroke-linejoin:round">' + (P[n] || '') + '</svg>'; }

  /* ── styles ── */
  var CSS = document.createElement('style'); CSS.id = 'bp-plans-css';
  CSS.textContent = ''
    + '#bp-plans{position:fixed;inset:0;z-index:2147482000;background:var(--bg,#0f0f0f);color:var(--text,#f0f0f0);display:flex;flex-direction:column;font-family:inherit;-webkit-user-select:none;user-select:none}'
    + '#bp-plans .pl-hd{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;border-bottom:1px solid var(--border,#2a2a2a);background:var(--card,#1a1a1a);flex:0 0 auto}'
    + '#bp-plans .pl-ib{min-width:44px;height:44px;border-radius:22px;border:1px solid var(--border,#333);background:transparent;color:var(--text,#f0f0f0);display:flex;align-items:center;justify-content:center;cursor:pointer;padding:0 10px;font:inherit;font-weight:800;gap:6px;flex:0 0 auto}'
    + '#bp-plans .pl-ib.blue{color:var(--accent,#0A84FF);border-color:var(--accent,#0A84FF)}'
    + '#bp-plans .pl-ib:disabled{opacity:.35}'
    + '#bp-plans .pl-title{flex:1;min-width:0}'
    + '#bp-plans .pl-title b{display:block;font-size:18px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-plans .pl-title span{display:block;font-size:12.5px;color:var(--muted,#9e9e9e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-plans .pl-body{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:14px 14px calc(20px + env(safe-area-inset-bottom,0px))}'
    + '#bp-plans .pl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(' + (MAC ? 220 : 150) + 'px,1fr));gap:12px}'
    + '#bp-plans .pl-card{background:var(--card,#1a1a1a);border:1px solid var(--border,#2a2a2a);border-radius:14px;overflow:hidden;cursor:pointer;position:relative}'
    + '#bp-plans .pl-card .th{aspect-ratio:4/3;background:#fff;display:flex;align-items:center;justify-content:center}'
    + '#bp-plans .pl-card .th img{max-width:100%;max-height:100%;object-fit:contain;display:block}'
    + '#bp-plans .pl-card .nm{padding:8px 10px 2px;font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-plans .pl-card .sb{padding:0 10px 9px;font-size:12px;color:var(--muted,#9e9e9e);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-plans .pl-empty{text-align:center;padding:50px 20px;color:var(--muted,#9e9e9e);font-size:15px}'
    + '#bp-plans .pl-big{min-height:52px;border-radius:14px;border:none;background:var(--accent,#0A84FF);color:#fff;font:inherit;font-size:16px;font-weight:800;padding:0 20px;display:inline-flex;align-items:center;gap:8px;cursor:pointer}'
    + '#bp-plans .pl-stage{flex:1;min-height:0;position:relative;overflow:hidden;background:#2c2c2e;touch-action:none}'
    + '#bp-plans .pl-pz{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}'
    + '#bp-plans .pl-pz img{display:block;width:100%;height:100%;pointer-events:none;background:#fff}'
    + '#bp-plans .pl-pz svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}'
    + '#bp-plans .pl-tools{display:flex;gap:6px;justify-content:center;align-items:center;padding:8px 6px calc(8px + env(safe-area-inset-bottom,0px));background:var(--card,#1a1a1a);border-top:1px solid var(--border,#2a2a2a);flex:0 0 auto;overflow-x:auto}'
    + '#bp-plans .pl-tool{flex:1 1 0!important;min-width:0;max-width:76px;height:54px;border-radius:14px;border:1px solid var(--border,#333);background:transparent;color:var(--text,#f0f0f0);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;font:inherit;font-size:10.5px;font-weight:800;padding:0 2px;white-space:nowrap;overflow:hidden}'
    + '#bp-plans .pl-tool.on{background:var(--accent,#0A84FF);border-color:var(--accent,#0A84FF);color:#fff}'
    + '#bp-plans .pl-dot{width:22px;height:22px;border-radius:11px;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35)}'
    + '#bp-plans .pl-hint{position:absolute;left:50%;top:10px;transform:translateX(-50%);background:rgba(0,0,0,.72);color:#fff;font-size:13px;font-weight:700;padding:6px 12px;border-radius:12px;pointer-events:none;white-space:nowrap}'
    + '#bp-plans .pl-pages{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;background:rgba(0,0,0,.72);color:#fff;border-radius:24px;padding:2px;font-size:14px;font-weight:800;white-space:nowrap}'
    + '#bp-plans .pl-pages button{width:44px;height:44px;border:none;background:none;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer}'
    + '#bp-plans .pl-pages button:disabled{opacity:.3}'
    + '#bp-plans .pl-busy{position:absolute;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;color:#fff;font-size:16px;font-weight:800;z-index:5;text-align:center;padding:20px}'
    + '.pl-sheet-bg{position:fixed;inset:0;z-index:2147482500;background:rgba(0,0,0,.5);display:flex;align-items:flex-end;justify-content:center}'
    + (MAC ? '.pl-sheet-bg{align-items:center}' : '')
    + '.pl-sheet{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:var(--card,#1a1a1a);color:var(--text,#f0f0f0);border-radius:' + (MAC ? '18px' : '18px 18px 0 0') + ';padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px));box-shadow:0 -10px 40px rgba(0,0,0,.4);font-family:inherit}'
    + '.pl-sheet h3{margin:0 0 10px;font-size:18px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.pl-sheet label{display:block;font-size:12px;font-weight:800;color:var(--muted,#9e9e9e);margin:10px 0 4px;text-transform:uppercase;letter-spacing:.04em}'
    + '.pl-sheet textarea,.pl-sheet input,.pl-sheet select{width:100%;box-sizing:border-box;min-height:46px;border-radius:12px;border:1px solid var(--border,#333);background:var(--bg,#0f0f0f);color:var(--text,#f0f0f0);font:inherit;font-size:16px;padding:10px 12px}'
    + '.pl-sheet textarea{min-height:80px;resize:vertical}'
    + '.pl-row{display:flex;gap:8px;margin-top:14px}'
    + '.pl-row button{flex:1;min-height:50px;border-radius:14px;border:1px solid var(--border,#333);background:transparent;color:var(--text,#f0f0f0);font:inherit;font-size:16px;font-weight:800;cursor:pointer}'
    + '.pl-row button.go{background:var(--accent,#0A84FF);border-color:var(--accent,#0A84FF);color:#fff}'
    + '.pl-row button.red{color:#FF3B30;border-color:#FF3B30}'
    + '.pl-row button.green{background:#30D158;border-color:#30D158;color:#fff}'
    + '.pl-menu button{display:flex;align-items:center;gap:10px;width:100%;min-height:52px;border:none;border-bottom:1px solid var(--border,#2a2a2a);background:none;color:var(--text,#f0f0f0);font:inherit;font-size:16px;font-weight:700;cursor:pointer;text-align:left;padding:0 4px}'
    + '.pl-menu button.red{color:#FF3B30}'
    + '.pl-ai-room{border:1px solid var(--border,#333);border-radius:12px;padding:8px 10px;margin-top:8px}'
    + '.pl-ai-room .rh,.pl-ai-room .it{display:flex;align-items:center;gap:10px;min-height:40px;cursor:pointer}'
    + '.pl-ai-room .rh{font-weight:900;font-size:15px}.pl-ai-room .it{font-size:14px;padding-left:28px}'
    + '.pl-ai-room .tx{flex:1;min-width:0}.pl-ai-room .rh .tx{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.pl-ck{width:22px;height:22px;border-radius:6px;border:2px solid var(--muted,#9e9e9e);flex:none;display:flex;align-items:center;justify-content:center;color:#fff}'
    + '.pl-ck.on{background:#30D158;border-color:#30D158}'
    + '#jd-plans-section .pl-jrow{cursor:pointer;display:flex;align-items:center;gap:10px;min-height:52px;padding:0 14px;background:var(--card,#1a1a1a);border:1px solid var(--border,#2a2a2a);border-radius:14px;font-size:15px;font-weight:800;color:var(--text,#f0f0f0)}';
  document.head.appendChild(CSS);

  /* ── loading pdf.js only when a PDF is added (needs signal once; viewing never does) ── */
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
  function canvasJpeg(c, max, q){
    var w = c.width, h = c.height, k = Math.min(1, max / Math.max(w, h));
    if (k >= 1) return c.toDataURL('image/jpeg', q);
    var o = document.createElement('canvas'); o.width = Math.max(1, Math.round(w * k)); o.height = Math.max(1, Math.round(h * k));
    var g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height);
    var u = o.toDataURL('image/jpeg', q); o.width = o.height = 0; return u;
  }
  function sheetFromCanvas(c){ var full = canvasJpeg(c, SHEET_MAX, SHEET_Q), th = canvasJpeg(c, THUMB_MAX, 0.7); var k = Math.min(1, SHEET_MAX / Math.max(c.width, c.height)); return { src: full, thumb: th, w: Math.round(c.width * k), h: Math.round(c.height * k) }; }
  function readAsDataUrl(f){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; r.readAsDataURL(f); }); }
  function readAsBuf(f){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = function(){ rej(r.error); }; r.readAsArrayBuffer(f); }); }
  function imgFile(f){
    return readAsDataUrl(f).then(function(u){ return new Promise(function(res, rej){
      var im = new Image(); im.onload = function(){ var c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0); var s = sheetFromCanvas(c); c.width = c.height = 0; res([s]); };
      im.onerror = function(){ rej(new Error('That picture could not be read')); }; im.src = u; }); });
  }
  function pdfFile(f, progress){
    return Promise.all([loadPdf(), readAsBuf(f)]).then(function(r){
      return r[0].getDocument({ data: new Uint8Array(r[1]) }).promise.then(function(doc){
        var out = [], n = doc.numPages;
        if (n > 60 && !confirm('This PDF has ' + n + ' pages. Add all of them?')) return out;
        var p = Promise.resolve();
        for (var i = 1; i <= n; i++) (function(i){ p = p.then(function(){
          progress && progress(i, n);
          return doc.getPage(i).then(function(pg){
            var v1 = pg.getViewport({ scale: 1 }), sc = Math.min(4, SHEET_MAX / Math.max(v1.width, v1.height)), vp = pg.getViewport({ scale: sc });
            var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
            return pg.render({ canvasContext: g, viewport: vp }).promise.then(function(){ out.push(sheetFromCanvas(c)); c.width = c.height = 0; try { pg.cleanup(); } catch(e){} });
          });
        }); })(i);
        return p.then(function(){ try { doc.destroy(); } catch(e){} return out; });
      });
    });
  }
  function baseName(f){ return String(f.name || 'Plan').replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim() || 'Plan'; }
  function addFiles(jobId, files){
    files = [].slice.call(files || []); if (!files.length) return Promise.resolve(0);
    var made = 0, start = sheetsFor(jobId).length;
    busy('Adding plans…');
    var p = Promise.resolve();
    files.forEach(function(f){ p = p.then(function(){
      var isPdf = /pdf/i.test(f.type) || /\.pdf$/i.test(f.name || '');
      return (isPdf ? pdfFile(f, function(i, n){ busy('Reading ' + E(baseName(f)) + '<br>page ' + i + ' of ' + n); }) : imgFile(f)).then(function(list){
        list.forEach(function(s, k){
          var t = iso();
          plans().push({ id: nid(), jobId: jobId, name: baseName(f) + (list.length > 1 ? ' – p' + (k + 1) : ''), order: start + made, src: s.src, thumb: s.thumb, w: s.w, h: s.h, marks: [], pins: [], created: t, updatedAt: t });
          made++;
        });
      }).catch(function(err){ say((err && err.message) || 'Could not add ' + baseName(f)); });
    }); });
    return p.then(function(){ busy(null); if (made) { persist(); say(made === 1 ? '1 sheet added' : made + ' sheets added'); } return made; });
  }

  /* ── state ── */
  var V = { open: false, jobId: '', sheetId: '', mode: 'view', color: COLORS[0][0], s: 1, tx: 0, ty: 0, fit: 1 };
  var root = null;
  function busy(html){
    if (!root) return; var b = root.querySelector('.pl-busy');
    if (!html) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('div'); b.className = 'pl-busy'; root.appendChild(b); }
    b.innerHTML = html;
  }
  function picker(jobId, camera){
    var inp = document.createElement('input'); inp.type = 'file'; inp.style.display = 'none';
    if (camera) { inp.accept = 'image/*'; inp.setAttribute('capture', 'environment'); }
    else { inp.accept = 'application/pdf,.pdf,image/*'; inp.multiple = true; }
    inp.setAttribute('data-plans-input', camera ? 'camera' : 'files');
    inp.onchange = function(){ var fs = inp.files; addFiles(jobId, fs).then(function(n){ inp.remove(); if (n) { var L = sheetsFor(jobId); if (V.sheetId) draw(); else if (n && L.length === n) { V.sheetId = L[0].id; draw(); } else draw(); } }); };
    document.body.appendChild(inp); inp.click();
  }

  window.bpPlansOpen = function(jobId, sheetId){
    if (!jobId) { try { jobId = (typeof currentJobId !== 'undefined' && currentJobId) || localStorage.getItem('bp_active_job') || ''; } catch(e){} }
    if (!job(jobId)) { say('Open a job first'); return; }
    V.open = true; V.jobId = jobId; V.sheetId = sheetId || ''; V.mode = 'view';
    if (!root) { root = document.createElement('div'); root.id = 'bp-plans'; document.body.appendChild(root); }
    root.style.display = 'flex'; draw();
  };
  window.bpPlansClose = function(){
    V.open = false; V.sheetId = ''; if (root) { root.remove(); root = null; }
    closeSheet(); repaintJob();
  };
  function repaintJob(){
    try { if (MAC) { if (typeof currentJobId !== 'undefined' && currentJobId && typeof renderDesktopJobDetail === 'function' && document.getElementById('view-job-detail')) renderDesktopJobDetail(currentJobId); }
          else if (typeof renderJobDetail === 'function' && V.jobId && document.getElementById('s-job-detail') && document.getElementById('s-job-detail').classList.contains('active')) renderJobDetail(V.jobId); } catch(e){}
  }

  function draw(){ if (!root) return; if (V.sheetId && sheet(V.sheetId)) drawSheet(); else { V.sheetId = ''; drawList(); } }

  /* ── list of sheets ── */
  function drawList(){
    var j = job(V.jobId), L = sheetsFor(V.jobId);
    root.innerHTML = '<div class="pl-hd">'
      + '<button class="pl-ib" data-pl="close" aria-label="Back">' + ic('back', 24) + '</button>'
      + '<div class="pl-title"><b>Plans</b><span>' + E(j ? j.name : '') + (L.length ? ' · ' + L.length + ' sheet' + (L.length === 1 ? '' : 's') : '') + '</span></div>'
      + (MAC ? '' : '<button class="pl-ib" data-pl="cam" aria-label="Photo of a plan">' + ic('camera', 22) + '</button>')
      + '<button class="pl-ib blue" data-pl="add" aria-label="Add plans">' + ic('plus', 22) + (MAC ? 'Add plans' : '') + '</button>'
      + '</div><div class="pl-body">'
      + (L.length ? '<div class="pl-grid">' + L.map(function(s){
          var pins = livePins(s), open = pins.filter(function(p){ var x = punch(p.punchId); return x && !x.done; }).length;
          return '<div class="pl-card" data-sheet="' + E(s.id) + '"><div class="th"><img alt="" src="' + E(s.thumb || s.src) + '"/></div>'
            + '<div class="nm">' + E(s.name) + '</div><div class="sb">' + (pins.length ? '<span style="color:' + (open ? '#FF3B30' : '#30D158') + '">' + open + ' open</span> · ' + pins.length + ' pin' + (pins.length === 1 ? '' : 's') : 'No pins') + ((s.marks || []).length ? ' · marked up' : '') + '</div></div>';
        }).join('') + '</div>'
        : '<div class="pl-empty">' + ic('plans', 54, 1.5) + '<div style="margin:12px 0 18px">No plans on this job yet.<br>Add a PDF of the drawings or a photo of a paper plan.</div>'
          + '<button class="pl-big" data-pl="add">' + ic('file', 22) + 'Add plans</button>'
          + (MAC ? '' : '<div style="margin-top:12px"><button class="pl-big" data-pl="cam" style="background:transparent;border:1px solid var(--border,#333);color:var(--text,#f0f0f0)">' + ic('camera', 22) + 'Photo of a plan</button></div>') + '</div>')
      + '</div>';
    root.onclick = function(e){
      var b = e.target.closest('[data-pl]'), c = e.target.closest('[data-sheet]');
      if (b) { var a = b.getAttribute('data-pl'); if (a === 'close') bpPlansClose(); else if (a === 'add') picker(V.jobId, false); else if (a === 'cam') picker(V.jobId, true); return; }
      if (c) { V.sheetId = c.getAttribute('data-sheet'); V.mode = 'view'; draw(); }
    };
  }

  /* ── one sheet ── */
  function livePins(s){ return (s.pins || []).filter(function(p){ return !!punch(p.punchId); }); }
  function drawSheet(){
    var s = sheet(V.sheetId), L = sheetsFor(V.jobId), at = L.indexOf(s);
    var tool = function(m, icon, label){ return '<button class="pl-tool' + (V.mode === m ? ' on' : '') + '" data-mode="' + m + '">' + ic(icon, 22) + label + '</button>'; };
    root.innerHTML = '<div class="pl-hd">'
      + '<button class="pl-ib" data-pl="list" aria-label="All sheets">' + ic('back', 24) + '</button>'
      + '<div class="pl-title"><b>' + E(s.name) + '</b><span>Sheet ' + (at + 1) + ' of ' + L.length + ' · ' + E((job(V.jobId) || {}).name || '') + '</span></div>'
      + '<button class="pl-ib" data-pl="menu" aria-label="Sheet options">' + ic('dots', 24, 3) + '</button>'
      + '</div>'
      + '<div class="pl-stage"><div class="pl-pz"><img alt="" src="' + E(s.src) + '" draggable="false"/><svg viewBox="0 0 ' + s.w + ' ' + s.h + '" preserveAspectRatio="none"></svg></div>'
      + (V.mode === 'pin' ? '<div class="pl-hint">Tap the plan where the item is</div>' : V.mode === 'text' ? '<div class="pl-hint">Tap where the note goes</div>' : V.mode === 'draw' ? '<div class="pl-hint">Draw with one finger · pinch to zoom</div>' : '')
      + (L.length > 1 ? '<div class="pl-pages"><button data-pl="prev" aria-label="Previous sheet"' + (at <= 0 ? ' disabled' : '') + '>' + ic('back', 22) + '</button><span>' + (at + 1) + ' of ' + L.length + '</span><button data-pl="next" aria-label="Next sheet"' + (at >= L.length - 1 ? ' disabled' : '') + '>' + ic('next', 22) + '</button></div>' : '')
      + '</div>'
      + '<div class="pl-tools">' + tool('view', 'hand', 'Move') + tool('draw', 'pen', 'Draw') + tool('text', 'text', 'Note') + tool('pin', 'pin', 'Pin')
      + '<button class="pl-tool" data-pl="color" aria-label="Color"><span class="pl-dot" style="background:' + V.color + '"></span>Color</button>'
      + '<button class="pl-tool" data-pl="undo"' + ((s.marks || []).length ? '' : ' disabled style="opacity:.35"') + '>' + ic('undo', 22) + 'Undo</button>'
      + (MAC ? '<button class="pl-tool" data-pl="fit">' + ic('fit', 22) + 'Fit</button>' : '')
      + '<button class="pl-tool" data-pl="ai" style="color:#BF5AF2">' + ic('spark', 22) + 'AI read</button>'
      + '</div>';
    var stage = root.querySelector('.pl-stage'), pz = root.querySelector('.pl-pz');
    pz.style.width = s.w + 'px'; pz.style.height = s.h + 'px';
    var keep = V.keepView === s.id; V.keepView = '';
    requestAnimationFrame(function(){ fitView(stage, s, keep); paintMarks(); });
    root.onclick = function(e){
      var b = e.target.closest('[data-pl]'), m = e.target.closest('[data-mode]');
      if (m) { V.mode = m.getAttribute('data-mode'); V.keepView = s.id; drawSheet(); return; }
      if (!b || b.disabled) return;
      var a = b.getAttribute('data-pl');
      if (a === 'list') { V.sheetId = ''; draw(); }
      else if (a === 'prev' && at > 0) { V.sheetId = L[at - 1].id; draw(); }
      else if (a === 'next' && at < L.length - 1) { V.sheetId = L[at + 1].id; draw(); }
      else if (a === 'menu') sheetMenu(s);
      else if (a === 'color') { var i = COLORS.findIndex(function(c){ return c[0] === V.color; }); V.color = COLORS[(i + 1) % COLORS.length][0]; b.querySelector('.pl-dot').style.background = V.color; say(COLORS[(i + 1) % COLORS.length][1]); }
      else if (a === 'undo') { if ((s.marks || []).length) { s.marks.pop(); touch(s); paintMarks(); if (!s.marks.length) { b.disabled = true; b.style.opacity = '.35'; } } }
      else if (a === 'fit') fitView(stage, s, false);
      else if (a === 'ai') aiRead(s);
    };
    gestures(stage, pz, s);
  }
  var pinRaf = 0, pinScale = 0;
  function apply(){ var pz = root && root.querySelector('.pl-pz'); if (!pz) return; pz.style.transform = 'translate(' + V.tx + 'px,' + V.ty + 'px) scale(' + V.s + ')';
    if (V.s !== pinScale && !pinRaf) pinRaf = requestAnimationFrame(function(){ pinRaf = 0; pinScale = V.s; var g = root && root.querySelector('.pl-pz svg [data-pin]'); if (g) paintMarks(); }); }
  function U(s){ return Math.max(s.w, s.h) / 1000; }
  function r2(n){ return Math.round(n * 100) / 100; }
  function fitView(stage, s, keep){
    var W = stage.clientWidth || 1, H = stage.clientHeight || 1, k = Math.min(W / s.w, H / s.h) * 0.98;
    V.fit = k; if (keep && V.s) { apply(); return; }
    V.s = k; V.tx = (W - s.w * k) / 2; V.ty = (H - s.h * k) / 2; apply();
  }
  function clampScale(k){ return Math.max(V.fit * 0.8, Math.min(V.fit * 14, k)); }
  function zoomAt(cx, cy, k){ k = clampScale(k); var px = (cx - V.tx) / V.s, py = (cy - V.ty) / V.s; V.s = k; V.tx = cx - px * k; V.ty = cy - py * k; apply(); }
  function toSheet(stage, s, clientX, clientY){ var r = stage.getBoundingClientRect(); var x = (clientX - r.left - V.tx) / V.s / s.w, y = (clientY - r.top - V.ty) / V.s / s.h; return [Math.max(0, Math.min(1, x)), Math.max(0, Math.min(1, y))]; }

  /* ── marks + pins, drawn in sheet pixels ── */
  function paintMarks(){
    var s = sheet(V.sheetId), svg = root && root.querySelector('.pl-pz svg'); if (!s || !svg) return;
    var W = s.w, H = s.h, u = Math.max(W, H) / 1000, out = '';
    (s.marks || []).forEach(function(m){
      if (m.t === 'pen' && m.p && m.p.length) out += '<polyline fill="none" stroke="' + E(m.c) + '" stroke-width="' + (u * (m.w || 3)).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round" points="' + m.p.map(function(q){ return (q[0] * W).toFixed(1) + ',' + (q[1] * H).toFixed(1); }).join(' ') + '"/>';
      else if (m.t === 'text') out += '<text x="' + (m.x * W).toFixed(1) + '" y="' + (m.y * H).toFixed(1) + '" fill="' + E(m.c) + '" font-size="' + (u * (m.fs || 16)).toFixed(1) + '" font-weight="800" font-family="-apple-system,Helvetica,sans-serif" stroke="#fff" stroke-width="' + (u * (m.fs || 16) * 0.18).toFixed(1) + '" paint-order="stroke">' + E(m.text) + '</text>';
    });
    livePins(s).forEach(function(p, i){
      var x = punch(p.punchId), done = x && x.done, r = 15 / (V.s || 1), cx = p.x * W, cy = p.y * H;   /* same size on screen at any zoom */
      out += '<g data-pin="' + E(p.id) + '" style="cursor:pointer"><circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(1) + '" fill="' + (done ? '#30D158' : '#FF3B30') + '" stroke="#fff" stroke-width="' + (r * 0.2).toFixed(1) + '"/>'
        + '<text x="' + cx.toFixed(1) + '" y="' + (cy + r * 0.38).toFixed(1) + '" text-anchor="middle" fill="#fff" font-size="' + (r * 1.05).toFixed(1) + '" font-weight="900" font-family="-apple-system,Helvetica,sans-serif" style="pointer-events:none">' + (i + 1) + '</text></g>';
    });
    svg.innerHTML = out;
  }

  /* ── touch / mouse ── */
  function gestures(stage, pz, s){
    var pts = {}, start = null, stroke = null, lastTap = 0;
    function count(){ return Object.keys(pts).length; }
    function mid(){ var a = Object.values(pts); return { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; }
    stage.addEventListener('pointerdown', function(e){
      if (e.target.closest && e.target.closest('[data-pin]') && V.mode !== 'draw') return;   /* pin taps handled on click */
      if (e.target.closest && e.target.closest('.pl-pages')) return;   /* sheet ‹ › buttons */
      stage.setPointerCapture && stage.setPointerCapture(e.pointerId);
      var r = stage.getBoundingClientRect(); pts[e.pointerId] = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (count() === 1) {
        start = { x: pts[e.pointerId].x, y: pts[e.pointerId].y, tx: V.tx, ty: V.ty, t: Date.now(), moved: false };
        if (V.mode === 'draw') { stroke = { id: nid(), t: 'pen', c: V.color, w: r2(3.5 / V.s / U(s)), p: [toSheet(stage, s, e.clientX, e.clientY)] }; }
      } else if (count() === 2) {
        stroke = null; paintMarks(); var m = mid(); start = { pinch: true, d: m.d, s: V.s, mx: m.x, my: m.y, tx: V.tx, ty: V.ty, moved: true };
      }
      e.preventDefault();
    });
    stage.addEventListener('pointermove', function(e){
      if (!pts[e.pointerId] || !start) return;
      var r = stage.getBoundingClientRect(); pts[e.pointerId] = { x: e.clientX - r.left, y: e.clientY - r.top };
      if (start.pinch && count() >= 2) {
        var m = mid(), k = clampScale(start.s * (m.d / (start.d || 1)));
        var px = (start.mx - start.tx) / start.s, py = (start.my - start.ty) / start.s;
        V.s = k; V.tx = m.x - px * k; V.ty = m.y - py * k; apply(); return;
      }
      var p = pts[e.pointerId], dx = p.x - start.x, dy = p.y - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) start.moved = true;
      if (V.mode === 'draw' && stroke) {
        stroke.p.push(toSheet(stage, s, e.clientX, e.clientY));
        var svg = root.querySelector('.pl-pz svg'), live = svg.querySelector('[data-live]'), u = Math.max(s.w, s.h) / 1000;
        if (!live) { live = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'); live.setAttribute('data-live', '1'); live.setAttribute('fill', 'none'); live.setAttribute('stroke', stroke.c); live.setAttribute('stroke-width', (u * stroke.w).toFixed(2)); live.setAttribute('stroke-linecap', 'round'); live.setAttribute('stroke-linejoin', 'round'); svg.appendChild(live); }
        live.setAttribute('points', stroke.p.map(function(q){ return (q[0] * s.w).toFixed(1) + ',' + (q[1] * s.h).toFixed(1); }).join(' '));
        return;
      }
      V.tx = start.tx + dx; V.ty = start.ty + dy; apply();
    });
    function up(e){
      if (!pts[e.pointerId]) return;
      var r = stage.getBoundingClientRect(), p = { x: e.clientX - r.left, y: e.clientY - r.top };
      delete pts[e.pointerId];
      if (start && start.pinch) { if (count() === 0) start = null; else { var k = Object.keys(pts)[0]; start = { x: pts[k].x, y: pts[k].y, tx: V.tx, ty: V.ty, moved: true }; } return; }
      if (!start) return;
      var st = start; start = null;
      if (V.mode === 'draw' && stroke) { var sk = stroke; stroke = null; if (sk.p.length > 1) { sk.p = thin(sk.p); s.marks = s.marks || []; s.marks.push(sk); touch(s); var ub = root.querySelector('[data-pl=undo]'); if (ub) { ub.disabled = false; ub.style.opacity = ''; } } paintMarks(); return; }
      var dx = p.x - st.x, dt = Date.now() - st.t;
      if (V.mode === 'view' && st.moved && V.s <= V.fit * 1.03 && Math.abs(dx) > 70 && dt < 600) {   /* swipe between sheets when not zoomed */
        var L = sheetsFor(V.jobId), at = L.indexOf(s), to = dx < 0 ? at + 1 : at - 1;
        if (L[to]) { V.sheetId = L[to].id; draw(); return; }
        fitView(stage, s, false); return;
      }
      if (st.moved) return;
      var q = toSheet(stage, s, e.clientX, e.clientY);
      if (V.mode === 'pin') return newPin(s, q);
      if (V.mode === 'text') return newText(s, q);
      var now = Date.now();
      if (now - lastTap < 320) { lastTap = 0; if (V.s > V.fit * 1.3) fitView(stage, s, false); else zoomAt(p.x, p.y, V.s * 2.6); }
      else lastTap = now;
    }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', function(e){ delete pts[e.pointerId]; start = null; stroke = null; paintMarks(); });
    /* Mac: trackpad pinch (ctrl+wheel) or a mouse wheel zooms; two-finger scroll moves the sheet */
    stage.addEventListener('wheel', function(e){ e.preventDefault(); var r = stage.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(e.clientX - r.left, e.clientY - r.top, V.s * Math.exp(-e.deltaY * 0.01));
      else if (e.deltaMode === 1 || (Math.abs(e.deltaY) >= 50 && e.deltaX === 0 && Math.abs(e.deltaY) % 1 === 0 && !MAC)) zoomAt(e.clientX - r.left, e.clientY - r.top, V.s * Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.06 : 0.002)));
      else { V.tx -= e.deltaX; V.ty -= e.deltaY; apply(); } }, { passive: false });
    stage.addEventListener('click', function(e){ var g = e.target.closest && e.target.closest('[data-pin]'); if (g && V.mode !== 'draw') pinSheet(s, g.getAttribute('data-pin')); });
  }
  function thin(p){ if (p.length < 4) return p.map(r4); var o = [p[0]]; for (var i = 1; i < p.length - 1; i++) { var a = o[o.length - 1]; if (Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) > 0.0012) o.push(p[i]); } o.push(p[p.length - 1]); return o.map(r4); }
  function r4(q){ return [Math.round(q[0] * 1e4) / 1e4, Math.round(q[1] * 1e4) / 1e4]; }

  /* ── bottom sheets ── */
  var pop = null;
  function openSheet(html, onClick){ closeSheet(); pop = document.createElement('div'); pop.className = 'pl-sheet-bg'; pop.innerHTML = '<div class="pl-sheet">' + html + '</div>'; pop.addEventListener('click', function(e){ if (e.target === pop) return closeSheet(); onClick && onClick(e); }); document.body.appendChild(pop); var f = pop.querySelector('textarea,input'); if (f) setTimeout(function(){ try { f.focus(); } catch(e){} }, 60); return pop; }
  function closeSheet(){ if (pop) { pop.remove(); pop = null; } }

  function tradeList(){ var t = []; try { t = Object.keys(window.BP_TRADE_COLOR || {}); } catch(e){} if (!t.length) t = ['General','Carpentry','Electrical','Plumbing','HVAC','Painting','Tile/Flooring','Roofing']; return t; }
  function roomSelect(id, pre){ return '<select id="' + id + '"><option value="">No space</option>' + roomsFor(V.jobId).map(function(r){ return '<option value="' + E(r.id) + '"' + (r.id === pre ? ' selected' : '') + '>' + E(r.name) + (r.level && roomsFor(V.jobId).some(function(o){ return o !== r && o.name === r.name; }) ? ' · ' + E(r.level) : '') + '</option>'; }).join('') + '</select>'; }

  function newPin(s, q){
    openSheet('<h3>New punch item on ' + E(s.name) + '</h3>'
      + '<label>What needs doing</label><textarea id="pl-ptext" placeholder="e.g. Move outlet 12 in. left"></textarea>'
      + '<label>Space</label>' + roomSelect('pl-proom', V.lastRoom || '')
      + '<label>Trade</label><select id="pl-ptrade"><option value="">—</option>' + tradeList().map(function(t){ return '<option' + (t === V.lastTrade ? ' selected' : '') + '>' + E(t) + '</option>'; }).join('') + '</select>'
      + '<div class="pl-row"><button data-a="no">Cancel</button><button class="go" data-a="ok">Add pin</button></div>',
      function(e){
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.getAttribute('data-a') === 'no') return closeSheet();
        var text = (document.getElementById('pl-ptext').value || '').trim(); if (!text) { say('Type what needs doing'); return; }
        var roomId = document.getElementById('pl-proom').value, trade = document.getElementById('pl-ptrade').value, t = iso(), id = nid();
        V.lastRoom = roomId; V.lastTrade = trade;
        if (!Array.isArray(DB.punchlist)) DB.punchlist = [];
        DB.punchlist.push({ id: id, jobId: V.jobId, roomId: roomId, text: text, trade: trade, done: false, value: 0, priority: 'Normal', tasks: [], extraNotes: '', photosBefore: [], photosAfter: [], completionPhoto: null, completionPhotoDate: null, planId: s.id, planX: q[0], planY: q[1], created: t, updatedAt: t });
        s.pins = s.pins || []; s.pins.push({ id: nid(), punchId: id, x: r4(q)[0], y: r4(q)[1] });
        touch(s); closeSheet(); paintMarks(); say('Pin added to the punch list');
      });
  }
  function newText(s, q){
    openSheet('<h3>Note on the plan</h3><label>Note</label><input id="pl-ntext" placeholder="e.g. Verify header size"/>'
      + '<div class="pl-row"><button data-a="no">Cancel</button><button class="go" data-a="ok">Add note</button></div>',
      function(e){
        var b = e.target.closest('[data-a]'); if (!b) return;
        if (b.getAttribute('data-a') === 'no') return closeSheet();
        var t = (document.getElementById('pl-ntext').value || '').trim(); if (!t) return closeSheet();
        s.marks = s.marks || []; s.marks.push({ id: nid(), t: 'text', c: V.color, x: r4(q)[0], y: r4(q)[1], fs: r2(17 / V.s / U(s)), text: t.slice(0, 120) });
        touch(s); closeSheet(); paintMarks(); var ub = root.querySelector('[data-pl=undo]'); if (ub) { ub.disabled = false; ub.style.opacity = ''; }
      });
  }
  function pinSheet(s, pinId){
    var p = (s.pins || []).find(function(x){ return x.id === pinId; }); if (!p) return;
    var x = punch(p.punchId); if (!x) return;
    var room = (DB.rooms || []).find(function(r){ return r.id === x.roomId; }), n = livePins(s).indexOf(p) + 1;
    openSheet('<h3><span style="color:' + (x.done ? '#30D158' : '#FF3B30') + '">Pin ' + n + '</span> · ' + (x.done ? 'Done' : 'Open') + '</h3>'
      + '<div style="font-size:17px;font-weight:700;line-height:1.35;overflow-wrap:anywhere">' + E(x.text) + '</div>'
      + '<div style="font-size:13px;color:var(--muted,#9e9e9e);margin-top:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + E(room ? room.name : 'No space') + (x.trade ? ' · ' + E(x.trade) : '') + '</div>'
      + '<div class="pl-row">' + (x.done ? '<button data-a="reopen">Reopen</button>' : '<button class="green" data-a="done">Mark done</button>') + '</div>'
      + '<div class="pl-row"><button class="red" data-a="del">Delete</button><button data-a="no">Close</button></div>',
      function(e){
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
        if (a === 'no') return closeSheet();
        if (a === 'done' || a === 'reopen') { x.done = a === 'done'; x.updatedAt = iso(); if (x.done) x.doneAt = iso(); touch(s); closeSheet(); paintMarks(); return; }
        if (a === 'del') {
          if (!confirm('Delete pin ' + n + ' and its punch item?')) return;
          s.pins = (s.pins || []).filter(function(y){ return y.id !== pinId; });
          try { if (typeof bpRemoveFrom === 'function') bpRemoveFrom('punchlist', function(y){ return y.id !== x.id; }); else DB.punchlist = DB.punchlist.filter(function(y){ return y.id !== x.id; }); } catch(err){}
          touch(s); closeSheet(); paintMarks();
        }
      });
  }
  function sheetMenu(s){
    openSheet('<h3>' + E(s.name) + '</h3><div class="pl-menu">'
      + '<button data-a="ren">' + ic('pen', 22) + 'Rename sheet</button>'
      + '<button data-a="add">' + ic('plus', 22) + 'Add more plans</button>'
      + ((s.marks || []).length ? '<button data-a="clr">' + ic('undo', 22) + 'Clear drawing and notes</button>' : '')
      + (s.ai && s.ai.notes && s.ai.notes.length ? '<button data-a="notes">' + ic('spark', 22) + 'AI notes on this sheet</button>' : '')
      + '<button data-a="del" class="red">' + ic('x', 22) + 'Delete sheet</button>'
      + '</div><div class="pl-row"><button data-a="no">Close</button></div>',
      function(e){
        var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
        if (a === 'no') return closeSheet();
        if (a === 'ren') { var n = prompt('Sheet name', s.name); if (n && n.trim()) { s.name = n.trim().slice(0, 80); touch(s); } closeSheet(); V.keepView = s.id; drawSheet(); }
        else if (a === 'add') { closeSheet(); picker(V.jobId, false); }
        else if (a === 'clr') { if (confirm('Clear all drawing and notes on this sheet? Pins stay.')) { s.marks = []; touch(s); } closeSheet(); V.keepView = s.id; drawSheet(); }
        else if (a === 'notes') { closeSheet(); openSheet('<h3>AI notes · ' + E(s.name) + '</h3><div style="font-size:15px;line-height:1.45">' + s.ai.notes.map(function(t){ return '<div style="margin:6px 0">• ' + E(t) + '</div>'; }).join('') + '</div><div class="pl-row"><button data-a="no">Close</button></div>', function(ev){ if (ev.target.closest('[data-a]')) closeSheet(); }); }
        else if (a === 'del') {
          var pins = livePins(s).length;
          if (!confirm('Delete "' + s.name + '"?' + (pins ? ' Its ' + pins + ' punch item' + (pins === 1 ? '' : 's') + ' stay on the punch list.' : ''))) return;
          try { if (typeof bpRemoveFrom === 'function') bpRemoveFrom('plans', function(y){ return y.id !== s.id; }); else DB.plans = plans().filter(function(y){ return y.id !== s.id; }); } catch(err){}
          persist(); closeSheet(); V.sheetId = ''; draw(); say('Sheet deleted');
        }
      });
  }

  /* ── AI reads the sheet ── */
  var AI_SYS = 'You read construction drawings (architectural, MEP, demo and finish plans) for a general contractor who is also a licensed plumber. '
    + 'From the sheet image, list every room or space you can identify and the work items the drawing calls for in each (new fixtures, outlets, switches, lights, walls to build or remove, doors, windows, finishes, plumbing, HVAC). '
    + 'Write each item as a short, specific checklist line a contractor can tick off (include counts and sizes when the drawing shows them). Do not invent work the sheet does not show. '
    + 'Reply with JSON only: {"sheet":"sheet title or number","rooms":[{"name":"Kitchen","type":"Kitchen","level":"Level 1","space":"Interior","items":[{"text":"Install 4 recessed lights","trade":"Electrical"}]}],"notes":["dimensions, code or coordination points worth checking"]}. '
    + 'Use trades from: Electrical, Plumbing, HVAC, Carpentry, Painting, Tile/Flooring, Roofing, General. Use "Exterior" for space when the area is outside. If the image is not a plan, reply {"rooms":[],"notes":["Not a plan"]}.';
  function aiJSON(t){ t = String(t || ''); var a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch(e){ return null; } }
  function aiImage(s){ return new Promise(function(res){ var im = new Image(); im.onload = function(){ var c = document.createElement('canvas'), k = Math.min(1, 1568 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); var u = c.toDataURL('image/jpeg', 0.85); c.width = c.height = 0; res(u.split(',')[1]); }; im.onerror = function(){ res(null); }; im.src = s.src; }); }
  function aiRead(s){
    if (typeof window.bpAIAsk !== 'function') { say('AI reads plans in the BuildersPro app'); return; }
    busy(ic('spark', 34) + '<br>AI is reading ' + E(s.name) + '…');
    aiImage(s).then(function(b64){
      if (!b64) { busy(null); say('Could not read this sheet'); return; }
      var J = job(V.jobId) || {};
      return window.bpAIAsk({ model: 'claude-sonnet-5-5', max: 4000, system: AI_SYS,
        content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } },
                  { type: 'text', text: 'Job: ' + (J.name || '') + (J.address ? ', ' + J.address : '') + '. Sheet name: ' + s.name + '. Spaces already in this job: ' + (roomsFor(V.jobId).map(function(r){ return r.name; }).join(', ') || 'none') + '. Reply with the JSON only.' }] })
      .then(function(r){
        busy(null);
        if (!r || !r.ok) { say(r && r.err === 'app' ? 'AI reads plans in the BuildersPro app' : r && r.err === 'nokey' ? 'Add your AI key in the side menu › AI assistant' : 'AI couldn’t read the sheet: ' + ((r && r.err) || 'no answer')); return; }
        var o = aiJSON(r.text);
        if (!o || !Array.isArray(o.rooms)) { say('AI answer could not be read — try again'); return; }
        s.ai = { at: iso(), title: o.sheet || '', notes: (o.notes || []).filter(function(t){ return typeof t === 'string'; }).slice(0, 20) }; touch(s);
        aiReview(s, o);
      });
    });
  }
  function aiReview(s, o){
    var have = roomsFor(V.jobId), norm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); };
    var R = o.rooms.filter(function(r){ return r && r.name; }).map(function(r, i){
      var match = have.find(function(h){ return norm(h.name) === norm(r.name); });
      var existing = (DB.punchlist || []).filter(function(x){ return match && x.roomId === match.id; }).map(function(x){ return norm(x.text); });
      return { i: i, name: String(r.name).slice(0, 60), type: r.type || 'Other', level: r.level || 'Level 1', space: /ext/i.test(r.space || '') ? 'Exterior' : 'Interior', match: match, on: true,
        items: (r.items || []).filter(function(it){ return it && it.text; }).map(function(it){ var t = String(it.text).slice(0, 300); return { text: t, trade: it.trade || '', on: existing.indexOf(norm(t)) < 0, dup: existing.indexOf(norm(t)) > -1 }; }) };
    });
    if (!R.length) { openSheet('<h3>AI read ' + E(s.name) + '</h3><div style="font-size:15px">No spaces found on this sheet.' + (s.ai.notes.length ? '<div style="margin-top:10px">' + s.ai.notes.map(function(t){ return '• ' + E(t); }).join('<br>') + '</div>' : '') + '</div><div class="pl-row"><button data-a="no">Close</button></div>', function(e){ if (e.target.closest('[data-a]')) closeSheet(); }); return; }
    function body(){
      var n = 0; R.forEach(function(r){ if (r.on) r.items.forEach(function(it){ if (it.on) n++; }); });
      var rooms = R.filter(function(r){ return r.on && !r.match; }).length;
      return '<h3>AI found ' + R.length + ' space' + (R.length === 1 ? '' : 's') + '</h3>'
        + '<div style="font-size:13px;color:var(--muted,#9e9e9e)">Tick what to add. Nothing is added until you tap Add.</div>'
        + R.map(function(r){
            return '<div class="pl-ai-room"><div class="rh" data-r="' + r.i + '"><span class="pl-ck' + (r.on ? ' on' : '') + '">' + (r.on ? ic('check', 16, 3) : '') + '</span><span class="tx">' + E(r.name) + '</span><span style="font-size:12px;color:' + (r.match ? '#30D158' : 'var(--muted,#9e9e9e)') + ';white-space:nowrap">' + (r.match ? 'in job' : 'new space') + '</span></div>'
              + r.items.map(function(it, k){ return '<div class="it" data-r="' + r.i + '" data-k="' + k + '"><span class="pl-ck' + (it.on && r.on ? ' on' : '') + '">' + (it.on && r.on ? ic('check', 16, 3) : '') + '</span><span class="tx">' + E(it.text) + (it.trade ? ' <span style="color:var(--muted,#9e9e9e);font-size:12px">· ' + E(it.trade) + '</span>' : '') + (it.dup ? ' <span style="color:#FFD60A;font-size:12px">· already on list</span>' : '') + '</span></div>'; }).join('')
              + '</div>';
          }).join('')
        + (s.ai.notes.length ? '<label>Worth checking</label><div style="font-size:14px;line-height:1.4">' + s.ai.notes.map(function(t){ return '<div style="margin:4px 0">• ' + E(t) + '</div>'; }).join('') + '</div>' : '')
        + '<div class="pl-row"><button data-a="no">Cancel</button><button class="go" data-a="ok"' + (n || rooms ? '' : ' disabled') + '>Add ' + n + ' item' + (n === 1 ? '' : 's') + (rooms ? ' + ' + rooms + ' space' + (rooms === 1 ? '' : 's') : '') + '</button></div>';
    }
    var el = openSheet(body(), function(e){
      var a = e.target.closest('[data-a]'), it = e.target.closest('[data-k]'), rh = e.target.closest('.rh');
      if (it) { var r = R[+it.getAttribute('data-r')], x = r.items[+it.getAttribute('data-k')]; if (!r.on) r.on = true; x.on = !x.on; el.querySelector('.pl-sheet').innerHTML = body(); return; }
      if (rh) { var r2 = R[+rh.getAttribute('data-r')]; r2.on = !r2.on; el.querySelector('.pl-sheet').innerHTML = body(); return; }
      if (!a) return;
      if (a.getAttribute('data-a') === 'no') return closeSheet();
      if (a.disabled) return;
      var t = iso(), madeR = 0, madeI = 0, ord = roomsFor(V.jobId).length;
      if (!Array.isArray(DB.rooms)) DB.rooms = []; if (!Array.isArray(DB.punchlist)) DB.punchlist = [];
      R.forEach(function(r){
        if (!r.on) return;
        var room = r.match;
        if (!room) { room = { id: nid(), kind: 'room', name: r.name, type: r.type, jobId: V.jobId, level: r.level, space: r.space, order: ord++, fromPlan: s.id, created: t, updatedAt: t }; DB.rooms.push(room); madeR++; }
        r.items.forEach(function(x){ if (!x.on) return; DB.punchlist.push({ id: nid(), jobId: V.jobId, roomId: room.id, text: x.text, trade: x.trade, done: false, value: 0, priority: 'Normal', tasks: [], extraNotes: 'From plan: ' + s.name, photosBefore: [], photosAfter: [], completionPhoto: null, completionPhotoDate: null, planId: s.id, created: t, updatedAt: t }); madeI++; });
      });
      persist(); closeSheet();
      say('Added ' + madeI + ' item' + (madeI === 1 ? '' : 's') + (madeR ? ' and ' + madeR + ' space' + (madeR === 1 ? '' : 's') : '') + ' to ' + ((job(V.jobId) || {}).name || 'the job'));
    });
  }

  /* ── Plans row on the job page (iPhone job screen / Command Center job view) ── */
  function paintRow(jobId){
    var old = document.getElementById('jd-plans-section'); if (old) old.remove();
    var anchor, parent;
    if (MAC) { if (!document.getElementById('view-job-detail')) return; anchor = document.getElementById('jd-security-section') || document.getElementById('bsp-ready') || document.getElementById('jd2-actions'); }
    else { var scr = document.getElementById('s-job-detail'); if (!scr) return; anchor = document.getElementById('jd-security-section') || scr.querySelector('.bp-act-row'); }
    if (!anchor || !job(jobId)) return;
    var L = sheetsFor(jobId), open = 0, pins = 0;
    L.forEach(function(s){ livePins(s).forEach(function(p){ pins++; var x = punch(p.punchId); if (x && !x.done) open++; }); });
    var d = document.createElement('div'); d.id = 'jd-plans-section';
    d.style.cssText = MAC ? (anchor.id === 'jd-security-section' ? (anchor.style.cssText || '') + ';margin-top:10px' : 'margin:12px 0 0;max-width:720px') : 'margin:10px 16px 0';
    d.innerHTML = '<div class="pl-jrow" role="button" onclick="bpPlansOpen(\'' + String(jobId).replace(/'/g, "\\'") + '\')">' + ic('plans', 22) + '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Plans'
      + (L.length ? ' <span style="color:var(--muted,#9e9e9e);font-weight:700">(' + L.length + ')</span>' : '')
      + (open ? ' <span style="color:#FF3B30;font-weight:800;font-size:13px">· ' + open + ' open pin' + (open === 1 ? '' : 's') + '</span>' : '') + '</span>'
      + '<span style="color:var(--muted,#9e9e9e);display:flex">' + ic('chev', 20) + '</span></div>';
    anchor.parentNode.insertBefore(d, anchor.nextSibling);
  }
  function hook(){
    var name = MAC ? 'renderDesktopJobDetail' : 'renderJobDetail', orig = window[name];
    if (typeof orig !== 'function' || orig.__bpPlans) return;
    var w = function(jobId){ var r = orig.apply(this, arguments); try { paintRow(jobId); } catch(e){ console.warn('[BP] plans row', e); } return r; };
    w.__bpPlans = 1; window[name] = w;
    try { if (MAC) renderDesktopJobDetail = w; else renderJobDetail = w; } catch(e){}
  }
  hook(); setTimeout(hook, 1500);
  document.addEventListener('keydown', function(e){
    if (!V.open) return;
    if (e.key === 'Escape') { if (pop) closeSheet(); else if (V.sheetId) { V.sheetId = ''; draw(); } else bpPlansClose(); }
    else if (V.sheetId && !pop && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !/input|textarea|select/i.test((document.activeElement || {}).tagName || '')) {
      var L = sheetsFor(V.jobId), at = L.indexOf(sheet(V.sheetId)), to = at + (e.key === 'ArrowRight' ? 1 : -1); if (L[to]) { V.sheetId = L[to].id; draw(); }
    }
  });
  window.addEventListener('resize', function(){ if (V.open && V.sheetId && root) { var st = root.querySelector('.pl-stage'), s = sheet(V.sheetId); if (st && s) fitView(st, s, false); } });
  window.bpPlansAddFiles = addFiles;   /* tests / future import */
  console.log('[BP' + (MAC ? ' Mac' : '') + '] v6.9.70 — Plans (blueprints) on every job');
})();
</script>
