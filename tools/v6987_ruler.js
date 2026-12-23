<script id="v6987">
/* ══ v6.9.87 — Ruler in the room scan ═════════════════════════════════════════════════════════════
   Stan (Dec 23, 2026): "Preview A Ruler app add that to lidar", then "Build it on my live x".
   • ROOM SCAN section: a Ruler button next to Scan opens the camera tape (native Measure, already in
     the app). The picture and lengths save straight into the space it was started from, on the iPhone
     and on the iPad Command Center (which used to drop measurements).
   • Open a saved scan → Ruler: drag either end across the plan. Ends snap to corners, doors, windows
     and walls, and square up to the room. Saved measurements stay on the scan and sync with it.
   • Scans made from now on keep their real wall positions (scan.geom, meters, from the native app).
     Older scans only have the picture, so the scale is set once from a wall whose length is printed.
   Kept on the photo: scan.geom, scan.rulerScale, scan.rulers [{id,name,a,b,m,at}] (m = meters). ════ */
(function(){
  'use strict';
  if (window.__bp6987) return; window.__bp6987 = 1;
  var MAC = !!document.getElementById('modal-new-room'), IN = 0.0254, IW = 1600;
  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function caps(){ try { return (window.BPShell && window.BPShell.caps) || {}; } catch(e){ return {}; } }
  function post(m){ try { window.webkit.messageHandlers.bp.postMessage(m); return true; } catch(e){ return false; } }
  function say(t){ try { toast(t); } catch(e){} }
  function persist(){ try { if (typeof bpSave === 'function') bpSave(); else if (MAC) saveDB(); else save(); } catch(e){ try { saveDB(); } catch(e2){} } }
  function iso(){ return new Date().toISOString(); }
  function nid(){ try { if (typeof uid === 'function') return uid(); } catch(e){} return 'bp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function room(id){ return (DB.rooms || []).find(function(r){ return r && r.id === id; }); }
  function photo(id){ return (DB.photos || []).find(function(x){ return x && String(x.id) === String(id); }); }
  function day(d){ var x = new Date(d); return isNaN(x) ? '' : (x.getMonth() + 1) + '/' + x.getDate() + '/' + x.getFullYear(); }
  function dist(a, b){ return Math.hypot(b[0] - a[0], b[1] - a[1]); }

  /* ── feet and inches, to 1/8" like the scan ── */
  function fi(m){
    var e = Math.round(Math.abs(m) / IN * 8), ft = Math.floor(e / 96), rem = e % 96, inch = Math.floor(rem / 8);
    var fr = ['', ' 1/8', ' 1/4', ' 3/8', ' 1/2', ' 5/8', ' 3/4', ' 7/8'][rem % 8];
    return ft > 0 ? ft + "' " + inch + fr + '"' : inch + fr + '"';
  }
  /* 12' 6 1/2" · 12 6 · 12.5 (feet) · 150" → meters, null if it can't be read */
  function parse(s){
    s = String(s || '').trim().replace(/[’′]/g, "'").replace(/[”″]/g, '"'); if (!s) return null;
    function num(t){ t = t.trim(); if (!t) return 0; var m = t.match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/([1-9]\d*))?$/); return m && (m[1] || m[2]) ? (m[1] ? +m[1] : 0) + (m[2] ? m[2] / m[3] : 0) : NaN; }
    var ft = 0, inch = 0, a;
    if (s.indexOf("'") >= 0) { a = s.split("'"); if (a.length > 2) return null; ft = num(a[0]); inch = num(a[1].replace('"', '')); }
    else if (s.indexOf('"') >= 0) inch = num(s.replace('"', ''));
    else { a = s.split(/\s+/); ft = num(a[0]); inch = num(a.slice(1).join(' ')); }
    var m2 = (ft * 12 + inch) * IN; return m2 > 0 ? m2 : null;
  }

  /* ── the scan as line segments, in meters ── */
  function segs(geom){
    var o = [];
    ((geom && geom.rooms) || []).forEach(function(r, ri){
      [['walls', 'Wall'], ['doors', 'Door'], ['windows', 'Window'], ['openings', 'Opening']].forEach(function(k){
        (r[k[0]] || []).forEach(function(s){ if (s && s.a && s.b && dist(s.a, s.b) > 0.02) o.push({ k: k[1], a: s.a, b: s.b, r: ri }); });
      });
    });
    return o;
  }
  function isWall(s){ return s.k === 'Wall'; }
  function longest(S){ return S.filter(isWall).sort(function(x, y){ return dist(y.a, y.b) - dist(x.a, x.b); })[0]; }
  function onSeg(p, s){ var L = dist(s.a, s.b), t = ((p[0] - s.a[0]) * (s.b[0] - s.a[0]) + (p[1] - s.a[1]) * (s.b[1] - s.a[1])) / (L * L); t = Math.max(0, Math.min(1, t)); return [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t]; }
  function cross(p, d, s){   /* where the line p + t·d meets a segment */
    var ex = s.b[0] - s.a[0], ey = s.b[1] - s.a[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) return null;
    var wx = s.a[0] - p[0], wy = s.a[1] - p[1], t = (wx * ey - wy * ex) / den, u = (wx * d[1] - wy * d[0]) / den;
    return u >= -0.001 && u <= 1.001 ? { t: t, p: [p[0] + d[0] * t, p[1] + d[1] * t] } : null;
  }
  /* → [point, what it landed on]; tol in plan units */
  function snap(p, other, S, axis, tol){
    var best = null, bd = tol;
    function pt(q, n, bias){ var d = dist(p, q) - (bias || 0); if (d < bd) { bd = d; best = [q.slice(), n]; } }
    S.forEach(function(s){ var n = isWall(s) ? 'Corner' : s.k + ' edge', b = isWall(s) ? 0 : tol * 0.25; pt(s.a, n, b); pt(s.b, n, b); });
    if (best) return best;
    var sq = null;
    axis.forEach(function(d){
      var t = (p[0] - other[0]) * d[0] + (p[1] - other[1]) * d[1], q = [other[0] + d[0] * t, other[1] + d[1] * t], e = dist(p, q);
      if (Math.abs(t) > tol && e < tol * 0.8 && (!sq || e < sq.e)) sq = { e: e, d: d, q: q };
    });
    bd = tol;
    S.filter(isWall).forEach(function(s){
      var c = sq && cross(other, sq.d, s);   /* square across the room, ending exactly on the wall */
      if (c && dist(c.p, p) < tol) { pt(c.p, 'Wall', tol); return; }
      pt(onSeg(p, s), 'Wall');
    });
    return best || (sq ? [sq.q, 'Open floor'] : [p, 'Open floor']);
  }
  function firstRuler(S){   /* straight across the room from the middle of its longest wall */
    var w = longest(S); if (!w) return null;
    var L = dist(w.a, w.b), n = [-(w.b[1] - w.a[1]) / L, (w.b[0] - w.a[0]) / L], hit = null;
    [0.5, 0.35, 0.65].some(function(f){
      var m = [w.a[0] + (w.b[0] - w.a[0]) * f, w.a[1] + (w.b[1] - w.a[1]) * f];
      S.forEach(function(s){ if (s === w || !isWall(s) || s.r !== w.r) return; var c = cross(m, n, s); if (c && Math.abs(c.t) > 0.3 && (!hit || Math.abs(c.t) < Math.abs(hit.t))) hit = { t: c.t, a: m, b: c.p }; });
      return hit;
    });
    return hit ? [hit.a, hit.b] : [w.a.slice(), w.b.slice()];
  }
  window.bpRulerMath = { fi: fi, parse: parse, segs: segs, snap: snap, first: firstRuler };

  var RUL = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/></svg>';
  var X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>', FIT = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>';
  var CSS = document.createElement('style'); CSS.id = 'bp-v6987-css';
  CSS.textContent =
      '#bp-scan-sec .bp-rl-hd{flex-wrap:nowrap!important}#bp-scan-sec .bp-rl-hd>span{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#bp-scan-sec .bp-rl-hd .bp-sc-add{flex:none;padding:5px 9px;gap:5px}#bp-scan-sec .bp-rl-add{flex:none;margin-left:auto;margin-right:6px;display:inline-flex;align-items:center;gap:5px;background:rgba(10,132,255,.1);border:1px solid rgba(10,132,255,.3);border-radius:9px;color:#0A84FF;font-size:12px;font-weight:700;padding:5px 9px;cursor:pointer;font-family:inherit;text-transform:none;letter-spacing:0}'
    + '#bp-scan-sec .bp-rl-h{font-size:13px;font-weight:700;color:var(--muted);margin:10px 2px 6px}'
    + '#bp-scan-sec .bp-rl-row{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;text-align:left;padding:8px 12px;border-radius:14px;border:1px solid var(--border);background:var(--card);color:inherit;font:inherit;cursor:pointer;margin-bottom:8px}'
    + '#bp-scan-sec .bp-rl-row>span{flex:1;min-width:0}#bp-scan-sec .bp-rl-row b,#bp-scan-sec .bp-rl-row small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-scan-sec .bp-rl-row b{font-size:15px;font-weight:800}#bp-scan-sec .bp-rl-row small{font-size:13px;color:var(--muted)}'
    + '#bp-scan-sec .bp-rl-row i{font-style:normal;font-size:16px;font-weight:800;white-space:nowrap}'
    + '#bp-scanv .bp-rl-open{width:100%;min-height:50px;margin-bottom:8px;font-size:16px}'
    + '#bp-ruler{position:fixed;inset:0;z-index:2147482010;background:#0b0f17;display:flex;flex-direction:column;color:#fff;font-family:inherit}'
    + '#bp-ruler button{min-height:44px;min-width:44px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.08);color:#fff;font:700 15px/1 inherit;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 12px;cursor:pointer;white-space:nowrap}'
    + '#bp-ruler button svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}'
    + '#bp-ruler .t{display:flex;align-items:center;gap:8px;padding:calc(env(safe-area-inset-top,0px) + 10px) 12px 10px;background:rgba(20,20,22,.96)}'
    + '#bp-ruler .t b{flex:1;min-width:0;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-ruler .s{flex:1;min-height:0;position:relative;overflow:hidden;touch-action:none;background:#fff}'
    + '#bp-ruler .s svg{position:absolute;inset:0;width:100%;height:100%;-webkit-user-select:none;user-select:none}'
    + '#bp-ruler .f{padding:12px 14px calc(env(safe-area-inset-bottom,0px) + 12px);background:rgba(20,20,22,.96);display:grid;gap:10px}'
    + (MAC ? '#bp-ruler .f{padding-right:164px}' : '')
    + '#bp-ruler .rd{display:flex;align-items:center;justify-content:space-between;gap:12px;height:40px}'
    + '#bp-ruler .rd b{font-size:34px;line-height:1;font-weight:800;white-space:nowrap;font-variant-numeric:tabular-nums}'
    + '#bp-ruler .rd span{font-size:14px;line-height:1.3;color:#c7c7cc;text-align:right}'
    + '#bp-ruler input{width:100%;min-width:0;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font:600 16px/1.2 inherit;font-family:inherit}'
    + '#bp-ruler .a{display:flex;gap:8px}#bp-ruler .a button,#bp-ruler .a input{flex:1}#bp-ruler .a .go{flex:2;background:#30D158;border-color:#30D158;color:#05220d;font-weight:800}'
    + '#bp-ruler .a .del{color:#FF6961;border-color:rgba(255,69,58,.4)}'
    + '#bp-ruler .c{display:flex;gap:8px;overflow-x:auto}#bp-ruler .c button{flex:none;background:#0A84FF;border-color:#0A84FF}'
    + '#bp-ruler .msg{position:absolute;left:50%;top:12px;transform:translateX(-50%);max-width:88%;width:max-content;padding:10px 14px;border-radius:12px;background:#2c2c2e;color:#fff;font-size:15px;font-weight:700;text-align:center;pointer-events:none}#bp-ruler .msg:empty{display:none}'
    + '#bp-ruler p{margin:0;font-size:14px;line-height:1.4;color:#c7c7cc}';
  document.head.appendChild(CSS);

  /* ── 1. results from the iPhone / iPad ── */
  var pend = null, waiting = [];
  function sweep(){
    waiting = waiting.filter(function(w){
      if (Date.now() - w.at > 30 * 60 * 1000) return false;
      var p = (DB.photos || []).find(function(x){ return x && x.scan && x.src === w.src; }); if (!p) return true;
      if (!p.scan.geom) { p.scan.geom = w.geom; p.updatedAt = iso(); persist(); }
      return false;
    });
  }
  window.bpRulerCamera = function(rid){
    var r = room(rid); if (!r) return;
    if (!caps().measure) { say('The camera ruler works in the BuildersPro app on iPhone or iPad'); return; }
    pend = { rid: rid, jobId: r.jobId, at: Date.now() };
    post({ kind: 'measure' });
  };
  if (typeof window.bpMeasureOpen === 'function') {   /* Measure from the menu still asks where to save */
    var menuMeasure = window.bpMeasureOpen;
    window.bpMeasureOpen = function(){ pend = null; return menuMeasure.apply(this, arguments); };
  }
  var innerDone = window.bpNativeDone;
  window.bpNativeDone = function(r){
    r = r || {};
    if (r.tool === 'measure') {
      var p = pend && Date.now() - pend.at < 30 * 60 * 1000 && room(pend.rid) ? pend : null; pend = null;
      if (p && r.ok && r.image) {
        var L = r.lengths || [], t = iso();
        DB.photos = DB.photos || [];
        DB.photos.push({ id: nid(), src: r.image, jobId: p.jobId, roomId: p.rid, date: t, created: t, updatedAt: t,
          size: Math.round(r.image.length * 0.75 / 1024) + 'KB', tags: ['Measure'],
          caption: 'Measure: ' + (L.length === 1 ? L[0] : L.map(function(x, i){ return (i + 1) + ') ' + x; }).join('  ')),
          measure: { lengths: L, inches: r.inches || [] } });
        persist(); say('Measurement saved to ' + (room(p.rid).name || 'the space'));
        try { if (typeof renderPhotos === 'function') renderPhotos(); } catch(e){}
        try { openRoomDetail(p.rid); } catch(e){}
        decorate(); return;
      }
    }
    if (r.tool === 'room' && r.ok && r.image && segs(r.geom).some(isWall)) waiting.push({ src: r.image, geom: r.geom, at: Date.now() });
    var res = typeof innerDone === 'function' ? innerDone.apply(this, arguments) : undefined;
    sweep(); return res;
  };
  if (typeof window.bpToolSave === 'function') {   /* a scan from the menu is saved after the job is picked */
    var toolSave = window.bpToolSave;
    window.bpToolSave = function(){ var res = toolSave.apply(this, arguments); sweep(); return res; };
  }

  /* ── 2. the space: Ruler button and the measurements ── */
  function items(rid){
    var o = [];
    (DB.photos || []).forEach(function(p){
      if (!p || p.roomId !== rid || p.deleted) return;
      if (p.scan) (p.scan.rulers || []).forEach(function(m){ o.push({ pid: p.id, mid: m.id, t: m.name || 'Ruler', s: 'On the scan · ' + day(m.at), v: fi(m.m), at: m.at }); });
      else if ((p.tags || []).indexOf('Measure') >= 0) {
        var L = (p.measure && p.measure.lengths) || [], cap = String(p.caption || '');
        o.push({ pid: p.id, t: cap && cap.indexOf('Measure: ') !== 0 ? cap : 'Camera ruler', s: 'Picture · ' + day(p.date), v: L.length > 1 ? L.length + ' lengths' : L[0] || cap.replace('Measure: ', '').slice(0, 14), at: p.date });
      }
    });
    return o.sort(function(a, b){ return String(b.at || '').localeCompare(String(a.at || '')); });
  }
  function decorate(){
    var host = document.getElementById(MAC ? 'modal-room-detail' : 's-room-detail'), sec = host && host.querySelector('#bp-scan-sec');
    var rid = host && host.getAttribute('data-room-id'); if (!sec || !rid || !sec.firstElementChild) return;
    var add = sec.querySelector('.bp-sc-add');
    if (add && caps().measure && !sec.querySelector('.bp-rl-add')) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'bp-rl-add'; b.innerHTML = RUL + 'Ruler';
      b.onclick = function(){ bpRulerCamera(host.getAttribute('data-room-id')); };
      add.parentNode.classList.add('bp-rl-hd'); add.parentNode.insertBefore(b, add);
    }
    var list = items(rid), sig = JSON.stringify([rid, list]), box = sec.querySelector('.bp-rl-list');
    if (box ? box.getAttribute('data-sig') === sig : !list.length) return;
    if (!box) { box = document.createElement('div'); box.className = 'bp-rl-list'; sec.lastElementChild.appendChild(box); }
    box.setAttribute('data-sig', sig);
    box.innerHTML = !list.length ? '' : '<div class="bp-rl-h">Measurements (' + list.length + ')</div>' + list.map(function(x){
      return '<button type="button" class="bp-rl-row" data-p="' + E(x.pid) + '" data-m="' + E(x.mid || '') + '"><span><b>' + E(x.t) + '</b><small>' + E(x.s) + '</small></span><i>' + E(x.v) + '</i></button>';
    }).join('');
    box.onclick = function(e){
      var r = e.target.closest('.bp-rl-row'); if (!r) return;
      var m = r.getAttribute('data-m'); if (m) bpRuler(r.getAttribute('data-p'), m); else if (typeof viewPhoto === 'function') viewPhoto(r.getAttribute('data-p'));
    };
  }
  var q = 0;
  new MutationObserver(function(){ if (!q) q = requestAnimationFrame(function(){ q = 0; try { decorate(); } catch(e){} }); })
    .observe(document.documentElement, { childList: true, subtree: true });

  /* ── 3. Ruler button in the scan viewer ── */
  var innerView = window.bpScanView;
  window.bpScanView = function(id){
    var res = typeof innerView === 'function' ? innerView.apply(this, arguments) : null;
    var v = document.getElementById('bp-scanv'), f = v && v.querySelector('.bp-sv-facts');
    if (f && !v.querySelector('.bp-rl-open')) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'bp-rl-open'; b.innerHTML = RUL + 'Ruler';
      b.onclick = function(){ bpRuler(id); }; f.parentNode.insertBefore(b, f.nextSibling);
    }
    return res;
  };

  /* ── 4. the ruler on a saved scan ── */
  window.bpRuler = function(pid, mid){
    var p = photo(pid); if (!p || !p.scan) return;
    var S = segs(p.scan.geom), pic = !S.some(isWall), IH = 1800, scale = pic ? p.scan.rulerScale || 0 : 1;
    var w0 = !pic && longest(S), ang = w0 ? Math.atan2(w0.b[1] - w0.a[1], w0.b[0] - w0.a[0]) : 0;
    ang -= Math.round(ang / (Math.PI / 2)) * Math.PI / 2;   /* a crooked scan is shown square */
    var co = Math.cos(ang), si = Math.sin(ang), axis = [[co, si], [-si, co]];
    var R, cur = null, on = ['', ''], V = null, moved = false, old = document.getElementById('bp-ruler'); if (old) old.remove();
    var v = document.createElement('div'); v.id = 'bp-ruler'; v.setAttribute('role', 'dialog');
    try { var eff = parseFloat(document.body.style.zoom) || 1; v.setAttribute('data-bp-nozoom', ''); if (eff !== 1) v.style.zoom = String(1 / eff); } catch(e){}   /* Text size zooms the page; the ruler needs true screen pixels */ v.setAttribute('aria-label', 'Ruler');
    v.innerHTML = '<div class="t"><button type="button" data-a="x" aria-label="Close">' + X + '</button><b>Ruler · ' + E((room(p.roomId) || {}).name || 'Room scan') + '</b><button type="button" data-a="fit" aria-label="Fit">' + FIT + '</button></div><div class="s"><svg></svg><div class="msg" role="status"></div></div><div class="f"></div>';
    document.body.appendChild(v);
    var st = v.querySelector('.s'), sv = st.querySelector('svg'), ft = v.querySelector('.f');
    var mt = 0; function say(t){ var m = v.querySelector('.msg'); m.textContent = t; clearTimeout(mt); mt = setTimeout(function(){ m.textContent = ''; }, 2600); }   /* the app's toast sits under this screen */
    function saved(){ return p.scan.rulers || []; }
    function fresh(){ cur = null; moved = false; on = ['', '']; R = pic ? [[IW * 0.3, IH * 0.55], [IW * 0.7, IH * 0.55]] : firstRuler(S); if (!pic) on = ['Wall', 'Wall']; }
    function pick(m){ cur = m.id; moved = false; R = [m.a.slice(), m.b.slice()]; on = ['', '']; }
    function rot(q){ return [q[0] * co + q[1] * si, -q[0] * si + q[1] * co]; }
    function P(q){ q = rot(q); return [q[0] * V.s + V.x, q[1] * V.s + V.y]; }
    function U(q){ var a = (q[0] - V.x) / V.s, b = (q[1] - V.y) / V.s; return [a * co - b * si, a * si + b * co]; }
    function fit(){
      var W = st.clientWidth || 360, H = st.clientHeight || 400, x0 = 0, y0 = 0, x1 = IW, y1 = IH, pad = pic ? 8 : 70;
      if (!pic) { var a = []; S.forEach(function(s){ a.push(rot(s.a), rot(s.b)); }); var xs = a.map(function(q){ return q[0]; }), ys = a.map(function(q){ return q[1]; }); x0 = Math.min.apply(0, xs); x1 = Math.max.apply(0, xs); y0 = Math.min.apply(0, ys); y1 = Math.max.apply(0, ys); }
      var s = Math.min((W - pad) / Math.max(x1 - x0, 0.3), (H - pad) / Math.max(y1 - y0, 0.3));
      V = { s: s, x: W / 2 - (x0 + x1) / 2 * s, y: H / 2 - (y0 + y1) / 2 * s };
    }
    function len(){ return dist(R[0], R[1]) * scale; }
    function ln(a, b, c, w, x){ return '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + c + '" stroke-width="' + w + '" ' + (x || '') + '/>'; }
    function draw(){
      if (!V) fit(); var h = '';
      if (pic) h += '<image href="' + E(p.src) + '" x="' + V.x + '" y="' + V.y + '" width="' + IW * V.s + '" height="' + IH * V.s + '"/>';
      S.forEach(function(s){ if (isWall(s)) h += ln(P(s.a), P(s.b), '#1C1C1E', 7, 'stroke-linecap="round"'); });
      S.forEach(function(s){ if (!isWall(s)) h += ln(P(s.a), P(s.b), '#fff', 10) + (s.k === 'Opening' ? '' : ln(P(s.a), P(s.b), s.k === 'Door' ? '#0A84FF' : '#64B5F6', s.k === 'Door' ? 3 : 5)); });
      function txt(x, y, t, c, a){ return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-size="13" font-weight="800" fill="' + c + '" stroke="#fff" stroke-width="4" paint-order="stroke" ' + (a || '') + '>' + E(t) + '</text>'; }
      if (scale) saved().forEach(function(m){ if (m.id === cur) return; var a = P(m.a), b = P(m.b); h += '<g data-id="' + E(m.id) + '" style="cursor:pointer">' + ln(a, b, 'transparent', 26) + ln(a, b, '#1f9d43', 3) + txt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 5, fi(m.m), '#17752f') + '</g>'; });
      var A = P(R[0]), B = P(R[1]), l = dist(A, B), L = len(), deg = Math.atan2(B[1] - A[1], B[0] - A[0]) * 180 / Math.PI, px = L ? l / (L / IN) : 0;
      h += '<g transform="translate(' + A + ') rotate(' + deg + ')"><rect width="' + l + '" height="20" fill="#fff" fill-opacity=".92" stroke="#8a8f96"/>';
      if (px) { var step = px > 3.6 ? 1 : px > 1.4 ? 3 : px > 0.7 ? 6 : 12, every = px * 12 > 22 ? 12 : px * 12 > 5 ? 60 : 240;
        for (var i = step; i <= L / IN + 1e-6; i += step) { var F = i % 12 === 0;
          h += '<path d="M' + i * px + ' 0v' + (F ? 20 : i % 6 === 0 ? 12 : 7) + '" stroke="' + (F ? '#0A84FF' : '#1c1c1e') + '" stroke-width="' + (F ? 2 : 1) + '"/>';
          if (i % every === 0) h += txt(i * px, 35, i / 12 + "'", '#0a5fc0', Math.abs(deg) > 90 ? 'transform="rotate(180 ' + i * px + ' 31)"' : ''); } }
      h += ln([0, 0], [l, 0], '#0A84FF', 3) + '</g>';
      [A, B].forEach(function(q){ h += '<circle cx="' + q[0] + '" cy="' + q[1] + '" r="13" fill="#fff" fill-opacity=".7" stroke="#0A84FF" stroke-width="4"/><circle cx="' + q[0] + '" cy="' + q[1] + '" r="3" fill="#0A84FF"/>'; });
      sv.innerHTML = h;
      var b = ft.querySelector('.rd b'); if (b) { b.textContent = fi(L); ft.querySelector('.rd span').textContent = on[0] && on[1] ? on[0] + ' to ' + on[1].toLowerCase() : 'Tape-check before cutting'; }
    }
    function foot(){
      if (!scale) {
        var seen = {}, ws = (p.scan.walls || []).filter(function(x){ if (!parse(x) || seen[x]) return false; return seen[x] = 1; });
        ft.innerHTML = '<p>This scan is only a picture, so set its size once. Drag the ruler ends to both ends of a wall, then ' + (ws.length ? 'tap the length printed on that wall.' : 'type its length.') + '</p>'
          + (ws.length ? '<div class="c">' + ws.map(function(x){ return '<button type="button" data-w="' + E(x) + '">' + E(x) + '</button>'; }).join('') + '</div>' : '')
          + '<div class="a"><input id="bp-rl-len" placeholder="Or type it: 12 6" aria-label="Wall length"/><button type="button" class="go" data-a="scale">Set size</button></div>';
        return;
      }
      var m = saved().find(function(x){ return x.id === cur; });
      ft.innerHTML = '<div class="rd"><b></b><span></span></div><input id="bp-rl-name" placeholder="Name it (optional)" aria-label="Measurement name" value="' + E(m ? m.name : '') + '"/>'
        + '<div class="a">' + (m ? '<button type="button" class="del" data-a="del">Delete</button><button type="button" data-a="new">New</button>' : pic ? '<button type="button" data-a="rescale">Reset size</button>' : '')
        + '<button type="button" class="go" data-a="save">Save</button></div>';
    }
    function paint(){ foot(); draw(); }
    function keep(){ p.updatedAt = iso(); persist(); decorate(); }
    function setScale(m){
      if (!m) { say('Type a length like 12 6 or 12\' 6"'); return; }
      var d = dist(R[0], R[1]); if (d < IW * 0.05) { say('Pull the ends out to the full wall first'); return; }
      p = photo(pid) || p; scale = p.scan.rulerScale = m / d; saved().forEach(function(x){ x.m = dist(x.a, x.b) * scale; });
      keep(); on = ['', '']; paint(); fitSoon(); say('Size set. Now measure anything on this scan');
    }
    function fitSoon(){ requestAnimationFrame(function(){ if (v.isConnected) { fit(); draw(); } }); }
    v.addEventListener('click', function(e){
      var c = e.target.closest('[data-w]'); if (c) return setScale(parse(c.getAttribute('data-w')));
      var b = e.target.closest('button[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
      if (a === 'x') { if (moved && !confirm('Leave without saving this measurement?')) return; window.removeEventListener('resize', onSize); v.remove(); }
      else if (a === 'fit') { fit(); draw(); }
      else if (a === 'scale') setScale(parse(document.getElementById('bp-rl-len').value));
      else if (a === 'rescale') { scale = 0; paint(); fitSoon(); }
      else if (a === 'new') { fresh(); paint(); }
      else if (a === 'del') { if (!confirm('Delete this measurement?')) return; p = photo(pid) || p; p.scan.rulers = saved().filter(function(x){ return x.id !== cur; }); keep(); fresh(); paint(); say('Measurement deleted'); }
      else if (a === 'save') {
        if (len() < 0.01) { say('Pull the ends apart first'); return; }
        p = photo(pid) || p;   /* a sync may have swapped the record while this was open */
        var m = saved().find(function(x){ return x.id === cur; }), nm = document.getElementById('bp-rl-name').value.trim() || (on[0] && on[1] && !pic ? on[0] + ' to ' + on[1].toLowerCase() : '');
        if (!m) { m = { id: nid(), at: iso() }; p.scan.rulers = saved().concat(m); cur = m.id; }
        m.name = nm; m.a = R[0].slice(); m.b = R[1].slice(); m.m = Math.round(len() * 1e5) / 1e5; moved = false;
        keep(); paint(); say(fi(m.m) + ' saved');
      }
    });
    /* one finger on an end moves it (it keeps its distance from the finger); anywhere else slides the plan; two fingers zoom */
    var pts = new Map(), g = null;
    function rel(e){ var b = st.getBoundingClientRect(), k = b.width / (st.clientWidth || b.width) || 1; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; }
    st.addEventListener('pointerdown', function(e){
      try { st.setPointerCapture(e.pointerId); } catch(x){}
      if (document.activeElement && v.contains(document.activeElement)) document.activeElement.blur();
      var q = rel(e); pts.set(e.pointerId, q);
      if (pts.size === 1) {
        var d = [dist(q, P(R[0])), dist(q, P(R[1]))], i = d[0] <= d[1] ? 0 : 1, hit = e.target.closest && e.target.closest('[data-id]');
        g = d[i] < 48 ? { m: 'end', i: i, q: q, o: P(R[i]) } : { m: 'pan', q: q, x: V.x, y: V.y, id: hit && hit.getAttribute('data-id') };
      } else if (pts.size === 2) { var a = Array.from(pts.values()); g = { m: 'zoom', d: dist(a[0], a[1]) || 1, s: V.s, x: V.x, y: V.y, c: [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] }; }
    });
    st.addEventListener('pointermove', function(e){
      if (!pts.has(e.pointerId) || !g) return; var q = rel(e); pts.set(e.pointerId, q);
      if (g.m === 'end') {
        if (!g.go && dist(q, g.q) < 3) return; g.go = moved = true;
        var r = snap(U([g.o[0] + q[0] - g.q[0], g.o[1] + q[1] - g.q[1]]), R[1 - g.i], S, axis, 14 / V.s);
        R[g.i] = r[0]; on[g.i] = pic ? '' : r[1]; if (!on[1 - g.i] && !pic) on[1 - g.i] = snap(R[1 - g.i], R[g.i], S, [], 2 / V.s)[1];
      } else if (g.m === 'pan') { if (dist(q, g.q) > 4) g.id = null; V.x = g.x + q[0] - g.q[0]; V.y = g.y + q[1] - g.q[1]; }
      else if (pts.size >= 2) { var a = Array.from(pts.values()), f = dist(a[0], a[1]) / g.d, c = [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2]; zoom(g, f, g.c, c); }
      draw();
    });
    function zoom(o, f, c, to){ var lo = pic ? 0.05 : 4, hi = pic ? 6 : 2000, s = Math.max(lo, Math.min(hi, o.s * f)), k = s / o.s; V.x = to[0] - (c[0] - o.x) * k; V.y = to[1] - (c[1] - o.y) * k; V.s = s; }
    function up(e){
      if (g && g.m === 'pan' && g.id && pts.size === 1 && e.type === 'pointerup') { var m = saved().find(function(x){ return x.id === g.id; }); if (m && (!moved || confirm('Leave without saving this measurement?'))) { pick(m); paint(); } }
      pts.delete(e.pointerId); g = null;
    }
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', function(e){ e.preventDefault(); var q = rel(e); zoom({ s: V.s, x: V.x, y: V.y }, e.deltaY < 0 ? 1.12 : 1 / 1.12, q, q); draw(); }, { passive: false });
    function onSize(){ if (!v.isConnected) { window.removeEventListener('resize', onSize); return; } fit(); draw(); }
    window.addEventListener('resize', onSize);
    var m0 = mid && saved().find(function(x){ return x.id === mid; }); if (m0) pick(m0); else fresh();
    paint(); fitSoon();
    if (pic) { var im = new Image(); im.onload = function(){ if (im.naturalWidth) { var h = IW * im.naturalHeight / im.naturalWidth; if (Math.abs(h - IH) > 1) { IH = h; if (!cur) fresh(); } fit(); draw(); } }; im.src = p.src; }
    window.__bpRuler = { get ends(){ return R; }, screen: function(q){ return P(q); }, get meters(){ return len(); } };
    return v;
  };
  console.log('[BP' + (MAC ? ' Mac' : '') + '] v6.9.87 — ruler: camera ruler from the space, ruler on saved scans');
})();
</script>
