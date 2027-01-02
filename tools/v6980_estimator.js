<script id="v6980">
/* ══ v6.9.80 / Beta 7.0.15 — COST ESTIMATOR (SimplyWise-style, inside Estimates) ═══════════════════
   Stan (Dec 15, 2026): "review the app and create a cost estimator to bsp". Chose all four add-ons,
   price book + AI pricing, live and beta together.
   • Photo → estimate: 1–5 photos + a note → AI drafts line items, each split into material and labor,
     priced for the job's zip. Price-book prices win over AI prices. Nothing is added until he ticks it.
   • Every line: Item, Qty, Units (picker), Material $ each, Labor $ each. li.price stays = mat + lab, so
     every older screen (cards, Mac table, pick-two pie, Convert to Job) keeps working.
   • Markups per estimate: overhead %, profit %, sales tax % on materials. bpEstTotal() now returns the
     client total, so cards, the pie and Convert to Job all use the real price.
   • Price book (DB.priceBook, syncs): any price he types or changes is saved when the estimate is saved
     and used first next time (AI lines he doesn't touch are not saved). Room-scan quantities get priced
     from it automatically.
   • Suggest add-ons: AI upgrades he ticks — added as Options (on the bid, not in the total) or to the total.
   • Bid PDF: letterhead, scope, items at client prices (markup spread into each line, never shown), tax,
     total, optional upgrades, pick-two options, terms, signature lines. Email opens the PDF first.
   • Invoice: once an estimate is a job, one tap makes a Draft invoice — full, 50%, 33% or any amount —
     and shows what's already been invoiced from it.
   Same block on the iPhone field app and the Command Center, live and beta. ═══════════════════════ */
