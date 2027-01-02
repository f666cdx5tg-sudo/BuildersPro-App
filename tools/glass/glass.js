/* v8.3 — every text size on screen is one of three: 13, 16, 28, and every color is a shade you can read in the sun.
   Sizes are written in about 1,300 places, so this maps them as they are drawn instead of editing each one.
   It runs before the screen is painted. Printed papers open in their own window and keep their own sizes. */
(function(){
  'use strict';
  if (window.__bp81) return; window.__bp81 = 1;
  function step(n){ return n < 14 ? 13 : n < 21 ? 16 : 28; }
  function size(v){
    var n; v = v.trim(); if (/^[\d.]+px$/.test(v)) n = parseFloat(v);
    else if (/^(clamp|calc|min|max)\(/.test(v)) { var m = v.match(/[\d.]+(?=px)/g); n = m ? Math.max.apply(0, m) : 16; }
    return n ? step(n) + 'px' : v;
  }
  /* One spacing scale for the whole app: 4, 8, 12, 16, 24 (Stanley, Jan 2 2027: "fix spacing"). It was written with about 15 different
     values (3, 5, 6, 7, 9, 10, 11, 13, 14, 18 ...), so nothing lined up. Hairlines up to 2 and big offsets over 28 stay. The inside of
     buttons, chips and fields stays too, so nothing gets harder to tap. */
  function snap(n){ var a = Math.abs(n); return a <= 2 || a > 28 ? n : (n < 0 ? -1 : 1) * (a < 6 ? 4 : a < 11 ? 8 : a < 14 ? 12 : a < 21 ? 16 : 24); }
  function gaps(v){ return v.replace(/(-?[\d.]+)px/g, function(x, n){ return snap(+n) + 'px'; }); }
  var CTL = /btn|button|input|select|textarea|chip|pill|seg\b|badge|sort|dock|tag|\.ni\b|-it\b|pl-|markup|swatch/i;
  var PAD = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'], MAR = ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'row-gap', 'column-gap'];
  /* ── shades for the sun. His colors stay what they are (green is money in, red is money out); the shade comes from --i- in glass.css:
     darker on a white screen, a little lighter on a black one. White words on orange, yellow, light blue or green turn black, and the
     other colored buttons go a step deeper under their white words. Solid panels: a see-through mix becomes the panel color itself. ── */
  var INK = {}; 'blue 0a84ff 007aff|sky 42a5f5 409cff 4da3ff|navy 0066cc|red ff453a ff3b30 ef5350 ff6961|orange ff9f0a ff9500 ffaa33|yellow ffd60a|green 30d158 34c759 66bb6a|purple bf5af2 af52de|gold c8935a|pink e8457f ff375f|gray 8e8e93 888888 999999 98989d'.split('|').forEach(function(l){ l = l.split(' '); l.slice(1).forEach(function(h){ INK[h] = l[0]; }); });
  var DEEP = { '0a84ff': '#0060c9', '007aff': '#0060c9', 'ff453a': '#c4160c', 'ff3b30': '#c4160c', 'ef5350': '#c4160c', 'bf5af2': '#8a25bd', 'af52de': '#8a25bd', 'e8457f': '#b81a58' };
  var LIT = /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgb\([^)]*\)/i;
  function hex(c){ c = c.toLowerCase(); var m; if (c[0] === '#') { c = c.slice(1); return c.length === 3 ? c.replace(/./g, '$&$&') : c; } m = c.match(/\d+/g); return m && m.length === 3 ? m.map(function(n){ return ('0' + (+n).toString(16)).slice(-2); }).join('') : ''; }
  function ink(v){ if (/var\(--i-/.test(v)) return v; var m = v.match(LIT), k = m && INK[hex(m[0])]; return k ? v.replace(m[0], 'var(--i-' + k + ',' + m[0] + ')') : v; }
  function solid(v){ return v.replace(/color-mix\(in srgb,\s*(var\((?:[^()]|\([^)]*\))*\))\s*[\d.]+%,\s*transparent\)/g, '$1'); }
  function light(h){ var n = parseInt(h, 16); return (.2126 * Math.pow((n >> 16) / 255, 2.2) + .7152 * Math.pow((n >> 8 & 255) / 255, 2.2) + .0722 * Math.pow((n & 255) / 255, 2.2)); }
  /* (the thin black veil behind a form does not count: the form on it has its own color)
     a box that is always black (a photo, the camera) or always white (a paper) keeps the shades that read on it, in both themes */
  function ground(bg, own){ var a = /rgba?\(0, ?0, ?0, ?(0?\.\d+|1)\)/.exec(bg), m = a && +a[1] >= (own ? .5 : .85) ? '000000' : /gradient|url|var\(/.test(bg) ? '' : (bg.match(LIT) || [''])[0]; if (!m) return ''; var l = light(m[0] === '#' || /^rgb/.test(m) ? hex(m) : m); return l < .03 ? 'd' : l > .85 ? 'l' : ''; }
  var SHADE = { d: 'blue #62b0ff|sky #62b0ff|navy #62b0ff|red #ff8078|orange #ffab33|yellow #ffd60a|green #5fd97a|purple #d797ff|gold #e0b17d|pink #ff8db4|gray #c3cad8', l: 'blue #0052b8|sky #00549c|navy #00479e|red #b3130b|orange #964000|yellow #6b5000|green #0a6128|purple #74199e|gold #764917|pink #a5104b|gray #3f4858' };
  function shades(st, g){ SHADE[g].split('|').forEach(function(p){ p = p.split(' '); st.setProperty('--i-' + p[0], p[1]); }); }
  /* white words on a colored button: [new words, new button] */
  function pair(fg, bg){ var f = hex((fg.match(LIT) || [''])[0] || ''), b = (bg.match(LIT) || [''])[0], h = b && hex(b); if (f !== 'ffffff' || !h || /gradient|url/.test(bg)) return null; if (DEEP[h]) return [fg, bg.replace(b, DEEP[h])]; return INK[h] || light(h) > .25 && light(h) < .85 ? ['#000', bg] : null; }
  function put(st, p, w){ st.setProperty(p, w, st.getPropertyPriority(p)); }
  function fit(st, sel){ if (!st) return;
    (CTL.test(sel || '') ? MAR : MAR.concat(PAD)).forEach(function(p){ var v = st.getPropertyValue(p), w; if (v && /px/.test(v) && (w = gaps(v)) !== v) put(st, p, w); });
    var v = st.fontSize, w; if (v && (w = size(v)) !== v) put(st, 'font-size', w);
    var bg = st.getPropertyValue('background-color') || st.getPropertyValue('background'), c = st.color, pr = c && bg && pair(c, bg), g;
    if (bg && /color-mix/.test(bg) && (w = solid(bg)) !== bg) put(st, 'background-color', w);
    if (pr) { if (pr[0] !== c) put(st, 'color', pr[0]); if (pr[1] !== bg) put(st, 'background-color', pr[1]); }
    else if (c && (w = ink(c)) !== c) put(st, 'color', w);
    if (bg && !/transparent/.test(bg) && (g = ground(bg, c)) && !/data-theme|^:root|^html|^body/.test(sel || '')) shades(st, g);
    ['stroke', 'fill'].forEach(function(p){ var v = st.getPropertyValue(p), w; if (v && (w = ink(v)) !== v) put(st, p, w); });
  }
  /* inline styles are changed as text, so nothing else in them is rewritten (other parts of the app look for that text) */
  /* Names stay whole on one line (his rule from v2.96 and v6.9.32). The app steps a long name down until it fits, so here it goes
     16, then 13, and only a name that still does not fit at 13 goes smaller. */
  function named(el){ return (el.dataset.bpFs0 || el.dataset.bpFitBase || el.classList.contains('bp-fit1')) && !el.hasAttribute('data-bp-wrap') && el.style.fontSize; }
  /* all waiting names together: write, then read once, then write. One at a time made a long punch list slow. */
  var wait = [], room = function(el){ return el.parentElement ? el.parentElement.clientWidth : 0; };
  function snug(el){ if (wait.indexOf(el) < 0) wait.push(el); }
  function px(el, n){ el.style.setProperty('font-size', n + 'px', el.style.getPropertyPriority('font-size')); }
  function fitAll(){
    if (!wait.length) return;
    var L = wait; wait = [];
    L = L.filter(function(el){ return el.isConnected && el.clientWidth && !(el.__g81 === el.getAttribute('style') && el.__w81 === el.clientWidth && el.__p81 === room(el)); });
    function over(el){ var b = el.parentElement, r = b && el.getBoundingClientRect().right - b.getBoundingClientRect().right, w = el.scrollWidth - el.clientWidth;
      if (!w && b && el.clientWidth >= b.clientWidth - 1 && getComputedStyle(el).display === 'inline-block') w = .5;   /* part of a pixel over still draws the … */
      return Math.max(w, r > 1.5 ? r : 0); }
    function pass(list, size){ list.forEach(function(el){ px(el, size(el)); }); return list.filter(function(el){ return (el.__o81 = over(el)) > 0; }); }
    var left = pass(L, function(el){ return step(+(el.dataset.bpFs0 || el.dataset.bpFitBase) || 22); });
    left = pass(left, function(){ return 16; }); left = pass(left, function(){ return 13; });
    left.forEach(function(el){ el.__f81 = Math.max(8, Math.floor(26 * el.clientWidth / (el.clientWidth + el.__o81)) / 2); });
    left = pass(left, function(el){ return el.__f81; });
    left.forEach(function(el){ px(el, Math.max(8, el.__f81 - .5)); if (el.__f81 <= 8 && !el.title) el.title = el.textContent.replace(/\s+/g, ' ').trim(); });
    L.forEach(function(el){ el.__g81 = el.getAttribute('style'); el.__w81 = el.clientWidth; el.__p81 = room(el); });
  }
  /* a row can get narrower or wider after its name was sized (a photo button arrives later), so look again once things settle */
  function again(){ [].forEach.call(document.querySelectorAll('[data-bp-fs0],[data-bp-fit-base],.bp-fit1'), function(el){ if ((el.scrollWidth > el.clientWidth || el.__p81 && el.__p81 !== room(el)) && named(el)) snug(el); }); fitAll(); }
  function inl(el){
    var a = el.getAttribute('style'); if (!a || !/font|padding|margin|gap|color|background|stroke|fill/.test(a)) return;
    var z = a.replace(/((?:^|;)\s*font-size\s*:\s*)([^;!]+)/g, function(x, p, v){ return p + size(v); }).replace(/((?:^|;)\s*font\s*:[^;]*?)([\d.]+px)/g, function(x, p, v){ return p + size(v); });
    z = z.replace(/^button$|^input$|^select$|^textarea$/i.test(el.nodeName) ? /((?:^|;)\s*(?:margin|(?:row-|column-)?gap)[a-z-]*\s*:)([^;]*)/g : /((?:^|;)\s*(?:margin|padding|(?:row-|column-)?gap)[a-z-]*\s*:)([^;]*)/g, function(x, p, v){ return p + gaps(v); });
    var fg = /(^|;)(\s*color\s*:\s*)([^;!]+)/i.exec(z), bk = /(^|;)(\s*background(?:-color)?\s*:\s*)([^;!]+)/i.exec(z);
    if (bk && /color-mix/.test(bk[3])) { z = z.replace(bk[0], bk[1] + bk[2] + solid(bk[3])); bk[3] = solid(bk[3]); bk[0] = bk[1] + bk[2] + bk[3]; }
    var pr = fg && bk && pair(fg[3], bk[3]), g = bk && ground(bk[3], fg);
    if (pr) { z = z.replace(bk[0], bk[1] + bk[2] + pr[1]).replace(fg[0], fg[1] + fg[2] + pr[0]); }
    z = z.replace(/((?:^|;)\s*(?:color|stroke|fill)\s*:\s*)([^;!]+)/gi, function(x, p, v){ return p + ink(v); });
    if (g && el.getAttribute('data-ink') !== g) el.setAttribute('data-ink', g); else if (!g && bk && el.hasAttribute('data-ink')) el.removeAttribute('data-ink');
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
  var ss = document.createElement('style'); ss.textContent = Object.keys(SHADE).map(function(g){ return '[data-ink="' + g + '"]{' + SHADE[g].split('|').map(function(p){ return '--i-' + p.replace(' ', ':'); }).join(';') + '}'; }).join(''); document.head.appendChild(ss);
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
  /* made for the sun: 8.3 opens light the first time on each device (black on white is the easiest to read outdoors); the switch works after that */
  try { var TK = document.querySelector('.shell') ? 'pb2d_theme' : 'bp_theme'; if (!localStorage.getItem('bp83_sun')) { localStorage.setItem('bp83_sun', '1'); localStorage.setItem(TK, 'light'); document.documentElement.setAttribute('data-theme', 'light'); } } catch(e){}
  later(); setTimeout(later, 1500);
  new MutationObserver(function(ms){
    for (var i = 0; i < ms.length; i++) { var m = ms[i];
      if (m.type === 'attributes') { if (m.target.style) inl(m.target); }
      else for (var j = 0; j < m.addedNodes.length; j++) tree(m.addedNodes[j]); }
    blank(); fitAll(); later();
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  window.addEventListener('load', all);
  window.bpTextSteps = step;
  console.log('[BP] v8.3 — solid panels, strong colors for the sun, three text sizes');
})();
