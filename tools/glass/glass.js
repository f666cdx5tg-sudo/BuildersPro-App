/* v8.1 — the art sits behind the page, and every text size on screen is one of three: 13, 16, 28.
   Sizes are written in about 1,300 places, so this maps them as they are drawn instead of editing each one.
   It runs before the screen is painted. Printed papers open in their own window and keep their own sizes. */
(function(){
  'use strict';
  if (window.__bp81) return; window.__bp81 = 1;
  var art = document.createElement('div'); art.id = 'bp-art'; art.setAttribute('aria-hidden', 'true'); document.body.appendChild(art);
  function step(n){ return n < 14 ? 13 : n < 21 ? 16 : 28; }
  function size(v){
    var n; v = v.trim(); if (/^[\d.]+px$/.test(v)) n = parseFloat(v);
    else if (/^(clamp|calc|min|max)\(/.test(v)) { var m = v.match(/[\d.]+(?=px)/g); n = m ? Math.max.apply(0, m) : 16; }
    return n ? step(n) + 'px' : v;
  }
  /* Two colors. Every loud color the app was written with becomes one of them: amber when it matters, calm blue when it does not.
     Words: red and orange matter. Solid fills: red, orange and blue (buttons, progress) matter. Thin tints: red and orange matter.
     Black, white, greys, very dark and very pale stay as they are. */
  function hue(r, g, b){ var hi = Math.max(r, g, b), d = hi - Math.min(r, g, b); if (hi < 110 || d < hi * .4) return -1;
    return 60 * (hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4); }
  var COL = /#[\da-f]{6}\b|#[\da-f]{3}\b|rgba?\([\d., %]+\)|var\(--(?:blue|green|red|orange|gold|pink|purple|accent)\b(?:\s*,\s*#[\da-f]+)?\)/gi;
  function paint(v, fill){
    return v.replace(COL, function(c){
      var r, g, b, a = 1, m = c.match(/^var\(--(\w+)/), h;
      if (m) h = { red: 0, orange: 35, gold: 35, pink: 35, accent: 210, blue: 210, green: 130, purple: 280 }[m[1]];
      else { if (c[0] === '#') { var x = c.slice(1); if (x.length === 3) x = x.replace(/./g, '$&$&'); r = parseInt(x.slice(0, 2), 16); g = parseInt(x.slice(2, 4), 16); b = parseInt(x.slice(4), 16); }
        else { m = c.match(/[\d.]+/g); if (!m || m.length < 3) return c; r = +m[0]; g = +m[1]; b = +m[2]; if (m.length > 3) a = +m[3]; }
        h = hue(r, g, b); if (h < 0) return c; }
      var warm = h < 65 || h >= 335;
      if (a < .9) return 'rgba(var(--' + (warm ? 'hot' : 'calm') + '-rgb),' + a + ')';
      return fill ? (warm || h > 190 && h < 250 ? 'var(--hot)' : 'var(--calm)') : warm ? 'var(--tx-hot)' : 'var(--tx-calm)';
    });
  }
  var KEEP = /swatch|sc-dot|bp-pill|palette|markup|legend|\.cal|cal-|calendar|bp-pl|\.pl-|glass-look|crayon|#bp-plans/i;
  var TXT = ['color', 'stroke', 'fill', 'caret-color'], FIL = ['background', 'background-color', 'background-image', 'box-shadow', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'outline', 'outline-color'];
  function put(st, p, w){ st.setProperty(p, w, st.getPropertyPriority(p)); }
  function fit(st, sel){ if (!st) return;
    var v = st.fontSize, w, hot = 0; if (v && (w = size(v)) !== v) put(st, 'font-size', w);
    if (KEEP.test(sel || '')) return;
    FIL.forEach(function(p){ var v = st.getPropertyValue(p); if (v && v.indexOf('url(') < 0 && (w = paint(v, 1)) !== v) { put(st, p, w); if (/^back/.test(p) && w.indexOf('var(--hot)') >= 0) hot = 1; } });
    TXT.forEach(function(p){ var v = st.getPropertyValue(p); if (!v) return; if (hot && p === 'color') return put(st, p, 'var(--hot-ink)'); if ((w = paint(v)) !== v) put(st, p, w); });
  }
  /* kept as they were: Save green, Move yellow, Delete red on a slid row, and the good, fair, bad dots in Property Scout. */
  /* inline styles are changed as text, so nothing else in them is rewritten (other parts of the app look for that text) */
  /* Names stay whole on one line (his rule from v2.96 and v6.9.32). The app steps a long name down until it fits, so here it goes
     16, then 13, and only a name that still does not fit at 13 goes smaller. */
  function named(el){ return (el.dataset.bpFs0 || el.dataset.bpFitBase || el.classList.contains('bp-fit1')) && !el.hasAttribute('data-bp-wrap') && el.style.fontSize; }
  /* all waiting names together: write, then read once, then write. One at a time made a long punch list slow. */
  var wait = [];
  function snug(el){ if (wait.indexOf(el) < 0) wait.push(el); }
  function px(el, n){ el.style.setProperty('font-size', n + 'px', el.style.getPropertyPriority('font-size')); }
  function fitAll(){
    if (!wait.length) return;
    var L = wait; wait = [];
    L = L.filter(function(el){ return el.isConnected && el.clientWidth && !(el.__g81 === el.getAttribute('style') && el.__w81 === el.clientWidth); });
    function over(el){ var b = el.parentElement, r = b && el.getBoundingClientRect().right - b.getBoundingClientRect().right, w = el.scrollWidth - el.clientWidth;
      if (!w && b && el.clientWidth >= b.clientWidth - 1 && getComputedStyle(el).display === 'inline-block') w = .5;   /* part of a pixel over still draws the … */
      return Math.max(w, r > 1.5 ? r : 0); }
    function pass(list, size){ list.forEach(function(el){ px(el, size(el)); }); return list.filter(function(el){ return (el.__o81 = over(el)) > 0; }); }
    var left = pass(L, function(el){ return step(+(el.dataset.bpFs0 || el.dataset.bpFitBase) || 22); });
    left = pass(left, function(){ return 16; }); left = pass(left, function(){ return 13; });
    left.forEach(function(el){ el.__f81 = Math.max(8, Math.floor(26 * el.clientWidth / (el.clientWidth + el.__o81)) / 2); });
    left = pass(left, function(el){ return el.__f81; });
    left.forEach(function(el){ px(el, Math.max(8, el.__f81 - .5)); if (el.__f81 <= 8 && !el.title) el.title = el.textContent.replace(/\s+/g, ' ').trim(); });
    L.forEach(function(el){ el.__g81 = el.getAttribute('style'); el.__w81 = el.clientWidth; });
  }
  /* a row can get narrower after its name was sized (a photo button arrives later), so look again once things settle */
  function again(){ [].forEach.call(document.querySelectorAll('[data-bp-fs0],[data-bp-fit-base],.bp-fit1'), function(el){ if (el.scrollWidth > el.clientWidth && named(el)) snug(el); }); fitAll(); }
  function inl(el){
    var a = el.getAttribute('style'); if (!a || !/font|#|rgb|--/.test(a)) return;
    var z = a.replace(/((?:^|;)\s*font-size\s*:\s*)([^;!]+)/g, function(x, p, v){ return p + size(v); }).replace(/((?:^|;)\s*font\s*:[^;]*?)([\d.]+px)/g, function(x, p, v){ return p + size(v); });
    if (/[#(]/.test(z) && !KEEP.test(String(el.className && el.className.baseVal === undefined ? el.className : '') + ' ' + (el.id || '')) && !(el.closest && el.closest('#calendar-grid-wrap,.cal-legend,#view-calendar [style*="flex-wrap"]>span,#s-calendar [style*="flex-wrap"]>span,#bp-plans,canvas,.sc-dot,.bp-pill,[class*="swatch"],[class*="markup"],[id*="markup"],[id*="drawing"]')) && !(el.hasAttribute('data-color') || /\bcolor\b/i.test(el.getAttribute('onclick') || ''))) {
      var hot = 0;
      z = z.replace(/((?:^|;)\s*(?:background|border|outline|box-shadow)[\w-]*\s*:)([^;]*)/g, function(x, p, v){ if (/url\(/.test(v)) return x; var w = paint(v, 1); if (/back/.test(p) && /var\(--hot\)/.test(w)) hot = 1; return p + w; });
      z = z.replace(/((?:^|;)\s*(?:color|stroke|fill)\s*:)([^;]*)/g, function(x, p, v){ return p + (hot && /color/.test(p) ? 'var(--hot-ink)' + (/!/.test(v) ? ' !important' : '') : paint(v)); });
    }
    if (named(el)) { if (el.__g81 === a) return; if (z !== a) el.setAttribute('style', z); return snug(el); }
    if (z !== a) el.setAttribute('style', z);
  }
  /* Jobs cards on the phone: a line that only says "—" is left out. Done here because the same rule in CSS (:has) made every screen slow. */
  function blank(){ [].forEach.call(document.querySelectorAll('#s-jobs .job-name~div'), function(d){ var k = d.children, on = k.length === 1 && k[0].nodeName === 'SPAN' && /opacity:\s*0?\.4/.test(k[0].getAttribute('style') || ''); if (d.classList.contains('bp-blank') !== on) d.classList.toggle('bp-blank', on); }); }
  function rules(list){ for (var i = 0; i < list.length; i++) { var r = list[i]; if (r.media && /print/.test(r.media.mediaText)) continue; if (r.style) fit(r.style, r.selectorText); if (r.cssRules && r.cssRules.length) rules(r.cssRules); } }
  function sheet(el){ try { if (el.sheet && el.id !== 'bp-glass-look') rules(el.sheet.cssRules); } catch(e){} }
  function tree(n){
    if (n.nodeType !== 1) { if (n.nodeType === 3 && n.parentNode && n.parentNode.nodeName === 'STYLE') sheet(n.parentNode); return; }
    if (n.nodeName === 'STYLE') return sheet(n);
    if (n.style) inl(n);
    var q = n.querySelectorAll('[style],style');
    for (var i = 0; i < q.length; i++) q[i].nodeName === 'STYLE' ? sheet(q[i]) : inl(q[i]);
  }
  function all(){ [].forEach.call(document.querySelectorAll('style'), sheet); tree(document.body); blank(); fitAll(); }
  all();
  /* ── numbers as charts. Only CSS classes and a width are added; the number itself and its tap stay as they were. ── */
  var $ = function(q){ return [].slice.call(document.querySelectorAll(q)); }, later_t = 0, settle_t = 0;
  function later(){ if (!later_t) later_t = setTimeout(function(){ later_t = 0; try { again(); charts(); } catch(e){ console.warn('[BP] charts', e); } }, 80); clearTimeout(settle_t); settle_t = setTimeout(again, 500); }
  function set(el, k, v){ if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v); }
  function cls(el, c, on){ if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); }
  function num(t){ var m = String(t).replace(/[,\s]/g, '').match(/([-−(]?)\$?([-−]?)([\d.]+)([kKmM]?)/); return m ? (m[1] || m[2] ? -1 : 1) * parseFloat(m[3]) * (/k/i.test(m[4]) ? 1e3 : /m/i.test(m[4]) ? 1e6 : 1) : null; }
  function bar(el, part, whole, hot, tip){ if (!el) return; var ok = whole > 0 && part >= 0; cls(el, 'bp-m', ok); if (!ok) return;
    set(el, '--w', Math.min(100, Math.round(part / whole * 1000) / 10) + '%'); cls(el, 'bp-mhot', hot); if (tip && el.title !== tip) el.title = tip; }
  function day(d){ d = new Date(d || ''); return isNaN(d) ? '' : d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); }
  function week(el, list, what){ if (!el) return; var n = [], i, d, k; for (i = 6; i >= 0; i--) { d = new Date(); d.setDate(d.getDate() - i); k = day(d); n.push(list.filter(function(p){ return p && day(p.date || p.created) === k; }).length); }
    var top = Math.max.apply(0, n), sum = n.reduce(function(a, b){ return a + b; }, 0);
    set(el, '--bars', n.map(function(c, i){ var col = !c ? 'var(--track)' : i === 6 ? 'var(--hot)' : 'var(--calm)'; return 'linear-gradient(' + col + ',' + col + ') ' + (i * 100 / 6).toFixed(1) + '% 100%/10% ' + (c ? Math.max(20, Math.round(c / top * 100)) : 10) + '% no-repeat'; }).join(','));
    cls(el, 'bp-d', 1); var tip = sum + ' ' + what + ' in the last 7 days'; if (el.title !== tip) el.title = tip; }
  /* tiles on one scale: the longest bar is the largest amount */
  function scale(tiles, pick){ var v = tiles.map(function(t){ var e = t.querySelector(pick); return e ? num(e.textContent) : null; }), top = Math.max.apply(0, v.map(function(x){ return Math.abs(x || 0); }));
    tiles.forEach(function(t, i){ var e = t.querySelector(pick); if (v[i] === null) return; cls(e, 'bp-hot', v[i] < 0); bar(t, Math.abs(v[i]), top, v[i] < 0); }); return v; }
  function big(){ var z = 1; try { z = parseFloat(localStorage.getItem('bp_zoom')) || 1; } catch(e){} var h = document.documentElement, v = z > 1.1 ? '1' : null; if (h.getAttribute('data-big') !== v) v ? h.setAttribute('data-big', v) : h.removeAttribute('data-big'); }
  function charts(){
    big();
    if (typeof DB === 'undefined' || !DB) return;
    var id = ''; try { id = bpActiveJob() || ''; } catch(e){}
    var mine = function(l){ return (l || []).filter(function(x){ return x && (!id || x.jobId === id); }); };
    var P = mine(DB.punchlist), open = P.filter(function(p){ return !p.done; }).length, punch = open + ' open of ' + P.length + ' punch items';
    var photos = mine(window.bpCamEntries ? bpCamEntries() : DB.photos), m = null;
    if (id && window.bpMoneyCheckData) try { m = bpMoneyCheckData(id); } catch(e){}
    $('#bp-onsite-card [data-onsite="punch"],#bp-home-tiles [data-tile="punch"]').forEach(function(el){ bar(el, open, P.length, open > 0, punch); });
    $('#bp-onsite-card [data-onsite="photos"]').forEach(function(el){ week(el, photos, 'photos'); });
    var cash = function(el, left){ var c = m ? +m.contract || 0 : 0; if (!c && m) try { c = +bpRevisedContract(id) || 0; } catch(e){} if (left === null || left === undefined || !c) return cls(el, 'bp-m', 0); bar(el, left < 0 ? c : c - left, c, left < 0 || (c - left) / c > .9, Math.round((c - left) / c * 100) + '% of the contract is spent'); };
    $('#bp-onsite-card [data-onsite="money"]').forEach(function(el){ cash(el, m && m.left); });
    var inv = mine(DB.invoices), sum = function(l){ return l.reduce(function(s, i){ return s + (+i.amount || 0); }, 0); };
    $('#bp-home-tiles [data-tile="owed"]').forEach(function(el){ var v = num((el.querySelector('.bp-kpi-num') || el.children[1] || {}).textContent); bar(el, v || 0, sum(inv), true, 'Share of everything you billed that is not paid yet'); });
    $('#bp-home-tiles [data-tile="co"]').forEach(function(el){ var c = mine(DB.changeOrders), w = num((el.children[1] || {}).textContent) || 0; bar(el, w, c.length, w > 0, w + ' waiting of ' + c.length + ' change orders'); });
    /* Money on the phone: the first tile pair holds the contract and what is left */
    var rows = $('#finance-summary .fin-kpi-row>*'); if (rows.length > 2) { var hero = rows[1], rest = rows.filter(function(r){ return r !== hero; }), v = scale(rest, '.bp-kpi-num'), hn = hero.querySelector('.bp-kpi-num'), l = hn ? num(hn.textContent) : null;
      if (hn) cls(hn, 'bp-hot', l < 0); var c = v[0] || 0; if (l !== null && c > 0) bar(hero, l < 0 ? c : c - l, c, l < 0 || (c - l) / c > .9, Math.round((c - l) / c * 100) + '% of the contract is spent'); else cls(hero, 'bp-m', 0); }
    scale($('#jd-finance .bp-kpi-num').map(function(n){ return n.parentNode; }), '.bp-kpi-num');
    scale($('#view-finance>.grid-4:not(#spend-kpi-row)>.kpi'), '.kpi-val'); scale($('#spend-kpi-row>.kpi'), '.kpi-val');
    /* Home on the Mac */
    var k = function(i){ var e = document.getElementById(i); return e && e.closest('.kpi'); }, J = DB.jobs || [], n = function(i){ return num((document.getElementById(i) || {}).textContent) || 0; };
    if (k('d-jobs')) { bar(k('d-jobs'), n('d-jobs'), id ? 1 : J.length, false, n('d-jobs') + ' active'); bar(k('d-tasks'), n('d-tasks'), (id ? P : DB.punchlist || []).length, n('d-tasks') > 0, punch); week(k('d-photos'), photos, 'photos');
      var C = n('d-contract'), S = 0; (id ? [{ id: id }] : J).forEach(function(j){ try { S += (+bpRevisedContract(j.id) || 0) - (+bpMoneyCheckData(j.id).left || 0); } catch(e){} }); bar(k('d-contract'), S, C, C && S / C > .9, C ? Math.round(S / C * 100) + '% spent' : ''); }
    /* Rentals: late money against a month of rent */
    $('#bp-rent .rt-sum').forEach(function(s){ var t = [].slice.call(s.children), a = t.map(function(x){ return num((x.querySelector('b') || {}).textContent) || 0; }), top = Math.max(a[0], a[1]); bar(t[0], a[0], top); bar(t[1], a[1], top, a[1] > 0);
      var R = (DB.punchlist || []).filter(function(p){ return p && J.some(function(j){ return j.rental && j.id === p.jobId; }); }); if (t[2]) bar(t[2], a[2], R.length || (a[2] ? a[2] : 0), a[2] > 0, a[2] + ' open of ' + R.length + ' repairs'); });
  }
  window.bpCharts = charts;
  /* his rule is a dark screen: 8.1 opens dark the first time on each device; the light and dark switch still works after that */
  try { var TK = document.querySelector('.shell') ? 'pb2d_theme' : 'bp_theme'; if (!localStorage.getItem('bp81_dark')) { localStorage.setItem('bp81_dark', '1'); localStorage.setItem(TK, 'dark'); document.documentElement.setAttribute('data-theme', 'dark'); } } catch(e){}
  later(); setTimeout(later, 1500);
  new MutationObserver(function(ms){
    for (var i = 0; i < ms.length; i++) { var m = ms[i];
      if (m.type === 'attributes') { if (m.target.style) inl(m.target); }
      else for (var j = 0; j < m.addedNodes.length; j++) tree(m.addedNodes[j]); }
    blank(); fitAll(); later();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  window.addEventListener('load', all);
  window.bpTextSteps = step;
  console.log('[BP] v8.1 — one piece of art, work on glass, three text sizes');
})();
