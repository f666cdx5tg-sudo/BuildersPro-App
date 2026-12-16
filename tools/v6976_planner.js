<script id="v6976">
/* ══ v6.9.76 / Beta 7.0.11 — Room scanner upgrade (SimplyWise-style, inside the job) ═══════════════
   Stan (Dec 15, 2026): "review the app and create the same function into bsp as add on function".
   BSP already had a LiDAR room scan (v6.2.7 / v6.9.18). This adds what it was missing:
   • Scan choices from a space: Scan this room (LiDAR) · Whole house, room after room · Tap corners
     (no LiDAR) · Outdoor: deck, patio, driveway · Enter size by hand (works on the Mac too).
   • Plan editor: drag a corner, tap a wall to set its exact length or height, split it or remove it —
     every measurement follows. Undo. Rooms of a whole-house scan can be renamed.
   • Walls tab: wall-by-wall lengths, heights, gross / net wall area (doors and windows taken out).
   • 3D tab: the edited plan drawn in 3D (drag to turn) on any device; the scanned 3D model (USDZ)
     still opens on the iPhone / iPad that took it.
   • PDF floor plan: numbered walls + wall table, shared from the share sheet.
   • Materials: flooring, baseboard, paint, drywall (or surface, edging, concrete outdoors) worked out
     from the plan → straight onto the job's shopping list or into an estimate.
   Plans are kept on the scan (photo.plan) so they sync like every other photo. ════════════════════ */
