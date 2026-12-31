/* ══ v6.9.101 (Command Center only) — SCREENS FOLLOW THE WINDOW ═══════════
   Stan (Dec 31, 2026): "the online desktop version is not responsive".
     · Rentals was the phone screen: it covered the side menu and stayed 760 px wide on any monitor.
       It now sits beside the menu, uses the width in up to three columns, and the menu stays usable.
     · Property Scout may use more of a wide window.
     · Narrow window: the top buttons wrap instead of running off the right side, and a Menu button
       shows every page (before, a mouse could not reach the ones off the right side).
   Only looks and position. It reads and writes no job data. ═══════════════ */
(function(){
  'use strict';
  if (window.__bp69101 || !document.querySelector('aside.sidebar')) return; window.__bp69101 = 1;
  var side = document.querySelector('aside.sidebar');
  var st = document.createElement('style'); st.id = 'bp-v69101-css';
  st.textContent =
    '#bp-rent .rt-body{max-width:min(100%,var(--rt-max,760px))}'
  + '#bp-rent .rt-cols{column-gap:16px}#bp-rent .rt-g{break-inside:avoid;-webkit-column-break-inside:avoid;padding-bottom:1px}#bp-rent .rt-g > .rt-h:first-child{margin-top:4px}'
  + '#bp-scout .sc-body:not(.wide){max-width:min(100%,1180px)}'
  + '#bp-menu-all{display:none}'
  + '@media (max-width:980px){'
  +   '.topbar > .tb-right{flex:0 1 100% !important;justify-content:flex-start !important;min-width:0 !important;max-width:100% !important}'
  +   '#bp-menu-all{display:inline-flex;align-items:center;gap:8px;order:-1;flex:0 0 auto;min-height:44px;padding:0 14px;border-radius:12px;border:1px solid var(--border);background:var(--card2,#2c2c2e);color:var(--text);font:700 16px inherit;font-family:inherit;cursor:pointer}'
  +   'aside.sidebar.bp-open{flex-wrap:wrap !important;overflow-x:hidden !important;overflow-y:auto !important;max-height:60vh}'
  + '}';
  document.head.appendChild(st);

  /* ── narrow window: one button shows the whole menu; the mouse wheel moves the strip ── */
  var mb = document.createElement('button'); mb.type = 'button'; mb.id = 'bp-menu-all'; mb.setAttribute('aria-expanded', 'false');
  mb.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" style="fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Menu';
  function menu(on){ side.classList.toggle('bp-open', on); mb.setAttribute('aria-expanded', on ? 'true' : 'false'); }
  mb.onclick = function(){ menu(!side.classList.contains('bp-open')); };
  side.insertBefore(mb, side.firstChild);
  side.addEventListener('wheel', function(e){
    if (window.innerWidth > 980 || side.classList.contains('bp-open') || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    side.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });

  /* ── Rentals beside the menu ── */
  function rent(){ return document.getElementById('bp-rent'); }
  function rentBtn(){ return [].filter.call(side.querySelectorAll('.ni'), function(b){ return b.textContent.trim() === 'Rentals'; })[0]; }
  function place(){
    var r = rent(); if (!r) return;
    if (window.innerWidth <= 980) { r.style.left = r.style.top = ''; return; }
    var b = side.getBoundingClientRect(), k = b.height > 0 && side.offsetHeight ? side.offsetHeight / b.height : 1;   /* text size zooms the page */
    r.style.left = Math.round(b.right * k) + 'px'; r.style.top = Math.max(0, Math.round(b.top * k)) + 'px';
  }
  /* headings stay with their own card, and the cards fill the columns */
  function columns(body){
    if (body.querySelector('.rt-cols')) return;
    var kids = [].slice.call(body.children), wrap = document.createElement('div'), g = null, n = 0;
    wrap.className = 'rt-cols';
    kids.forEach(function(e){
      var head = e.classList.contains('rt-h'), card = e.classList.contains('rt-card') && e.tagName !== 'BUTTON';
      if (head || (card && !(g && g.__head && !g.__card))) { g = document.createElement('div'); g.className = 'rt-g'; g.__head = head; g.__card = card; wrap.appendChild(g); n++; }
      else if (card) g.__card = true;
      if (g) g.appendChild(e);   /* what comes before the first card keeps the full width */
    });
    if (!n) return;
    var c = Math.min(n, 3); wrap.style.columns = '440px ' + c; body.style.setProperty('--rt-max', [0, 900, 1400, 1900][c] + 'px');
    var top = body.scrollTop; body.appendChild(wrap); body.scrollTop = top;
  }
  var was = null;
  function opened(r){
    var body = r.querySelector('.rt-body'); if (!body) return;
    place(); columns(body); new MutationObserver(function(){ columns(body); }).observe(body, { childList: true });
    was = side.querySelector('.ni.active'); if (was) was.classList.remove('active');
    var b = rentBtn(); if (b) b.classList.add('active');
  }
  function closed(){ var b = rentBtn(); if (b) b.classList.remove('active'); if (was && !side.querySelector('.ni.active')) was.classList.add('active'); was = null; }
  var last = null;
  new MutationObserver(function(){ var r = rent(); if (r === last) return; last = r; if (r) opened(r); else closed(); }).observe(document.body, { childList: true });
  window.addEventListener('resize', place);
  if (window.ResizeObserver) { var ro = new ResizeObserver(place); ro.observe(side); var tb = document.querySelector('.topbar'); if (tb) ro.observe(tb); }

  /* another page was picked: Rentals steps aside first, so the click never looks dead */
  function leave(){ if (rent() && window.bpRentClose) window.bpRentClose(); }
  document.addEventListener('click', function(e){
    var b = e.target.closest && e.target.closest('aside.sidebar button, .topbar button'); if (!b || b === mb) return;
    if (b.classList.contains('ni')) menu(false);
    if (b === rentBtn() || /bpGlassOpen|toggleTheme/.test(b.getAttribute('onclick') || '') || b.id === 'tb-save' || b.id === 'bp-save-chip' || b.id === 'bp-size-btn') return;
    leave();
  }, true);
  document.addEventListener('keydown', function(e){ if (e.key === 'Enter' && e.target && e.target.id === 'bp-search-input') leave(); }, true);
})();