(function(){
  'use strict';
  if (window.__bp6980) return; window.__bp6980 = 1;
  var MAC = !document.getElementById('s-home');
  var MODAL = MAC ? 'modal-estimate' : 'estimate-modal';
  var UNITS = ['ea', 'sq ft', 'ln ft', 'sq yd', 'cu yd', 'hr', 'day', 'gal', 'set', 'box', 'roll', 'sheet', 'bag', 'lot', 'ls'];
  var GREEN = '#30D158', RED = '#FF453A', BLUE = '#0A84FF', YEL = '#FFD60A', PUR = '#BF5AF2', ORG = '#FF9F0A';

  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function say(t){ try { toast(t); } catch(e){} }
  function iso(){ return new Date().toISOString(); }
  function nid(){ try { if (typeof uid === 'function') return uid(); } catch(e){} return 'bp' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function persist(){ try { if (typeof bpSave === 'function') bpSave(); else if (MAC && typeof saveDB === 'function') saveDB(); else save(); } catch(e){ try { saveDB(); } catch(e2){} } }
  function clone(o){ return JSON.parse(JSON.stringify(o == null ? null : o)); }
  function r2(n){ return Math.round((+n || 0) * 100) / 100; }
  function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[$,\s]/g, '')); return isFinite(n) ? n : 0; }
  function money(n){ var v = r2(n), a = Math.abs(v); return (v < 0 ? '−$' : '$') + a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function pct(n){ return (Math.round((+n || 0) * 1000) / 1000) + '%'; }
  function dayTxt(d){ var x = d ? new Date(d) : new Date(); return (x.getMonth() + 1) + '/' + x.getDate() + '/' + x.getFullYear(); }
  function ymd(d){ var x = d ? new Date(d) : new Date(); return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2); }
  function est(id){ return (DB.estimates || []).find(function(x){ return x && x.id === id; }); }
  function job(id){ return (DB.jobs || []).find(function(x){ return x && x.id === id; }); }
  function blank(li){ return !li || !(String(li.desc || '').trim() || +li.price || +li.mat || +li.lab); }

  /* ── line icons (no emoji) ── */
  var P = {
    cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    book: '<path d="M5 4h11a3 3 0 013 3v13H8a3 3 0 01-3-3z"/><path d="M5 17a3 3 0 013-3h11M9 8h6"/>',
    spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    inv: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    down: '<path d="M6 9l6 6 6-6"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'
  };
  function ic(n, s, w){ return '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:' + (s || 18) + 'px;height:' + (s || 18) + 'px;flex-shrink:0;fill:none;stroke:currentColor;stroke-width:' + (w || 2.1) + ';stroke-linecap:round;stroke-linejoin:round">' + P[n] + '</svg>'; }

  /* ── settings + price book (both sync like every other list) ── */
  function S(){
    if (!Array.isArray(DB.estSettings)) DB.estSettings = [];
    var s = DB.estSettings.find(function(x){ return x && x.id === 'defaults'; });
    if (!s) {
      s = { id: 'defaults', oh: 10, pr: 10, tx: 0, zip: '', validDays: 30,
        company: '', tradeName: '', address: '', phone: '', email: '',   /* v8.7: each person fills in their own */
        terms: 'Price is good for 30 days. 50% deposit to start, balance on completion. Anything not listed above is extra and needs a signed change order before the work is done. Permits and inspections are included only where listed.',
        created: iso(), updatedAt: '2020-01-01T00:00:00.000Z' };   /* v8.7: blank starting settings never win over filled-in ones from another device */
      DB.estSettings.push(s);
    }
    return s;
  }
  /* v8.7: the name on texts, rent statements and deposit letters. Only reads; blank until the person fills it in */
  window.bpMyCompany = function(){ var d = typeof DB !== 'undefined' && DB && Array.isArray(DB.estSettings) ? DB.estSettings.find(function(x){ return x && x.id === 'defaults'; }) : null; return String((d && (d.tradeName || d.company)) || '').trim(); };
  function book(){ if (!Array.isArray(DB.priceBook)) DB.priceBook = []; return DB.priceBook; }
  function norm(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }
  function live(){ return book().filter(function(b){ return b && !b.deleted && b.desc; }); }
  function bookFind(desc, unit){
    var k = norm(desc); if (!k) return null;
    var hits = live().filter(function(b){ return norm(b.desc) === k; });
    if (!hits.length) return null;
    return hits.find(function(b){ return (b.unit || '') === (unit || ''); }) || (!unit ? hits[0] : null);
  }
  function bookSave(li){
    if (!li || !li.desc || !(+li.mat || +li.lab)) return;
    var b = bookFind(li.desc, li.unit || 'ea'), t = iso();
    if (b && (b.unit || 'ea') === (li.unit || 'ea')) { b.desc = li.desc; b.mat = r2(li.mat); b.lab = r2(li.lab); b.uses = (+b.uses || 0) + 1; b.updatedAt = t; }
    else book().push({ id: nid(), desc: String(li.desc).slice(0, 120), unit: li.unit || 'ea', mat: r2(li.mat), lab: r2(li.lab), uses: 1, created: t, updatedAt: t });
  }
  function autoPrice(items){
    (items || []).forEach(function(li){
      if (!li || !li.desc || +li.price) return;
      var b = bookFind(li.desc, li.unit); if (!b) return;
      li.unit = li.unit || b.unit; li.mat = +b.mat || 0; li.lab = +b.lab || 0; li.price = r2(li.mat + li.lab); li.src = 'book';
    });
  }

  /* ── the math (to the penny; client line prices carry the markup, totals are the sum of them) ── */
  var ST = { mk: null, scope: '' };
  function modalOpen(){ return !!document.getElementById(MODAL); }
  function mkOf(items){
    if (items && items === window._estLineItems && modalOpen() && ST.mk) return ST.mk;
    var e = (DB.estimates || []).find(function(x){ return x && x.lineItems === items; });
    return (e && e.markup) || null;
  }
  function calc(items, mk){
    mk = mk || { oh: 0, pr: 0, tx: 0 };
    var oh = +mk.oh || 0, pr = +mk.pr || 0, tx = +mk.tx || 0, k = (1 + oh / 100) * (1 + pr / 100);
    var R = { mat: 0, lab: 0, other: 0, direct: 0, sell: 0, opt: 0, optN: 0, n: 0, k: k, mk: mk };
    (items || []).forEach(function(li){
      if (blank(li)) return;
      var q = +li.qty || 0, p = +li.price || 0, cost = q * p, sell = r2(cost * k);
      if (li.opt) { R.opt += sell; R.optN++; return; }
      R.n++;
      if (li.mat != null || li.lab != null) { var m = q * (+li.mat || 0), l = q * (+li.lab || 0); R.mat += m; R.lab += l; R.other += cost - m - l; }
      else R.other += cost;
      R.direct += cost; R.sell += sell;
    });
    if (Math.abs(R.other) < 0.005) R.other = 0;
    R.sell = r2(R.sell); R.ohAmt = r2(R.direct * oh / 100); R.prAmt = r2(R.sell - r2(R.direct) - R.ohAmt);
    R.tax = r2(R.mat * tx / 100); R.total = r2(R.sell + R.tax);
    R.margin = R.sell > 0 ? (R.sell - R.direct) / R.sell * 100 : 0;
    return R;
  }
  window.bspEstCalc = function(e){ return e ? calc(e.lineItems, e.markup) : null; };
  window.bpEstTotal = function(items){ return calc(items, mkOf(items)).total; };

  /* ── styles ── */
  if (!document.getElementById('e80-css')) {
    var css = document.createElement('style'); css.id = 'e80-css';
    css.textContent = ''
      + '.e80-bar{display:flex;gap:6px;margin:0 0 10px}'
      + '.e80-bar button,.e80-btn{flex:1;min-width:0;min-height:42px;display:flex;align-items:center;justify-content:center;gap:6px;padding:0 8px;border-radius:12px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap;overflow:hidden;background:transparent;border:1.5px solid currentColor}'
      + '.e80-li{display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid var(--border,#2a2a2a);cursor:pointer}'
      + '.e80-li .t{flex:1;min-width:0}.e80-li b{display:block;font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.e80-li small{display:block;font-size:12px;color:var(--muted,#8e8e93);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}'
      + '.e80-li .a{font-size:14px;font-weight:800;white-space:nowrap}'
      + '.e80-tag{display:inline-block;font-size:10.5px;font-weight:800;padding:1px 6px;border-radius:6px;margin-right:6px;vertical-align:1px}'
      + '.e80-mk{display:flex;gap:8px;margin:12px 0 8px}.e80-mk label{flex:1;min-width:0;font-size:11px;font-weight:800;color:var(--muted,#8e8e93);text-transform:uppercase;letter-spacing:.04em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.e80-mk input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:6px 2px;border:none;border-bottom:1.5px solid var(--border,#3a3a3c);background:transparent;color:var(--text,#f0f0f0);font:inherit;font-size:16px;font-weight:700}'
      + '.e80-tot{padding:10px 12px;border-radius:12px;background:var(--card2,#222);margin-bottom:10px}.e80-tot div{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:2px 0;color:var(--muted,#8e8e93)}'
      + '.e80-tot div span:last-child{font-weight:700;color:var(--text,#f0f0f0);white-space:nowrap}.e80-tot .big{font-size:17px;font-weight:900;color:var(--text,#f0f0f0);padding-top:6px;margin-top:4px;border-top:1px solid var(--border,#3a3a3c)}'
      + '.e80-tot .big span:last-child{color:' + BLUE + '}'
      + '.e80-ov{position:fixed;inset:0;z-index:100005;background:rgba(0,0,0,.55);display:flex;align-items:' + (MAC ? 'center' : 'flex-end') + ';justify-content:center;font-family:inherit}'
      + '.e80-sh{width:100%;max-width:' + (MAC ? '600px' : '560px') + ';max-height:calc(' + (MAC ? '88vh' : '92vh') + ' / var(--bp-zoom, 1));overflow-y:auto;box-sizing:border-box;background:color-mix(in srgb,var(--card,#1c1c1e) 92%,transparent);-webkit-backdrop-filter:blur(22px);backdrop-filter:blur(22px);color:var(--text,#f0f0f0);border:1px solid var(--border,#333);border-radius:' + (MAC ? '20px' : '20px 20px 0 0') + ';padding:16px 16px calc(16px + env(safe-area-inset-bottom,0px))}'
      + '.e80-hd{display:flex;align-items:center;gap:10px;margin-bottom:10px}.e80-hd b{flex:1;min-width:0;font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.e80-x{width:40px;height:40px;border-radius:50%;border:1px solid var(--border,#333);background:transparent;color:var(--text,#f0f0f0);display:flex;align-items:center;justify-content:center;cursor:pointer}'
      + '.e80-f{margin:12px 0 0}.e80-f>span{display:block;font-size:11px;font-weight:800;color:var(--muted,#8e8e93);text-transform:uppercase;letter-spacing:.05em}'
      + '.e80-f input,.e80-f textarea{display:block;width:100%;box-sizing:border-box;padding:8px 2px;border:none;border-bottom:1.5px solid var(--border,#3a3a3c);background:transparent;color:var(--text,#f0f0f0);font:inherit;font-size:17px}'
      + '.e80-f textarea{resize:vertical;min-height:64px;font-size:16px}'
      + '.e80-pick{display:flex;align-items:center;justify-content:space-between;width:100%;padding:8px 2px;border:none;border-bottom:1.5px solid var(--border,#3a3a3c);background:transparent;color:var(--text,#f0f0f0);font:inherit;font-size:17px;cursor:pointer}'
      + '.e80-go{width:100%;min-height:50px;margin-top:14px;border:none;border-radius:14px;font:inherit;font-size:16px;font-weight:800;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:8px;color:#fff}'
      + '.e80-go[disabled]{opacity:.45}'
      + '.e80-row{display:flex;gap:8px}.e80-row>*{flex:1}'
      + '.e80-ck{display:flex;align-items:flex-start;gap:10px;padding:9px 2px;border-bottom:1px solid var(--border,#2a2a2a);cursor:pointer}'
      + '.e80-ck i{width:22px;height:22px;border-radius:7px;border:2px solid var(--faint,#555);display:flex;align-items:center;justify-content:center;flex-shrink:0;margin-top:1px;color:#fff}'
      + '.e80-ck.on i{background:' + GREEN + ';border-color:' + GREEN + '}.e80-ck .t{flex:1;min-width:0}.e80-ck b{display:block;font-size:15px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.e80-ck small{display:block;font-size:12.5px;color:var(--muted,#8e8e93);line-height:1.35}.e80-ck .a{font-weight:800;font-size:14px;white-space:nowrap}'
      + '.e80-note{font-size:12.5px;color:var(--muted,#8e8e93);line-height:1.45;margin-top:8px}'
      + '.e80-thumbs{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.e80-thumbs img{width:64px;height:64px;object-fit:cover;border-radius:10px}'
      + '.e80-seg{display:flex;gap:4px;padding:3px;border-radius:12px;background:var(--card2,#222);margin-bottom:6px}.e80-seg button{flex:1;min-height:36px;border:none;border-radius:9px;background:transparent;color:var(--muted,#8e8e93);font:inherit;font-size:14px;font-weight:800;cursor:pointer}.e80-seg button.on{background:' + BLUE + ';color:#fff}'
      + '.e80-sug{border-radius:10px;background:var(--card2,#222);margin-top:4px;overflow:hidden}.e80-sug div{padding:9px 10px;font-size:14px;cursor:pointer;display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid var(--border,#2a2a2a)}.e80-sug div span:first-child{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
      + '.e80-spin{width:22px;height:22px;border-radius:50%;border:3px solid ' + PUR + '44;border-top-color:' + PUR + ';animation:e80s 0.8s linear infinite}@keyframes e80s{to{transform:rotate(360deg)}}'
      + '.e80-cardrow{display:flex;gap:8px;margin-top:8px}.e80-cardrow button{flex:1;min-height:38px;display:flex;align-items:center;justify-content:center;gap:6px;border-radius:10px;background:transparent;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer;white-space:nowrap;border:1px solid currentColor}';
    document.head.appendChild(css);
  }

  /* ── sheet helper ── */
  function sheet(title, body, onClick){
    var o = document.createElement('div'); o.className = 'e80-ov';
    o.innerHTML = '<div class="e80-sh"><div class="e80-hd"><b>' + title + '</b><button type="button" class="e80-x" data-close aria-label="Close">' + ic('x', 18, 2.4) + '</button></div><div data-body>' + body + '</div></div>';
    o.addEventListener('click', function(ev){
      if (ev.target === o || (ev.target.closest && ev.target.closest('[data-close]'))) { o.remove(); return; }
      if (onClick) onClick(ev, o);
    });
    document.body.appendChild(o);
    return o;
  }
  function body(o, html){ o.querySelector('[data-body]').innerHTML = html; }

  /* ══ 1. the estimate editor: lines, markups, totals ══════════════════════════════════════════════ */
  function lineSub(li){
    var u = li.unit || 'ea', q = +li.qty || 0;
    if (li.mat == null && li.lab == null) return q + ' ' + u + ' × ' + money(li.price);
    return q + ' ' + u + ' · Mat ' + money(li.mat) + ' · Labor ' + money(li.lab);
  }
  function tag(li){
    if (li.opt) return '<span class="e80-tag" style="color:' + PUR + ';background:' + PUR + '22">Option</span>';
    if (li.src === 'ai') return '<span class="e80-tag" style="color:' + YEL + ';background:' + YEL + '22">AI price</span>';
    if (li.src === 'book') return '<span class="e80-tag" style="color:' + GREEN + ';background:' + GREEN + '22">Price book</span>';
    if (!+li.price && li.desc) return '<span class="e80-tag" style="color:' + RED + ';background:' + RED + '22">No price</span>';
    return '';
  }
  function panel(){
    var L = window._estLineItems || [];
    var rows = L.map(function(li, i){
      if (blank(li)) return '';
      return '<div class="e80-li" data-i="' + i + '"><div class="t"><b' + (li.opt ? ' style="color:' + PUR + '"' : '') + '>' + E(li.desc || 'Item') + '</b><small>' + tag(li) + E(lineSub(li)) + '</small></div>'
        + '<div class="a">' + money((+li.qty || 0) * (+li.price || 0)) + '</div></div>';
    }).join('');
    var mk = ST.mk || { oh: 0, pr: 0, tx: 0 };
    return '<div class="e80-bar">'
      + '<button type="button" data-a="ai" style="color:' + PUR + '">' + ic('cam') + 'Photo → estimate</button>'
      + '<button type="button" data-a="add" style="color:' + GREEN + '">' + ic('plus', 18, 2.6) + 'Add line</button>'
      + '<button type="button" data-a="book" style="color:' + BLUE + ';flex:0 0 46px" aria-label="Price book and bid settings">' + ic('book') + '</button></div>'
      + (ST.scope ? '<div data-a="scope" style="font-size:13px;line-height:1.45;color:var(--muted,#8e8e93);padding:2px 2px 8px;cursor:pointer"><b style="color:var(--text,#f0f0f0)">Scope:</b> ' + E(ST.scope) + '</div>' : '')
      + (rows || '<div style="font-size:13px;color:var(--muted,#8e8e93);padding:10px 2px">No lines yet. Snap a photo, or add a line.</div>')
      + '<div class="e80-mk">'
      + '<label>Overhead %<input data-mk="oh" type="number" inputmode="decimal" value="' + E(mk.oh) + '"/></label>'
      + '<label>Profit %<input data-mk="pr" type="number" inputmode="decimal" value="' + E(mk.pr) + '"/></label>'
      + '<label>Tax on mat. %<input data-mk="tx" type="number" inputmode="decimal" value="' + E(mk.tx) + '"/></label></div>'
      + '<div class="e80-tot" id="e80-tot"></div>'
      + '<button type="button" class="e80-btn" data-a="up" style="color:' + PUR + ';width:100%;margin-bottom:12px">' + ic('spark') + 'Suggest add-ons</button>';
  }
  function paintTotals(){
    var el = document.getElementById('e80-tot'); if (!el) return;
    var R = calc(window._estLineItems, ST.mk);
    var row = function(l, v, c){ return '<div><span>' + l + '</span><span' + (c ? ' style="color:' + c + '"' : '') + '>' + v + '</span></div>'; };
    el.innerHTML = row('Materials', money(R.mat)) + row('Labor', money(R.lab)) + (R.other ? row('Other', money(R.other)) : '')
      + row('Your cost', money(R.direct))
      + row('Overhead ' + pct(R.mk.oh), money(R.ohAmt)) + row('Profit ' + pct(R.mk.pr), money(R.prAmt), R.prAmt > 0 ? GREEN : null)
      + (R.tax ? row('Sales tax on materials', money(R.tax)) : '')
      + '<div class="big"><span>Client total</span><span>' + money(R.total) + '</span></div>'
      + (R.direct ? row('Margin on the job', (Math.round(R.margin * 10) / 10) + '%', R.margin < 15 ? ORG : GREEN) : '')
      + (R.optN ? row('Options (not in total)', money(R.opt), PUR) : '');
  }
  function refresh(){ try { window.renderEstItemsRows(); } catch(e){} }
  function recalc(){ paintTotals(); try { if (typeof window.bpEstRecalcTotal === 'function') window.bpEstRecalcTotal(); } catch(e){} }

  window.renderEstItemsRows = function(){
    var el = document.getElementById('est-items'); if (!el) return;
    if (!el.__v6980) {
      el.__v6980 = 1;
      el.addEventListener('click', function(ev){
        var a = ev.target.closest('[data-a]'), li = ev.target.closest('.e80-li');
        if (li) return lineSheet(+li.getAttribute('data-i'));
        if (!a) return;
        var k = a.getAttribute('data-a');
        if (k === 'add') lineSheet(null);
        else if (k === 'ai') photoSheet();
        else if (k === 'book') bookSheet();
        else if (k === 'up') upsellSheet();
        else if (k === 'scope') { var s = prompt('Scope of work (goes on the bid)', ST.scope); if (s != null) { ST.scope = s.trim(); refresh(); } }
      });
      el.addEventListener('input', function(ev){
        var m = ev.target.getAttribute && ev.target.getAttribute('data-mk'); if (!m) return;
        ST.mk = ST.mk || { oh: 0, pr: 0, tx: 0 }; ST.mk[m] = num(ev.target.value); recalc();
      });
    }
    el.innerHTML = panel();
    recalc();
  };

  /* old pieces the editor replaces: the bare "+ Add Line Item" button and the plain Total row */
  function tidyModal(){
    var m = document.getElementById(MODAL); if (!m) return;
    var add = m.querySelector('button[onclick="bpEstAddLine()"]'); if (add) add.style.display = 'none';
    var t = document.getElementById('est-total'); if (t && t.parentNode && t.parentNode !== m) t.parentNode.style.display = 'none';
    var items = document.getElementById('est-items'); var lbl = items && items.previousElementSibling;
    if (lbl && /line items/i.test(lbl.textContent)) lbl.textContent = 'Estimate';
  }
  function wrapBuild(name){
    var f = window[name]; if (typeof f !== 'function' || f.__v6980) return;
    window[name] = function(e){
      var s = S();
      ST.mk = e ? (e.markup ? clone(e.markup) : { oh: 0, pr: 0, tx: 0 }) : { oh: +s.oh || 0, pr: +s.pr || 0, tx: +s.tx || 0 };
      ST.scope = (e && e.scope) || '';
      var L = e ? clone(e.lineItems || []) : (window._estLineItems || []);
      L = L.filter(function(li){ return !blank(li); });
      autoPrice(L);
      window._estLineItems = L;
      var r = f.apply(this, arguments);
      tidyModal(); refresh();
      return r;
    };
    window[name].__v6980 = 1;
  }
  function wrapSave(name, rerender){
    var f = window[name]; if (typeof f !== 'function' || f.__v6980) return;
    window[name] = function(){
      var mk = clone(ST.mk || { oh: 0, pr: 0, tx: 0 }), scope = ST.scope, target = window._editingEstId || null, before = (DB.estimates || []).length;
      var r = f.apply(this, arguments);
      if (!modalOpen()) {
        var e = target ? est(target) : ((DB.estimates || []).length > before ? DB.estimates[DB.estimates.length - 1] : null);
        if (e) {
          e.markup = mk; e.scope = scope;
          (e.lineItems || []).forEach(function(li){ if (li.edited) { bookSave(li); delete li.edited; } });
          e.total = calc(e.lineItems, mk).total; e.updatedAt = iso();
          persist(); try { window[rerender](); } catch(err){}
        }
      }
      return r;
    };
    window[name].__v6980 = 1;
  }

  /* ── one line: Item, Qty, Units, Material $ each, Labor $ each (plain lines, no cells) ── */
  function lineSheet(i){
    var L = window._estLineItems || [], li = i == null ? { desc: '', qty: 1, unit: 'ea', mat: 0, lab: 0 } : L[i];
    if (!li) return;
    var W = { desc: li.desc || '', qty: li.qty != null ? li.qty : 1, unit: li.unit || 'ea', mat: li.mat != null ? li.mat : (li.price || 0), lab: li.lab || 0, opt: !!li.opt };
    var o = sheet(i == null ? 'Add line' : 'Edit line', ''
      + '<label class="e80-f"><span>1 · Item</span><input data-w="desc" autocomplete="off" placeholder="e.g. Install vanity faucet" value="' + E(W.desc) + '"/></label><div data-sug></div>'
      + '<label class="e80-f"><span>2 · Qty</span><input data-w="qty" type="number" inputmode="decimal" value="' + E(W.qty) + '"/></label>'
      + '<div class="e80-f"><span>3 · Units</span><button type="button" class="e80-pick" data-a="unit"><span data-unit>' + E(W.unit) + '</span>' + ic('down', 16) + '</button></div>'
      + '<label class="e80-f"><span>4 · Material $ each</span><input data-w="mat" type="number" inputmode="decimal" value="' + E(W.mat || '') + '" placeholder="0.00"/></label>'
      + '<label class="e80-f"><span>5 · Labor $ each</span><input data-w="lab" type="number" inputmode="decimal" value="' + E(W.lab || '') + '" placeholder="0.00"/></label>'
      + '<div class="e80-ck' + (W.opt ? ' on' : '') + '" data-a="opt" style="margin-top:10px;border:none"><i>' + (W.opt ? ic('check', 14, 3) : '') + '</i><div class="t"><b>Option only</b><small>Shown on the bid as an upgrade, not counted in the total</small></div></div>'
      + '<div class="e80-tot" style="margin-top:10px"><div class="big" style="border:none;margin:0;padding:0"><span>Line cost</span><span data-lc></span></div></div>'
      + '<div class="e80-row">' + (i == null ? '' : '<button type="button" class="e80-go" data-a="del" style="background:transparent;border:1.5px solid ' + RED + ';color:' + RED + '">' + ic('trash') + 'Delete</button>')
      + '<button type="button" class="e80-go" data-a="ok" style="background:' + GREEN + '">' + ic('check', 18, 2.6) + (i == null ? 'Add' : 'Done') + '</button></div>',
      function(ev, o){
        var a = ev.target.closest('[data-a]'), sg = ev.target.closest('[data-b]');
        if (sg) { var b = book().find(function(x){ return x.id === sg.getAttribute('data-b'); }); if (b) { W.desc = b.desc; W.unit = b.unit || 'ea'; W.mat = +b.mat || 0; W.lab = +b.lab || 0; W.fromBook = 1;
            o.querySelector('[data-w="desc"]').value = W.desc; o.querySelector('[data-w="mat"]').value = W.mat || ''; o.querySelector('[data-w="lab"]').value = W.lab || ''; o.querySelector('[data-unit]').textContent = W.unit; o.querySelector('[data-sug]').innerHTML = ''; lc(); } return; }
        if (!a) return; var k = a.getAttribute('data-a');
        if (k === 'unit') return unitSheet(W.unit, function(u){ W.unit = u; o.querySelector('[data-unit]').textContent = u; });
        if (k === 'opt') { W.opt = !W.opt; a.classList.toggle('on', W.opt); a.querySelector('i').innerHTML = W.opt ? ic('check', 14, 3) : ''; return; }
        if (k === 'del') { L.splice(i, 1); o.remove(); refresh(); return; }
        if (k === 'ok') {
          if (!String(W.desc).trim()) { say('Type the item'); return; }
          var tgt = i == null ? {} : li, changed = i == null || +tgt.mat !== +W.mat || +tgt.lab !== +W.lab || (tgt.unit || 'ea') !== W.unit || tgt.desc !== W.desc;
          tgt.desc = String(W.desc).trim(); tgt.qty = num(W.qty); tgt.unit = W.unit; tgt.mat = r2(W.mat); tgt.lab = r2(W.lab); tgt.price = r2(tgt.mat + tgt.lab);
          if (W.opt) tgt.opt = true; else delete tgt.opt;
          if (changed) { tgt.src = W.fromBook && i == null ? 'book' : 'mine'; if (tgt.src === 'mine') tgt.edited = 1; }
          if (i == null) L.push(tgt);
          o.remove(); refresh();
        }
      });
    function lc(){ o.querySelector('[data-lc]').textContent = money(num(W.qty) * (num(W.mat) + num(W.lab))); }
    o.addEventListener('input', function(ev){
      var w = ev.target.getAttribute('data-w'); if (!w) return;
      W[w] = w === 'desc' ? ev.target.value : num(ev.target.value); if (w === 'mat' || w === 'lab') W.fromBook = 0; lc();
      if (w === 'desc') {
        var q = norm(ev.target.value), box = o.querySelector('[data-sug]');
        var hits = q.length < 2 ? [] : live().filter(function(b){ return norm(b.desc).indexOf(q) > -1; }).sort(function(a, b){ return (+b.uses || 0) - (+a.uses || 0); }).slice(0, 5);
        box.innerHTML = hits.length ? '<div class="e80-sug">' + hits.map(function(b){ return '<div data-b="' + E(b.id) + '"><span>' + E(b.desc) + '</span><span style="color:' + GREEN + ';font-weight:800">' + money((+b.mat || 0) + (+b.lab || 0)) + '/' + E(b.unit || 'ea') + '</span></div>'; }).join('') + '</div>' : '';
      }
    });
    lc();
    if (i == null) setTimeout(function(){ try { o.querySelector('[data-w="desc"]').focus(); } catch(e){} }, 60);
  }
  function unitSheet(cur, done){
    var o = sheet('Units', '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + UNITS.map(function(u){
      return '<button type="button" data-u="' + E(u) + '" style="min-height:46px;border-radius:12px;font:inherit;font-size:15px;font-weight:800;cursor:pointer;border:1.5px solid ' + (u === cur ? BLUE : 'var(--border,#3a3a3c)') + ';background:' + (u === cur ? BLUE : 'transparent') + ';color:' + (u === cur ? '#fff' : 'var(--text,#f0f0f0)') + '">' + E(u) + '</button>'; }).join('') + '</div>',
      function(ev, o){ var b = ev.target.closest('[data-u]'); if (!b) return; done(b.getAttribute('data-u')); o.remove(); });
    o.style.zIndex = 100006;
  }

  /* ══ 2. AI: photo → estimate, and add-ons ══════════════════════════════════════════════════════ */
  function aiReady(){
    if (typeof window.bpAIAsk !== 'function') { say('AI works in the BuildersPro app on iPhone, iPad and Mac'); return false; }
    return true;
  }
  function aiErr(r){ return !r ? 'No answer' : r.err === 'app' ? 'AI works in the BuildersPro app on iPhone, iPad and Mac' : r.err === 'nokey' ? 'Add your AI key in the side menu › AI assistant' : (r.err || 'Something went wrong'); }
  function aiJSON(t){ t = String(t || ''); var a = t.indexOf('{'), b = t.lastIndexOf('}'); if (a < 0 || b < a) return null; try { return JSON.parse(t.slice(a, b + 1)); } catch(e){ return null; } }
  function shrink(file){
    return new Promise(function(res){
      var rd = new FileReader();
      rd.onload = function(){ var im = new Image(); im.onload = function(){ var k = Math.min(1, 1568 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
          c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          var u = c.toDataURL('image/jpeg', 0.8); res({ thumb: u, b64: u.split(',')[1] }); }; im.onerror = function(){ res(null); }; im.src = rd.result; };
      rd.onerror = function(){ res(null); }; rd.readAsDataURL(file);
    });
  }
  function bookText(){
    var b = live().sort(function(a, c){ return (+c.uses || 0) - (+a.uses || 0); }).slice(0, 150);
    return b.length ? '\n\nThe contractor\'s own price book (item | unit | material $ each | labor $ each). Use these exact prices whenever a line is the same item:\n' + b.map(function(x){ return x.desc + ' | ' + (x.unit || 'ea') + ' | ' + r2(x.mat) + ' | ' + r2(x.lab); }).join('\n') : '';
  }
  var EST_SYS = 'You are the estimator for a general contractor who is also a licensed plumber. From job photos and the contractor\'s note, write a line-item estimate he can send after checking it. '
    + 'Each line is one piece of work: desc (short and specific, e.g. "Install 30 in. vanity with top"), qty, unit (one of: ' + UNITS.join(', ') + '), mat (his material cost per unit in USD at supply-house prices), lab (labor cost per unit in USD at local market rates for that trade in the given ZIP code), trade. '
    + 'Split material and labor on every line: labor-only lines have mat 0, material-only lines have lab 0. Include demo, haul-away, protection and cleanup when the work needs them. '
    + 'Do NOT include overhead, profit, markup or sales tax: the app adds those. Do not invent work the photos and note do not call for. Anything you had to assume or can\'t see goes in checks. '
    + 'Reply with JSON only: {"title":"short job title","scope":"2-3 plain sentences describing the work","lines":[{"desc":"","qty":1,"unit":"ea","mat":0,"lab":0,"trade":""}],"checks":["things to verify on site"]}';

  function photoSheet(){
    var s = S(), PH = [], NOTE = '', ZIP = s.zip || '';
    var o = sheet('Photo → estimate', '', function(ev, o){
      var a = ev.target.closest('[data-a]'); if (!a) return; var k = a.getAttribute('data-a');
      if (k === 'pick') o.querySelector('input[type=file]').click();
      if (k === 'rm') { PH.splice(+a.getAttribute('data-n'), 1); draw(); }
      if (k === 'go') run();
    });
    function draw(){
      body(o, '<input type="file" accept="image/*" multiple style="display:none"/>'
        + '<button type="button" class="e80-btn" data-a="pick" style="color:' + PUR + ';width:100%;min-height:50px">' + ic('cam', 20) + (PH.length ? 'Add more photos (' + PH.length + ' of 5)' : 'Take or pick photos (up to 5)') + '</button>'
        + '<div class="e80-thumbs">' + PH.map(function(p, n){ return '<div style="position:relative"><img src="' + p.thumb + '" alt=""/><button type="button" data-a="rm" data-n="' + n + '" aria-label="Remove" style="position:absolute;top:-6px;right:-6px;width:24px;height:24px;border-radius:50%;border:none;background:#000c;color:#fff;display:flex;align-items:center;justify-content:center;cursor:pointer">' + ic('x', 12, 3) + '</button></div>'; }).join('') + '</div>'
        + '<label class="e80-f"><span>What\'s the work?</span><textarea data-n placeholder="e.g. Replace vanity and toilet, tile the floor about 5×8, new shutoffs">' + E(NOTE) + '</textarea></label>'
        + '<label class="e80-f"><span>Job ZIP (sets labor rates)</span><input data-z inputmode="numeric" maxlength="5" value="' + E(ZIP) + '" placeholder="e.g. 19143"/></label>'
        + '<button type="button" class="e80-go" data-a="go" style="background:' + PUR + '">' + ic('spark', 20) + 'Build estimate</button>'
        + '<div class="e80-note">AI prices for your ZIP; your price book wins wherever it has the item. Nothing goes on the estimate until you tick it. Check every line before you send.</div>');
      var f = o.querySelector('input[type=file]');
      f.onchange = function(){ var fs = Array.prototype.slice.call(f.files || [], 0, 5 - PH.length); Promise.all(fs.map(shrink)).then(function(r){ r.forEach(function(x){ if (x) PH.push(x); }); draw(); }); };
      o.querySelector('[data-n]').oninput = function(e){ NOTE = e.target.value; };
      o.querySelector('[data-z]').oninput = function(e){ ZIP = e.target.value.replace(/\D/g, '').slice(0, 5); };
    }
    function run(){
      if (!PH.length && !NOTE.trim()) { say('Add a photo or say what the work is'); return; }
      if (!aiReady()) return;
      if (ZIP && ZIP !== s.zip) { s.zip = ZIP; s.updatedAt = iso(); persist(); }
      body(o, '<div style="display:flex;align-items:center;gap:12px;padding:22px 4px;font-size:15px;font-weight:800;color:' + PUR + '"><span class="e80-spin"></span>AI is building the estimate…</div><div class="e80-note">Usually 20–60 seconds.</div>');
      var title = (document.getElementById('est-title') || {}).value || '';
      var content = PH.map(function(p){ return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: p.b64 } }; });
      content.push({ type: 'text', text: 'Job ZIP: ' + (ZIP || 'not given (use typical Northeast US rates)') + '.' + (title ? ' Estimate title: ' + title + '.' : '') + '\nContractor\'s note: ' + (NOTE.trim() || '(none — work from the photos)') + bookText() });
      window.bpAIAsk({ model: 'claude-sonnet-5-5', max: 4000, system: EST_SYS, content: content }).then(function(r){
        if (!document.body.contains(o)) return;
        if (!r || !r.ok) { draw(); say(aiErr(r)); return; }
        var J = aiJSON(r.text);
        if (!J || !Array.isArray(J.lines) || !J.lines.length) { draw(); say('The AI answer could not be read. Try again.'); return; }
        o.remove(); review(J);
      });
    }
    draw();
  }
  function cleanLine(x){
    var u = String(x.unit || 'ea').toLowerCase().trim(); if (UNITS.indexOf(u) < 0) u = /sq\.? ?f/.test(u) ? 'sq ft' : /lin|lf|ln/.test(u) ? 'ln ft' : /hour|hr/.test(u) ? 'hr' : 'ea';
    var li = { desc: String(x.desc || '').slice(0, 120).trim(), qty: r2(Math.max(0, num(x.qty)) || 1), unit: u, mat: r2(Math.max(0, num(x.mat))), lab: r2(Math.max(0, num(x.lab))), trade: String(x.trade || '').slice(0, 30), src: 'ai' };
    var b = bookFind(li.desc, li.unit); if (b) { li.mat = +b.mat || 0; li.lab = +b.lab || 0; li.src = 'book'; }
    li.price = r2(li.mat + li.lab); if (x.why) li.why = String(x.why).slice(0, 160);
    return li;
  }
  function review(J){
    var R = J.lines.filter(function(x){ return x && x.desc; }).map(function(x){ var li = cleanLine(x); li.on = true; return li; });
    var checks = (J.checks || []).filter(function(t){ return typeof t === 'string'; }).slice(0, 12);
    var o = sheet('AI estimate · ' + E(J.title || 'Draft'), '', function(ev, o){
      var it = ev.target.closest('[data-k]'), a = ev.target.closest('[data-a]');
      if (it) { var x = R[+it.getAttribute('data-k')]; x.on = !x.on; draw(); return; }
      if (a && a.getAttribute('data-a') === 'add') {
        var pick = R.filter(function(x){ return x.on; }); if (!pick.length) return;
        var L = window._estLineItems = (window._estLineItems || []).filter(function(li){ return !blank(li); });
        pick.forEach(function(x){ delete x.on; L.push(x); });
        var t = document.getElementById('est-title'); if (t && !t.value.trim() && J.title) t.value = String(J.title).slice(0, 80);
        if (!ST.scope && J.scope) ST.scope = String(J.scope).slice(0, 600);
        o.remove(); refresh(); say(pick.length + ' line' + (pick.length === 1 ? '' : 's') + ' added. Check the yellow AI prices');
      }
    });
    function draw(){
      var n = R.filter(function(x){ return x.on; }).length, tot = R.reduce(function(s, x){ return s + (x.on ? x.qty * x.price : 0); }, 0);
      body(o, (J.scope ? '<div style="font-size:13.5px;line-height:1.45;margin-bottom:6px">' + E(J.scope) + '</div>' : '')
        + '<div class="e80-note" style="margin:0 0 6px">Tick what to add. <span style="color:' + GREEN + ';font-weight:800">Green</span> = your price book. <span style="color:' + YEL + ';font-weight:800">Yellow</span> = AI price, check it.</div>'
        + R.map(function(x, k){ return '<div class="e80-ck' + (x.on ? ' on' : '') + '" data-k="' + k + '"><i>' + (x.on ? ic('check', 14, 3) : '') + '</i><div class="t"><b>' + E(x.desc) + '</b><small>' + x.qty + ' ' + E(x.unit) + ' · Mat ' + money(x.mat) + ' · Labor ' + money(x.lab) + '</small></div><div class="a" style="color:' + (x.src === 'book' ? GREEN : YEL) + '">' + money(x.qty * x.price) + '</div></div>'; }).join('')
        + (checks.length ? '<div class="e80-f"><span>Check on site</span></div><div style="font-size:13.5px;line-height:1.45">' + checks.map(function(t){ return '<div style="margin:4px 0">• ' + E(t) + '</div>'; }).join('') + '</div>' : '')
        + '<button type="button" class="e80-go" data-a="add" style="background:' + GREEN + '"' + (n ? '' : ' disabled') + '>' + ic('plus', 18, 2.6) + 'Add ' + n + ' line' + (n === 1 ? '' : 's') + ' · ' + money(tot) + ' cost</button>');
    }
    draw();
  }

  var UP_SYS = 'You help a general contractor (also a licensed plumber) offer honest add-ons on an estimate: upgrades or related work a homeowner would genuinely value or that prevents a likely problem (e.g. new shutoff valves while the vanity is out, GFCI where code needs it, moisture-resistant board, soft-close hardware). '
    + 'No padding and nothing already on the estimate. 3 to 6 items. Price each like the estimate: qty, unit (one of: ' + UNITS.join(', ') + '), mat and lab per unit in USD for the ZIP, no markup or tax. '
    + 'Reply with JSON only: {"addons":[{"desc":"","why":"one short sentence the client would understand","qty":1,"unit":"ea","mat":0,"lab":0}]}';
  function upsellSheet(){
    var L = (window._estLineItems || []).filter(function(li){ return !blank(li); });
    if (!L.length && !ST.scope) { say('Add some lines first'); return; }
    if (!aiReady()) return;
    var o = sheet('Suggested add-ons', '<div style="display:flex;align-items:center;gap:12px;padding:22px 4px;font-size:15px;font-weight:800;color:' + PUR + '"><span class="e80-spin"></span>AI is looking for add-ons…</div>');
    var title = (document.getElementById('est-title') || {}).value || '';
    window.bpAIAsk({ model: 'claude-sonnet-5-5', max: 2000, system: UP_SYS,
      content: [{ type: 'text', text: 'Job ZIP: ' + (S().zip || 'not given') + '. Estimate: ' + title + '\nScope: ' + (ST.scope || '(none)') + '\nLines already on it:\n' + L.map(function(li){ return '- ' + li.desc + ' (' + li.qty + ' ' + (li.unit || 'ea') + ')'; }).join('\n') + bookText() }] })
      .then(function(r){
        if (!document.body.contains(o)) return;
        var J = r && r.ok ? aiJSON(r.text) : null;
        if (!J || !Array.isArray(J.addons) || !J.addons.length) { o.remove(); say(r && !r.ok ? aiErr(r) : 'No add-ons found'); return; }
        var A = J.addons.filter(function(x){ return x && x.desc; }).map(function(x){ var li = cleanLine(x); li.on = true; return li; });
        var k = (calc([], ST.mk).k) || 1;
        function draw(){
          var n = A.filter(function(x){ return x.on; }).length;
          body(o, '<div class="e80-note" style="margin:0 0 6px">Client prices shown (your markup included). Tick the ones to offer.</div>'
            + A.map(function(x, i){ return '<div class="e80-ck' + (x.on ? ' on' : '') + '" data-k="' + i + '"><i>' + (x.on ? ic('check', 14, 3) : '') + '</i><div class="t"><b style="color:' + PUR + '">' + E(x.desc) + '</b><small>' + E(x.why || '') + '</small><small>' + x.qty + ' ' + E(x.unit) + ' · Mat ' + money(x.mat) + ' · Labor ' + money(x.lab) + '</small></div><div class="a">' + money(r2(x.qty * x.price * k)) + '</div></div>'; }).join('')
            + '<div class="e80-row"><button type="button" class="e80-go" data-a="tot" style="background:transparent;border:1.5px solid ' + GREEN + ';color:' + GREEN + '"' + (n ? '' : ' disabled') + '>Add to total</button>'
            + '<button type="button" class="e80-go" data-a="opt" style="background:' + PUR + '"' + (n ? '' : ' disabled') + '>Offer as options</button></div>'
            + '<div class="e80-note">Options show on the bid as upgrades the client can say yes to. They are not in the total.</div>');
        }
        o.addEventListener('click', function(ev){
          var it = ev.target.closest('[data-k]'), a = ev.target.closest('[data-a]');
          if (it) { var x = A[+it.getAttribute('data-k')]; x.on = !x.on; draw(); return; }
          if (!a) return; var mode = a.getAttribute('data-a'); if (mode !== 'tot' && mode !== 'opt') return;
          var pick = A.filter(function(x){ return x.on; }); if (!pick.length) return;
          var LL = window._estLineItems = (window._estLineItems || []).filter(function(li){ return !blank(li); });
          pick.forEach(function(x){ delete x.on; if (mode === 'opt') x.opt = true; LL.push(x); });
          o.remove(); refresh(); say(pick.length + (mode === 'opt' ? ' option' : ' line') + (pick.length === 1 ? '' : 's') + ' added');
        });
        draw();
      });
  }

  /* ══ 3. price book + bid settings ══════════════════════════════════════════════════════════════ */
  function bookSheet(tab){
    tab = tab || 'prices'; var Q = '';
    var o = sheet('Price book', '', function(ev, o){
      var a = ev.target.closest('[data-a]'), r = ev.target.closest('[data-pb]');
      if (r) return bookEntry(r.getAttribute('data-pb'), draw);
      if (!a) return; var k = a.getAttribute('data-a');
      if (k === 'tab') { tab = a.getAttribute('data-t'); draw(); }
      if (k === 'new') bookEntry(null, draw);
    });
    function draw(){
      var seg = '<div class="e80-seg"><button type="button" data-a="tab" data-t="prices" class="' + (tab === 'prices' ? 'on' : '') + '">Prices</button><button type="button" data-a="tab" data-t="bid" class="' + (tab === 'bid' ? 'on' : '') + '">Bid settings</button></div>';
      if (tab === 'bid') {
        var s = S(), f = function(l, k, t, m){ return '<label class="e80-f"><span>' + l + '</span><input data-s="' + k + '"' + (t ? ' type="' + t + '"' : '') + (m ? ' inputmode="' + m + '"' : '') + ' value="' + E(s[k] || '') + '"/></label>'; };
        body(o, seg + '<div class="e80-note" style="margin:4px 0 0">Defaults for new estimates. Each estimate can still change its own.</div>'
          + '<div class="e80-mk"><label>Overhead %<input data-s="oh" type="number" inputmode="decimal" value="' + E(s.oh) + '"/></label><label>Profit %<input data-s="pr" type="number" inputmode="decimal" value="' + E(s.pr) + '"/></label><label>Tax on mat. %<input data-s="tx" type="number" inputmode="decimal" value="' + E(s.tx) + '"/></label></div>'
          + f('Usual job ZIP', 'zip', '', 'numeric') + f('Your company name (on the bid)', 'company') + f('Name on texts and rent papers, if different', 'tradeName') + f('Address', 'address') + f('Phone', 'phone', 'tel', 'tel') + f('Email', 'email', 'email', 'email') + f('Bid good for (days)', 'validDays', 'number', 'numeric')
          + '<label class="e80-f"><span>Terms (printed on every bid)</span><textarea data-s="terms" rows="4">' + E(s.terms) + '</textarea></label>'
          + '<div class="e80-note">Saved as you type.</div>');
        return;
      }
      var all = live().filter(function(b){ return !Q || norm(b.desc).indexOf(norm(Q)) > -1; }).sort(function(a, b){ return String(a.desc).localeCompare(String(b.desc)); });
      body(o, seg
        + '<div style="display:flex;align-items:center;gap:8px;border-bottom:1.5px solid var(--border,#3a3a3c);margin:8px 0 4px;color:var(--muted,#8e8e93)">' + ic('search', 18) + '<input data-q value="' + E(Q) + '" placeholder="Search your prices" style="flex:1;min-width:0;padding:8px 0;border:none;background:transparent;color:var(--text,#f0f0f0);font:inherit;font-size:16px"/></div>'
        + (all.length ? all.map(function(b){ return '<div class="e80-li" data-pb="' + E(b.id) + '"><div class="t"><b>' + E(b.desc) + '</b><small>Mat ' + money(b.mat) + ' · Labor ' + money(b.lab) + ' per ' + E(b.unit || 'ea') + '</small></div><div class="a" style="color:' + GREEN + '">' + money((+b.mat || 0) + (+b.lab || 0)) + '</div></div>'; }).join('')
          : '<div class="e80-note" style="padding:10px 2px">' + (Q ? 'Nothing matches.' : 'Empty for now. Any price you type or change on an estimate is saved here when you save the estimate, and used first next time.') + '</div>')
        + '<button type="button" class="e80-go" data-a="new" style="background:' + GREEN + '">' + ic('plus', 18, 2.6) + 'Add a price</button>');
      var qi = o.querySelector('[data-q]'); qi.oninput = function(){ Q = qi.value; var p = qi.selectionStart; draw(); var n = o.querySelector('[data-q]'); n.focus(); try { n.setSelectionRange(p, p); } catch(e){} };
    }
    o.addEventListener('input', function(ev){
      var k = ev.target.getAttribute && ev.target.getAttribute('data-s'); if (!k) return;
      var s = S(); s[k] = /^(oh|pr|tx|validDays)$/.test(k) ? num(ev.target.value) : ev.target.value; s.updatedAt = iso(); clearTimeout(o.__t); o.__t = setTimeout(persist, 500);
    });
    draw();
  }
  function bookEntry(id, after){
    var b = id ? book().find(function(x){ return x.id === id; }) : null, W = b ? clone(b) : { desc: '', unit: 'ea', mat: 0, lab: 0 };
    var o = sheet(b ? 'Edit price' : 'Add a price', ''
      + '<label class="e80-f"><span>Item</span><input data-w="desc" value="' + E(W.desc) + '"/></label>'
      + '<div class="e80-f"><span>Units</span><button type="button" class="e80-pick" data-a="unit"><span data-unit>' + E(W.unit || 'ea') + '</span>' + ic('down', 16) + '</button></div>'
      + '<label class="e80-f"><span>Material $ each</span><input data-w="mat" type="number" inputmode="decimal" value="' + E(W.mat || '') + '"/></label>'
      + '<label class="e80-f"><span>Labor $ each</span><input data-w="lab" type="number" inputmode="decimal" value="' + E(W.lab || '') + '"/></label>'
      + '<div class="e80-row">' + (b ? '<button type="button" class="e80-go" data-a="del" style="background:transparent;border:1.5px solid ' + RED + ';color:' + RED + '">' + ic('trash') + 'Delete</button>' : '')
      + '<button type="button" class="e80-go" data-a="ok" style="background:' + GREEN + '">' + ic('check', 18, 2.6) + 'Save</button></div>',
      function(ev, o){
        var a = ev.target.closest('[data-a]'); if (!a) return; var k = a.getAttribute('data-a');
        if (k === 'unit') return unitSheet(W.unit, function(u){ W.unit = u; o.querySelector('[data-unit]').textContent = u; });
        if (k === 'del') { if (typeof bpRemoveFrom === 'function') bpRemoveFrom('priceBook', function(x){ return x.id !== b.id; }); else DB.priceBook = book().filter(function(x){ return x.id !== b.id; }); persist(); o.remove(); after(); return; }
        if (k === 'ok') {
          if (!String(W.desc).trim()) { say('Type the item'); return; }
          var t = iso();
          if (b) { b.desc = W.desc.trim(); b.unit = W.unit; b.mat = r2(W.mat); b.lab = r2(W.lab); b.updatedAt = t; }
          else book().push({ id: nid(), desc: W.desc.trim(), unit: W.unit, mat: r2(W.mat), lab: r2(W.lab), uses: 0, created: t, updatedAt: t });
          persist(); o.remove(); after();
        }
      });
    o.style.zIndex = 100006;
    o.addEventListener('input', function(ev){ var w = ev.target.getAttribute('data-w'); if (w) W[w] = w === 'desc' ? ev.target.value : num(ev.target.value); });
  }

  /* ══ 4. bid PDF ═════════════════════════════════════════════════════════════════════════════════ */
  var FONT = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif', W = 1275, H = 1650, M = 80;
  function Doc(title){
    var pages = [], c, g, y, self = {};
    function page(){ if (c) pages.push(c); c = document.createElement('canvas'); c.width = W; c.height = H; g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'top'; y = M;
      g.fillStyle = '#8e8e93'; g.font = '600 18px ' + FONT; g.fillText(title + ' · page ' + (pages.length + 1), M, H - 52); }
    function fit(s, font, w){ g.font = font; s = String(s == null ? '' : s); while (s.length > 1 && g.measureText(s).width > w) s = s.slice(0, -2) + '…'; return s; }
    self.need = function(h){ if (y + h > H - 100) page(); };
    self.text = function(s, font, color, x, w, right){ g.font = font; g.fillStyle = color || '#111'; var str = fit(s, font, w || (W - 2 * M)); if (right) { g.textAlign = 'right'; g.fillText(str, x, y); g.textAlign = 'left'; } else g.fillText(str, x == null ? M : x, y); };
    self.wrap = function(s, font, color, w, x){ g.font = font; var out = []; String(s || '').split('\n').forEach(function(par){ var line = ''; par.split(/\s+/).forEach(function(word){ var tr = line ? line + ' ' + word : word; if (g.measureText(tr).width > (w || W - 2 * M) && line) { out.push(line); line = word; } else line = tr; }); out.push(line); });
      out.forEach(function(l){ self.need(34); self.text(l, font, color, x, w); y += 32; }); };
    self.band = function(big, sub, right){ g.fillStyle = '#0b1f3a'; g.fillRect(0, 0, W, 210); y = 52; self.text(big, '800 50px ' + FONT, '#fff', M, W - 2 * M - 420); if (right) self.text(right, '800 34px ' + FONT, '#FFB340', W - M, 420, true); y += 66; self.text(sub, '500 26px ' + FONT, 'rgba(255,255,255,.85)'); y = 250; };
    self.head = function(s, color){ self.need(80); y += 14; self.text(String(s).toUpperCase(), '800 21px ' + FONT, color || '#0A84FF'); y += 32; g.fillStyle = '#e5e5ea'; g.fillRect(M, y, W - 2 * M, 2); y += 12; };
    self.kv = function(l, v, color, bold){ self.need(40); self.text(l, (bold ? '800 ' : '500 ') + '25px ' + FONT, '#333', M, W - 2 * M - 360); self.text(v, '800 25px ' + FONT, color || '#111', W - M, 360, true); y += 38; };
    self.cols = function(cells, xs, font, color, rightFrom){ self.need(36); cells.forEach(function(s, i){ var x = xs[i], w = (xs[i + 1] || W - M) - x - 14, r = i >= rightFrom; self.text(s, font, (typeof color === 'function' ? color(i) : color) || '#111', r ? (xs[i + 1] || W - M) - 6 : x, w, r); }); y += 34; };
    self.rule = function(){ g.fillStyle = '#e5e5ea'; g.fillRect(M, y - 4, W - 2 * M, 1); };
    self.box = function(label, value, color){ self.need(130); g.fillStyle = '#f2f2f7'; g.fillRect(M, y, W - 2 * M, 112); g.fillStyle = '#8e8e93'; g.font = '700 21px ' + FONT; g.fillText(label.toUpperCase(), M + 26, y + 20); g.fillStyle = color || '#111'; g.font = '800 46px ' + FONT; g.fillText(value, M + 26, y + 50); y += 132; };
    self.sign = function(labels){ self.need(150); y += 70; var w = (W - 2 * M - 60) / 2; labels.forEach(function(l, i){ var x = M + i * (w + 60); g.fillStyle = '#111'; g.fillRect(x, y, w, 2); g.fillStyle = '#555'; g.font = '600 20px ' + FONT; g.fillText(l, x, y + 10); }); y += 60; };
    self.gap = function(n){ y += n; };
    self.done = function(){ if (c) pages.push(c); c = null;
      var imgs = [], list = pages.map(function(cv){ var u = cv.toDataURL('image/jpeg', 0.86), b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); imgs.push(u); return { w: cv.width, h: cv.height, bytes: a }; });
      pages.forEach(function(cv){ cv.width = cv.height = 0; });
      return { blob: pdfBlob(list, title), pages: list.length, imgs: imgs }; };
    page(); return self;
  }
  function pdfBlob(pages, title){
    if (typeof makePdf === 'function') { try { return makePdf(pages, title); } catch(e){} }
    var chunks = [], pos = 0, offs = [];
    function put(x){ if (typeof x === 'string') { var a = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) a[i] = x.charCodeAt(i) & 255; x = a; } chunks.push(x); pos += x.length; }
    function begin(n){ offs[n] = pos; put(n + ' 0 obj\n'); }
    var n = pages.length, kids = []; put('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); begin(1); put('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
    for (var i = 0; i < n; i++) kids.push((3 + i * 3) + ' 0 R');
    begin(2); put('<< /Type /Pages /Kids [' + kids.join(' ') + '] /Count ' + n + ' >>\nendobj\n');
    pages.forEach(function(p, i){ var pg = 3 + i * 3; begin(pg); put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /XObject << /Im0 ' + (pg + 2) + ' 0 R >> >> /Contents ' + (pg + 1) + ' 0 R >>\nendobj\n');
      var cs = 'q 612 0 0 792 0 0 cm /Im0 Do Q'; begin(pg + 1); put('<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream\nendobj\n');
      begin(pg + 2); put('<< /Type /XObject /Subtype /Image /Width ' + p.w + ' /Height ' + p.h + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + p.bytes.length + ' >>\nstream\n'); put(p.bytes); put('\nendstream\nendobj\n'); });
    var total = 3 + n * 3, xr = pos, tbl = 'xref\n0 ' + total + '\n0000000000 65535 f \n'; for (var k = 1; k < total; k++) tbl += ('0000000000' + offs[k]).slice(-10) + ' 00000 n \n';
    put(tbl + 'trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xr + '\n%%EOF\n'); return new Blob(chunks, { type: 'application/pdf' });
  }
  var COMBO = { fg: 'Fast + Good (costs more)', gc: 'Good + Cheap (takes longer)', fc: 'Fast + Cheap (basic finishes)' };
  function estNum(e){
    if (!e.num) { var mx = (DB.estimates || []).reduce(function(m, x){ return Math.max(m, +x.num || 0); }, 1000); e.num = mx + 1; e.updatedAt = iso(); persist(); }
    return 'E-' + e.num;
  }
  function bidPdf(e){
    var s = S(), R = calc(e.lineItems, e.markup), n = estNum(e), D = Doc('Estimate ' + n);
    if (!String(s.company || '').trim()) say('Add your company name in the estimate settings so it prints on the bid');
    var good = new Date(Date.now() + (+s.validDays || 30) * 864e5);
    D.band('Estimate', [s.company, dayTxt()].filter(Boolean).join('  ·  '), money(R.total));
    if (s.address || s.phone || s.email) { D.text([s.address, s.phone, s.email].filter(Boolean).join('  ·  '), '500 22px ' + FONT, '#555'); D.gap(46); }
    D.kv('Prepared for', e.client || '—'); if (e.clientEmail) D.kv('Email', e.clientEmail);
    D.kv('Project', e.title || ''); D.kv('Estimate #', n); D.kv('Date', dayTxt()); D.kv('Good until', dayTxt(good));
    if (e.scope) { D.head('Scope of work'); D.wrap(e.scope, '500 24px ' + FONT, '#222'); }
    D.head('Work');
    var xs = [M, W - M - 420, W - M - 300, W - M - 190];
    D.cols(['Item', 'Qty', 'Unit', 'Amount'], xs, '800 20px ' + FONT, '#8e8e93', 3);
    (e.lineItems || []).forEach(function(li){ if (blank(li) || li.opt) return; D.cols([li.desc || 'Item', String(+li.qty || 0), li.unit || 'ea', money(r2((+li.qty || 0) * (+li.price || 0) * R.k))], xs, '500 23px ' + FONT, '#222', 3); D.rule(); });
    D.gap(8);
    D.kv('Subtotal', money(R.sell));
    if (R.tax) D.kv('Sales tax on materials (' + pct(R.mk.tx) + ')', money(R.tax));
    D.box('Total', money(R.total), '#0b1f3a');
    var opts = (e.lineItems || []).filter(function(li){ return !blank(li) && li.opt; });
    if (opts.length) {
      D.head('Optional upgrades — not in the total', '#8944AB');
      opts.forEach(function(li){ D.cols([li.desc || 'Option', String(+li.qty || 0), li.unit || 'ea', money(r2((+li.qty || 0) * (+li.price || 0) * R.k))], xs, '500 23px ' + FONT, '#222', 3); if (li.why) { D.wrap(li.why, '500 20px ' + FONT, '#777', W - 2 * M - 440); } D.rule(); });
      D.wrap('Initial any upgrade you want added: ______', '600 21px ' + FONT, '#8944AB');
    }
    var po = e.pickOptions || {}, pk = Object.keys(COMBO).filter(function(k){ return po[k] && +po[k].price; });
    if (pk.length) {
      D.head('Your options — pick 2 of fast, good, cheap');
      pk.forEach(function(k){ D.kv(COMBO[k] + (po[k].days ? ', about ' + po[k].days + ' days' : ''), money(po[k].price), (e.pick || []).length === 2 && window.bspEstChoice && (window.bspEstChoice(e) || {}).key === k ? '#1f9d48' : null); });
      if (window.BSP_PICK_LINE) D.wrap(window.BSP_PICK_LINE, '500 20px ' + FONT, '#777');
    }
    if (e.notes) { D.head('Notes'); D.wrap(e.notes, '500 23px ' + FONT, '#222'); }
    if (s.terms) { D.head('Terms'); D.wrap(String(s.terms).replace(/\b30 days\b/, (+s.validDays || 30) + ' days'), '500 21px ' + FONT, '#333'); }
    D.head('Acceptance');
    D.wrap('Signing below accepts this estimate and its terms.', '500 21px ' + FONT, '#555');
    D.sign(['Client signature · date', (s.company || 'Contractor') + ' · date']);
    var r = D.done(); r.name = ('Estimate ' + n + ' ' + (e.title || '') + ' ' + (e.client || '')).replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf';
    return r;
  }
  function shareBid(e, doc){
    var file = null; try { file = new File([doc.blob], doc.name, { type: 'application/pdf' }); } catch(x){}
    var can = !!(file && navigator.canShare && navigator.share && (function(){ try { return navigator.canShare({ files: [file] }); } catch(x){ return false; } })());
    var subj = 'Estimate: ' + (e.title || '') + ' – ' + money(calc(e.lineItems, e.markup).total), s = S();
    var bodyTxt = 'Hi' + (e.client ? ' ' + String(e.client).split(' ')[0] : '') + ',\n\nAttached is the estimate for ' + (e.title || 'the work') + '. Sign the last page and send it back, or reply with any questions.\n\nThanks,\n' + (s.company || '');
    function sent(){ if ((e.status || 'Draft') === 'Draft') { e.status = 'Sent'; e.updatedAt = iso(); persist(); rerenderLists(); } }
    if (can) {
      try { if (e.clientEmail && navigator.clipboard) navigator.clipboard.writeText(e.clientEmail).catch(function(){}); } catch(x){}
      navigator.share({ files: [file], title: subj, text: bodyTxt }).then(sent).catch(function(){});
      if (e.clientEmail) say('Client email copied — paste it in To');
      return;
    }
    var url = URL.createObjectURL(doc.blob), a = document.createElement('a'); a.href = url; a.download = doc.name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ location.href = 'mailto:' + encodeURIComponent(e.clientEmail || '') + '?subject=' + encodeURIComponent(subj) + '&body=' + encodeURIComponent(bodyTxt + '\n\n(PDF attached: ' + doc.name + ')'); sent(); }, 400);
  }
  function openBid(id){
    var e = est(id); if (!e) return;
    if (!(e.lineItems || []).some(function(li){ return !blank(li); })) { say('Add lines to the estimate first'); return; }
    var doc = bidPdf(e);
    if (typeof window.bpPdfReader !== 'function') return shareBid(e, doc);
    var acts = [];
    acts.push({ label: e.clientEmail ? 'Email to ' + e.clientEmail : 'Send — Mail, Messages…', primary: true, run: function(){ shareBid(e, doc); } });
    acts.push({ label: 'Share / Save', run: function(){ var f = null; try { f = new File([doc.blob], doc.name, { type: 'application/pdf' }); } catch(x){}
      if (f && navigator.share) navigator.share({ files: [f], title: doc.name }).catch(function(){}); else { var a = document.createElement('a'); a.href = URL.createObjectURL(doc.blob); a.download = doc.name; document.body.appendChild(a); a.click(); a.remove(); } } });
    window.bpPdfReader({ name: doc.name.replace(/\.pdf$/i, ''), sub: (e.status || 'Draft') + ' · ' + money(calc(e.lineItems, e.markup).total), imgs: doc.imgs, blob: doc.blob, actions: acts });
  }
  window.bspOpenBid = openBid;
  function wrapEmail(name){
    var f = window[name]; if (typeof f !== 'function' || f.__v6980) return;
    window[name] = function(id){
      var e = est(id);
      if (e && (e.markup || (e.lineItems || []).some(function(li){ return li && (li.mat != null || li.lab != null); }))) return openBid(id);
      return f.apply(this, arguments);
    };
    window[name].__v6980 = 1;
  }

  /* ══ 5. invoice from an accepted estimate ═══════════════════════════════════════════════════════ */
  function invoiceSheet(id){
    var e = est(id); if (!e) return;
    if (!e.convertedJobId || !job(e.convertedJobId)) { say('Convert it to a job first, then invoice'); return; }
    var T = calc(e.lineItems, e.markup).total, ch = window.bspEstChoice ? window.bspEstChoice(e) : null; if (ch && ch.price) T = r2(ch.price);
    var done = (DB.invoices || []).filter(function(v){ return v && !v.deleted && v.estimateId === e.id; }), billed = r2(done.reduce(function(s, v){ return s + (+v.amount || 0); }, 0)), left = r2(T - billed);
    var opt = function(l, amt, sub){ return '<button type="button" class="e80-ck" data-amt="' + amt + '" data-l="' + E(l) + '" style="width:100%;background:transparent;border:none;border-bottom:1px solid var(--border,#2a2a2a);color:inherit;font:inherit;text-align:left"><div class="t"><b>' + E(l) + '</b><small>' + E(sub) + '</small></div><div class="a" style="color:' + ORG + '">' + money(amt) + '</div></button>'; };
    var o = sheet('Invoice · ' + E(e.title || 'Estimate'),
      '<div class="e80-tot"><div><span>Contract</span><span>' + money(T) + '</span></div><div><span>Already invoiced from this estimate</span><span>' + money(billed) + '</span></div><div class="big"><span>Left to invoice</span><span style="color:' + ORG + '">' + money(left) + '</span></div></div>'
      + (done.length ? '<div class="e80-note" style="margin:0 0 6px">' + done.map(function(v){ return E(v.desc) + ' · ' + money(v.amount) + ' · ' + E(v.status || ''); }).join('<br>') + '</div>' : '')
      + (left > 0 ? (billed ? opt('Balance', left, 'Everything left') : opt('Full amount', T, 'The whole contract') + opt('50% deposit', r2(T * 0.5), 'Half to start') + opt('One-third deposit', r2(T / 3), 'Then two more payments'))
          + '<label class="e80-f"><span>Or type an amount</span><input data-c type="number" inputmode="decimal" placeholder="0.00"/></label>'
          + '<button type="button" class="e80-go" data-a="custom" style="background:' + ORG + '">' + ic('inv', 18) + 'Make invoice</button>'
        : '<div class="e80-note">This estimate is fully invoiced.</div>'),
      function(ev, o){
        var b = ev.target.closest('[data-amt]'), a = ev.target.closest('[data-a]');
        if (b) return make(num(b.getAttribute('data-amt')), b.getAttribute('data-l'));
        if (a && a.getAttribute('data-a') === 'custom') { var v = num((o.querySelector('[data-c]') || {}).value); if (!(v > 0)) { say('Type an amount'); return; } make(v, 'Progress payment'); }
        function make(amt, label){
          if (amt > left + 0.004 && !confirm('That is more than what\'s left (' + money(left) + '). Make it anyway?')) return;
          DB.invoices = DB.invoices || [];
          var t = iso(), desc = (label === 'Full amount' ? '' : label + ' — ') + (e.title || 'Estimate') + ' (' + estNum(e) + ')';
          DB.invoices.push({ id: nid(), desc: desc, jobId: e.convertedJobId, amount: r2(amt), date: ymd(), status: 'Draft', notes: 'From estimate ' + estNum(e) + '. Contract ' + money(T) + '.', estimateId: e.id, created: t, updatedAt: t });
          persist(); o.remove(); rerenderLists();
          try { if (!MAC && typeof renderFinance === 'function') renderFinance(); } catch(x){}
          say('Invoice saved · ' + money(amt) + ' · in Finance');
        }
      });
  }
  window.bspEstInvoice = invoiceSheet;

  /* ══ 6. buttons on each estimate (field cards + Mac table) ══════════════════════════════════════ */
  function rerenderLists(){ try { if (MAC) { if (typeof renderDesktopEstimates === 'function') renderDesktopEstimates(); } else if (typeof renderEstimates === 'function') renderEstimates(); } catch(e){} }
  function decorate(){
    var sel = MAC ? 'button[onclick^="openEditEstimateDesktop(\'"]' : '#estimates-list button[onclick^="openEditEstimate(\'"]';
    Array.prototype.forEach.call(document.querySelectorAll(sel), function(btn){
      var m = /\('([^']+)'\)/.exec(btn.getAttribute('onclick') || ''); if (!m) return; var e = est(m[1]); if (!e) return;
      var host = MAC ? btn.parentNode : btn.parentNode.parentNode;
      if (!host || host.querySelector('[data-e80="' + e.id + '"]')) return;
      var inv = !!e.convertedJobId;
      if (MAC) {
        var span = document.createElement('span'); span.setAttribute('data-e80', e.id);
        span.innerHTML = '<button class="btn btn-ghost" data-e80b="bid" style="font-size:12px;padding:6px 10px;margin-right:4px;color:' + BLUE + '">' + ic('doc', 14) + ' Bid PDF</button>'
          + (inv ? '<button class="btn btn-ghost" data-e80b="inv" style="font-size:12px;padding:6px 10px;margin-right:4px;color:' + ORG + '">' + ic('inv', 14) + ' Invoice</button>' : '');
        btn.parentNode.insertBefore(span, btn.nextSibling);
      } else {
        var row = document.createElement('div'); row.className = 'e80-cardrow'; row.setAttribute('data-e80', e.id);
        row.innerHTML = '<button type="button" data-e80b="bid" style="color:' + BLUE + '">' + ic('doc', 16) + 'Bid PDF</button>'
          + (inv ? '<button type="button" data-e80b="inv" style="color:' + ORG + '">' + ic('inv', 16) + 'Invoice</button>' : '');
        host.appendChild(row);
      }
    });
  }
  document.addEventListener('click', function(ev){
    var b = ev.target.closest && ev.target.closest('[data-e80b]'); if (!b) return;
    var host = b.closest('[data-e80]'); if (!host) return; ev.stopPropagation();
    var id = host.getAttribute('data-e80');
    if (b.getAttribute('data-e80b') === 'bid') openBid(id); else invoiceSheet(id);
  }, true);
  function wrapRender(name){
    var f = window[name]; if (typeof f !== 'function' || f.__v6980) return;
    window[name] = function(){ var r = f.apply(this, arguments); try { decorate(); } catch(e){} return r; };
    window[name].__v6980 = 1;
  }

  /* ── install ── */
  function install(){
    if (MAC) { wrapBuild('buildEstimateModalDesktop'); wrapSave('saveEstimateModalDesktop', 'renderDesktopEstimates'); wrapEmail('emailEstimateDesktop'); wrapRender('renderDesktopEstimates'); }
    else { wrapBuild('buildEstimateModal'); wrapSave('saveEstimateModal', 'renderEstimates'); wrapEmail('emailEstimate'); wrapRender('renderEstimates'); }
    try { decorate(); } catch(e){}
  }
  install();
  /* later blocks may re-wrap these; check again once the page has settled */
  setTimeout(install, 0); window.addEventListener('load', function(){ setTimeout(install, 50); });

  console.log('[BP] v6.9.80 — cost estimator: photo → estimate, material/labor, markups, price book, add-ons, bid PDF, invoice');
})();
</script>