(function(){
  'use strict';
  if (window.__bp6976) return; window.__bp6976 = 1;
  var MAC = !!document.getElementById('modal-new-room');
  var M2FT = 3.2808399, SQM2SQFT = 10.7639104;
  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function caps(){ try { return (window.BPShell && window.BPShell.caps) || {}; } catch(e){ return {}; } }
  function post(m){ try { window.webkit.messageHandlers.bp.postMessage(m); return true; } catch(e){ return false; } }
  function say(t){ try { toast(t); } catch(e){} }
  function persist(){ try { if (typeof bpSave === 'function') bpSave(); else if (MAC) saveDB(); else save(); } catch(e){ try { saveDB(); } catch(e2){} } }
  function iso(){ return new Date().toISOString(); }
  function nid(){ try { if (typeof uid === 'function') return uid(); } catch(e){} return 'bp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function room(id){ return (DB.rooms || []).find(function(r){ return r && r.id === id; }); }
  function job(id){ return (DB.jobs || []).find(function(j){ return j && j.id === id; }); }
  function photo(id){ return (DB.photos || []).find(function(x){ return x && (x.id === id || x.id === String(id)); }); }
  function clone(o){ return JSON.parse(JSON.stringify(o)); }
  function day(d){ try { var x = new Date(d); return (x.getMonth() + 1) + '/' + x.getDate() + '/' + x.getFullYear(); } catch(e){ return ''; } }

  /* ── feet and inches ── */
  function fi(m){
    var e = Math.round(Math.abs(m) * 39.37007874 * 8), ft = Math.floor(e / 96), rem = e % 96, inch = Math.floor(rem / 8), f = rem % 8;
    var fr = ['', ' 1/8', ' 1/4', ' 3/8', ' 1/2', ' 5/8', ' 3/4', ' 7/8'][f];
    return ft > 0 ? ft + "' " + inch + fr + '"' : inch + fr + '"';
  }
  /* "12' 6 1/2\"", "12 6", "12.5", "150\"", "12'" → meters (null if it can't be read) */
  function parseFI(s){
    s = String(s || '').trim().toLowerCase().replace(/feet|foot|ft/g, "'").replace(/inches|inch|in\b/g, '"').replace(/[’′]/g, "'").replace(/[”″]/g, '"');
    if (!s) return null;
    function num(t){ t = t.trim(); if (!t) return 0; var m = t.match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?$/); if (!m || (!m[1] && !m[2])) return NaN; return (m[1] ? +m[1] : 0) + (m[2] ? +m[2] / +m[3] : 0); }
    var ft = 0, inch = 0;
    if (/['"]/.test(s)) {
      var a = s.split("'");
      if (a.length > 2) return null;
      if (a.length === 2) { ft = num(a[0]); inch = num(a[1].replace('"', '')); }
      else inch = num(s.replace('"', ''));
    } else {
      var p = s.split(/\s+/);
      if (p.length === 1) ft = num(p[0]);
      else { ft = num(p[0]); inch = num(p.slice(1).join(' ')); }
    }
    if (isNaN(ft) || isNaN(inch)) return null;
    var m2 = (ft * 12 + inch) * 0.0254;
    return m2 > 0 ? m2 : null;
  }
  function sqft(m2){ return m2 * SQM2SQFT; }
  function n1(v){ return (Math.round(v * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  window.bpFI = fi; window.bpParseFI = parseFI;

  /* ── plan model ──
     plan = { v:1, kind:'room'|'house'|'corners'|'outdoor'|'manual', rooms:[ room ] }
     room = { name, pts:[[x,y]] (meters, top-down), walls:[{i,j,h}], ops:[{k:'door'|'window'|'opening', w, t, wd, h, sill}], scanArea } */
  function d2(a, b){ return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function roomFromGeom(g){
    var acc = [], walls = [];
    function vid(p){
      for (var i = 0; i < acc.length; i++) { var c = [acc[i][0] / acc[i][2], acc[i][1] / acc[i][2]]; if (d2(c, p) < 0.25) { acc[i][0] += p[0]; acc[i][1] += p[1]; acc[i][2]++; return i; } }
      acc.push([p[0], p[1], 1]); return acc.length - 1;
    }
    (g.walls || []).forEach(function(w){
      if (!w || !w.a || !w.b || d2(w.a, w.b) < 0.05) return;
      var i = vid(w.a), j = vid(w.b); if (i !== j) walls.push({ i: i, j: j, h: +w.h || 0 });
    });
    var pts = acc.map(function(c){ return [c[0] / c[2], c[1] / c[2]]; });
    var r = { name: g.name || '', pts: pts, walls: walls, ops: [], scanArea: polyArea(g.floor || []) };
    [['door', g.doors], ['window', g.windows], ['opening', g.openings]].forEach(function(kv){
      (kv[1] || []).forEach(function(o){
        if (!o || !o.a || !o.b) return;
        var m = [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2], best = -1, bd = 1e9, bt = 0.5;
        walls.forEach(function(w, wi){ var pr = proj(pts[w.i], pts[w.j], m); if (pr.d < bd) { bd = pr.d; best = wi; bt = pr.t; } });
        if (best >= 0 && bd < 0.6) r.ops.push({ k: kv[0], w: best, t: bt, wd: d2(o.a, o.b), h: +o.h || 0, sill: +o.sill || 0 });
      });
    });
    return r;
  }
  function proj(a, b, p){
    var dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1e-9;
    var t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L));
    return { t: t, d: Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]) };
  }
  function polyArea(pts){ var s = 0; for (var i = 0; i < pts.length; i++) { var a = pts[i], b = pts[(i + 1) % pts.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
  function fromGeom(g){
    var rooms = (g && g.rooms || []).map(roomFromGeom).filter(function(r){ return r.walls.length; });
    if (rooms.length > 1) rooms.forEach(function(r, i){ if (!r.name) r.name = 'Room ' + (i + 1); });
    return { v: 1, kind: (g && g.kind) || 'room', rooms: rooms, updatedAt: iso() };
  }
  function rectPlan(L, W, H){
    return { v: 1, kind: 'manual', updatedAt: iso(), rooms: [{ name: '', pts: [[0, 0], [L, 0], [L, W], [0, W]],
      walls: [{ i: 0, j: 1, h: H }, { i: 1, j: 2, h: H }, { i: 2, j: 3, h: H }, { i: 3, j: 0, h: H }], ops: [], scanArea: L * W }] };
  }
  window.bpPlanFromGeom = fromGeom;

  /* ── the numbers ── */
  function wlen(r, w){ return d2(r.pts[w.i], r.pts[w.j]); }
  /* the outline, if the walls make one closed loop */
  function loop(r){
    if (r.walls.length < 3) return null;
    var deg = {}, adj = {};
    r.walls.forEach(function(w){ deg[w.i] = (deg[w.i] || 0) + 1; deg[w.j] = (deg[w.j] || 0) + 1; (adj[w.i] = adj[w.i] || []).push(w.j); (adj[w.j] = adj[w.j] || []).push(w.i); });
    var vs = Object.keys(deg); if (vs.some(function(v){ return deg[v] !== 2; })) return null;
    var start = +vs[0], prev = -1, cur = start, out = [];
    for (var n = 0; n <= vs.length; n++) {
      out.push(r.pts[cur]);
      var nx = adj[cur][0] === prev ? adj[cur][1] : adj[cur][0];
      prev = cur; cur = nx;
      if (cur === start) break;
    }
    return out.length === vs.length ? out : null;
  }
  function stats(r, outdoor){
    var rows = r.walls.map(function(w, wi){
      var L = wlen(r, w), h = outdoor ? 0 : (+w.h || 0), ops = r.ops.filter(function(o){ return o.w === wi; });
      var oa = ops.reduce(function(s, o){ return s + (o.k === 'opening' ? Math.min(o.h || h, h) : (o.h || 0)) * (o.wd || 0); }, 0);
      return { wi: wi, len: L, h: h, gross: L * h, ops: ops, opsArea: Math.min(oa, L * h), net: Math.max(0, L * h - oa),
               doorW: ops.filter(function(o){ return o.k !== 'window'; }).reduce(function(s, o){ return s + (o.wd || 0); }, 0) };
    });
    var lp = loop(r), area = lp ? polyArea(lp) : (r.scanArea || 0);
    var perim = rows.reduce(function(s, x){ return s + x.len; }, 0);
    return { rows: rows, area: area, closed: !!lp, perim: perim,
      gross: rows.reduce(function(s, x){ return s + x.gross; }, 0), net: rows.reduce(function(s, x){ return s + x.net; }, 0),
      base: Math.max(0, perim - rows.reduce(function(s, x){ return s + x.doorW; }, 0)),
      ceiling: rows.reduce(function(m, x){ return Math.max(m, x.h); }, 0),
      doors: r.ops.filter(function(o){ return o.k === 'door'; }).length, windows: r.ops.filter(function(o){ return o.k === 'window'; }).length };
  }
  function isOut(plan){ return plan.kind === 'outdoor'; }
  function totals(plan){
    var t = { area: 0, perim: 0, gross: 0, net: 0, base: 0, ceiling: 0, walls: 0, doors: 0, windows: 0, rooms: [] };
    plan.rooms.forEach(function(r){
      var s = stats(r, isOut(plan)); t.rooms.push(s);
      t.area += s.area; t.perim += s.perim; t.gross += s.gross; t.net += s.net; t.base += s.base;
      t.ceiling = Math.max(t.ceiling, s.ceiling); t.walls += s.rows.length; t.doors += s.doors; t.windows += s.windows;
    });
    return t;
  }
  window.bpPlanTotals = totals;

  /* ── editing (each change keeps every measurement following) ── */
  function setLen(r, wi, L){
    var w = r.walls[wi], a = r.pts[w.i], b = r.pts[w.j], cur = d2(a, b) || 1e-9;
    r.pts[w.j] = [a[0] + (b[0] - a[0]) * L / cur, a[1] + (b[1] - a[1]) * L / cur];
  }
  function split(r, wi){
    var w = r.walls[wi], a = r.pts[w.i], b = r.pts[w.j];
    r.pts.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); var m = r.pts.length - 1, j = w.j;
    w.j = m; r.walls.splice(wi + 1, 0, { i: m, j: j, h: w.h });
    r.ops.forEach(function(o){
      if (o.w > wi) o.w++;
      else if (o.w === wi) { if (o.t >= 0.5) { o.w = wi + 1; o.t = (o.t - 0.5) * 2; } else o.t = o.t * 2; }
    });
  }
  function removeWall(r, wi){
    r.walls.splice(wi, 1);
    r.ops = r.ops.filter(function(o){ return o.w !== wi; });
    r.ops.forEach(function(o){ if (o.w > wi) o.w--; });
    var used = {}; r.walls.forEach(function(w){ used[w.i] = used[w.j] = 1; });
    var map = {}, pts = [];
    r.pts.forEach(function(p, i){ if (used[i]) { map[i] = pts.length; pts.push(p); } });
    r.pts = pts; r.walls.forEach(function(w){ w.i = map[w.i]; w.j = map[w.j]; });
  }
  window.bpPlanEdit = { setLen: setLen, split: split, removeWall: removeWall, stats: stats, loop: loop };

  /* ── drawing ── */
  function bounds(plan){
    var b = [1e9, 1e9, -1e9, -1e9];
    plan.rooms.forEach(function(r){ r.pts.forEach(function(p){ b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); }); });
    if (b[0] > b[2]) b = [0, 0, 1, 1];
    return b;
  }
  function centroid(r){ var x = 0, y = 0; r.pts.forEach(function(p){ x += p[0]; y += p[1]; }); var n = r.pts.length || 1; return [x / n, y / n]; }
  /* numbered list of every wall in the plan, in order */
  function wallNo(plan){ var out = [], n = 0; plan.rooms.forEach(function(r, ri){ r.walls.forEach(function(w, wi){ out.push({ ri: ri, wi: wi, no: ++n }); }); }); return out; }

  /* draw the plan on a 2D canvas context (images, PDF) */
  function paintCanvas(g, plan, box, opt){
    opt = opt || {};
    var b = bounds(plan), pad = opt.pad || 70;
    var k = Math.min((box.w - pad * 2) / Math.max(b[2] - b[0], 0.3), (box.h - pad * 2) / Math.max(b[3] - b[1], 0.3));
    var ox = box.x + (box.w - (b[2] - b[0]) * k) / 2, oy = box.y + (box.h - (b[3] - b[1]) * k) / 2;
    function P(p){ return [ox + (p[0] - b[0]) * k, oy + (p[1] - b[1]) * k]; }
    var nos = wallNo(plan), fs = opt.font || 26;
    g.lineCap = 'round';
    plan.rooms.forEach(function(r){
      var lp = loop(r);
      if (lp) { g.fillStyle = isOut(plan) ? '#EAF4E4' : '#F2F4F8'; g.beginPath(); lp.forEach(function(p, i){ var q = P(p); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); }); g.closePath(); g.fill(); }
      r.walls.forEach(function(w){ var a = P(r.pts[w.i]), c = P(r.pts[w.j]); g.strokeStyle = '#1C1C1E'; g.lineWidth = opt.wall || 12; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(c[0], c[1]); g.stroke(); });
      r.ops.forEach(function(o){
        var w = r.walls[o.w]; if (!w) return;
        var a = r.pts[w.i], c = r.pts[w.j], L = d2(a, c) || 1, ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, m = [a[0] + (c[0] - a[0]) * o.t, a[1] + (c[1] - a[1]) * o.t];
        var p1 = P([m[0] - ux * o.wd / 2, m[1] - uy * o.wd / 2]), p2 = P([m[0] + ux * o.wd / 2, m[1] + uy * o.wd / 2]);
        g.strokeStyle = '#fff'; g.lineWidth = (opt.wall || 12) + 4; g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.stroke();
        if (o.k !== 'opening') { g.strokeStyle = o.k === 'door' ? '#0A84FF' : '#64B5F6'; g.lineWidth = o.k === 'door' ? 5 : 8; g.beginPath(); g.moveTo(p1[0], p1[1]); g.lineTo(p2[0], p2[1]); g.stroke(); }
      });
    });
    /* wall numbers + lengths, pushed outward */
    plan.rooms.forEach(function(r, ri){
      var c = centroid(r);
      r.walls.forEach(function(w, wi){
        var a = r.pts[w.i], d = r.pts[w.j], m = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], dx = m[0] - c[0], dy = m[1] - c[1], n = Math.hypot(dx, dy) || 1;
        var pm = P(m), q = [pm[0] - dx / n * fs * 1.5, pm[1] - dy / n * fs * 1.5];   /* inside the room */
        var no = nos.find(function(x){ return x.ri === ri && x.wi === wi; }).no, t = fi(d2(a, d));
        var pa = P(a), pd = P(d), ang = Math.atan2(pd[1] - pa[1], pd[0] - pa[0]);
        if (ang > Math.PI / 2) ang -= Math.PI; if (ang <= -Math.PI / 2) ang += Math.PI;   /* runs along the wall, never upside down */
        g.save(); g.translate(q[0], q[1]); g.rotate(ang);
        g.font = '800 ' + fs + 'px -apple-system, Helvetica, Arial, sans-serif';
        var tw = g.measureText(t).width, bw = tw + fs * 1.9, bh = fs * 1.4;
        g.fillStyle = 'rgba(255,255,255,.94)'; g.strokeStyle = '#D1D1D6'; g.lineWidth = 2;
        rrect(g, -bw / 2, -bh / 2, bw, bh, 8); g.fill(); g.stroke();
        g.fillStyle = '#0A84FF'; g.beginPath(); g.arc(-bw / 2 + fs * 0.75, 0, fs * 0.55, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = '800 ' + Math.round(fs * 0.62) + 'px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(String(no), -bw / 2 + fs * 0.75, 1);
        g.fillStyle = '#1C1C1E'; g.font = '800 ' + fs + 'px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'left';
        g.fillText(t, -bw / 2 + fs * 1.5, 1);
        g.restore();
      });
      if (r.name && plan.rooms.length > 1) {
        var cc = P(c); g.font = '700 ' + Math.round(fs * 0.9) + 'px -apple-system, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#636366';
        g.fillText(r.name, cc[0], cc[1]);
      }
    });
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  }
  function rrect(g, x, y, w, h, r){ g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function factLine(plan, t){
    var f = [];
    if (t.area) f.push(n1(sqft(t.area)) + ' sq ft');
    if (!isOut(plan) && t.ceiling) f.push('ceiling ' + fi(t.ceiling));
    f.push((isOut(plan) ? 'perimeter ' : 'walls total ') + fi(t.perim));
    if (!isOut(plan)) f.push(t.walls + ' walls · ' + t.doors + ' doors · ' + t.windows + ' windows');
    return f;
  }
  function planJpeg(plan, title){
    var W = 1600, H = 1800, c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    paintCanvas(g, plan, { x: 40, y: 200, w: W - 80, h: H - 290 }, { pad: 120, font: 32, wall: 16 });
    var t = totals(plan);
    g.fillStyle = '#000'; g.font = '800 48px -apple-system, Helvetica, Arial, sans-serif'; g.fillText(title || 'Floor plan', 60, 92);
    g.fillStyle = '#58585D'; g.font = '700 30px -apple-system, Helvetica, Arial, sans-serif'; g.fillText(factLine(plan, t).join('   ·   '), 60, 150);
    g.fillStyle = '#8E8E93'; g.font = '600 25px -apple-system, Helvetica, Arial, sans-serif';
    g.fillText(plan.kind === 'manual' ? 'Entered by hand.' : 'Measured on site. Good for layout and estimates; tape-check before cutting.', 60, H - 50);
    return c.toDataURL('image/jpeg', 0.86);
  }
  window.bpPlanJpeg = planJpeg;

  /* the photo record's summary (what the space list and Photos show) */
  function summary(plan){
    var t = totals(plan), w = [];
    plan.rooms.forEach(function(r){ r.walls.forEach(function(x){ w.push(fi(wlen(r, x))); }); });
    return { areaSqFt: Math.round(sqft(t.area) * 10) / 10, ceiling: isOut(plan) ? '' : (t.ceiling ? fi(t.ceiling) : ''), perimeter: fi(t.perim),
             perimeterFt: Math.round(t.perim * M2FT * 10) / 10, walls: w, doors: t.doors, windows: t.windows };
  }
  function kindTitle(plan){ return { house: 'Whole house', outdoor: 'Outdoor', corners: 'Corner scan', manual: 'Plan' }[plan.kind] || 'Room scan'; }
  function capOf(plan){ return kindTitle(plan) + ': ' + factLine(plan, totals(plan)).join(' · '); }

  /* ── 1. the scan choices ── */
  var IC = {
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    undo: '<svg viewBox="0 0 24 24"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/></svg>',
    pdf: '<svg viewBox="0 0 24 24"><path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    cart: '<svg viewBox="0 0 24 24"><circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.7 12.4a2 2 0 002 1.6h8.6a2 2 0 002-1.6L22 7H6"/></svg>',
    cube: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8.5 4.8v9.4L12 21.5l-8.5-4.8V7.3z"/><path d="M3.5 7.3L12 12l8.5-4.7M12 12v9.5"/></svg>',
    scan: '<svg viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/><path d="M8 9.5l4-2.5 4 2.5v5L12 17l-4-2.5z"/></svg>',
    house: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M12 20v-6M12 14h7"/></svg>',
    corners: '<svg viewBox="0 0 24 24"><path d="M5 18L8 6l11 3-3 10z"/><circle cx="5" cy="18" r="1.6"/><circle cx="8" cy="6" r="1.6"/><circle cx="19" cy="9" r="1.6"/><circle cx="16" cy="19" r="1.6"/></svg>',
    out: '<svg viewBox="0 0 24 24"><path d="M3 20h18"/><path d="M5 20V12h14v8"/><path d="M5 15h14M9 12v8M15 12v8"/><path d="M8 7a4 4 0 018 0"/></svg>',
    ruler: '<svg viewBox="0 0 24 24"><rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M6 8v3M10 8v4M14 8v3M18 8v4"/></svg>',
    split: '<svg viewBox="0 0 24 24"><path d="M3 12h7M14 12h7"/><circle cx="12" cy="12" r="2"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
    est: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg>'
  };
  var CSS = document.createElement('style'); CSS.id = 'bp-v6976-css';
  CSS.textContent =
      '.bp-pl-sheet{position:fixed;inset:0;z-index:2147482100;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}'
    + '.bp-pl-sheet .bp-pl-card{width:100%;max-width:560px;max-height:88vh;overflow:auto;background:var(--card,#1c1c1e);color:var(--text,#fff);border-radius:20px 20px 0 0;padding:16px 16px calc(env(safe-area-inset-bottom,0px) + 16px);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px)}'
    + '.bp-pl-sheet h3{margin:2px 4px 12px;font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.bp-pl-opt{display:flex;align-items:center;gap:12px;width:100%;text-align:left;padding:12px;margin-bottom:8px;border-radius:14px;border:1px solid var(--border,#333);background:var(--card2,rgba(255,255,255,.05));color:inherit;font:inherit;cursor:pointer}'
    + '.bp-pl-opt svg{width:26px;height:26px;flex-shrink:0;fill:none;stroke:#0A84FF;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}'
    + '.bp-pl-opt b{display:block;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.bp-pl-opt span{display:block;font-size:13px;color:var(--muted,#8e8e93);margin-top:2px}'
    + '.bp-pl-opt[disabled]{opacity:.45;cursor:default}'
    + '.bp-pl-in{display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid var(--border,#333)}'
    + '.bp-pl-in label{flex:1;font-size:15px;font-weight:700}.bp-pl-in input{width:130px;padding:10px;border-radius:10px;border:1px solid var(--border,#444);background:var(--card2,rgba(255,255,255,.06));color:inherit;font:600 16px/1.2 inherit;font-family:inherit;text-align:right}'
    + '.bp-pl-btn{min-height:46px;border-radius:12px;border:none;font:800 15px/1 inherit;font-family:inherit;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:0 16px;cursor:pointer;color:#fff;background:#0A84FF}'
    + '.bp-pl-btn.green{background:#30D158;color:#05220d}.bp-pl-btn.red{background:rgba(255,69,58,.14);color:#FF453A;border:1px solid rgba(255,69,58,.35)}.bp-pl-btn.ghost{background:rgba(127,127,127,.14);color:inherit}'
    + '.bp-pl-btn svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}'
    + '#bp-plan{position:fixed;inset:0;z-index:2147482000;background:#0b0f17;display:flex;flex-direction:column;color:#fff;font-family:inherit}'
    + '#bp-plan .pl-top{display:flex;align-items:center;gap:6px;padding:calc(env(safe-area-inset-top,0px) + 8px) 10px 8px;background:rgba(20,20,22,.96);border-bottom:1px solid rgba(255,255,255,.08)}'
    + '#bp-plan .pl-title{flex:1;min-width:0;font-size:16px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-plan .pl-ib{min-height:42px;min-width:42px;border-radius:12px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.08);color:#fff;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 10px;font:700 14px/1 inherit;font-family:inherit;cursor:pointer}'
    + '#bp-plan .pl-ib svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}'
    + '#bp-plan .pl-ib.save{background:#30D158;border-color:#30D158;color:#05220d}'
    + '#bp-plan .pl-tabs{display:flex;gap:6px;padding:8px 10px;background:rgba(20,20,22,.96)}'
    + '#bp-plan .pl-tabs button{flex:1;min-height:38px;border-radius:10px;border:1px solid rgba(255,255,255,.12);background:transparent;color:#c7c7cc;font:800 14px/1 inherit;font-family:inherit;cursor:pointer}'
    + '#bp-plan .pl-tabs button.on{background:#0A84FF;border-color:#0A84FF;color:#fff}'
    + '#bp-plan .pl-rooms{display:flex;gap:6px;overflow-x:auto;padding:0 10px 8px;background:rgba(20,20,22,.96)}'
    + '#bp-plan .pl-rooms button{flex-shrink:0;min-height:32px;border-radius:16px;border:1px solid rgba(255,255,255,.14);background:transparent;color:#c7c7cc;font:700 13px/1 inherit;font-family:inherit;padding:0 12px;white-space:nowrap;cursor:pointer}'
    + '#bp-plan .pl-rooms button.on{background:rgba(10,132,255,.2);border-color:#0A84FF;color:#fff}'
    + '#bp-plan .pl-stage{flex:1;position:relative;overflow:hidden;touch-action:none;background:#fff}'
    + '#bp-plan .pl-stage svg{position:absolute;inset:0;width:100%;height:100%;user-select:none}'
    + '#bp-plan .pl-table{flex:1;overflow:auto;background:var(--bg,#0b0f17);padding:10px 12px}'
    + '#bp-plan table{width:100%;border-collapse:collapse;font-size:14px}#bp-plan th{text-align:right;color:#8e8e93;font-weight:700;padding:6px 4px;border-bottom:1px solid rgba(255,255,255,.12);white-space:nowrap}'
    + '#bp-plan td{text-align:right;padding:8px 4px;border-bottom:1px solid rgba(255,255,255,.06);white-space:nowrap}#bp-plan th:first-child,#bp-plan td:first-child{text-align:left}'
    + '#bp-plan tr.tot td{font-weight:900;border-top:1px solid rgba(255,255,255,.25)}#bp-plan tr[data-w]{cursor:pointer}'
    + '#bp-plan .pl-rh{display:flex;align-items:center;gap:8px;margin:14px 0 6px}#bp-plan .pl-rh input{flex:1;min-width:0;padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.14);background:rgba(255,255,255,.06);color:#fff;font:800 15px/1.2 inherit;font-family:inherit}'
    + '#bp-plan .pl-foot{padding:8px 12px calc(env(safe-area-inset-bottom,0px) + 10px);background:rgba(20,20,22,.96);border-top:1px solid rgba(255,255,255,.08)}'
    + '#bp-plan .pl-facts{font-size:14px;color:#e5e5ea;line-height:1.4;margin-bottom:8px}#bp-plan .pl-facts b{color:#fff}#bp-plan .pl-facts .warn{color:#FFD60A}'
    + '#bp-plan .pl-acts{display:flex;gap:8px}#bp-plan .pl-acts .bp-pl-btn{flex:1;min-width:0;padding:0 8px}'
    + '#bp-plan .pl-wall{background:rgba(28,28,30,.98);border-top:1px solid rgba(255,255,255,.12);padding:12px 12px calc(env(safe-area-inset-bottom,0px) + 12px)}'
    + '#bp-plan .pl-wall .row{display:flex;gap:8px;align-items:center;margin-bottom:8px}#bp-plan .pl-wall .row b{flex:1;font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-plan .pl-wall input{flex:1;min-width:0;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#fff;font:700 16px/1.2 inherit;font-family:inherit}'
    + '#bp-plan .pl-wall .lbl{width:58px;font-size:13px;color:#8e8e93;font-weight:700}'
    + (MAC ? '#bp-plan .pl-foot,#bp-plan .pl-wall{padding-right:76px}' : '')   /* the floating ••• button sits bottom-right on the Mac */
    + '#bp-plan .pl-hint{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:12px;color:#8e8e93;pointer-events:none}';
  document.head.appendChild(CSS);

  function sheet(title, html){
    var old = document.getElementById('bp-pl-sheet'); if (old) old.remove();
    var o = document.createElement('div'); o.id = 'bp-pl-sheet'; o.className = 'bp-pl-sheet';
    o.innerHTML = '<div class="bp-pl-card" role="dialog"><h3>' + E(title) + '</h3>' + html + '</div>';
    o.addEventListener('click', function(e){ if (e.target === o) o.remove(); });
    document.body.appendChild(o); return o;
  }
  var origScan = window.bpScanFromSpace;
  window.bpScanFromSpace = function(rid){
    var r = room(rid); if (!r) return;
    var c = caps(), opts = [
      ['room', IC.scan, 'Scan this room', c.roomScan ? 'LiDAR: walk the room once. Walls, doors and windows are found for you' : 'Needs an iPhone Pro or iPad Pro in the BuildersPro app', !c.roomScan],
      ['house', IC.house, 'Whole house, room after room', c.roomHouse ? 'Scan a room, tap Next room, walk into the next. One plan for the property' : 'Needs a LiDAR iPhone Pro or iPad Pro, rebuilt app', !c.roomHouse],
      ['corners', IC.corners, 'Tap the corners', c.cornerScan ? 'Any AR iPhone: aim at each floor corner and tap +. Less exact than LiDAR' : 'Runs on an iPhone or iPad in the BuildersPro app', !c.cornerScan],
      ['outdoor', IC.out, 'Outdoor: deck, patio, driveway', c.cornerScan ? 'Walk the edge and tap + at each corner. Area and perimeter' : 'Runs on an iPhone or iPad in the BuildersPro app', !c.cornerScan],
      ['manual', IC.ruler, 'Enter the size by hand', 'Length × width × height. Edit it like a scan', false]
    ];
    var o = sheet('Add a plan · ' + (r.name || 'Space'), opts.map(function(x){
      return '<button type="button" class="bp-pl-opt" data-k="' + x[0] + '"' + (x[4] ? ' disabled' : '') + '>' + x[1] + '<div style="min-width:0"><b>' + E(x[2]) + '</b><span>' + E(x[3]) + '</span></div></button>';
    }).join(''));
    o.addEventListener('click', function(e){
      var b = e.target.closest('button[data-k]'); if (!b || b.disabled) return;
      var k = b.getAttribute('data-k'); o.remove();
      if (k === 'manual') return manual(rid);
      var m = k === 'room' ? null : k === 'house' ? { house: true } : { kind: 'cornerScan', outdoor: k === 'outdoor' };
      if (typeof origScan === 'function') origScan(rid, m);
    });
  };
  window.bpPlanChoices = window.bpScanFromSpace;

  function manual(rid){
    var r = room(rid); if (!r) return;
    var o = sheet('Enter the size · ' + (r.name || 'Space'),
        '<div class="bp-pl-in"><label>Length</label><input id="pl-m-l" placeholder="12\' 6&quot;" inputmode="text"/></div>'
      + '<div class="bp-pl-in"><label>Width</label><input id="pl-m-w" placeholder="10\' 0&quot;" inputmode="text"/></div>'
      + '<div class="bp-pl-in"><label>Ceiling height</label><input id="pl-m-h" value="8\' 0&quot;" inputmode="text"/></div>'
      + '<div style="font-size:13px;color:var(--muted,#8e8e93);margin:8px 4px 12px">Type feet and inches: 12 6 or 12\' 6 1/2&quot; or 12.5</div>'
      + '<div style="display:flex;gap:8px"><button type="button" class="bp-pl-btn ghost" style="flex:1" data-a="no">Cancel</button><button type="button" class="bp-pl-btn green" style="flex:2" data-a="ok">Make plan</button></div>');
    o.addEventListener('click', function(e){
      var b = e.target.closest('button[data-a]'); if (!b) return;
      if (b.getAttribute('data-a') === 'no') { o.remove(); return; }
      var L = parseFI(document.getElementById('pl-m-l').value), W = parseFI(document.getElementById('pl-m-w').value), H = parseFI(document.getElementById('pl-m-h').value) || 2.438;
      if (!L || !W) { say('Enter a length and a width'); return; }
      o.remove();
      var plan = rectPlan(L, W, H);
      var p = addPlanPhoto(plan, r.jobId, rid);
      say('Plan saved to ' + (r.name || 'the space'));
      refresh(); openEditor(p.id);
    });
  }
  function addPlanPhoto(plan, jobId, roomId){
    var t = iso(), rm = room(roomId), img = planJpeg(plan, (rm && rm.name ? rm.name + ' · ' : '') + kindTitle(plan));
    var ph = { id: nid(), src: img, jobId: jobId, roomId: roomId || '', date: t, created: t, updatedAt: t,
      size: Math.round(img.length * 0.75 / 1024) + 'KB', caption: capOf(plan), tags: ['Room scan'], scan: summary(plan), plan: plan };
    DB.photos = DB.photos || []; DB.photos.push(ph); persist();
    return ph;
  }
  function refresh(){
    try { var s = document.getElementById('bp-scan-sec'); if (s) s.removeAttribute('data-sig'); if (window.bpScanDecorate) window.bpScanDecorate(); } catch(e){}
    try { if (typeof renderPhotos === 'function') renderPhotos(); } catch(e){}
  }

  /* ── 2. results from the iPhone: keep the plan with the saved scan ── */
  var waiting = [];
  function sweep(){
    waiting = waiting.filter(function(w){ return Date.now() - w.at < 30 * 60 * 1000; });
    var hit = false;
    waiting = waiting.filter(function(w){
      var p = (DB.photos || []).find(function(x){ return x && x.src === w.src && !x.plan; });
      if (!p) return true;
      p.plan = w.plan; p.scan = Object.assign({}, p.scan || {}, summary(w.plan), { usdz: (p.scan || {}).usdz || w.usdz || '' });
      p.updatedAt = iso(); hit = true; return false;
    });
    if (hit) { persist(); refresh(); }
    if (waiting.length) setTimeout(sweep, 2500);
  }
  var innerDone = window.bpNativeDone;
  window.bpNativeDone = function(r){
    r = r || {};
    if (r.tool === 'room' && r.ok && r.geom) {
      try {
        var plan = fromGeom(r.geom);
        if (plan.rooms.length) {
          if (!r.image) r.image = planJpeg(plan, kindTitle(plan) + ' · ' + day(new Date()));
          if (!r.walls || !r.walls.length) Object.assign(r, summary(plan), { wallCount: totals(plan).walls });
          waiting.push({ src: r.image, plan: plan, usdz: r.usdz || '', at: Date.now() });
        }
      } catch(e){ console.warn('[BP] plan from scan', e); }
    }
    if (r.note) say(r.note);
    var res = typeof innerDone === 'function' ? innerDone.apply(this, arguments) : undefined;
    if (waiting.length) sweep();
    return res;
  };

  /* ── 3. the plan editor ── */
  var innerView = window.bpScanView;
  window.bpScanView = function(id){
    var p = photo(id);
    if (p && !p.plan) sweep();
    if (p && p.plan && p.plan.rooms && p.plan.rooms.length) return openEditor(id);
    return typeof innerView === 'function' ? innerView.apply(this, arguments) : null;
  };

  function openEditor(photoId){
    var p = photo(photoId); if (!p || !p.plan) return;
    var plan = clone(p.plan), hist = [], dirty = false, tab = 'plan', ri = -1, sel = null;
    var rm = room(p.roomId), jb = job(p.jobId), out = isOut(plan);
    var old = document.getElementById('bp-plan'); if (old) old.remove();
    var v = document.createElement('div'); v.id = 'bp-plan'; v.setAttribute('role', 'dialog');
    var canUsdz = !!(p.scan && p.scan.usdz) && !!window.BPShell && (caps().roomView3D || caps().roomScan);
    v.innerHTML = '<div class="pl-top"><button type="button" class="pl-ib" data-a="close" aria-label="Close">' + IC.x + '</button>'
      + '<div class="pl-title">' + E(rm ? rm.name : kindTitle(plan)) + ' · ' + E(day(p.date)) + '</div>'
      + '<button type="button" class="pl-ib" data-a="undo" aria-label="Undo">' + IC.undo + '</button>'
      + '<button type="button" class="pl-ib save" data-a="save">Save</button></div>'
      + '<div class="pl-tabs"><button type="button" data-t="plan" class="on">Plan</button><button type="button" data-t="3d">3D</button><button type="button" data-t="walls">' + (out ? 'Sides' : 'Walls') + '</button></div>'
      + '<div class="pl-rooms"></div><div class="pl-body" style="flex:1;display:flex;flex-direction:column;min-height:0"></div><div class="pl-bottom"></div>';
    document.body.appendChild(v);
    var body = v.querySelector('.pl-body'), bottom = v.querySelector('.pl-bottom'), chips = v.querySelector('.pl-rooms');
    var view = null, yaw = -0.6;

    function snap(){ hist.push(JSON.stringify(plan)); if (hist.length > 60) hist.shift(); dirty = true; }
    function T(){ return totals(plan); }
    function paintChips(){
      if (plan.rooms.length < 2) { chips.style.display = 'none'; return; }
      chips.style.display = '';
      chips.innerHTML = '<button type="button" data-r="-1"' + (ri < 0 ? ' class="on"' : '') + '>All rooms</button>'
        + plan.rooms.map(function(r, i){ return '<button type="button" data-r="' + i + '"' + (ri === i ? ' class="on"' : '') + '>' + E(r.name || 'Room ' + (i + 1)) + '</button>'; }).join('');
    }
    function shown(){ return ri < 0 ? plan : { v: 1, kind: plan.kind, rooms: [plan.rooms[ri]] }; }
    function facts(){
      var t = totals(shown()), f = factLine(shown(), t);
      var html = '<div class="pl-facts"><div><b>' + E(f.join(' · ')) + '</b></div>';
      if (!out && t.net) html += '<div>Wall area ' + n1(sqft(t.gross)) + ' sq ft · ' + n1(sqft(t.net)) + ' sq ft without doors and windows</div>';
      if (t.rooms.some(function(s){ return !s.closed; })) html += '<div class="warn">Outline is open, so floor area comes from the scan. Join the corners to close it.</div>';
      return html + '</div>';
    }
    function paintBottom(){
      if (sel && tab === 'plan') return paintWall();
      bottom.innerHTML = '<div class="pl-foot">' + facts()
        + '<div class="pl-acts"><button type="button" class="bp-pl-btn green" data-a="mat">' + IC.cart + 'Materials</button>'
        + '<button type="button" class="bp-pl-btn" data-a="pdf">' + IC.pdf + 'PDF</button>'
        + (canUsdz ? '<button type="button" class="bp-pl-btn ghost" data-a="usdz">' + IC.cube + 'Scan 3D</button>' : '') + '</div></div>';
    }
    function paintWall(){
      var r = plan.rooms[sel.ri], w = r && r.walls[sel.wi]; if (!w) { sel = null; return paintBottom(); }
      var no = wallNo(plan).find(function(x){ return x.ri === sel.ri && x.wi === sel.wi; }).no;
      var ops = r.ops.filter(function(o){ return o.w === sel.wi; });
      bottom.innerHTML = '<div class="pl-wall"><div class="row"><b>' + (out ? 'Side ' : 'Wall ') + no + (plan.rooms.length > 1 ? ' · ' + E(r.name) : '') + '</b>'
        + '<button type="button" class="pl-ib" data-a="desel" aria-label="Done">' + IC.x + '</button></div>'
        + '<div class="row"><span class="lbl">Length</span><input id="pl-len" value="' + E(fi(wlen(r, w))) + '" inputmode="text"/><button type="button" class="bp-pl-btn" data-a="setlen">Set</button></div>'
        + (out ? '' : '<div class="row"><span class="lbl">Height</span><input id="pl-h" value="' + E(fi(w.h || 0)) + '" inputmode="text"/><button type="button" class="bp-pl-btn" data-a="seth">Set</button><button type="button" class="bp-pl-btn ghost" data-a="sethall">All</button></div>')
        + (ops.length ? '<div style="font-size:13px;color:#8e8e93;margin:2px 0 8px">' + ops.map(function(o){ return E(o.k[0].toUpperCase() + o.k.slice(1)) + ' ' + E(fi(o.wd)) + (o.h ? ' × ' + E(fi(o.h)) : ''); }).join(' · ') + '</div>' : '')
        + '<div class="row"><button type="button" class="bp-pl-btn ghost" style="flex:1" data-a="split">' + IC.split + 'Split</button><button type="button" class="bp-pl-btn red" style="flex:1" data-a="rmwall">' + IC.trash + 'Remove</button></div></div>';
    }

    /* Plan tab: an SVG in screen pixels, redrawn on every change */
    function fitView(){
      var st = body.querySelector('.pl-stage'); if (!st) return;
      var b = bounds(shown()), W = st.clientWidth || 360, H = st.clientHeight || 500;
      var s = Math.min((W - 60) / Math.max(b[2] - b[0], 0.3), (H - 60) / Math.max(b[3] - b[1], 0.3));
      view = { s: s, x: W / 2 - (b[0] + b[2]) / 2 * s, y: H / 2 - (b[1] + b[3]) / 2 * s };
    }
    function S(p){ return [p[0] * view.s + view.x, p[1] * view.s + view.y]; }
    function draw2D(){
      var st = body.querySelector('.pl-stage'); if (!st) return; if (!view) fitView();
      var nos = wallNo(plan), h = '';
      plan.rooms.forEach(function(r, rI){
        if (ri >= 0 && rI !== ri) return;
        var lp = loop(r);
        if (lp) h += '<polygon points="' + lp.map(function(p){ return S(p).join(','); }).join(' ') + '" fill="' + (out ? '#EAF4E4' : '#F2F4F8') + '"/>';
        r.walls.forEach(function(w, wI){
          var a = S(r.pts[w.i]), b = S(r.pts[w.j]), on = sel && sel.ri === rI && sel.wi === wI;
          h += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + b[0] + '" y2="' + b[1] + '" stroke="' + (on ? '#0A84FF' : '#1C1C1E') + '" stroke-width="' + (on ? 9 : 7) + '" stroke-linecap="round"/>';
        });
        r.ops.forEach(function(o){
          var w = r.walls[o.w]; if (!w) return;
          var a = r.pts[w.i], c = r.pts[w.j], L = d2(a, c) || 1, ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, m = [a[0] + (c[0] - a[0]) * o.t, a[1] + (c[1] - a[1]) * o.t];
          var p1 = S([m[0] - ux * o.wd / 2, m[1] - uy * o.wd / 2]), p2 = S([m[0] + ux * o.wd / 2, m[1] + uy * o.wd / 2]);
          h += '<line x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '" stroke="#fff" stroke-width="10"/>';
          if (o.k !== 'opening') h += '<line x1="' + p1[0] + '" y1="' + p1[1] + '" x2="' + p2[0] + '" y2="' + p2[1] + '" stroke="' + (o.k === 'door' ? '#0A84FF' : '#64B5F6') + '" stroke-width="' + (o.k === 'door' ? 3 : 5) + '"/>';
        });
        var c0 = centroid(r);
        r.walls.forEach(function(w, wI){
          var a = r.pts[w.i], d = r.pts[w.j], m = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], dx = m[0] - c0[0], dy = m[1] - c0[1], n = Math.hypot(dx, dy) || 1;
          var pm = S(m), q = [pm[0] - dx / n * 24, pm[1] - dy / n * 24], no = nos.find(function(x){ return x.ri === rI && x.wi === wI; }).no, t = fi(d2(a, d));
          var bw = t.length * 7.4 + 30, on = sel && sel.ri === rI && sel.wi === wI, sa = S(a), sd = S(d), ang = Math.atan2(sd[1] - sa[1], sd[0] - sa[0]) * 180 / Math.PI;
          if (ang > 90) ang -= 180; if (ang <= -90) ang += 180;
          h += '<g data-w="' + rI + ':' + wI + '" transform="rotate(' + ang.toFixed(1) + ' ' + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ')" style="cursor:pointer"><rect x="' + (q[0] - bw / 2) + '" y="' + (q[1] - 12) + '" width="' + bw + '" height="24" rx="7" fill="' + (on ? '#0A84FF' : '#fff') + '" stroke="#C7C7CC"/>'
            + '<circle cx="' + (q[0] - bw / 2 + 12) + '" cy="' + q[1] + '" r="8.5" fill="' + (on ? '#fff' : '#0A84FF') + '"/>'
            + '<text x="' + (q[0] - bw / 2 + 12) + '" y="' + (q[1] + 4) + '" text-anchor="middle" font-size="11" font-weight="800" fill="' + (on ? '#0A84FF' : '#fff') + '">' + no + '</text>'
            + '<text x="' + (q[0] - bw / 2 + 25) + '" y="' + (q[1] + 5) + '" font-size="13" font-weight="800" fill="' + (on ? '#fff' : '#1C1C1E') + '">' + E(t) + '</text></g>';
          h += '<line data-w="' + rI + ':' + wI + '" x1="' + S(a)[0] + '" y1="' + S(a)[1] + '" x2="' + S(d)[0] + '" y2="' + S(d)[1] + '" stroke="transparent" stroke-width="26" style="cursor:pointer"/>';
        });
        r.pts.forEach(function(p, i){ var s = S(p); h += '<circle data-v="' + rI + ':' + i + '" cx="' + s[0] + '" cy="' + s[1] + '" r="11" fill="#fff" stroke="#0A84FF" stroke-width="3" style="cursor:grab"/>'; });
        if (r.name && plan.rooms.length > 1) { var cc = S(c0); h += '<text x="' + cc[0] + '" y="' + (cc[1] + 5) + '" text-anchor="middle" font-size="14" font-weight="700" fill="#636366">' + E(r.name) + '</text>'; }
      });
      st.querySelector('svg').innerHTML = h;
    }
    function bindStage(st){
      var ptrs = new Map(), g = null;
      function rel(e){ var b = st.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; }
      st.addEventListener('pointerdown', function(e){
        st.setPointerCapture(e.pointerId); var p = rel(e); ptrs.set(e.pointerId, p);
        var t = e.target.closest && e.target.closest('[data-v],[data-w]');
        if (ptrs.size === 1 && t && t.getAttribute('data-v')) { var a = t.getAttribute('data-v').split(':'); g = { mode: 'v', ri: +a[0], i: +a[1], moved: false, start: p }; snap(); return; }
        if (ptrs.size === 1) { g = { mode: 'pan', start: p, x: view.x, y: view.y, moved: false, w: t && t.getAttribute('data-w') }; return; }
        var q = Array.from(ptrs.values()); g = { mode: 'pinch', d: Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1, s: view.s, x: view.x, y: view.y, m: [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2] };
      });
      st.addEventListener('pointermove', function(e){
        if (!ptrs.has(e.pointerId) || !g) return; var p = rel(e); ptrs.set(e.pointerId, p);
        if (g.mode === 'v') {
          if (Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) > 3) g.moved = true;
          var r = plan.rooms[g.ri], wp = [(p[0] - view.x) / view.s, (p[1] - view.y) / view.s];
          /* square it up: line up with a neighbouring corner when close */
          r.walls.forEach(function(w){
            var o = w.i === g.i ? w.j : w.j === g.i ? w.i : -1; if (o < 0) return;
            var q = r.pts[o]; if (Math.abs(wp[0] - q[0]) * view.s < 9) wp[0] = q[0]; if (Math.abs(wp[1] - q[1]) * view.s < 9) wp[1] = q[1];
          });
          r.pts[g.i] = wp; draw2D(); if (!sel) paintBottom();
        } else if (g.mode === 'pan') {
          if (Math.hypot(p[0] - g.start[0], p[1] - g.start[1]) > 4) g.moved = true;
          view.x = g.x + p[0] - g.start[0]; view.y = g.y + p[1] - g.start[1]; draw2D();
        } else if (g.mode === 'pinch' && ptrs.size >= 2) {
          var q = Array.from(ptrs.values()), d = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1, ns = Math.max(5, Math.min(2000, g.s * d / g.d));
          var m = [(q[0][0] + q[1][0]) / 2, (q[0][1] + q[1][1]) / 2];
          view.s = ns; view.x = m[0] - (g.m[0] - g.x) * ns / g.s; view.y = m[1] - (g.m[1] - g.y) * ns / g.s; draw2D();
        }
      });
      function up(e){
        if (g && g.mode === 'v' && !g.moved) { hist.pop(); }
        if (g && g.mode === 'pan' && !g.moved) {
          if (g.w) { var a = g.w.split(':'); sel = { ri: +a[0], wi: +a[1] }; } else sel = null;
          draw2D(); paintBottom();
        } else if (g && g.mode === 'v' && g.moved) paintBottom();
        ptrs.delete(e.pointerId); g = null;
      }
      st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
      st.addEventListener('wheel', function(e){
        e.preventDefault(); var p = rel(e), f = e.deltaY < 0 ? 1.12 : 1 / 1.12, ns = Math.max(5, Math.min(2000, view.s * f));
        view.x = p[0] - (p[0] - view.x) * ns / view.s; view.y = p[1] - (p[1] - view.y) * ns / view.s; view.s = ns; draw2D();
      }, { passive: false });
      st.addEventListener('dblclick', function(){ fitView(); draw2D(); });
    }

    /* 3D tab: the edited plan, extruded; drag to turn */
    function draw3D(){
      var st = body.querySelector('.pl-stage'); if (!st) return;
      var W = st.clientWidth || 360, H = st.clientHeight || 500, pl = shown(), b = bounds(pl), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
      var cs = Math.cos(yaw), sn = Math.sin(yaw), tilt = 0.5;
      function R(x, y, z){ var dx = x - cx, dy = y - cy, rx = dx * cs - dy * sn, ry = dx * sn + dy * cs; return [rx, ry * tilt - z, ry]; }
      var span = Math.max(b[2] - b[0], b[3] - b[1], 1), k = Math.min(W, H) * 0.78 / (span * 1.2);
      function P(v){ return [W / 2 + v[0] * k, H / 2 + v[1] * k + 20]; }
      var faces = [];
      pl.rooms.forEach(function(r){
        var lp = loop(r);
        if (lp) faces.push({ d: -1e9, floor: 1, pts: lp.map(function(p){ return P(R(p[0], p[1], 0)); }), fill: out ? '#DCEBD3' : '#E5E8EE', stroke: '#C7CAD1' });
        r.walls.forEach(function(w, wi){
          var a = r.pts[w.i], c = r.pts[w.j], h = out ? 0.15 : (w.h || 2.4);
          var q = [R(a[0], a[1], 0), R(c[0], c[1], 0), R(c[0], c[1], h), R(a[0], a[1], h)];
          var depth = (q[0][2] + q[1][2]) / 2, shade = 0.75 + 0.25 * Math.abs(Math.cos(Math.atan2(c[1] - a[1], c[0] - a[0]) + yaw));
          var col = Math.round(255 * shade);
          faces.push({ d: depth, pts: q.map(P), fill: 'rgb(' + col + ',' + col + ',' + Math.min(255, col + 6) + ')', stroke: '#8E8E93' });
          r.ops.filter(function(o){ return o.w === wi && o.k !== 'opening'; }).forEach(function(o){
            var L = d2(a, c) || 1, ux = (c[0] - a[0]) / L, uy = (c[1] - a[1]) / L, m = [a[0] + (c[0] - a[0]) * o.t, a[1] + (c[1] - a[1]) * o.t];
            var s0 = [m[0] - ux * o.wd / 2, m[1] - uy * o.wd / 2], s1 = [m[0] + ux * o.wd / 2, m[1] + uy * o.wd / 2], z0 = o.sill || 0, z1 = Math.min(h, z0 + (o.h || 1));
            faces.push({ d: depth + 0.0001, pts: [R(s0[0], s0[1], z0), R(s1[0], s1[1], z0), R(s1[0], s1[1], z1), R(s0[0], s0[1], z1)].map(P), fill: o.k === 'door' ? 'rgba(10,132,255,.55)' : 'rgba(100,181,246,.55)', stroke: '#0A84FF' });
          });
        });
      });
      faces.sort(function(x, y){ return x.d - y.d; });
      st.querySelector('svg').innerHTML = '<rect width="100%" height="100%" fill="#F7F8FA"/>' + faces.map(function(f){
        return '<polygon points="' + f.pts.map(function(p){ return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ') + '" fill="' + f.fill + '"' + (f.floor ? '' : ' fill-opacity=".9"') + ' stroke="' + f.stroke + '" stroke-width="1.2" stroke-linejoin="round"/>';
      }).join('');
    }
    function bind3D(st){
      var g = null;
      st.addEventListener('pointerdown', function(e){ st.setPointerCapture(e.pointerId); g = { x: e.clientX, yaw: yaw }; });
      st.addEventListener('pointermove', function(e){ if (!g) return; yaw = g.yaw + (e.clientX - g.x) / 140; draw3D(); });
      function up(){ g = null; } st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    }

    /* Walls tab: the wall-by-wall table */
    function drawTable(){
      var nos = wallNo(plan), h = '';
      plan.rooms.forEach(function(r, rI){
        if (ri >= 0 && rI !== ri) return;
        var s = stats(r, out);
        if (plan.rooms.length > 1) h += '<div class="pl-rh"><input data-rn="' + rI + '" value="' + E(r.name) + '" aria-label="Room name"/><span style="color:#8e8e93;font-size:13px;white-space:nowrap">' + n1(sqft(s.area)) + ' sq ft</span></div>';
        h += '<table><thead><tr><th>' + (out ? 'Side' : 'Wall') + '</th><th>Length</th>' + (out ? '' : '<th>Height</th><th>Area</th><th>Net</th>') + '</tr></thead><tbody>';
        s.rows.forEach(function(x){
          var no = nos.find(function(n){ return n.ri === rI && n.wi === x.wi; }).no;
          h += '<tr data-w="' + rI + ':' + x.wi + '"><td>' + no + (x.ops.length ? ' <span style="color:#8e8e93;font-size:12px">' + x.ops.map(function(o){ return o.k === 'door' ? 'D' : o.k === 'window' ? 'W' : 'O'; }).join('') + '</span>' : '') + '</td><td>' + E(fi(x.len)) + '</td>'
            + (out ? '' : '<td>' + E(fi(x.h)) + '</td><td>' + n1(sqft(x.gross)) + '</td><td>' + n1(sqft(x.net)) + '</td>') + '</tr>';
        });
        h += '<tr class="tot"><td>Total</td><td>' + E(fi(s.perim)) + '</td>' + (out ? '' : '<td></td><td>' + n1(sqft(s.gross)) + '</td><td>' + n1(sqft(s.net)) + '</td>') + '</tr></tbody></table>';
      });
      h += '<div style="font-size:12px;color:#8e8e93;margin:10px 2px 4px">' + (out ? 'Lengths in feet and inches.' : 'Areas in sq ft. Net = wall minus doors (D), windows (W) and openings (O). Tap a row to edit that wall.') + '</div>';
      body.innerHTML = '<div class="pl-table">' + h + '</div>';
    }

    function render(){
      paintChips();
      v.querySelectorAll('.pl-tabs button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-t') === tab); });
      if (tab === 'walls') { drawTable(); sel = null; }
      else {
        body.innerHTML = '<div class="pl-stage"><svg xmlns="http://www.w3.org/2000/svg"></svg><div class="pl-hint">' + (tab === 'plan' ? 'Drag a corner · tap a wall to set its size · pinch to zoom' : 'Drag left or right to turn') + '</div></div>';
        var st = body.querySelector('.pl-stage');
        if (tab === 'plan') { view = null; bindStage(st); requestAnimationFrame(function(){ fitView(); draw2D(); }); }
        else { bind3D(st); requestAnimationFrame(draw3D); sel = null; }
      }
      paintBottom();
    }
    function close(){
      if (dirty && !confirm('Leave without saving your changes to this plan?')) return;
      window.removeEventListener('resize', onResize); v.remove();
    }
    function onResize(){ if (tab === 'plan') { fitView(); draw2D(); } else if (tab === '3d') draw3D(); }
    window.addEventListener('resize', onResize);

    function saveNow(){
      var pp = photo(photoId); if (!pp) return;
      plan.updatedAt = iso();
      pp.plan = clone(plan);
      pp.scan = Object.assign({}, pp.scan || {}, summary(plan));
      pp.src = planJpeg(plan, (rm && rm.name ? rm.name + ' · ' : '') + kindTitle(plan) + ' · ' + day(pp.date));
      pp.caption = capOf(plan); pp.updatedAt = iso();
      persist(); dirty = false; hist = [];
      refresh(); say('Plan saved');
    }

    v.addEventListener('click', function(e){
      var t = e.target.closest('[data-t]'); if (t) { tab = t.getAttribute('data-t'); render(); return; }
      var rb = e.target.closest('[data-r]'); if (rb) { ri = +rb.getAttribute('data-r'); sel = null; render(); return; }
      var row = e.target.closest('tr[data-w]'); if (row) { var a0 = row.getAttribute('data-w').split(':'); tab = 'plan'; render(); sel = { ri: +a0[0], wi: +a0[1] }; requestAnimationFrame(function(){ draw2D(); paintBottom(); }); return; }
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a'), r = sel && plan.rooms[sel.ri];
      if (a === 'close') return close();
      if (a === 'save') return saveNow();
      if (a === 'undo') { if (!hist.length) { say('Nothing to undo'); return; } plan = JSON.parse(hist.pop()); if (sel && !(plan.rooms[sel.ri] && plan.rooms[sel.ri].walls[sel.wi])) sel = null; dirty = true; tab === 'walls' ? drawTable() : tab === '3d' ? draw3D() : draw2D(); paintBottom(); return; }
      if (a === 'desel') { sel = null; draw2D(); paintBottom(); return; }
      if (a === 'setlen' && r) { var L = parseFI(document.getElementById('pl-len').value); if (!L) { say('Type a length like 12 6 or 12\' 6"'); return; } snap(); setLen(r, sel.wi, L); draw2D(); paintWall(); return; }
      if ((a === 'seth' || a === 'sethall') && r) {
        var Hh = parseFI(document.getElementById('pl-h').value); if (!Hh) { say('Type a height like 8 0'); return; }
        snap(); if (a === 'sethall') plan.rooms.forEach(function(x){ x.walls.forEach(function(w){ w.h = Hh; }); }); else r.walls[sel.wi].h = Hh;
        paintWall(); say(a === 'sethall' ? 'Every wall set to ' + fi(Hh) : 'Height set'); return;
      }
      if (a === 'split' && r) { snap(); split(r, sel.wi); draw2D(); paintWall(); return; }
      if (a === 'rmwall' && r) { if (r.walls.length <= 1) { say('A plan needs at least one wall'); return; } snap(); removeWall(r, sel.wi); sel = null; draw2D(); paintBottom(); return; }
      if (a === 'pdf') return sharePdf(plan, p, rm, jb);
      if (a === 'mat') return materials(plan, p, rm, jb);
      if (a === 'usdz') { post({ kind: caps().roomView3D ? 'roomView3D' : 'roomShare3D', name: p.scan.usdz }); return; }
    });
    v.addEventListener('change', function(e){
      var n = e.target.getAttribute && e.target.getAttribute('data-rn'); if (n == null) return;
      snap(); plan.rooms[+n].name = e.target.value.trim() || ('Room ' + (+n + 1)); paintChips();
    });
    render();
    window.__bpPlan = { get plan(){ return plan; }, set plan(x){ plan = x; }, select: function(a, b){ sel = { ri: a, wi: b }; tab = 'plan'; draw2D(); paintBottom(); }, redraw: function(){ render(); }, get dirty(){ return dirty; } };
    return v;
  }
  window.bpPlanEditor = openEditor;

  /* ── 4. PDF floor plan ── */
  function jpegBytes(c){ var s = atob(c.toDataURL('image/jpeg', 0.9).split(',')[1]), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return { w: c.width, h: c.height, bytes: u }; }
  function pdfWriter(pages, title){
    if (typeof makePdf === 'function') return makePdf(pages, title);
    var chunks = [], pos = 0, offs = [];
    function put(x){ if (typeof x === 'string') { var a = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) a[i] = x.charCodeAt(i) & 255; x = a; } chunks.push(x); pos += x.length; }
    function begin(n){ offs[n] = pos; put(n + ' 0 obj\n'); }
    var n = pages.length, infoNo = 3 + n * 3; put('%PDF-1.4\n');
    begin(1); put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    var kids = []; for (var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    begin(2); put('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\nendobj\n');
    pages.forEach(function(p, i){
      var pg = 3 + i * 3, ct = pg + 1, im = pg + 2, cs = 'q 612 0 0 792 0 0 cm /Im0 Do Q';
      begin(pg); put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>\nendobj\n');
      begin(ct); put('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream\nendobj\n');
      begin(im); put('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bytes.length + ' >>\nstream\n'); put(p.bytes); put('\nendstream\nendobj\n');
    });
    begin(infoNo); put('<< /Title (' + String(title).replace(/[^\x20-\x7E]/g, '').replace(/([\\()])/g, '\\$1') + ') /Producer (BuildersPro) >>\nendobj\n');
    var xr = pos, total = infoNo + 1, tbl = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
    for (var k = 1; k < total; k++) tbl += ('0000000000' + offs[k]).slice(-10) + ' 00000 n \n';
    put(tbl + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info ' + infoNo + ' 0 R >>\nstartxref\n' + xr + '\n%%EOF\n');
    return new Blob(chunks, { type: 'application/pdf' });
  }
  function buildPdf(plan, p, rm, jb){
    var W = 1275, H = 1650, pages = [], out = isOut(plan), t = totals(plan), nos = wallNo(plan);
    var title = (rm && rm.name ? rm.name + ' · ' : '') + (out ? 'Site plan' : 'Floor plan');
    function page(){ var c = document.createElement('canvas'); c.width = W; c.height = H; var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); return { c: c, g: g }; }
    function head(g, sub){
      g.fillStyle = '#0A84FF'; g.fillRect(0, 0, W, 10);
      g.fillStyle = '#000'; g.font = '800 40px Helvetica, Arial, sans-serif'; g.fillText(title, 70, 86);
      g.fillStyle = '#58585D'; g.font = '600 22px Helvetica, Arial, sans-serif';
      g.fillText([jb && jb.name, jb && (jb.address || jb.addr), day(p.date)].filter(Boolean).join('  ·  ') + (sub ? '  ·  ' + sub : ''), 70, 124);
      g.strokeStyle = '#E5E5EA'; g.lineWidth = 2; g.beginPath(); g.moveTo(70, 148); g.lineTo(W - 70, 148); g.stroke();
    }
    function foot(g, n, of){
      g.fillStyle = '#8E8E93'; g.font = '500 18px Helvetica, Arial, sans-serif';
      g.fillText(plan.kind === 'manual' ? 'Entered by hand.' : 'Measured on site with ' + (plan.kind === 'corners' || plan.kind === 'outdoor' ? 'AR' : 'LiDAR') + '. Good for layout and estimates; tape-check before cutting.', 70, H - 50);
      g.textAlign = 'right'; g.fillText('BuildersPro  ·  page ' + n + ' of ' + of, W - 70, H - 50); g.textAlign = 'left';
    }
    /* page 1: the drawing + the numbers */
    var a = page(); head(a.g);
    paintCanvas(a.g, plan, { x: 70, y: 170, w: W - 140, h: 1040 }, { pad: 80, font: 22, wall: 10 });
    var facts = [['Floor area', n1(sqft(t.area)) + ' sq ft'], [out ? 'Perimeter' : 'Walls total', fi(t.perim)]];
    if (!out) facts.push(['Ceiling', t.ceiling ? fi(t.ceiling) : '-'], ['Wall area', n1(sqft(t.gross)) + ' sq ft'], ['Wall area, less openings', n1(sqft(t.net)) + ' sq ft'], ['Baseboard (less doors)', fi(t.base)], ['Walls · doors · windows', t.walls + ' · ' + t.doors + ' · ' + t.windows]);
    var y0 = 1250; a.g.fillStyle = '#F2F4F8'; rrect(a.g, 70, y0, W - 140, 40 + Math.ceil(facts.length / 2) * 52, 14); a.g.fill();
    facts.forEach(function(f, i){
      var x = 100 + (i % 2) * ((W - 200) / 2), y = y0 + 52 + Math.floor(i / 2) * 52;
      a.g.fillStyle = '#636366'; a.g.font = '600 21px Helvetica, Arial, sans-serif'; a.g.fillText(f[0], x, y);
      a.g.fillStyle = '#000'; a.g.font = '800 24px Helvetica, Arial, sans-serif'; a.g.textAlign = 'right'; a.g.fillText(f[1], x + (W - 200) / 2 - 40, y); a.g.textAlign = 'left';
    });
    var all = [a];
    /* table pages */
    var rows = [];
    plan.rooms.forEach(function(r, rI){
      var s = stats(r, out);
      if (plan.rooms.length > 1) rows.push({ room: r.name + '  ·  ' + n1(sqft(s.area)) + ' sq ft' });
      s.rows.forEach(function(x){ rows.push({ no: nos.find(function(n){ return n.ri === rI && n.wi === x.wi; }).no, x: x }); });
      rows.push({ tot: s });
    });
    var per = 30;
    for (var i = 0; i < rows.length; i += per) {
      var b = page(); head(b.g, (out ? 'Sides' : 'Wall by wall'));
      var cols = out ? [['#', 110], ['Length', 420]] : [['Wall', 110], ['Length', 330], ['Height', 520], ['Area sq ft', 720], ['Openings sq ft', 930], ['Net sq ft', 1170]];
      b.g.font = '700 21px Helvetica, Arial, sans-serif'; b.g.fillStyle = '#636366';
      cols.forEach(function(c, k){ b.g.textAlign = k ? 'right' : 'left'; b.g.fillText(c[0], k ? c[1] : 90, 200); });
      var y = 248;
      rows.slice(i, i + per).forEach(function(rw, k){
        if (rw.room) { b.g.textAlign = 'left'; b.g.fillStyle = '#0A84FF'; b.g.font = '800 23px Helvetica, Arial, sans-serif'; b.g.fillText(rw.room, 90, y); y += 42; return; }
        if (k % 2 === 0 && !rw.tot) { b.g.fillStyle = '#F7F8FA'; b.g.fillRect(70, y - 30, W - 140, 42); }
        var vals = rw.tot ? (out ? ['Total', fi(rw.tot.perim)] : ['Total', fi(rw.tot.perim), '', n1(sqft(rw.tot.gross)), n1(sqft(rw.tot.gross - rw.tot.net)), n1(sqft(rw.tot.net))])
          : (out ? [String(rw.no), fi(rw.x.len)] : [String(rw.no), fi(rw.x.len), fi(rw.x.h), n1(sqft(rw.x.gross)), n1(sqft(rw.x.opsArea)), n1(sqft(rw.x.net))]);
        b.g.fillStyle = '#000'; b.g.font = (rw.tot ? '800 ' : '600 ') + '22px Helvetica, Arial, sans-serif';
        if (rw.tot) { b.g.strokeStyle = '#C7C7CC'; b.g.beginPath(); b.g.moveTo(70, y - 32); b.g.lineTo(W - 70, y - 32); b.g.stroke(); }
        cols.forEach(function(c, kk){ b.g.textAlign = kk ? 'right' : 'left'; b.g.fillText(vals[kk], kk ? c[1] : 90, y); });
        y += 42; if (rw.tot) y += 18;
      });
      b.g.textAlign = 'left'; all.push(b);
    }
    all.forEach(function(x, n){ foot(x.g, n + 1, all.length); pages.push(jpegBytes(x.c)); });
    var name = ((jb && jb.name ? jb.name + ' ' : '') + (rm && rm.name ? rm.name + ' ' : '') + (out ? 'site plan' : 'floor plan')).replace(/[^A-Za-z0-9 ._-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf';
    return { blob: pdfWriter(pages, title), name: name, pages: pages.length };
  }
  window.bpPlanPdf = function(photoId){ var p = photo(photoId); return p && p.plan ? buildPdf(p.plan, p, room(p.roomId), job(p.jobId)) : null; };
  function sharePdf(plan, p, rm, jb){
    var d = buildPdf(plan, p, rm, jb), f = new File([d.blob], d.name, { type: 'application/pdf' });
    window.__bpLastPlanPdf = d;
    try { if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: d.name }).catch(function(){}); return; } } catch(e){}
    var u = URL.createObjectURL(d.blob), a = document.createElement('a'); a.href = u; a.download = d.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(u); }, 30000);
  }

  /* ── 5. materials from the plan → shopping list or estimate ── */
  function matList(plan){
    var t = totals(plan), A = sqft(t.area), P = t.perim * M2FT, net = sqft(t.net), B = t.base * M2FT;
    function up(x){ return Math.max(1, Math.ceil(x - 1e-9)); }
    if (isOut(plan)) return [
      { key: 'surf', text: 'Surface: pavers, decking or concrete', qty: up(A * 1.10), unit: 'sq ft', why: n1(A) + ' sq ft + 10% waste' },
      { key: 'edge', text: 'Edging / railing / fence', qty: up(P * 1.05), unit: 'ft', why: n1(P) + ' ft perimeter + 5%' },
      { key: 'conc', text: 'Concrete, 4" slab', qty: Math.ceil(A * (4 / 12) / 27 * 1.10 * 4) / 4, unit: 'cu yd', why: n1(A) + ' sq ft × 4" + 10%', off: true }
    ];
    return [
      { key: 'floor', text: 'Flooring', qty: up(A * 1.10), unit: 'sq ft', why: n1(A) + ' sq ft + 10% waste' },
      { key: 'base', text: 'Baseboard', qty: up(B * 1.10), unit: 'ft', why: n1(B) + ' ft less doors + 10%' },
      { key: 'paint', text: 'Wall paint, 2 coats', qty: up(net * 2 / 350), unit: 'gal', why: n1(net) + ' sq ft of wall at 350 sq ft per gallon' },
      { key: 'cpaint', text: 'Ceiling paint, 1 coat', qty: up(A / 350), unit: 'gal', why: n1(A) + ' sq ft of ceiling' },
      { key: 'dw', text: 'Drywall 4x8, walls', qty: up(net * 1.12 / 32), unit: 'sheet', why: n1(net) + ' sq ft + 12% waste', off: true },
      { key: 'dwc', text: 'Drywall 4x8, ceiling', qty: up(A * 1.12 / 32), unit: 'sheet', why: n1(A) + ' sq ft + 12% waste', off: true }
    ];
  }
  window.bpPlanMaterials = matList;
  function materials(plan, p, rm, jb){
    var list = matList(plan), where = rm && rm.name ? rm.name : (jb && jb.name) || 'plan';
    try { if (typeof UNITS !== 'undefined' && UNITS.push) ['sq ft', 'cu yd'].forEach(function(u){ if (UNITS.indexOf(u) < 0) UNITS.push(u); }); } catch(e){}
    var o = sheet('Materials · ' + where,
        list.map(function(m, i){
          return '<div class="bp-pl-in"><input type="checkbox" data-m="' + i + '"' + (m.off ? '' : ' checked') + ' style="width:24px;height:24px;flex-shrink:0"/>'
            + '<label style="min-width:0"><span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + E(m.text) + '</span><span style="display:block;font-size:12px;color:var(--muted,#8e8e93);font-weight:600">' + E(m.why) + '</span></label>'
            + '<input data-q="' + i + '" type="number" inputmode="decimal" step="any" value="' + m.qty + '" style="width:76px"/><span style="width:44px;font-size:13px;color:var(--muted,#8e8e93)">' + E(m.unit) + '</span></div>';
        }).join('')
      + '<div style="font-size:12px;color:var(--muted,#8e8e93);margin:10px 4px 12px">Worked out from the plan. Change any amount before you add it.</div>'
      + '<div style="display:flex;gap:8px"><button type="button" class="bp-pl-btn ghost" style="flex:1" data-a="est">' + IC.est + 'Estimate</button><button type="button" class="bp-pl-btn green" style="flex:2" data-a="shop">' + IC.cart + 'Add to shopping list</button></div>');
    function picked(){
      var out = [];
      list.forEach(function(m, i){
        var c = o.querySelector('[data-m="' + i + '"]'), q = +o.querySelector('[data-q="' + i + '"]').value || 0;
        if (c && c.checked && q > 0) out.push({ text: m.text + ' · ' + where, qty: q, unit: m.unit, why: m.why });
      });
      return out;
    }
    o.addEventListener('click', function(e){
      var b = e.target.closest('button[data-a]'); if (!b) return;
      var items = picked(); if (!items.length) { say('Tick at least one item'); return; }
      if (b.getAttribute('data-a') === 'shop') {
        DB.shopping = DB.shopping || [];
        items.forEach(function(it){ var t = iso(); DB.shopping.push({ id: nid(), jobId: p.jobId || '', text: it.text, qty: it.qty, unit: it.unit, price: 0, store: '', bought: false, created: t, updatedAt: t, from: 'plan:' + p.id }); });
        persist(); o.remove(); say(items.length + ' item' + (items.length === 1 ? '' : 's') + ' added to the shopping list');
        return;
      }
      pickEstimate(items, p, jb, where, o);
    });
  }
  function pickEstimate(items, p, jb, where, prev){
    var ests = (DB.estimates || []).filter(function(e){ return e && !e.deleted && (e.status || 'Draft') === 'Draft'; }).slice(-8).reverse();
    prev.remove();
    var o = sheet('Add to which estimate?',
        '<button type="button" class="bp-pl-opt" data-e="new">' + IC.est + '<div style="min-width:0"><b>New estimate</b><span>' + E((jb && jb.name ? jb.name + ' · ' : '') + where) + '</span></div></button>'
      + ests.map(function(e){ return '<button type="button" class="bp-pl-opt" data-e="' + E(e.id) + '">' + IC.est + '<div style="min-width:0"><b>' + E(e.title || 'Estimate') + '</b><span>' + E(e.client || 'Draft') + ' · ' + (e.lineItems || []).length + ' lines</span></div></button>'; }).join(''));
    o.addEventListener('click', function(ev){
      var b = ev.target.closest('[data-e]'); if (!b) return;
      var id = b.getAttribute('data-e'), lines = items.map(function(it){ var u = it.unit === 'ft' ? 'ln ft' : it.unit; return { desc: it.text, qty: it.qty, unit: u, price: 0 }; });   /* v6.9.80: unit kept so the price book can price it */
      DB.estimates = DB.estimates || [];
      var est;
      if (id === 'new') { est = { id: nid(), title: (jb && jb.name ? jb.name + ' · ' : '') + where, client: (jb && (jb.client || jb.clientName)) || '', status: 'Draft', lineItems: lines, notes: 'Quantities from the plan. Add your prices.', created: iso(), updatedAt: iso() }; DB.estimates.push(est); }
      else { est = DB.estimates.find(function(e){ return e.id === id; }); if (!est) return; est.lineItems = (est.lineItems || []).filter(function(li){ return li.desc || li.qty || li.price; }).concat(lines); est.updatedAt = iso(); }
      persist(); o.remove(); say(lines.length + ' line' + (lines.length === 1 ? '' : 's') + ' added to ' + (est.title || 'the estimate') + '. Add prices there');
    });
  }

  console.log('[BP' + (MAC ? ' Mac' : '') + '] v6.9.76 — room scanner: plan editor, walls table, 3D, PDF floor plan, materials, whole house, corners, outdoor');
})();
</script>