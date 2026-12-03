<script id="v6949">
/* ══ v6.9.49 — PROPERTY SCOUT: checklist for properties Stan is thinking of buying ══════════════
   Stan (Dec 3, 2026): "Build an app to do a checklist for prospective property purchases. Count
   bathrooms, bedrooms, hallways, basements, electrical, gas, structural, cleanliness, price and comps
   for property and integrates Builderspro" + "I want to be able to take links from Zillow".
   He chose: inside BuildersPro (same login, same sync), not a separate app.
   Model — one new collection DB.prospects; it syncs like every other collection (iCloud file + Supabase).
   • Paste a Zillow link → address, city, state, zip filled from the link; the link is kept to reopen.
   • Counts: bedrooms, full / half baths, hallways, basement (None / Unfinished / Partial / Finished).
   • Checks: Electrical, Gas, Plumbing, Structural, Cleanliness — Good / Fair / Bad + note + photos.
   • Price: asking, my offer, repairs. Comps: paste Zillow links or type them; value from comps.
   • "Bought it → make a Job": job + spaces from the counts + punch items from every Fair / Bad check.
   Colors keep his meanings: green = good, yellow = fair / pending, red = bad / open, orange = money,
   blue = links and actions. Same block in the iPhone field app and the Command Center. ═══════════ */
(function(){
  'use strict';
  if (window.__bp6949) return; window.__bp6949 = 1;
  var MAC = !document.getElementById('s-home');
  if (window.BP_COLLECTIONS && BP_COLLECTIONS.indexOf('prospects') < 0) BP_COLLECTIONS.push('prospects');
  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function nid(){ try { if (typeof uid === 'function') return uid(); } catch(e){} return 'pb' + Date.now() + '_' + Math.random().toString(36).slice(2,7); }
  function iso(){ return new Date().toISOString(); }
  function persist(){ try { if (typeof bpSave === 'function') bpSave(); else if (MAC) saveDB(); else save(); } catch(e){ try { saveDB(); } catch(e2){ try { save(); } catch(e3){} } } }
  function money(n){ return '$' + (Math.round((+n || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function num(v){ var n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; }
  function list(){ if (!Array.isArray(DB.prospects)) DB.prospects = []; return DB.prospects; }
  function get(i){ return list().find(function(p){ return p && p.id === i; }); }
  function touch(p){ p.updatedAt = iso(); persist(); }

  /* ── Zillow link → address ── e.g. https://www.zillow.com/homedetails/1536-N-Peach-St-Philadelphia-PA-19131/10181231_zpid/ */
  var ST = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
  var SUF = ['St','Ave','Rd','Dr','Ln','Blvd','Ct','Pl','Way','Ter','Cir','Pkwy','Hwy','Sq','Trl','Aly','Row','Walk','Street','Avenue','Road','Drive','Lane','Court','Place','Terrace'];
  function parseRedfin(url){
    /* v6.9.50: https://www.redfin.com/PA/Philadelphia/5163-Funston-St-19139/home/39245169 — short redf.in links can't be opened from here, so they keep the link only */
    var m = url.match(/redfin\.com\/([A-Z]{2})\/([^\/]+)\/([^\/?#]+)\/(?:unit-[^\/]+\/)?home\/(\d+)/i);
    if (!m) return null;
    var w = decodeURIComponent(m[3]).split('-'), zip = /^\d{5}$/.test(w[w.length - 1]) ? w.pop() : '';
    return { link: url.split('?')[0], zpid: 'rf' + m[4], address: w.join(' '), city: decodeURIComponent(m[2]).replace(/-/g, ' '), state: m[1].toUpperCase(), zip: zip };
  }
  /* v6.9.51: Realtor.com, Trulia, Homes.com, Compass slugs, and "123 Main St, City, ST 12345" page titles */
  function cap(w){ return /^[nsew]$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); }
  function fromSlug(slug, link, idv){
    var parts = decodeURIComponent(slug).split(/[-_]+/).filter(Boolean);
    if (parts.length && /^m?\d[\d-]*$/i.test(parts[parts.length - 1]) && !/^\d{5}$/.test(parts[parts.length - 1])) parts.pop();
    var r = slugParts(parts); if (!r) return null; r.link = link; r.zpid = idv || ''; return r;
  }
  function slugParts(parts){
    var zip = '', state = '', i = parts.length;
    if (/^\d{5}$/.test(parts[i - 1] || '')) { zip = parts[--i]; }
    if (ST.indexOf(String(parts[i - 1] || '').toUpperCase()) > -1) { state = parts[--i].toUpperCase(); }
    if (!state) return null;
    var rest = parts.slice(0, i), cut = -1;
    rest.forEach(function(w, k){ if (k > 0 && SUF.some(function(x){ return x.toLowerCase() === w.toLowerCase(); })) cut = k; });
    if (cut < 0) cut = Math.max(0, rest.length - 2);
    var unit = '', after = rest.slice(cut + 1);
    if (after.length && /^(apt|unit|#|ste)$/i.test(after[0])) { unit = after.slice(0, 2).join(' '); after = after.slice(2); }
    var lower = rest.join('') === rest.join('').toLowerCase(), fix = function(a){ return lower ? a.map(cap) : a; };
    return { address: fix(rest.slice(0, cut + 1)).join(' ').replace(/\bStreet$/i, 'St').replace(/\bAvenue$/i, 'Ave') + (unit ? ' ' + unit : ''), city: fix(after).join(' '), state: state, zip: zip };
  }
  function parseOther(url){
    var m, link = url.split('?')[0];
    if ((m = url.match(/realtor\.com\/realestateandhomes-detail\/([^\/?#]+)/i))) {
      var p = decodeURIComponent(m[1]).split('_');   // 5163-Funston-St_Philadelphia_PA_19139_M41234-56789
      if (p.length >= 4) return { link: link, zpid: (p[4] || ''), address: p[0].replace(/-/g, ' '), city: p[1].replace(/-/g, ' '), state: String(p[2]).toUpperCase(), zip: /^\d{5}$/.test(p[3]) ? p[3] : '' };
    }
    if ((m = url.match(/trulia\.com\/(?:home|p\/[a-z]{2}\/[^\/]+)\/([^\/?#]+)/i))) return fromSlug(m[1], link);
    if ((m = url.match(/homes\.com\/property\/([^\/?#]+)/i))) return fromSlug(m[1], link);
    if ((m = url.match(/compass\.com\/(?:listing|homedetails)\/([^\/?#]+)/i))) return fromSlug(m[1], link);
    return null;
  }
  function fromTitle(t){
    var m = String(t || '').match(/(\d+[^,|]*?),\s*([^,|]+?),\s*([A-Z]{2})\s*(\d{5})?/);
    if (!m) return null;
    var ad = m[1].trim(), ix = -1, re = /\b\d{1,6}\s+[A-Za-z]/g, mm; while ((mm = re.exec(ad))) ix = mm.index;   /* "1,200 sq ft home at 5163 Funston St" → "5163 Funston St" */
    if (ix > 0) ad = ad.slice(ix);
    return { address: ad, city: m[2].trim(), state: m[3], zip: m[4] || '' };
  }
  var SHORT = /(redf\.in|rdc\.link|app\.link|page\.link)\//i, ANY = /(redf\.in|redfin\.com|zillow\.com|realtor\.com|rdc\.link|app\.link|page\.link|trulia\.com|homes\.com|compass\.com|movoto\.com|har\.com)/i;
  function parseZillow(url){
    url = String(url || '').trim();
    var m = url.match(/zillow\.com\/(?:homedetails|homes|b)\/([^\/?#]+)/i);
    if (!m) { var o = parseOther(url); if (o) return o; var rf = parseRedfin(url); if (rf) return rf; return ANY.test(url) ? { link: url.split('?')[0], zpid: '', address: '', city: '', state: '', zip: '' } : null; }
    var parts = decodeURIComponent(m[1]).replace(/_rb$/i, '').split('-').filter(Boolean);
    var zpid = (url.match(/(\d+)_zpid/) || [])[1] || '';
    var zip = '', state = '', i = parts.length;
    if (/^\d{5}$/.test(parts[i - 1] || '')) { zip = parts[--i]; }
    if (ST.indexOf(String(parts[i - 1] || '').toUpperCase()) > -1) { state = parts[--i].toUpperCase(); }
    var rest = parts.slice(0, i), cut = -1;
    rest.forEach(function(w, k){ if (k > 0 && SUF.some(function(s){ return s.toLowerCase() === w.toLowerCase(); })) cut = k; });
    if (cut < 0) cut = Math.max(0, rest.length - 2);
    var unit = '';
    var after = rest.slice(cut + 1);
    if (after.length && /^(apt|unit|#|ste)$/i.test(after[0])) { unit = after.slice(0, 2).join(' '); after = after.slice(2); }
    return { link: url.split('?')[0], zpid: zpid, address: rest.slice(0, cut + 1).join(' ') + (unit ? ' ' + unit : ''), city: after.join(' '), state: state, zip: zip };
  }
  window.bpScoutParseZillow = parseZillow;
  /* short share links (redf.in, Realtor.com / Zillow app links) are opened by a small Supabase function, because the browser itself can't follow them */
  var RESOLVE = 'https://ilhzkibhgqbrjuecgycb.supabase.co/functions/v1/listing-link';
  function resolve(url){
    return fetch(RESOLVE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: url }) })
      .then(function(r){ return r.json(); })
      .then(function(j){
        var z = j && j.final ? parseZillow(j.final) : null;
        if (!z || !z.address) { var t = fromTitle(j && (j.ogTitle || j.title)); if (t) z = { link: (j.final || url).split('?')[0], zpid: '', address: t.address, city: t.city, state: t.state, zip: t.zip }; }
        if (z && j && j.price) z.price = j.price;
        return z;
      }).catch(function(){ return null; });
  }
  window.bpScoutResolve = resolve;
  function needsResolve(z, raw){ return !z || !z.address || SHORT.test(String(raw || '')); }
  function zillowFor(p){ return p.zillow || ('https://www.zillow.com/homes/' + encodeURIComponent([p.address, p.city, p.state, p.zip].filter(Boolean).join(' ')).replace(/%20/g, '-') + '_rb/'); }
  function compsSearch(p){ return 'https://www.google.com/search?q=' + encodeURIComponent('recently sold homes near ' + [p.address, p.city, p.state, p.zip].filter(Boolean).join(' ')); }

  /* ── checks & math ── */
  var CHECKS = [ ['electrical','Electrical','Electrical'], ['gas','Gas','Plumbing'], ['plumbing','Plumbing','Plumbing'], ['structural','Structural','Carpentry'], ['cleanliness','Cleanliness','General'] ];
  var RATE = { good: ['Good','#30D158'], fair: ['Fair','#FFD60A'], bad: ['Bad','#FF453A'] };
  var STATUS = { Looking: '#0A84FF', Offer: '#FFD60A', Bought: '#30D158', Passed: '#8E8E93' };
  var BASE = ['None','Unfinished','Partial','Finished'];
  function chk(p, k){ p.checks = p.checks || {}; return p.checks[k] = p.checks[k] || { r: '', note: '', photos: [] }; }
  function tally(p){ var t = { good: 0, fair: 0, bad: 0, open: 0 }; CHECKS.forEach(function(c){ var r = chk(p, c[0]).r; if (t[r] != null) t[r]++; else t.open++; }); return t; }
  function compVal(p){
    var cs = (p.comps || []).filter(function(c){ return num(c.price) > 0; });
    if (!cs.length) return null;
    var avg = cs.reduce(function(s, c){ return s + num(c.price); }, 0) / cs.length;
    var per = cs.filter(function(c){ return num(c.sqft) > 0; });
    var ppsf = per.length ? per.reduce(function(s, c){ return s + num(c.price) / num(c.sqft); }, 0) / per.length : 0;
    var value = (ppsf && num(p.sqft)) ? ppsf * num(p.sqft) : avg;
    return { n: cs.length, avg: avg, ppsf: ppsf, value: value };
  }
  function deal(p){ var v = compVal(p); if (!v) return null; var buy = num(p.offer) || num(p.asking); return v.value - buy - num(p.repairs); }

  /* ── icons (line only) ── */
  function svg(d, s){ return '<svg viewBox="0 0 24 24" style="width:' + (s || 22) + 'px;height:' + (s || 22) + 'px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0">' + d + '</svg>'; }
  var I = {
    scout: '<path d="M3 11l8-6.5 8 6.5"/><path d="M5 9.5V19h6"/><circle cx="16.5" cy="16.5" r="3.5"/><path d="M19 19l2.5 2.5"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.2 1.2"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.2-1.2"/>',
    open: '<path d="M14 4h6v6M20 4l-8 8"/><path d="M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    cam: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13.5" r="3.5"/>',
    trash: '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/>', job: '<rect x="2.5" y="7" width="19" height="13" rx="2"/><path d="M8 7V5a2 2 0 012-2h4a2 2 0 012 2v2"/>',
    paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V2.5h6V4M9 10h6M9 14h6"/>'
  };

  /* ── styles (same look as Rentals) ── */
  var CSS = document.createElement('style'); CSS.id = 'bp-v6949-css';
  CSS.textContent =
    '#bp-scout{position:fixed;inset:0;z-index:2147480000;background:var(--bg,#000);color:var(--text,#f0f0f0);display:flex;flex-direction:column;font-family:inherit}'
  + '#bp-scout .sc-top{display:flex;align-items:center;gap:8px;padding:calc(10px + env(safe-area-inset-top,0px)) 12px 10px;border-bottom:1px solid var(--border,#2a2a2a);background:var(--card,#1c1c1e)}'
  + '#bp-scout .sc-top b{flex:1;font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.sc-ib{width:42px;height:42px;border-radius:21px;border:none;background:var(--card2,#2c2c2e);color:var(--text,#fff);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}'
  + '#bp-scout .sc-body{flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:12px 12px calc(28px + env(safe-area-inset-bottom,0px));width:100%;max-width:760px;margin:0 auto;box-sizing:border-box}'
  + '.sc-card{background:var(--card,#1c1c1e);border-radius:16px;margin-bottom:12px;overflow:hidden}'
  + '.sc-h{font-size:12px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#8e8e93);padding:12px 14px 6px}'
  + '.sc-row{display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--border,#2a2a2a);min-height:30px}'
  + '.sc-row:first-of-type{border-top:none}.sc-row label{flex:1;font-weight:700;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.sc-in{background:transparent;border:none;color:var(--text,#fff);font:inherit;font-size:15px;font-weight:700;text-align:right;outline:none;width:140px;min-width:0}'
  + '.sc-in.full{width:100%;text-align:left}.sc-ta{width:100%;box-sizing:border-box;background:var(--card2,#2c2c2e);border:none;border-radius:10px;color:var(--text,#fff);font:inherit;font-size:14px;padding:8px 10px;min-height:38px;resize:vertical;outline:none}'
  + '.sc-step{display:flex;align-items:center;gap:6px}.sc-step b{min-width:26px;text-align:center;font-size:17px;font-weight:900}'
  + '.sc-sb{width:34px;height:34px;border-radius:17px;border:none;background:var(--card2,#2c2c2e);color:var(--text,#fff);display:flex;align-items:center;justify-content:center;cursor:pointer}'
  + '.sc-chips{display:flex;gap:6px;flex-wrap:wrap}.sc-chip{border:1.5px solid var(--border,#3a3a3c);background:transparent;color:var(--text,#fff);border-radius:16px;padding:6px 11px;font:inherit;font-size:13px;font-weight:800;cursor:pointer;white-space:nowrap}'
  + '.sc-chip.on{color:#000}'
  + '.sc-btn{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;padding:13px;border:none;border-radius:13px;font:inherit;font-size:15px;font-weight:900;cursor:pointer;background:#0A84FF;color:#fff;margin-top:8px}'
  + '.sc-btn.green{background:#30D158;color:#000}.sc-btn.ghost{background:var(--card2,#2c2c2e);color:#0A84FF}.sc-btn.red{background:transparent;color:#FF453A}'
  + '.sc-item{display:flex;align-items:center;gap:10px;padding:12px 14px;border-top:1px solid var(--border,#2a2a2a);cursor:pointer}.sc-item:first-child{border-top:none}'
  + '.sc-item .t{flex:1;min-width:0;overflow:hidden}.sc-item .t > b{display:block!important;white-space:nowrap!important;font-size:16px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.sc-item .t span{display:block!important;white-space:nowrap!important;font-size:12.5px;font-weight:700;color:var(--muted,#8e8e93);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
  + '.sc-dot{width:9px;height:9px;border-radius:5px;display:inline-block}.sc-pill{font-size:11.5px;font-weight:900;padding:3px 8px;border-radius:10px;color:#000;white-space:nowrap}'
  + '.sc-sum{display:flex;gap:8px;margin-bottom:12px}.sc-sum div{flex:1;background:var(--card,#1c1c1e);border-radius:14px;padding:10px 12px;min-width:0}'
  + '.sc-sum b{display:block;font-size:14.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sc-sum span{font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.05em;color:var(--muted,#8e8e93);white-space:nowrap}'
  + '.sc-ph{display:flex;gap:6px;flex-wrap:wrap;padding:0 14px 10px}.sc-ph img{width:58px;height:58px;object-fit:cover;border-radius:9px}'
  + '.sc-chk{padding:10px 14px;border-top:1px solid var(--border,#2a2a2a)}.sc-chk:first-of-type{border-top:none}.sc-chk .hd{display:flex;align-items:center;gap:8px;margin-bottom:8px}.sc-chk .hd b{flex:1;font-size:15.5px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sc-chk .hd .sc-chips{flex-wrap:nowrap}'
  + '.sc-link{color:#0A84FF;font-weight:800;text-decoration:none;display:inline-flex;align-items:center;gap:5px;font-size:14px}';
  document.head.appendChild(CSS);

  /* ── shell ── */
  var view = { id: null, f: 'All' };
  function root(){
    var r = document.getElementById('bp-scout');
    if (!r) { r = document.createElement('div'); r.id = 'bp-scout'; document.body.appendChild(r); }
    return r;
  }
  window.bpScoutOpen = function(i){ view.id = i || null; root(); draw(); };
  window.bpScoutClose = function(){ var r = document.getElementById('bp-scout'); if (r) r.remove(); try { if (typeof renderAll === 'function') renderAll(); } catch(e){} };

  function draw(){
    var r = root(), p = view.id && get(view.id);
    if (view.id && !p) view.id = null;
    r.innerHTML = '<div class="sc-top">'
      + (p ? '<button class="sc-ib" data-a="list" aria-label="Back">' + svg(I.back) + '</button>' : '')
      + '<b>' + (p ? E(p.resolving ? 'Opening link…' : (p.address || 'New property')) : 'Property Scout') + '</b>'
      + '<button class="sc-ib" data-a="close" aria-label="Close">' + svg(I.x) + '</button></div>'
      + '<div class="sc-body">' + (p ? detail(p) : listHTML()) + '</div>';
    wire(r, p);
  }

  function listHTML(){
    var all = list().slice().sort(function(a, b){ return String(b.updatedAt || b.created) < String(a.updatedAt || a.created) ? -1 : 1; });
    var shown = view.f === 'All' ? all : all.filter(function(p){ return (p.status || 'Looking') === view.f; });
    var h = '<div class="sc-card" style="padding:12px 14px">'
      + '<div style="font-weight:800;font-size:13px;color:var(--muted,#8e8e93);margin-bottom:6px">Paste what Zillow, Redfin or Realtor.com shares (link and text) — price, beds and baths fill in</div>'
      + '<div style="display:flex;gap:8px"><input id="sc-z" class="sc-ta" style="min-height:0" placeholder="Zillow, Redfin or Realtor.com link" autocomplete="off" autocapitalize="off">'
      + '<button class="sc-ib" data-a="paste" aria-label="Paste link" style="color:#0A84FF">' + svg(I.paste) + '</button></div>'
      + '<input id="sc-za" class="sc-ta" style="min-height:0;margin-top:8px" inputmode="decimal" placeholder="Asking price" autocomplete="off">'
      + '<button class="sc-btn" data-a="add">' + svg(I.plus, 18) + 'Add property</button></div>';
    h += '<div class="sc-chips" style="margin-bottom:12px">' + ['All','Looking','Offer','Bought','Passed'].map(function(s){
      var n = s === 'All' ? all.length : all.filter(function(p){ return (p.status || 'Looking') === s; }).length;
      var on = view.f === s, c = STATUS[s] || '#0A84FF';
      return '<button class="sc-chip' + (on ? ' on' : '') + '" data-f="' + s + '" style="' + (on ? 'background:' + c + ';border-color:' + c : '') + '">' + s + ' ' + n + '</button>'; }).join('') + '</div>';
    if (!shown.length) return h + '<div style="text-align:center;color:var(--muted,#8e8e93);font-weight:700;padding:30px 10px">No properties yet.</div>';
    h += '<div class="sc-card">' + shown.map(function(p){
      var t = tally(p), d = deal(p), st = p.status || 'Looking';
      var sub = [p.asking ? money(num(p.asking)) : '', (p.beds || 0) + ' bd · ' + ((+p.bathsFull || 0) + (+p.bathsHalf || 0) / 2) + ' ba', [p.city, p.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ');
      return '<div class="sc-item" data-open="' + p.id + '"><div class="t"><b>' + E(p.address || 'New property') + '</b><span>' + E(sub) + '</span>'
        + '<span style="margin-top:3px"><i class="sc-dot" style="background:#30D158"></i> ' + t.good + ' &nbsp;<i class="sc-dot" style="background:#FFD60A"></i> ' + t.fair + ' &nbsp;<i class="sc-dot" style="background:#FF453A"></i> ' + t.bad
        + (d != null ? ' &nbsp;·&nbsp; <b style="display:inline;font-size:12.5px;color:' + (d >= 0 ? '#30D158' : '#FF453A') + '">' + (d >= 0 ? '+' : '−') + money(Math.abs(d)) + '</b>' : '') + '</span></div>'
        + '<span class="sc-pill" style="background:' + STATUS[st] + '">' + st + '</span></div>'; }).join('') + '</div>';
    return h;
  }

  function row(lbl, key, p, ph, mode){ return '<div class="sc-row"><label>' + lbl + '</label><input class="sc-in" data-k="' + key + '" inputmode="' + (mode || 'text') + '" value="' + E(p[key] == null ? '' : p[key]) + '" placeholder="' + E(ph || '') + '"></div>'; }
  function step(lbl, key, p){ return '<div class="sc-row"><label>' + lbl + '</label><div class="sc-step"><button class="sc-sb" data-dec="' + key + '" aria-label="Less">' + svg(I.minus, 16) + '</button><b>' + (+p[key] || 0) + '</b><button class="sc-sb" data-inc="' + key + '" aria-label="More">' + svg(I.plus, 16) + '</button></div></div>'; }

  function detail(p){
    var st = p.status || 'Looking', v = compVal(p), d = deal(p), t = tally(p);
    var h = '<div class="sc-chips" style="margin-bottom:12px">' + Object.keys(STATUS).map(function(s){ var on = st === s; return '<button class="sc-chip' + (on ? ' on' : '') + '" data-st="' + s + '" style="' + (on ? 'background:' + STATUS[s] + ';border-color:' + STATUS[s] : '') + '">' + s + '</button>'; }).join('') + '</div>';
    h += '<div class="sc-sum"><div><span>Asking</span><b style="color:#FF9F0A">' + (p.asking ? money(num(p.asking)) : '—') + '</b></div>'
      + '<div><span>Comp value</span><b>' + (v ? money(v.value) : '—') + '</b></div>'
      + '<div><span>Deal</span><b style="color:' + (d == null ? 'inherit' : d >= 0 ? '#30D158' : '#FF453A') + '">' + (d == null ? '—' : (d >= 0 ? '+' : '−') + money(Math.abs(d))) + '</b></div></div>';
    if (p.note2) h += '<div style="color:#FFD60A;font-weight:800;font-size:13px;margin:-4px 2px 10px">' + E(p.note2) + '</div>';
    h += '<div class="sc-card"><div class="sc-h">Property</div>' + row('Address', 'address', p, '123 Main St') + row('City', 'city', p) + row('State', 'state', p, 'PA') + row('Zip', 'zip', p, '', 'numeric')
      + '<div class="sc-row"><label>Listing</label><a class="sc-link" href="' + E(zillowFor(p)) + '" target="_blank" rel="noopener">' + svg(I.open, 16) + (p.zillow ? (/redf/i.test(p.zillow) ? 'Open on Redfin' : /zillow/i.test(p.zillow) ? 'Open on Zillow' : /realtor|rdc/i.test(p.zillow) ? 'Open on Realtor.com' : 'Open listing') : 'Search Zillow') + '</a></div>'
      + '<div class="sc-row"><input class="sc-in full" data-k="zillow" value="' + E(p.zillow || '') + '" placeholder="Paste Zillow or Redfin link" autocapitalize="off"></div></div>';
    h += '<div class="sc-card"><div class="sc-h">Rooms</div>' + step('Bedrooms', 'beds', p) + step('Full baths', 'bathsFull', p) + step('Half baths', 'bathsHalf', p) + step('Hallways', 'halls', p)
      + '<div class="sc-row"><label>Basement</label><div class="sc-chips">' + BASE.map(function(b){ var on = (p.basement || 'None') === b; return '<button class="sc-chip' + (on ? ' on' : '') + '" data-base="' + b + '" style="' + (on ? 'background:#0A84FF;border-color:#0A84FF;color:#fff' : '') + '">' + b + '</button>'; }).join('') + '</div></div>'
      + row('Sq ft', 'sqft', p, '', 'numeric') + row('Year built', 'year', p, '', 'numeric') + '</div>';
    h += '<div class="sc-card"><div class="sc-h">Checklist · ' + t.good + ' good · ' + t.fair + ' fair · ' + t.bad + ' bad' + (t.open ? ' · ' + t.open + ' not checked' : '') + '</div>'
      + CHECKS.map(function(c){ var x = chk(p, c[0]);
        return '<div class="sc-chk"><div class="hd"><b>' + c[1] + '</b><div class="sc-chips">' + Object.keys(RATE).map(function(k){ var on = x.r === k; return '<button class="sc-chip' + (on ? ' on' : '') + '" data-rate="' + c[0] + '|' + k + '" style="' + (on ? 'background:' + RATE[k][1] + ';border-color:' + RATE[k][1] : '') + '">' + RATE[k][0] + '</button>'; }).join('')
          + '</div></div>'
          + '<div style="display:flex;gap:8px;align-items:flex-start"><textarea class="sc-ta" data-note="' + c[0] + '" rows="1" placeholder="Notes">' + E(x.note) + '</textarea>'
          + '<button class="sc-sb" data-cam="' + c[0] + '" aria-label="Photo" style="color:#0A84FF;width:38px;height:38px;flex-shrink:0">' + svg(I.cam, 18) + '</button></div>'
          + ((x.photos || []).length ? '<div class="sc-ph" style="padding:8px 0 0">' + x.photos.map(function(src, n){ return '<img src="' + E(src) + '" data-pic="' + c[0] + '|' + n + '" alt="">'; }).join('') + '</div>' : '') + '</div>'; }).join('') + '</div>';
    h += '<div class="sc-card"><div class="sc-h">Price</div>' + row('Asking', 'asking', p, '$0', 'decimal') + row('My offer', 'offer', p, '$0', 'decimal') + row('Repairs (est.)', 'repairs', p, '$0', 'decimal') + '</div>';
    h += '<div class="sc-card"><div class="sc-h">Comps' + (v ? ' · ' + v.n + ' · avg ' + money(v.avg) + (v.ppsf ? ' · ' + money(v.ppsf) + '/sq ft' : '') : '') + '</div>'
      + (p.comps || []).map(function(c){ return '<div class="sc-item" style="cursor:default"><div class="t"><b>' + E(c.address || 'Comp') + '</b><span>' + [c.price ? money(num(c.price)) : 'no price', c.beds ? c.beds + ' bd' : '', c.baths ? c.baths + ' ba' : '', c.sqft ? num(c.sqft).toLocaleString() + ' sq ft' : '', c.date || ''].filter(Boolean).join(' · ') + '</span></div>'
          + (c.link ? '<a class="sc-ib" href="' + E(c.link) + '" target="_blank" rel="noopener" style="color:#0A84FF;width:34px;height:34px">' + svg(I.open, 16) + '</a>' : '')
          + '<button class="sc-sb" data-delcomp="' + c.id + '" aria-label="Remove comp" style="color:#FF453A">' + svg(I.trash, 16) + '</button></div>'; }).join('')
      + '<div style="padding:10px 14px;border-top:1px solid var(--border,#2a2a2a)">'
      + '<input class="sc-ta" id="sc-cl" style="min-height:0;margin-bottom:6px" placeholder="Paste a Zillow or Redfin link of a sold home" autocapitalize="off">'
      + '<div style="display:flex;gap:6px"><input class="sc-ta" id="sc-cp" style="min-height:0" inputmode="decimal" placeholder="Sold $"><input class="sc-ta" id="sc-cs" style="min-height:0" inputmode="numeric" placeholder="Sq ft"><input class="sc-ta" id="sc-cbd" style="min-height:0" inputmode="numeric" placeholder="Bd"><input class="sc-ta" id="sc-cba" style="min-height:0" inputmode="decimal" placeholder="Ba"></div>'
      + '<button class="sc-btn ghost" data-a="comp">' + svg(I.plus, 18) + 'Add comp</button>'
      + '<a class="sc-link" style="margin-top:10px" href="' + E(compsSearch(p)) + '" target="_blank" rel="noopener">' + svg(I.link, 16) + 'Find sold homes nearby</a></div></div>';
    h += '<div class="sc-card" style="padding:12px 14px"><div class="sc-h" style="padding:0 0 6px">Notes</div><textarea class="sc-ta" data-k="notes" rows="3" placeholder="Anything else">' + E(p.notes || '') + '</textarea></div>';
    if (p.jobId && (DB.jobs || []).some(function(j){ return j.id === p.jobId; })) h += '<button class="sc-btn green" data-a="job">' + svg(I.job, 18) + 'Open the job</button>';
    else h += '<button class="sc-btn green" data-a="buy">' + svg(I.job, 18) + 'Bought it — make a Job</button>';
    h += '<button class="sc-btn red" data-a="del">' + svg(I.trash, 18) + 'Delete property</button>';
    return h;
  }

  /* ── photos: shrink to 1280px JPEG so the file stays small ── */
  function shrink(file, cb){
    var fr = new FileReader();
    fr.onload = function(){ var img = new Image(); img.onload = function(){ var s = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); cb(c.toDataURL('image/jpeg', 0.72)); }; img.onerror = function(){ cb(fr.result); }; img.src = fr.result; };
    fr.readAsDataURL(file);
  }

  /* v6.9.52: the text the Redfin / Zillow / Realtor.com apps share along with the link ("3 bed, 2 bath … $104,900 …")
     carries the price, beds, baths and size — paste the whole share and they fill in */
  function urlOf(t){ var m = String(t || '').match(/https?:\/\/[^\s<>"']+|(?:www\.)?(?:redf\.in|zillow\.com|redfin\.com|realtor\.com|rdc\.link|[a-z0-9-]+\.app\.link)\/[^\s<>"']*/i); return m ? m[0].replace(/[).,]+$/, '') : ''; }
  function facts(t){
    t = String(t || '').replace(/https?:\/\/\S+/g, ' '); var o = {}, m;
    var prices = (t.match(/\$\s?\d{1,3}(?:,\d{3})+(?:\.\d{2})?(?!\s*(?:\/|per)\s*(?:mo|month))|\$\s?\d+(?:\.\d+)?\s?[kKmM]\b/g) || []).map(function(x){ var n = num(x); if (/[kK]$/.test(x)) n *= 1e3; if (/[mM]$/.test(x)) n *= 1e6; return n; }).filter(function(n){ return n >= 10000; });
    if (prices.length) o.price = prices[0];
    if ((m = t.match(/(\d+)\s*(?:bd|bds|beds?|bedrooms?|br)\b/i))) o.beds = +m[1];
    if ((m = t.match(/(\d+(?:\.\d)?)\s*(?:ba|baths?|bathrooms?)\b/i))) o.baths = +m[1];
    if ((m = t.match(/([\d,]{3,7})\s*(?:sq\.?\s*ft|sqft|square\s+feet|sf)\b/i))) o.sqft = num(m[1]);
    return o;
  }
  window.bpScoutFacts = facts;
  function addFrom(text){
    var raw = String(text || ''), url = urlOf(raw), z = parseZillow(url || raw), fx = facts(raw), p = { id: nid(), status: 'Looking', created: iso(), updatedAt: iso(), beds: 0, bathsFull: 0, bathsHalf: 0, halls: 0, basement: 'None', checks: {}, comps: [] };
    if (z) { p.address = z.address || 'New property'; p.city = z.city; p.state = z.state; p.zip = z.zip; p.zillow = z.link; p.zpid = z.zpid; }
    if ((!z || !z.address) && raw.trim()) { var tt = fromTitle(raw); if (tt) { p.address = tt.address; p.city = tt.city; p.state = tt.state; p.zip = tt.zip; } else if (!z) p.address = raw.trim(); }
    if (fx.price) p.asking = fx.price; if (fx.beds) p.beds = fx.beds; if (fx.sqft) p.sqft = fx.sqft;
    if (fx.baths) { p.bathsFull = Math.floor(fx.baths); p.bathsHalf = fx.baths % 1 >= 0.5 ? 1 : 0; }
    text = url || raw;
    list().push(p); persist();
    if (needsResolve(z, text) && ANY.test(String(text || ''))) { p.resolving = !p.address || p.address === 'New property';
      resolve(String(text).trim()).then(function(r){ delete p.resolving;
        if (r && r.address && (!p.address || p.address === 'New property' || p.address === raw.trim())) { p.address = r.address; p.city = r.city || p.city; p.state = r.state || p.state; p.zip = r.zip || p.zip; p.zillow = r.link || p.zillow; if (r.zpid) p.zpid = r.zpid; }
        if (r && r.price && !p.asking) p.asking = num(r.price);
        if (r && r.link) p.zillow = r.link;
        if (!p.address || p.address === 'New property') p.note2 = 'Couldn\u2019t read the address from that link — type it in.';
        touch(p); if (document.getElementById('bp-scout')) draw(); }); }
    return p;
  }
  window.bpScoutAdd = addFrom;

  /* ── Bought it → job + spaces + punch items ── */
  function makeJob(p){
    var t = iso(), j = { id: nid(), name: p.address || 'New property', address: p.address || '', city: p.city || '', state: p.state || '', zip: p.zip || '', client: '', status: 'Active', contract: 0, created: t, updatedAt: t,
      startDate: new Date().toISOString().slice(0, 10), notes: 'From Property Scout' + (p.zillow ? ' · ' + p.zillow : ''), fromProspect: p.id, profile: { hasBasement: (p.basement || 'None') !== 'None' } };
    DB.jobs = DB.jobs || []; DB.jobs.push(j);
    DB.rooms = DB.rooms || []; var order = 0, rooms = {};
    function room(name, type, level){ var r = { id: nid(), kind: 'room', name: name, type: type, jobId: j.id, level: level || 'Level 1', space: 'Interior', order: order++, created: t, updatedAt: t }; DB.rooms.push(r); return r; }
    function many(n, one, type){ for (var i = 1; i <= n; i++) room(n > 1 ? one + ' ' + i : one, type); }
    many(+p.beds || 0, 'Bedroom', 'Bedroom'); many(+p.bathsFull || 0, 'Bathroom', 'Bathroom'); many(+p.bathsHalf || 0, 'Half bath', 'Bathroom'); many(+p.halls || 0, 'Hallway', 'Hallway');
    if ((p.basement || 'None') !== 'None') rooms.base = room('Basement', 'Basement', 'Basement');
    DB.punchlist = DB.punchlist || [];
    CHECKS.forEach(function(c){ var x = chk(p, c[0]); if (x.r !== 'fair' && x.r !== 'bad') return;
      DB.punchlist.push({ id: nid(), jobId: j.id, roomId: '', text: c[1] + (x.note ? ' — ' + x.note : ' — ' + RATE[x.r][0].toLowerCase() + ' at walk-through'), trade: c[2], done: false, value: 0, priority: x.r === 'bad' ? 'High' : 'Normal', tasks: [], created: t, updatedAt: t, extraNotes: '', photosBefore: (x.photos || []).slice(), photosAfter: [] }); });
    p.status = 'Bought'; p.jobId = j.id; touch(p);
    return j;
  }
  window.bpScoutMakeJob = function(i){ var p = get(i); return p ? makeJob(p) : null; };

  function wire(r, p){
    r.onclick = function(ev){
      var b = ev.target.closest('[data-a],[data-f],[data-open],[data-st],[data-inc],[data-dec],[data-base],[data-rate],[data-cam],[data-delcomp],[data-pic]');
      if (!b) return;
      var a = b.getAttribute('data-a');
      if (a === 'close') return window.bpScoutClose();
      if (a === 'list') { view.id = null; return draw(); }
      if (a === 'paste') { try { navigator.clipboard.readText().then(function(tx){ var z = document.getElementById('sc-z'); if (z) z.value = tx || ''; }); } catch(e){} return; }
      if (a === 'add') { var z = document.getElementById('sc-z'), za = document.getElementById('sc-za'); var np = addFrom(z ? z.value : '');
        if (za && num(za.value) > 0) { np.asking = num(za.value); touch(np); }   /* v6.9.53: asking price typed with the link */
        view.id = np.id; return draw(); }
      if (b.hasAttribute('data-f')) { view.f = b.getAttribute('data-f'); return draw(); }
      if (b.hasAttribute('data-open')) { view.id = b.getAttribute('data-open'); return draw(); }
      if (!p) return;
      if (b.hasAttribute('data-st')) { p.status = b.getAttribute('data-st'); touch(p); return draw(); }
      if (b.hasAttribute('data-inc')) { var k = b.getAttribute('data-inc'); p[k] = (+p[k] || 0) + 1; touch(p); return draw(); }
      if (b.hasAttribute('data-dec')) { var k2 = b.getAttribute('data-dec'); p[k2] = Math.max(0, (+p[k2] || 0) - 1); touch(p); return draw(); }
      if (b.hasAttribute('data-base')) { p.basement = b.getAttribute('data-base'); touch(p); return draw(); }
      if (b.hasAttribute('data-rate')) { var q = b.getAttribute('data-rate').split('|'), x = chk(p, q[0]); x.r = x.r === q[1] ? '' : q[1]; touch(p); return draw(); }
      if (b.hasAttribute('data-cam')) { var ck = b.getAttribute('data-cam'), fi = document.createElement('input'); fi.type = 'file'; fi.accept = 'image/*'; fi.setAttribute('capture', 'environment'); fi.multiple = true;
        fi.onchange = function(){ var fs = Array.prototype.slice.call(fi.files || []), left = fs.length; fs.forEach(function(f){ shrink(f, function(src){ chk(p, ck).photos.push(src); if (--left === 0) { touch(p); draw(); } }); }); }; fi.click(); return; }
      if (b.hasAttribute('data-pic')) { var pq = b.getAttribute('data-pic').split('|'); if (confirm('Remove this photo?')) { chk(p, pq[0]).photos.splice(+pq[1], 1); touch(p); draw(); } return; }
      if (b.hasAttribute('data-delcomp')) { var cid = b.getAttribute('data-delcomp'); p.comps = (p.comps || []).filter(function(c){ return c.id !== cid; }); touch(p); return draw(); }
      if (a === 'comp') {
        var ltxt = (document.getElementById('sc-cl') || {}).value || '', link = urlOf(ltxt) || ltxt, z2 = parseZillow(link), cf = facts(ltxt), ct = (!z2 || !z2.address) ? fromTitle(ltxt) : null;
        if (ct) z2 = { link: z2 ? z2.link : '', address: ct.address, city: ct.city };
        var c = { id: nid(), link: z2 ? z2.link : (/^https?:/.test(link.trim()) ? link.trim() : ''), address: z2 ? [z2.address, z2.city].filter(Boolean).join(', ') : (/^https?:/.test(link.trim()) ? '' : link.trim()),
          price: num((document.getElementById('sc-cp') || {}).value) || cf.price || 0, sqft: num((document.getElementById('sc-cs') || {}).value) || cf.sqft || 0, beds: num((document.getElementById('sc-cbd') || {}).value) || cf.beds || 0, baths: num((document.getElementById('sc-cba') || {}).value) || cf.baths || 0, date: '', added: iso() };
        if (z2 && !z2.address && !/^https?:/.test(link.trim())) c.address = '';
        if (!c.link && !c.address && !c.price) return;
        p.comps = p.comps || []; p.comps.push(c);
        if (c.link && needsResolve(z2, link)) resolve(link.trim()).then(function(r){ if (!r) return; c.link = r.link || c.link; if (r.address && !c.address) c.address = [r.address, r.city].filter(Boolean).join(', '); if (r.price && !c.price) c.price = num(r.price); touch(p); if (document.getElementById('bp-scout')) draw(); });
        touch(p); return draw(); }
      if (a === 'job') { var jid = p.jobId; window.bpScoutClose(); try { openJobDetail(jid); } catch(e){} return; }
      if (a === 'buy') { if (!confirm('Make "' + (p.address || 'this property') + '" a job? Spaces come from your room counts and every Fair / Bad check becomes a punch item.')) return;
        var j = makeJob(p); window.bpScoutClose(); try { if (typeof bpSetActiveJob === 'function') bpSetActiveJob(j.id, true); openJobDetail(j.id); } catch(e){} return; }
      if (a === 'del') { if (!confirm('Delete ' + (p.address || 'this property') + '? It goes to Recently Deleted.')) return;
        try { bpRemoveFrom('prospects', function(x){ return x.id !== p.id; }); } catch(e){ DB.prospects = list().filter(function(x){ return x.id !== p.id; }); }
        persist(); view.id = null; return draw(); }
    };
    r.onchange = function(ev){
      if (!p) return; var el = ev.target;
      if (el.hasAttribute('data-k')) { var k = el.getAttribute('data-k'), v = el.value;
        if (k === 'zillow') { var z = parseZillow(v); p.zillow = z ? z.link : v.trim(); if (z) { p.zpid = z.zpid; ['address','city','state','zip'].forEach(function(f){ if (z[f] && (!p[f] || p[f] === 'New property')) p[f] = z[f]; }); }
          if (needsResolve(z, v) && ANY.test(v)) resolve(v.trim()).then(function(r){ if (!r) return; p.zillow = r.link || p.zillow; ['address','city','state','zip'].forEach(function(f){ if (r[f] && (!p[f] || p[f] === 'New property')) p[f] = r[f]; }); touch(p); if (document.getElementById('bp-scout')) draw(); });
          touch(p); return draw(); }
        p[k] = v; touch(p); if (/asking|offer|repairs|sqft/.test(k)) draw(); return; }
      if (el.hasAttribute('data-note')) { chk(p, el.getAttribute('data-note')).note = el.value; touch(p); }
    };
  }

  /* ── menu entry: under Jobs on the iPhone drawer; under Estimates in the Command Center sidebar ── */
  function addNav(){
    if (document.getElementById('nav-scout')) return;
    var jb = document.getElementById('nav-s-jobs');
    if (jb) { var b = document.createElement('button'); b.type = 'button'; b.className = 'nav-btn'; b.id = 'nav-scout';
      b.innerHTML = svg(I.scout) + '<span>Property Scout</span>';
      b.onclick = function(){ try { closeNavDrawer(); } catch(e){} window.bpScoutOpen(); };
      jb.parentNode.insertBefore(b, jb.nextSibling); return; }
    var es = document.querySelector('.ni[onclick*="showView(\'estimates\')"]');
    if (es) { var c = document.createElement('button'); c.className = 'ni c-blue'; c.id = 'nav-scout';
      c.innerHTML = '<svg viewBox="0 0 24 24">' + I.scout + '</svg>Property Scout';
      c.onclick = function(){ window.bpScoutOpen(); };
      es.parentNode.insertBefore(c, es.nextSibling); }
  }
  addNav(); setTimeout(addNav, 1200);
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && document.getElementById('bp-scout')) window.bpScoutClose(); });
  console.log('[BP' + (MAC ? ' Mac' : '') + '] v6.9.53 — Property Scout, asking price on add (Zillow, Redfin, Realtor.com, Trulia, Homes.com, Compass + short share links)');
})();
</script>
