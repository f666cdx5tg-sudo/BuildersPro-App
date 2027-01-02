<script id="v6973">
/* ══ v6.9.73 — RENT STATEMENTS (tenants) + OWNER LEDGERS (owners), PDF, monthly email ══════════════
   Stan (Dec 15, 2026): "I need to create rent statements for tenants and provide rent ledgers to owners
   to be emailed monthly it should be under the rentals tab on the app".
   His choices: send BOTH ways (one tap in the app + automatic monthly email from his Gmail) · owners are
   other people he manages for · ledger = rent per unit + the property's repairs & expenses, no
   management fee, late fees stay with the owner · statement = PDF with balance, keep the text
   version, late fee added automatically after the lease's grace days.
   • Rentals › "Statements & ledgers": month ‹ ›, every tenant statement and owner ledger as a PDF,
     Email / Share / Text, owner name + email per property, sent log, auto-send switch.
   • Money is a running account per unit: every month's rent from move-in, + a late fee when the
     month isn't paid in full by due day + grace, − every payment. Prepaid money shows as a credit.
     Late fees can be waived per month.
   • Ledger repairs = only the expenses / unit repairs Stan picks for that month (v6.9.74, "Select" on
     each owner ledger). Nothing is added by itself, so renovation costs never land on a ledger.
   • Auto-send: settings + sent log live in DB.rentdocs (syncs). A monthly scheduled task builds the same
     PDFs from this code (window.bpRentDocsBuild) and emails them from Stan's Gmail, bcc Stan.
   Same block on the iPhone field app and the Command Center, live and beta. ══════════════════════════ */
(function(){
  'use strict';
  if (window.__bp6973) return; window.__bp6973 = 1;
  var MAC = !document.getElementById('s-home');
  if (window.BP_COLLECTIONS && BP_COLLECTIONS.indexOf('rentdocs') < 0) BP_COLLECTIONS.push('rentdocs');
  var MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  function A(){ return window.bpRentAPI || null; }
  function E(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function nid(){ try { if (typeof uid === 'function') return uid(); } catch(e){} return 'rd' + Date.now() + '_' + Math.random().toString(36).slice(2,7); }
  function iso(){ return new Date().toISOString(); }
  function pad(n){ return ('0' + n).slice(-2); }
  function ymd(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today(){ return ymd(new Date()); }
  function monKey(d){ return d.getFullYear() + '-' + pad(d.getMonth() + 1); }
  function addMon(k, n){ var p = k.split('-'); return monKey(new Date(+p[0], +p[1] - 1 + n, 1)); }
  function monTxt(k){ var p = String(k).split('-'); return MON[+p[1] - 1] + ' ' + p[0]; }
  function dayTxt(s){ if (!s) return ''; var p = String(s).slice(0, 10).split('-'); return p.length === 3 ? (+p[1]) + '/' + (+p[2]) + '/' + p[0] : s; }
  function addDays(s, n){ var d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
  function lastDay(k){ var p = k.split('-'); return k + '-' + pad(new Date(+p[0], +p[1], 0).getDate()); }
  function money(n){ var v = Math.round((+n || 0) * 100) / 100, s = '$' + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return v < 0 ? '−' + s : s; }
  function persist(){ try { if (A() && A().persist) return A().persist(); } catch(e){} try { if (typeof bpSave === 'function') bpSave(); else if (typeof saveDB === 'function') saveDB(); else save(); } catch(e){} }
  function say(t){ try { if (typeof toast === 'function') toast(t); } catch(e){} }
  function docs(){ if (!Array.isArray(DB.rentdocs)) DB.rentdocs = []; return DB.rentdocs; }
  function settings(){ var s = docs().find(function(x){ return x && x.id === 'rentdocs-settings'; }); if (!s) { s = { id: 'rentdocs-settings', kind: 'settings', auto: false, stmtDay: 25, ledgerDay: 1, updatedAt: iso() }; docs().push(s); } return s; }
  function sentLog(type, key, k){ return docs().filter(function(x){ return x && x.kind === 'sent' && x.type === type && x.key === key && x.month === k; }).sort(function(a, b){ return String(b.at).localeCompare(String(a.at)); })[0]; }
  function logSent(type, key, k, how, to){ docs().push({ id: nid(), kind: 'sent', type: type, key: key, month: k, how: how, to: to || '', at: iso(), date: today(), updatedAt: iso() }); persist(); }
  function job(i){ return (DB.jobs || []).find(function(j){ return j && j.id === i; }); }
  function props(){ return (DB.jobs || []).filter(function(j){ return j && j.rental && !j.archived; }); }
  function units(pid){ return (DB.rooms || []).filter(function(r){ return r && r.jobId === pid && r.unit; }).sort(function(a, b){ return String(a.name).localeCompare(String(b.name), undefined, { numeric: true }); }); }
  function tenanted(pid){ return units(pid).filter(function(u){ return u.tenant && u.tenant.name && +u.rent; }); }
  function landlord(p){ return (p && p.landlord) || (window.bpMyCompany && bpMyCompany()) || (p && p.ownerName) || 'Landlord'; }
  function addr(p){ return [p.address || p.name, [p.city, [p.state, p.zip].filter(Boolean).join(' ')].filter(Boolean).join(', ')].filter(Boolean).join(', '); }
  function dueDate(k, u){ var p = k.split('-'), last = new Date(+p[0], +p[1], 0).getDate(), d = k + '-' + pad(Math.min(+u.dueDay || 1, last));
    var mi = String(((u.tenant || {}).moveIn) || '').slice(0, 10); return mi && mi.slice(0, 7) === k && mi > d ? mi : d; }   /* first month is due on move-in day */

  /* ── the account: charges and payments for one unit's current tenant, oldest first ── */
  /* v6.9.98 — who: undefined = the whole unit (owner ledger) · 'tenant' = the tenant's share · 'agency' = the agency's
     share (window.bpRentSplit, in the Rentals block). Late fees only ever follow the tenant's share. */
  function account(u, upTo, asOf, who){
    asOf = asOf || today();
    var X = window.bpRentSplit, t = u.tenant || {}, L = u.lease || {}, fee = +L.lateFee || 0, grace = +L.grace || 0, waive = u.lateWaive || {};
    var start = [(t.moveIn || L.start || today()).slice(0, 7), u.rentFrom || ''].sort()[1], rents = [], mine = [];
    for (var k = start, n = 0; k <= upTo && n < 600; k = addMon(k, 1), n++) {
      var due = dueDate(k, u), ag = X.agencyDue(u, k), full = X.rentAt(u, k), amt = who === 'agency' ? ag : who === 'tenant' ? X.tenantDue(u, k) : full;
      mine.push({ d: due, k: k, amt: X.tenantDue(u, k) });
      if (who !== 'agency' || ag) rents.push({ d: due, k: k, t: (who === 'tenant' && ag ? 'Your share of rent — ' : 'Rent — ') + monTxt(k), amt: amt, kind: 'rent' });
    }
    var pays = (u.rentPays || []).filter(function(x){ return !(u.rentFrom && x.month && x.month < u.rentFrom); }).map(function(x){ return { d: String(x.date || (x.month ? x.month + '-01' : today())).slice(0, 10), k: x.month || '', t: 'Payment' + (x.method ? ' — ' + x.method : '') + (x.month ? ' (for ' + monTxt(x.month) + ')' : ''), amt: -(who ? X.part(u, x, who) : (+x.amount || 0)), ten: X.part(u, x, 'tenant'), kind: 'pay', id: x.id }; })
      .filter(function(x){ return !who || x.amt; });
    var rows = rents.slice();
    if (fee && +u.rent && who !== 'agency') {   /* a late fee when the tenant's rent owed through that month isn't covered by the end of grace */
      var rentsSoFar = 0;
      mine.forEach(function(r){
        rentsSoFar += r.amt; var cut = addDays(r.d, grace);
        if (cut >= asOf || waive[r.k]) return;   /* grace not over yet, or waived */
        var paidBy = pays.filter(function(p){ return p.d <= cut; }).reduce(function(s, p){ return s + p.ten; }, 0);
        if (paidBy + 0.004 < rentsSoFar) rows.push({ d: addDays(cut, 1), k: r.k, t: 'Late fee — ' + monTxt(r.k) + ' rent', amt: fee, kind: 'late' });
      });
    }
    var all = rows.concat(pays).sort(function(a, b){ return a.d === b.d ? (a.amt < 0 ? 1 : -1) : a.d < b.d ? -1 : 1; }), bal = 0;
    all.forEach(function(r){ bal = Math.round((bal + r.amt) * 100) / 100; r.bal = bal; });
    return { rows: all, bal: bal };
  }
  /* v6.9.74 — Stan: "do not add repair cost unless i add it to the ledger. i want to be able to select
     repair cost if there are any". Nothing lands on an owner ledger by itself any more: he picks each
     expense or unit repair (with a cost) for a month; the pick is saved on the item as ownerLedger = 'YYYY-MM'. */
  /* v6.9.76 — Stan: "repairs for any property shall be assigned to each unit". Repairs from every space of the
     property count now (not only ones logged inside a unit), and each one carries the unit it belongs to
     (o.ledgerUnit, picked in Pick repairs; a repair logged inside a unit, or a one-unit property, fills it in). */
  /* v6.9.78 — each space belongs to a unit or to the building (space.unitId = unit id | 'building'), set on the
     space itself. Shared parts (basement, roof, outside…) show on the ledger once, as Building. */
  function unitOf(p, x){
    var us = units(p.id), o = x.o || x, has = function(id){ return id === 'building' || us.some(function(u){ return u.id === id; }); };
    if (o.ledgerUnit && has(o.ledgerUnit)) return o.ledgerUnit;
    if (o.roomId && us.some(function(u){ return u.id === o.roomId; })) return o.roomId;
    var sp = o.roomId && (DB.rooms || []).find(function(r){ return r && r.id === o.roomId; });
    if (sp && sp.unitId && has(sp.unitId)) return sp.unitId;
    return us.length === 1 ? us[0].id : '';
  }
  function costItems(p){
    var us = {}; units(p.id).forEach(function(u){ us[u.id] = u; });
    var sp = {}; (DB.rooms || []).forEach(function(r){ if (r && r.jobId === p.id && !r.deleted) sp[r.id] = r; });
    var X = (DB.expenses || []).filter(function(x){ return x && x.jobId === p.id && !x.deleted && +x.amount; }).map(function(x){
      return { src: 'exp', o: x, id: x.id, date: String(x.date || '').slice(0, 10), who: x.vendor || x.category || 'Expense', desc: x.desc || x.description || '', amount: +x.amount || 0 }; });
    var Rp = (DB.punchlist || []).filter(function(r){ return r && (sp[r.roomId] || (r.jobId === p.id)) && !r.deleted && +r.value; }).map(function(r){
      return { src: 'rep', o: r, id: r.id, date: String(r.completedAt || r.created || '').slice(0, 10), who: 'Repair · ' + ((sp[r.roomId] || {}).name || 'property'), desc: r.text || '', amount: +r.value || 0 }; });
    return X.concat(Rp).map(function(x){ x.unit = unitOf(p, x); return x; }).sort(function(a, b){ return a.date.localeCompare(b.date); });
  }
  function onLedger(p, k1, k2){ return costItems(p).filter(function(x){ var m = x.o.ownerLedger; return m && m >= k1 && m <= (k2 || k1); }); }

  /* ── statement + ledger numbers ── */
  function stmtData(u, k, who){
    var X = window.bpRentSplit, split = X.on(u, k); who = who || 'tenant';
    var p = job(u.jobId) || {}, acc = account(u, k, null, who), from = addMon(k, -2) + '-01';
    /* v6.9.98: once an agency pays part, the page starts at the first shared month; older months are in Balance forward */
    var sf = split && u.agency.from && u.agency.from + '-01' > from ? u.agency.from : '', old = function(r){ return sf ? (r.k || r.d.slice(0, 7)) < sf : r.d < from; };
    var prev = acc.rows.filter(old), shown = acc.rows.filter(function(r){ return !old(r); });
    var opening = Math.round(prev.reduce(function(s, r){ return s + r.amt; }, 0) * 100) / 100, run = opening;
    shown.forEach(function(r){ run = Math.round((run + r.amt) * 100) / 100; r.bal = run; });
    var thisRent = acc.rows.filter(function(r){ return r.kind === 'rent' && r.k === k; }).reduce(function(s, r){ return s + r.amt; }, 0);
    var due = dueDate(k, u), L = u.lease || {};
    return { p: p, u: u, k: k, split: split, opening: opening, rows: shown, total: acc.bal, rent: thisRent, due: due,
      late: +L.lateFee && who !== 'agency' ? { fee: +L.lateFee, by: addDays(due, +L.grace || 0) } : null,
      fees: acc.rows.filter(function(r){ return r.kind === 'late'; }).reduce(function(s, r){ return s + r.amt; }, 0) };
  }
  function ledgerData(p, k){
    var from = k + '-01', to = lastDay(k), yfrom = k.slice(0, 4) + '-01-01';
    var U = tenanted(p.id).concat(units(p.id).filter(function(u){ return !(u.tenant && u.tenant.name && +u.rent); })).map(function(u){
      var t = u.tenant || {}, has = t.name && +u.rent, acc = has ? account(u, k, to < today() ? addDays(to, 1) : today()) : { rows: [], bal: 0 };
      var inM = acc.rows.filter(function(r){ return r.d >= from && r.d <= to; });
      var sum = function(kind){ return inM.filter(function(r){ return r.kind === kind; }).reduce(function(s, r){ return s + r.amt; }, 0); };
      var ytd = acc.rows.filter(function(r){ return r.kind === 'pay' && r.d >= yfrom && r.d <= to; }).reduce(function(s, r){ return s - r.amt; }, 0);
      var endBal = acc.rows.filter(function(r){ return r.d <= to; }).reduce(function(s, r){ return r.bal; }, 0);
      /* v6.9.76 — Stan: "the ledger is suppose to compile all payments received for each unit": every payment
         on the unit through the end of this month (not only this month's), vacant units included */
      var allPays = (u.rentPays || []).map(function(x){ return { d: String(x.date || (x.month ? x.month + '-01' : '')).slice(0, 10), month: x.month || '', method: [x.method, window.bpRentSplit.payer(u, x)].filter(Boolean).join(' · '), amount: +x.amount || 0 }; })
        .filter(function(x){ return x.amount && x.d && x.d <= to; }).sort(function(a, b){ return a.d.localeCompare(b.d); });
      var ytdAll = allPays.filter(function(x){ return x.d >= yfrom; }).reduce(function(s, x){ return s + x.amount; }, 0);
      return { u: u, tenant: has ? t.name : 'Vacant', rent: sum('rent'), late: sum('late'), paid: has ? -sum('pay') : allPays.filter(function(x){ return x.d >= from; }).reduce(function(s, x){ return s + x.amount; }, 0),
               bal: has ? endBal : 0, ytd: has ? ytd : ytdAll, pays: inM.filter(function(r){ return r.kind === 'pay'; }),
               allPays: allPays, toDate: allPays.reduce(function(s, x){ return s + x.amount; }, 0) };
    });
    var X = onLedger(p, k), XY = onLedger(p, k.slice(0, 4) + '-01', k);
    U.forEach(function(x){ x.rep = X.filter(function(c){ return c.unit === x.u.id; }); x.repSum = x.rep.reduce(function(s, c){ return s + c.amount; }, 0); });
    var tot = function(a, f){ return a.reduce(function(s, x){ return s + (+f(x) || 0); }, 0); };
    var collected = tot(U, function(x){ return x.paid; }), spent = tot(X, function(x){ return x.amount; });
    var collYtd = tot(U, function(x){ return x.ytd; }), spentYtd = tot(XY, function(x){ return x.amount; });
    var bld = X.filter(function(c){ return c.unit === 'building'; });
    return { p: p, k: k, units: U, exp: X, noUnit: X.filter(function(c){ return !c.unit; }), building: bld, buildingSum: bld.reduce(function(s, c){ return s + c.amount; }, 0), collected: collected, spent: spent, net: collected - spent, owed: tot(U, function(x){ return x.bal > 0 ? x.bal : 0; }),
      ytd: { collected: collYtd, spent: spentYtd, net: collYtd - spentYtd } };
  }

  /* ── PDF drawing (letter page, same look as the other BuildersPro reports) ── */
  var FONT = '-apple-system, "SF Pro Text", "Helvetica Neue", Helvetica, Arial, sans-serif', W = 1275, H = 1650, M = 80;
  function Doc(title){
    var pages = [], c, g, y, self = {};
    function page(){ if (c) pages.push(c); c = document.createElement('canvas'); c.width = W; c.height = H; g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.textBaseline = 'top'; y = M;
      g.fillStyle = '#8e8e93'; g.font = '600 18px ' + FONT; g.fillText(title + ' · page ' + (pages.length + 1), M, H - 52); }
    function fit(s, font, w){ g.font = font; s = String(s == null ? '' : s); while (s.length > 1 && g.measureText(s).width > w) s = s.slice(0, -2) + '…'; return s; }
    self.need = function(h){ if (y + h > H - 100) { page(); } };
    self.text = function(s, font, color, x, w, right){ g.font = font; g.fillStyle = color || '#111'; var str = fit(s, font, w || (W - 2 * M)); if (right) { g.textAlign = 'right'; g.fillText(str, x, y); g.textAlign = 'left'; } else g.fillText(str, x == null ? M : x, y); };
    self.wrap = function(s, font, color, w){ g.font = font; var out = [], line = ''; String(s || '').split(/\s+/).forEach(function(word){ var tr = line ? line + ' ' + word : word; if (g.measureText(tr).width > (w || W - 2 * M) && line) { out.push(line); line = word; } else line = tr; }); if (line) out.push(line);
      out.forEach(function(l){ self.need(34); self.text(l, font, color); y += 32; }); };
    self.band = function(big, sub, right){ g.fillStyle = '#0b1f3a'; g.fillRect(0, 0, W, 210); y = 52; self.text(big, '800 50px ' + FONT, '#fff', M, W - 2 * M - 360); if (right) self.text(right, '800 26px ' + FONT, '#FFB340', W - M, 360, true); y += 66; self.text(sub, '500 26px ' + FONT, 'rgba(255,255,255,.85)'); y = 250; };
    self.head = function(s){ self.need(80); y += 14; self.text(String(s).toUpperCase(), '800 21px ' + FONT, '#0A84FF'); y += 32; g.fillStyle = '#e5e5ea'; g.fillRect(M, y, W - 2 * M, 2); y += 12; };
    self.kv = function(l, v, color, bold){ self.need(40); self.text(l, (bold ? '800 ' : '500 ') + '25px ' + FONT, '#333', M, W - 2 * M - 320); self.text(v, '800 25px ' + FONT, color || '#111', W - M, 320, true); y += 38; };
    self.cols = function(cells, xs, font, color, rightFrom){ self.need(36); cells.forEach(function(s, i){ var x = xs[i], w = (xs[i + 1] || W - M) - x - 14, r = i >= rightFrom; self.text(s, font, (typeof color === 'function' ? color(i) : color) || '#111', r ? (xs[i + 1] || W - M) - 6 : x, w, r); }); y += 34; };
    self.rule = function(){ g.fillStyle = '#e5e5ea'; g.fillRect(M, y - 4, W - 2 * M, 1); };
    self.box = function(label, value, color){ self.need(130); g.fillStyle = '#f2f2f7'; g.fillRect(M, y, W - 2 * M, 112); g.fillStyle = '#8e8e93'; g.font = '700 21px ' + FONT; g.fillText(label.toUpperCase(), M + 26, y + 20); g.fillStyle = color || '#111'; g.font = '800 46px ' + FONT; g.fillText(value, M + 26, y + 50); y += 132; };
    self.gap = function(n){ y += n; };
    self.done = function(){ if (c) pages.push(c); c = null;
      var imgs = [], list = pages.map(function(cv){ var u = cv.toDataURL('image/jpeg', 0.86), b = atob(u.split(',')[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); imgs.push(u); return { w: cv.width, h: cv.height, bytes: a }; });
      pages.forEach(function(cv){ cv.width = cv.height = 0; });
      return { blob: pdfBlob(list, title), pages: list.length, imgs: imgs }; };   /* imgs: the page pictures, for the in-app reader (v6.9.77) */
    page(); return self;
  }
  function pdfBlob(pages, title){
    if (typeof makePdf === 'function') return makePdf(pages, title);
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
  /* v6.9.98: u.docRevised = {'YYYY-MM': date} marks that month's statement + invoice as a corrected copy */
  function rev(u, k){ return (u.docRevised || {})[k] ? 'Revised ' : ''; }
  function statementPdf(u, k){
    var S = stmtData(u, k), p = S.p, t = u.tenant || {}, D = Doc('Rent statement — ' + monTxt(k));
    D.band(rev(u, k) + 'Rent Statement', monTxt(k) + '  ·  ' + landlord(p), 'Due ' + dayTxt(S.due));
    D.kv('Tenant', t.name || ''); D.kv('Unit', [p.address || p.name, u.name].filter(Boolean).join(', '));
    D.kv('Statement date', dayTxt(today()));
    if (rev(u, k)) D.kv('Replaces', 'Earlier statement');
    D.box('Total due by ' + dayTxt(S.due), S.total > 0 ? money(S.total) : S.total < 0 ? 'Credit ' + money(-S.total) : '$0.00', S.total > S.rent + 0.004 ? '#d70015' : S.total > 0 ? '#111' : '#1f9d48');
    D.head('Activity');
    var xs = [M, M + 170, W - M - 420, W - M - 210];
    D.cols(['Date', 'Description', 'Amount', 'Balance'], xs, '800 20px ' + FONT, '#8e8e93', 2);
    D.cols(['', 'Balance forward', '', money(S.opening)], xs, '600 23px ' + FONT, '#333', 2); D.rule();
    S.rows.forEach(function(r){ D.cols([dayTxt(r.d), r.t, (r.amt < 0 ? '' : '') + money(r.amt), money(r.bal)], xs, (r.kind === 'late' ? '700 ' : '500 ') + '23px ' + FONT, function(i){ return i === 2 ? (r.kind === 'pay' ? '#1f9d48' : r.kind === 'late' ? '#d70015' : '#111') : r.kind === 'late' ? '#d70015' : '#222'; }, 2); });
    D.gap(6); D.head('Summary');
    var pastDue = S.total - S.rent; if (Math.abs(pastDue) > 0.004 && S.total > 0) D.kv(pastDue > 0 ? 'Past due before ' + monTxt(k) : 'Credit before ' + monTxt(k), money(pastDue), pastDue > 0 ? '#d70015' : '#1f9d48');
    D.kv((S.split ? 'Your share of the rent for ' : 'Rent for ') + monTxt(k), money(S.rent)); if (S.fees) D.kv('Late fees charged (all time)', money(S.fees), '#d70015');
    D.kv('Total due by ' + dayTxt(S.due), money(Math.max(0, S.total)), null, true);
    if (S.late) { D.gap(8); D.wrap('A late fee of ' + money(S.late.fee) + ' is added if rent is not paid in full by ' + dayTxt(S.late.by) + '.', '600 23px ' + FONT, '#d70015'); }
    if (p.payInfo) { D.head('How to pay'); D.wrap(p.payInfo, '500 24px ' + FONT, '#222'); }
    D.gap(16); D.wrap('Questions? ' + [landlord(p), p.landlordPhone, p.landlordEmail].filter(Boolean).join(' · '), '500 21px ' + FONT, '#8e8e93');
    var r = D.done(); r.name = ('Rent Statement ' + monTxt(k) + ' ' + (p.address || p.name || '') + ' ' + (u.name || '')).replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf'; return r;
  }
  /* v6.9.98 — monthly invoice to the agency that pays part of the rent, with its account ledger (charges and payments
     received) on the same page. Liberty Housing (Dec 30, 2026): "bill only Liberty Housing's share. Do not list the
     client's share" — so nothing here may show the full rent or what the tenant pays. */
  function invNo(u, k){ var p = job(u.jobId) || {}; return ['INV', k, (String(p.address || '').match(/\d+/) || [''])[0], String(u.name || '').replace(/\W/g, '')].filter(Boolean).join('-'); }
  function invoicePdf(u, k){
    var S = stmtData(u, k, 'agency'), p = S.p, a = u.agency || {}, D = Doc('Rent invoice ' + invNo(u, k));
    D.band(rev(u, k) + 'Rent Invoice', monTxt(k) + '  ·  ' + landlord(p), 'Due ' + dayTxt(S.due));
    D.kv('Bill to', a.name || ''); if (a.contact) D.kv('Attention', a.contact);
    D.kv('From', landlord(p)); D.kv('Invoice number', invNo(u, k)); D.kv('Invoice date', dayTxt(today()));
    D.kv('Client', (u.tenant || {}).name || ''); D.kv('Unit', [p.address || p.name, u.name].filter(Boolean).join(', '));
    if (rev(u, k)) D.kv('Replaces', 'Earlier bill');
    D.box('Amount due by ' + dayTxt(S.due), S.total < 0 ? 'Credit ' + money(-S.total) : money(S.total));
    D.head('This invoice'); D.kv(a.name + ' rent — ' + monTxt(k), money(S.rent));
    var before = Math.round((S.total - S.rent) * 100) / 100; if (before) D.kv(before > 0 ? 'Balance from earlier months' : 'Payments and credits', money(before));
    D.kv('Amount due', money(Math.max(0, S.total)), null, true);
    D.gap(6); D.head('Account ledger — ' + a.name);
    var xs = [M, M + 170, W - M - 420, W - M - 210];
    D.cols(['Date', 'Description', 'Amount', 'Balance'], xs, '800 20px ' + FONT, '#8e8e93', 2);
    D.cols(['', 'Balance forward', '', money(S.opening)], xs, '600 23px ' + FONT, '#333', 2); D.rule();
    S.rows.forEach(function(r){ D.cols([dayTxt(r.d), r.t, money(r.amt), money(r.bal)], xs, '500 23px ' + FONT, function(i){ return i === 2 && r.kind === 'pay' ? '#1f9d48' : '#222'; }, 2); });
    D.gap(16); D.wrap('Questions? ' + [landlord(p), p.landlordPhone, p.landlordEmail].filter(Boolean).join(' · '), '500 21px ' + FONT, '#8e8e93');
    var r = D.done(); r.name = ('Rent Invoice ' + monTxt(k) + ' ' + (p.address || p.name || '') + ' ' + (u.name || '')).replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf'; return r;
  }
  function invoiceEmail(u, k){ var p = job(u.jobId) || {}, S = stmtData(u, k, 'agency'), a = u.agency || {};
    return { to: a.email || '', subject: (rev(u, k) ? 'Revised rent invoice — ' : 'Rent invoice — ') + monTxt(k) + ' — ' + [p.address || p.name, u.name].filter(Boolean).join(' '),
      body: 'Hi ' + (String(a.contact || '').split(' ')[0] || a.name) + ',\n\nAttached is the ' + monTxt(k) + ' rent invoice for ' + ((u.tenant || {}).name || 'your client') + ' at ' + [p.address || p.name, u.name].filter(Boolean).join(', ') + '. Amount due by ' + dayTxt(S.due) + ': ' + money(Math.max(0, S.total)) + '. Your account ledger is on the same page.' + (rev(u, k) ? ' This replaces any ' + monTxt(k) + ' statement or invoice you got earlier.' : '') + '\n\nThank you,\n' + landlord(p) }; }
  function ledgerPdf(p, k){
    var L = ledgerData(p, k), D = Doc('Owner ledger — ' + monTxt(k));
    D.band('Owner Ledger', monTxt(k) + '  ·  ' + (p.address || p.name), 'Net ' + money(L.net));
    D.kv('Owner', p.ownerName || '—'); D.kv('Property', addr(p)); D.kv('Managed by', landlord(p)); D.kv('Period', dayTxt(k + '-01') + ' – ' + dayTxt(lastDay(k)));
    D.head('Rent by unit');
    var xs = [M, M + 110, M + 380, M + 545, M + 715, M + 880];
    D.cols(['Unit', 'Tenant', 'Rent', 'Late fees', 'Collected', 'Owes'], xs, '800 20px ' + FONT, '#8e8e93', 2);
    L.units.forEach(function(x){ D.cols([x.u.name || '', x.tenant, money(x.rent), x.late ? money(x.late) : '—', money(x.paid), x.bal > 0 ? money(x.bal) : x.bal < 0 ? 'Credit ' + money(-x.bal) : '$0.00'], xs, '500 23px ' + FONT, function(i){ return i === 5 && x.bal > 0.004 ? '#d70015' : i === 4 ? '#1f9d48' : '#222'; }, 2); });
    D.rule(); D.cols(['', 'Total', money(L.units.reduce(function(s, x){ return s + x.rent; }, 0)), money(L.units.reduce(function(s, x){ return s + x.late; }, 0)), money(L.collected), money(L.owed)], xs, '800 23px ' + FONT, '#111', 2);
    var xp = [M, M + 170, M + 560, W - M - 210], xe = [M, M + 170, M + 470, W - M - 210];
    L.units.forEach(function(x){
      if (!x.allPays.length && !x.rep.length && x.tenant === 'Vacant') return;
      D.head('Unit ' + (x.u.name || '') + ' · ' + x.tenant);
      D.text('PAYMENTS RECEIVED', '800 18px ' + FONT, '#8e8e93'); D.gap(28);
      if (!x.allPays.length) D.wrap('No payments on file.', '500 22px ' + FONT, '#8e8e93');
      x.allPays.forEach(function(r){ D.cols([dayTxt(r.d), r.month ? 'For ' + monTxt(r.month) : 'Payment', r.method || '', money(r.amount)], xp, '500 22px ' + FONT, function(i){ return i === 3 ? '#1f9d48' : '#222'; }, 3); });
      if (x.allPays.length) { D.rule(); D.cols(['', 'Received to date', '', money(x.toDate)], xp, '800 22px ' + FONT, '#111', 3); }
      D.gap(6); D.text('REPAIRS · ' + monTxt(k).toUpperCase(), '800 18px ' + FONT, '#8e8e93'); D.gap(28);
      if (!x.rep.length) D.wrap('None this month.', '500 22px ' + FONT, '#8e8e93');
      else { x.rep.forEach(function(c){ D.cols([dayTxt(c.date), c.who, c.desc, money(c.amount)], xe, '500 22px ' + FONT, '#222', 3); }); D.rule(); D.cols(['', '', 'Unit repairs', money(x.repSum)], xe, '800 22px ' + FONT, '#d70015', 3); }
    });
    if (L.building.length) { D.head('Building · shared areas'); L.building.forEach(function(c){ D.cols([dayTxt(c.date), c.who, c.desc, money(c.amount)], xe, '500 22px ' + FONT, '#222', 3); }); D.rule(); D.cols(['', '', 'Building repairs', money(L.buildingSum)], xe, '800 22px ' + FONT, '#d70015', 3); }
    if (L.noUnit.length) { D.head('Repairs not yet tied to a unit'); L.noUnit.forEach(function(c){ D.cols([dayTxt(c.date), c.who, c.desc, money(c.amount)], xe, '500 22px ' + FONT, '#222', 3); }); }
    D.head('Summary — ' + monTxt(k));
    D.kv('Rent collected', money(L.collected), '#1f9d48'); D.kv('Repairs & expenses', money(-L.spent), L.spent ? '#d70015' : null);
    D.kv('Net to owner', money(L.net), L.net < 0 ? '#d70015' : '#111', true); if (L.owed > 0.004) D.kv('Rent still owed by tenants', money(L.owed), '#d70015');
    D.head('Year to date — ' + k.slice(0, 4)); D.kv('Collected', money(L.ytd.collected)); D.kv('Repairs & expenses', money(-L.ytd.spent)); D.kv('Net to owner', money(L.ytd.net), L.ytd.net < 0 ? '#d70015' : '#111', true);
    var r = D.done(); r.name = ('Owner Ledger ' + monTxt(k) + ' ' + (p.address || p.name || '')).replace(/[^\w\s.-]/g, '').replace(/\s+/g, ' ').trim() + '.pdf'; return r;
  }
  function stmtEmail(u, k){ var p = job(u.jobId) || {}, S = stmtData(u, k), t = u.tenant || {};
    return { to: t.email || '', subject: (rev(u, k) ? 'Revised rent statement — ' : 'Rent statement — ') + monTxt(k) + ' — ' + [p.address || p.name, u.name].filter(Boolean).join(' '),
      body: 'Hi ' + String(t.name || '').split(' ')[0] + ',\n\nYour ' + rev(u, k).toLowerCase() + 'rent statement for ' + monTxt(k) + ' is attached.' + (rev(u, k) ? ' It replaces the ' + monTxt(k) + ' statement you got earlier, so please use this one.' : '') + ' ' + (S.split ? 'Your share' : 'Total') + ' due by ' + dayTxt(S.due) + ': ' + money(Math.max(0, S.total)) + '.' + (p.payInfo ? '\n\nHow to pay: ' + p.payInfo : '') + '\n\nThank you,\n' + landlord(p) }; }
  function ledgerEmail(p, k){ var L = ledgerData(p, k);
    return { to: p.ownerEmail || '', subject: 'Owner ledger — ' + monTxt(k) + ' — ' + (p.address || p.name),
      body: 'Hi ' + String(p.ownerName || '').split(' ')[0] + ',\n\nAttached is the ledger for ' + (p.address || p.name) + ' for ' + monTxt(k) + '.\nRent collected: ' + money(L.collected) + '\nRepairs & expenses: ' + money(L.spent) + '\nNet: ' + money(L.net) + (L.owed > 0.004 ? '\nRent still owed by tenants: ' + money(L.owed) : '') + '\n\nThank you,\n' + landlord(p) }; }

  /* ── used by the monthly auto-send: same numbers + PDFs as the app ── */
  function b64(blob){ return new Promise(function(res){ var fr = new FileReader(); fr.onload = function(){ res(String(fr.result).split(',')[1]); }; fr.readAsDataURL(blob); }); }
  function S_on(u, k){ return window.bpRentSplit.on(u, k); }
  window.bpRentDocsBuild = function(type, k){
    var out = [];
    if (type === 'stmt') props().forEach(function(p){ tenanted(p.id).forEach(function(u){ var m = stmtEmail(u, k), d = statementPdf(u, k); out.push({ type: 'stmt', key: u.id, month: k, to: m.to, subject: m.subject, body: m.body, filename: d.name, blob: d.blob, sent: !!sentLog('stmt', u.id, k), who: (u.tenant || {}).name });
      if (S_on(u, k)) { var im = invoiceEmail(u, k), id = invoicePdf(u, k); out.push({ type: 'inv', key: u.id, month: k, to: im.to, subject: im.subject, body: im.body, filename: id.name, blob: id.blob, sent: !!sentLog('inv', u.id, k), who: u.agency.name }); } }); });
    else props().forEach(function(p){ if (!tenanted(p.id).length && !units(p.id).length) return; var m = ledgerEmail(p, k), d = ledgerPdf(p, k); out.push({ type: 'ledger', key: p.id, month: k, to: m.to, subject: m.subject, body: m.body, filename: d.name, blob: d.blob, sent: !!sentLog('ledger', p.id, k), who: p.ownerName || '' }); });
    return Promise.all(out.map(function(x){ return b64(x.blob).then(function(s){ x.pdf = s; delete x.blob; return x; }); })).then(function(){ return { settings: JSON.parse(JSON.stringify(settings())), items: out }; });
  };
  window.bpRentDocsData = { account: account, stmtData: stmtData, ledgerData: ledgerData, statementPdf: statementPdf, invoicePdf: invoicePdf, invoiceEmail: invoiceEmail, ledgerPdf: ledgerPdf };

  /* ── the screen ── */
  var CSS = document.createElement('style'); CSS.id = 'bp-v6973-css';
  CSS.textContent = '#bp-rd{position:fixed;inset:0;z-index:2147481500;background:var(--bg,#0f0f0f);color:var(--text,#f0f0f0);display:flex;flex-direction:column;font-family:inherit}'
    + '#bp-rd .rd-top{display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top,0px)) 12px 8px;background:var(--card,#1a1a1a);border-bottom:1px solid var(--border,#2a2a2a)}'
    + '#bp-rd .rd-ib{min-width:44px;height:44px;border-radius:22px;border:1px solid var(--border,#333);background:transparent;color:var(--text,#f0f0f0);display:flex;align-items:center;justify-content:center;cursor:pointer;font:inherit;font-weight:800;padding:0 10px;gap:4px}'
    + '#bp-rd .rd-top b{flex:1;min-width:0;font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-rd .rd-body{flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px 14px calc(110px + env(safe-area-inset-bottom,0px));max-width:820px;width:100%;margin:0 auto;box-sizing:border-box}'
    + '#bp-rd .rd-mon{display:flex;align-items:center;justify-content:center;gap:10px;margin:2px 0 12px}#bp-rd .rd-mon b{font-size:18px;font-weight:900;min-width:150px;text-align:center}'
    + '#bp-rd .rd-h{font-size:12px;font-weight:900;letter-spacing:.06em;text-transform:uppercase;color:var(--muted,#8e8e93);margin:16px 2px 6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-rd .rd-card{background:var(--card,#1a1a1a);border:1px solid var(--border,#2a2a2a);border-radius:16px;margin-bottom:10px;overflow:hidden}'
    + '#bp-rd .rd-row{padding:12px 14px;border-top:1px solid var(--border,#2a2a2a)}#bp-rd .rd-row:first-child{border-top:none}'
    + '#bp-rd .rd-n{display:flex;align-items:baseline;gap:8px}#bp-rd .rd-n b{flex:1;min-width:0;font-size:16px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#bp-rd .rd-n span{font-size:16px;font-weight:900;white-space:nowrap}'
    + '#bp-rd small{display:block;font-size:12.5px;font-weight:700;color:var(--muted,#8e8e93);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '#bp-rd .rd-acts{display:flex;gap:6px;margin-top:9px;flex-wrap:wrap}'
    + '#bp-rd .rd-b{min-height:40px;border-radius:12px;border:1px solid var(--border,#333);background:transparent;color:#0A84FF;font:inherit;font-size:14px;font-weight:800;padding:0 12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer}'
    + '#bp-rd .rd-b.go{background:#0A84FF;border-color:#0A84FF;color:#fff}#bp-rd .rd-b.warn{color:#FF9F0A;border-color:rgba(255,159,10,.5)}'
    + '#bp-rd .rd-sw{display:flex;align-items:center;gap:10px;padding:12px 14px}#bp-rd .rd-sw .t{flex:1;min-width:0;font-weight:800}'
    + '#bp-rd .rd-tg{width:52px;height:32px;border-radius:16px;background:#3a3a3c;position:relative;border:none;cursor:pointer;flex:none}#bp-rd .rd-tg::after{content:"";position:absolute;top:3px;left:3px;width:26px;height:26px;border-radius:13px;background:#fff;transition:left .15s}#bp-rd .rd-tg.on{background:#30D158}#bp-rd .rd-tg.on::after{left:23px}'
    + '#bp-rd .rd-in{width:100%;box-sizing:border-box;min-height:44px;border-radius:12px;border:1px solid var(--border,#333);background:var(--bg,#0f0f0f);color:var(--text,#f0f0f0);font:inherit;font-size:16px;padding:8px 12px;margin-top:6px}'
    + '#bp-rd .rd-day{width:64px;min-height:36px;margin:0;text-align:center}';
  document.head.appendChild(CSS);
  function svg(p, s){ return '<svg viewBox="0 0 24 24" style="width:' + (s || 20) + 'px;height:' + (s || 20) + 'px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0">' + p + '</svg>'; }
  var IC = { back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', doc: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>', text: '<path d="M21 12a8 8 0 01-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1121 12z"/>', person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5"/>', ledger: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', wrench: '<path d="M14.7 6.3a4 4 0 00-5.4 5.1L3 17.7 6.3 21l6.3-6.3a4 4 0 005.1-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>' };
  var V = { k: null, kl: null, root: null };
  function defStmtMonth(){ var d = new Date(); return monKey(d.getDate() >= 20 ? new Date(d.getFullYear(), d.getMonth() + 1, 1) : d); }
  function defLedgerMonth(){ var d = new Date(); return monKey(d.getDate() <= 15 ? new Date(d.getFullYear(), d.getMonth() - 1, 1) : d); }
  window.bpRentDocs = function(tab){
    if (!V.k) V.k = defStmtMonth(); if (!V.kl) V.kl = defLedgerMonth();
    if (!V.root) { V.root = document.createElement('div'); V.root.id = 'bp-rd'; document.body.appendChild(V.root); V.root.addEventListener('click', onClick); V.root.addEventListener('change', onChange); }
    draw();
  };
  function close(){ if (V.root) { V.root.remove(); V.root = null; } try { if (A() && A().draw) A().draw(); } catch(e){} }
  function sentTxt(x){ return x ? 'Sent ' + dayTxt(x.date) + ' · ' + (x.how === 'auto' ? 'auto email' : x.how) + (x.to ? ' · ' + x.to : '') : ''; }
  function draw(){
    var R = V.root; if (!R) return; var st = (R.querySelector('.rd-body') || {}).scrollTop || 0, S = settings(), P = props();
    var h = '<div class="rd-top"><button class="rd-ib" data-a="close" aria-label="Back">' + svg(IC.back, 22) + '</button><b>Statements &amp; ledgers</b></div><div class="rd-body">';
    if (!P.length) h += '<div class="rd-card"><div class="rd-row">No rental properties yet. Add one in Rentals first.</div></div>';
    /* tenant statements */
    h += '<div class="rd-h">Rent statements &amp; invoices</div><div class="rd-mon"><button class="rd-ib" data-a="m-" data-w="k">' + svg(IC.back) + '</button><b>' + monTxt(V.k) + '</b><button class="rd-ib" data-a="m+" data-w="k">' + svg(IC.next) + '</button></div><div class="rd-card">';
    var anyT = false;
    P.forEach(function(p){ tenanted(p.id).forEach(function(u){ anyT = true; var S2 = stmtData(u, V.k), t = u.tenant || {}, log = sentLog('stmt', u.id, V.k);
      h += '<div class="rd-row"><div class="rd-n"><b>' + E(t.name) + '</b><span style="color:' + (S2.total > S2.rent + 0.004 ? '#FF453A' : S2.total > 0 ? '#FF9F0A' : '#30D158') + '">' + (S2.total >= 0 ? money(S2.total) : 'Credit ' + money(-S2.total)) + '</span></div>'
        + '<small>' + E([p.name, u.name].filter(Boolean).join(' · ')) + ' · due ' + dayTxt(S2.due) + (S2.fees ? ' · late fees ' + money(S2.fees) : '') + '</small>'
        + (log ? '<small style="color:#30D158">' + E(sentTxt(log)) + '</small>' : '')
        + '<div class="rd-acts"><button class="rd-b" data-a="spdf" data-u="' + E(u.id) + '">' + svg(IC.doc, 16) + 'Preview</button>'
        + '<button class="rd-b' + (t.email ? ' go' : ' warn') + '" data-a="smail" data-u="' + E(u.id) + '">' + svg(IC.mail, 16) + (t.email ? 'Email' : 'No email') + '</button>'
        + (t.phone ? '<button class="rd-b" data-a="stext" data-u="' + E(u.id) + '">' + svg(IC.text, 16) + 'Text</button>' : '')
        + (S2.fees ? '<button class="rd-b" data-a="waive" data-u="' + E(u.id) + '">Waive a late fee</button>' : '') + '</div></div>';
      if (S2.split) { var a = u.agency, I2 = stmtData(u, V.k, 'agency'), il = sentLog('inv', u.id, V.k);   /* v6.9.98 */
        h += '<div class="rd-row"><div class="rd-n"><b>' + E(a.name) + '</b><span style="color:' + (I2.total > I2.rent + 0.004 ? '#FF453A' : I2.total > 0 ? '#FF9F0A' : '#30D158') + '">' + (I2.total >= 0 ? money(I2.total) : 'Credit ' + money(-I2.total)) + '</span></div>'
          + '<small>Invoice · ' + E([p.name, u.name].filter(Boolean).join(' · ')) + ' · due ' + dayTxt(I2.due) + '</small>'
          + (il ? '<small style="color:#30D158">' + E(sentTxt(il)) + '</small>' : '')
          + '<div class="rd-acts"><button class="rd-b" data-a="ipdf" data-u="' + E(u.id) + '">' + svg(IC.doc, 16) + 'Preview</button><button class="rd-b' + (a.email ? ' go' : ' warn') + '" data-a="imail" data-u="' + E(u.id) + '">' + svg(IC.mail, 16) + (a.email ? 'Email' : 'No email') + '</button></div></div>'; } }); });
    if (!anyT) h += '<div class="rd-row"><small style="white-space:normal">No units with a tenant and rent yet.</small></div>';
    h += '</div>';
    /* owner ledgers */
    h += '<div class="rd-h">Owner ledgers</div><div class="rd-mon"><button class="rd-ib" data-a="m-" data-w="kl">' + svg(IC.back) + '</button><b>' + monTxt(V.kl) + '</b><button class="rd-ib" data-a="m+" data-w="kl">' + svg(IC.next) + '</button></div>';
    P.forEach(function(p){ var L = ledgerData(p, V.kl), log = sentLog('ledger', p.id, V.kl);
      h += '<div class="rd-card"><div class="rd-row"><div class="rd-n"><b>' + E(p.name) + '</b><span style="color:' + (L.net < 0 ? '#FF453A' : '#30D158') + '">Net ' + money(L.net) + '</span></div>'
        + '<small>Collected ' + money(L.collected) + ' · expenses ' + money(L.spent) + (L.owed > 0.004 ? ' · <span style="color:#FF453A">owed ' + money(L.owed) + '</span>' : '') + '</small>'
        + '<div data-a="owner" data-p="' + E(p.id) + '" style="display:flex;align-items:center;gap:8px;margin-top:8px;cursor:pointer;color:' + (p.ownerEmail ? 'var(--text,#f0f0f0)' : '#FF9F0A') + ';font-weight:800;font-size:14px">' + svg(IC.person, 18) + '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + (p.ownerName || p.ownerEmail ? E([p.ownerName, p.ownerEmail].filter(Boolean).join(' · ')) : 'Add the owner’s name and email') + '</span><span style="color:#0A84FF;font-size:13px">Edit</span></div>'
        + pickRow(p, L)
        + (log ? '<small style="color:#30D158">' + E(sentTxt(log)) + '</small>' : '')
        + '<div class="rd-acts"><button class="rd-b" data-a="lpdf" data-p="' + E(p.id) + '">' + svg(IC.ledger, 16) + 'Preview</button>'
        + '<button class="rd-b' + (p.ownerEmail ? ' go' : ' warn') + '" data-a="lmail" data-p="' + E(p.id) + '">' + svg(IC.mail, 16) + (p.ownerEmail ? 'Email' : 'No email') + '</button></div></div></div>'; });
    /* automatic */
    h += '<div class="rd-h">Email automatically</div><div class="rd-card"><div class="rd-sw">' + svg(IC.clock, 20) + '<span class="t">Send from my Gmail each month</span><button class="rd-tg' + (S.auto ? ' on' : '') + '" data-a="auto" aria-label="Email automatically"></button></div>'
      + '<div class="rd-row" style="font-weight:700;font-size:14px;line-height:1.5">Tenant statements and agency invoices: the 25th, for next month<br>Owner ledgers: the 1st, for the month that just ended</div>'
      + '<div class="rd-row"><small style="white-space:normal;line-height:1.4">' + ((S.auto ? 'On. Each one goes from your Gmail with the PDF attached and a copy to you. Anything already sent that month is skipped. Tenants and owners with no email are skipped — you’ll see them here.' : 'Off. Turn it on once the PDFs look right.') + ' Tap Preview on any statement to see exactly what goes out — next month’s are ready to check any time before the 25th.') + '</small></div></div>';
    h += '<div class="rd-h">Statement settings</div><div class="rd-card"><div class="rd-row" style="font-size:14px;font-weight:700">Late fee and grace days come from each unit’s lease. "Statement is from" and "How to pay" are set per property in Rentals › Statement.</div></div>';
    R.innerHTML = h + '</div>'; R.querySelector('.rd-body').scrollTop = st;
  }
  function pickRow(p, L){
    var inMon = costItems(p).filter(function(x){ return x.date.slice(0, 7) === V.kl && !x.o.ownerLedger; }).length;
    return '<div data-a="pick" data-p="' + E(p.id) + '" style="display:flex;align-items:center;gap:8px;margin-top:8px;cursor:pointer;font-weight:800;font-size:14px">' + svg(IC.wrench, 18)
      + '<span style="flex:1;min-width:0;line-height:1.3">' + (L.exp.length ? 'Repairs ' + L.exp.length + ' · <span style="color:#FF453A">' + money(L.spent) + '</span>' : 'Repairs: none') + (inMon ? ' <span style="color:var(--muted,#8e8e93)">· ' + inMon + ' to pick</span>' : '') + '</span><span style="color:#0A84FF;font-size:13px">Select</span></div>';
  }
  function pickSheet(p){
    var k = V.kl, older = false, ov = document.createElement('div'); ov.id = 'rd-pick';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147482600;background:rgba(0,0,0,.55);display:flex;align-items:' + (MAC ? 'center' : 'flex-end') + ';justify-content:center';
    function paint(){
      var all = costItems(p), list = all.filter(function(x){ return x.o.ownerLedger === k || (!x.o.ownerLedger && (older ? x.date.slice(0, 7) <= k : x.date.slice(0, 7) === k)); }).reverse();
      var picked = all.filter(function(x){ return x.o.ownerLedger === k; }), sum = picked.reduce(function(s, x){ return s + x.amount; }, 0), noU = picked.filter(function(x){ return !x.unit; }).length;
      ov.innerHTML = '<div class="bp-fit-skip" data-bp-wrap="1" style="background:var(--card,#1c1c1e);color:var(--text,#fff);width:100%;max-width:520px;max-height:86vh;display:flex;flex-direction:column;border-radius:' + (MAC ? '18px' : '18px 18px 0 0') + ';padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));font-family:inherit;box-sizing:border-box">'
        + '<div style="font-size:19px;font-weight:900;line-height:1.25">Pick repairs · ' + E(monTxt(k)) + '</div>'
        + '<div style="font-size:13px;color:var(--muted,#8e8e93);font-weight:700;margin:4px 0 10px;line-height:1.35">' + E(p.name) + ' owner ledger · tap to add or remove · ' + picked.length + ' added · <span style="color:#FF453A">' + money(sum) + '</span>' + (noU ? ' · <span style="color:#FF9F0A">' + noU + ' need a unit</span>' : '') + '</div>'
        + '<div style="flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch">'
        + (list.length ? list.map(function(x){ var on = x.o.ownerLedger === k;
            return '<button data-t="' + E(x.src + ':' + x.id) + '" style="width:100%;display:flex;align-items:center;gap:10px;text-align:left;min-height:56px;padding:8px 10px;margin-top:6px;border-radius:12px;font:inherit;cursor:pointer;color:var(--text,#fff);background:' + (on ? 'rgba(10,132,255,.14)' : 'transparent') + ';border:1px solid ' + (on ? '#0A84FF' : 'var(--border,#333)') + '">'
              + '<span style="width:24px;height:24px;border-radius:12px;flex:none;display:flex;align-items:center;justify-content:center;border:2px solid ' + (on ? '#0A84FF' : '#636366') + ';background:' + (on ? '#0A84FF' : 'transparent') + ';color:#fff">' + (on ? svg('<path d="M5 12l5 5 9-10"/>', 16) : '') + '</span>'
              + '<span style="flex:1;min-width:0"><b style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;font-size:15px;font-weight:800;line-height:1.3;overflow:hidden;white-space:normal;overflow-wrap:anywhere">' + E(x.who) + (x.desc ? ' — ' + E(x.desc) : '') + '</b><small style="display:block;font-size:12.5px;color:var(--muted,#8e8e93);font-weight:700">' + E(dayTxt(x.date)) + '</small></span>'
              + '<b style="flex:none;font-size:15px;font-weight:900;color:' + (on ? '#FF453A' : 'var(--text,#fff)') + '">' + money(x.amount) + '</b></button>'
              + (on && units(p.id).length ? '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:6px 0 4px 34px"><span style="font-size:12.5px;font-weight:800;color:' + (x.unit ? 'var(--muted,#8e8e93)' : '#FF9F0A') + '">' + (x.unit ? 'Unit' : 'Pick the unit') + '</span>'
                  + units(p.id).concat([{ id: 'building', name: 'Building' }]).map(function(u){ var sel = x.unit === u.id; return '<button data-u="' + E(u.id) + '" data-for="' + E(x.src + ':' + x.id) + '" style="min-height:32px;padding:0 12px;border-radius:16px;font:800 13px/1 inherit;font-family:inherit;cursor:pointer;white-space:nowrap;color:' + (sel ? '#fff' : '#0A84FF') + ';background:' + (sel ? '#0A84FF' : 'transparent') + ';border:1px solid #0A84FF">' + E(u.name || 'Unit') + '</button>'; }).join('') + '</div>' : ''); }).join('')
          : '<div style="padding:14px 4px;font-weight:700;color:var(--muted,#8e8e93)">No repairs or expenses dated ' + E(monTxt(k)) + ' for this property.</div>')
        + (older ? '' : '<button data-x="older" style="' + BTN('transparent', '#0A84FF', 1) + '">Show earlier months too</button>')
        + '</div><button data-x="close" style="' + BTN('#0A84FF', '#fff') + ';flex:none">Done</button></div>';
    }
    paint(); document.body.appendChild(ov);
    ov.onclick = function(ev){ if (ev.target === ov) { ov.remove(); draw(); return; }
      var t = ev.target.closest('[data-t]'), x = ev.target.closest('[data-x]');
      var ub = ev.target.closest('[data-u]');
      if (ub) { var it2 = costItems(p).find(function(c){ return c.src + ':' + c.id === ub.getAttribute('data-for'); }); if (!it2) return;
        it2.o.ledgerUnit = ub.getAttribute('data-u'); it2.o.updatedAt = iso(); persist(); var sc0 = ov.querySelector('div[style*="overflow:auto"]'), top0 = sc0 ? sc0.scrollTop : 0; paint(); sc0 = ov.querySelector('div[style*="overflow:auto"]'); if (sc0) sc0.scrollTop = top0; return; }
      if (t) { var id = t.getAttribute('data-t'), it = costItems(p).find(function(c){ return c.src + ':' + c.id === id; }); if (!it) return;
        it.o.ownerLedger = it.o.ownerLedger === k ? '' : k; it.o.updatedAt = iso(); persist(); var sc = ov.querySelector('div[style*="overflow:auto"]'), top = sc ? sc.scrollTop : 0; paint(); sc = ov.querySelector('div[style*="overflow:auto"]'); if (sc) sc.scrollTop = top; return; }
      if (x && x.getAttribute('data-x') === 'older') { older = true; paint(); return; }
      if (x && x.getAttribute('data-x') === 'close') { ov.remove(); draw(); } };
  }
  /* v6.9.78 — on a rental's space: Belongs to  #1 · #2 · Building (sets every repair in it) */
  function spaceUnitRow(){
    var host = MAC ? document.getElementById('modal-room-detail') : document.getElementById('s-room-detail'); if (!host) return;
    var rid = host.getAttribute('data-room-id'), sp = rid && (DB.rooms || []).find(function(r){ return r && r.id === rid; });
    var old = host.querySelector('#rd-sp-unit');
    var p = sp && job(sp.jobId), us = p && p.rental ? units(p.id) : [];
    if (!sp || sp.unit || !us.length) { if (old) old.remove(); return; }
    var sig = rid + ':' + (sp.unitId || '') + ':' + us.map(function(u){ return u.id + u.name; }).join(',');
    if (old && old.getAttribute('data-sig') === sig) return;
    var anchor = host.querySelector('#bp-scan-sec') || [].slice.call(host.querySelectorAll(MAC ? '.sec-hdr' : '.section-header')).find(function(h){ return /^\s*Checklist\b/i.test(h.textContent); });
    if (!anchor) return;
    var row = old || document.createElement('div'); row.id = 'rd-sp-unit'; row.setAttribute('data-sig', sig);
    row.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin:' + (MAC ? '0 0 14px' : '4px 16px 14px');
    row.innerHTML = '<span style="font-size:13px;font-weight:800;color:' + (sp.unitId ? 'var(--muted,#8e8e93)' : '#FF9F0A') + ';margin-right:4px">' + (sp.unitId ? 'Belongs to' : 'Which unit?') + '</span>'
      + us.concat([{ id: 'building', name: 'Building' }]).map(function(u){ var on = sp.unitId === u.id;
          return '<button type="button" data-su="' + E(u.id) + '" style="min-height:34px;padding:0 14px;border-radius:17px;font:800 13px/1 inherit;font-family:inherit;cursor:pointer;white-space:nowrap;color:' + (on ? '#fff' : '#0A84FF') + ';background:' + (on ? '#0A84FF' : 'transparent') + ';border:1px solid #0A84FF">' + E(u.name || 'Unit') + '</button>'; }).join('');
    row.onclick = function(e){ var b = e.target.closest('[data-su]'); if (!b) return; sp.unitId = b.getAttribute('data-su'); sp.updatedAt = iso(); persist(); spaceUnitRow(); say((sp.name || 'Space') + ' belongs to ' + b.textContent); };
    if (!old) anchor.parentNode.insertBefore(row, anchor);
  }
  var suQ = 0;
  new MutationObserver(function(){ if (!suQ) suQ = requestAnimationFrame(function(){ suQ = 0; try { spaceUnitRow(); } catch(e){} }); }).observe(document.documentElement, { childList: true, subtree: true });
  function unitById(i){ return (DB.rooms || []).find(function(r){ return r && r.id === i; }); }
  function share(doc, mail, type, key, k){
    var file = null; try { file = new File([doc.blob], doc.name, { type: 'application/pdf' }); } catch(e){}
    var canShare = !!(file && navigator.canShare && navigator.share && (function(){ try { return navigator.canShare({ files: [file] }); } catch(e){ return false; } })());
    var ov = document.createElement('div'); ov.id = 'rd-share';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147482600;background:rgba(0,0,0,.55);display:flex;align-items:' + (MAC ? 'center' : 'flex-end') + ';justify-content:center';
    ov.innerHTML = '<div style="background:var(--card,#1c1c1e);color:var(--text,#fff);width:100%;max-width:520px;border-radius:' + (MAC ? '18px' : '18px 18px 0 0') + ';padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));font-family:inherit">'
      + '<div style="font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + E(doc.name) + '</div><div style="font-size:13px;color:var(--muted,#8e8e93);font-weight:700;margin:4px 0 12px">' + doc.pages + ' page' + (doc.pages > 1 ? 's' : '') + (mail && mail.to ? ' · to ' + E(mail.to) : '') + '</div>'
      + (mail && canShare ? '<button data-x="share" style="' + BTN('#0A84FF', '#fff') + '">' + svg(IC.mail, 18) + 'Email it (Mail opens with the PDF)</button>' : '')
      + (mail && !canShare ? '<button data-x="mailto" style="' + BTN('#0A84FF', '#fff') + '">' + svg(IC.mail, 18) + 'Save PDF + open email</button>' : '')
      + (!mail && canShare ? '<button data-x="share" style="' + BTN('#0A84FF', '#fff') + '">' + svg(IC.mail, 18) + 'Send — Mail, Messages…</button>' : '')
      + '<button data-x="view" style="' + BTN('transparent', '#0A84FF', 1) + '">' + svg(IC.doc, 18) + 'Open / save the PDF</button>'
      + (mail ? '<button data-x="mark" style="' + BTN('transparent', '#30D158', 1) + '">Mark as sent</button>' : '')
      + '<button data-x="close" style="' + BTN('transparent', 'var(--muted,#8e8e93)', 1) + '">Close</button></div>';
    document.body.appendChild(ov);
    var url = URL.createObjectURL(doc.blob);
    function open(){ var a = document.createElement('a'); a.href = url; a.download = doc.name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove(); }
    ov.onclick = function(ev){ var b = ev.target.closest('[data-x]'); if (ev.target === ov) { ov.remove(); return; } if (!b) return; var x = b.getAttribute('data-x');
      if (x === 'close') { ov.remove(); return; }
      if (x === 'view') { open(); return; }
      if (x === 'mark') { logSent(type, key, k, 'email', mail.to); ov.remove(); draw(); say('Marked as sent'); return; }
      if (x === 'share') { try { if (mail && mail.to && navigator.clipboard) navigator.clipboard.writeText(mail.to).catch(function(){}); } catch(e){}
        navigator.share({ files: [file], title: mail ? mail.subject : doc.name, text: mail ? mail.body : '' }).then(function(){ if (mail) { logSent(type, key, k, 'email', mail.to); draw(); } ov.remove(); }).catch(function(){});
        if (mail && mail.to) say('Email address copied — paste it in To'); return; }
      if (x === 'mailto') { open(); setTimeout(function(){ location.href = 'mailto:' + encodeURIComponent(mail.to) + '?subject=' + encodeURIComponent(mail.subject) + '&body=' + encodeURIComponent(mail.body + '\n\n(PDF attached: ' + doc.name + ')'); }, 400); logSent(type, key, k, 'email', mail.to); ov.remove(); draw(); }
    };
  }
  /* v6.9.77 — Stan: "i want to be able to see the statement prior to it going out". PDF / Email open the
     statement or ledger in the in-app reader first; sending happens from the reader's buttons. */
  function preview(doc, mail, type, key, k, sub, phone, textFn){
    if (typeof window.bpPdfReader !== 'function') return share(doc, mail, type, key, k);
    var acts = [];
    if (mail && mail.to) acts.push({ label: 'Email to ' + mail.to, primary: true, icon: IC.mail, run: function(){ share(doc, mail, type, key, k); } });
    else if (mail) acts.push({ label: type === 'ledger' ? 'Add the owner’s email to send' : 'No email on file — add it in Rentals', color: '#FF9F0A', run: function(r){ if (type === 'ledger') { r.close(); ownerSheet(job(key)); } else say('Add the tenant’s email in Rentals'); } });
    if (phone && textFn) acts.push({ label: 'Text', icon: IC.text, run: textFn });
    acts.push({ label: 'Share / Save', icon: IC.doc, run: function(){ share(doc, null, type, key, k); } });
    window.bpPdfReader({ name: doc.name.replace(/\.pdf$/i, ''), sub: sub, imgs: doc.imgs, blob: doc.blob, actions: acts, onClose: draw });
  }
  function BTN(bg, fg, line){ return 'width:100%;min-height:52px;border-radius:14px;margin-top:8px;font:inherit;font-size:16px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:8px;cursor:pointer;background:' + bg + ';color:' + fg + ';border:' + (line ? '1px solid var(--border,#333)' : 'none'); }
  function ownerSheet(p){
    var ov = document.createElement('div'); ov.id = 'rd-owner';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147482600;background:rgba(0,0,0,.55);display:flex;align-items:' + (MAC ? 'center' : 'flex-end') + ';justify-content:center';
    var f = function(l, k, v, t, m){ return '<div style="font-size:12px;font-weight:800;color:var(--muted,#8e8e93);text-transform:uppercase;margin-top:10px">' + l + '</div><input id="rdo-' + k + '" type="' + (t || 'text') + '"' + (m ? ' inputmode="' + m + '"' : '') + ' value="' + E(v || '') + '" style="width:100%;box-sizing:border-box;min-height:46px;border-radius:12px;border:1px solid var(--border,#333);background:var(--bg,#0f0f0f);color:var(--text,#f0f0f0);font:inherit;font-size:16px;padding:8px 12px;margin-top:4px"/>'; };
    ov.innerHTML = '<div style="background:var(--card,#1c1c1e);color:var(--text,#fff);width:100%;max-width:520px;border-radius:' + (MAC ? '18px' : '18px 18px 0 0') + ';padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));font-family:inherit">'
      + '<div style="font-size:19px;font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Owner · ' + E(p.name) + '</div>'
      + (!p.ownerName && !p.ownerEmail && (p.client || p.clientEmail) ? '<div style="font-size:12.5px;color:#FF9F0A;font-weight:800;margin-top:6px">Filled from this job’s client — change it if the owner is someone else.</div>' : '')
      + f('Owner name', 'name', p.ownerName || (!p.ownerEmail ? p.client : '')) + f('Email', 'email', p.ownerEmail || (!p.ownerName ? p.clientEmail : ''), 'email', 'email') + f('Cell', 'phone', p.ownerPhone || (!p.ownerName && !p.ownerEmail ? p.clientPhone : ''), 'tel', 'tel')
      + '<div style="display:flex;gap:8px;margin-top:14px"><button data-x="no" style="' + BTN('transparent', 'var(--text,#fff)', 1) + ';margin-top:0">Cancel</button><button data-x="ok" style="' + BTN('#0A84FF', '#fff') + ';margin-top:0">Save</button></div></div>';
    document.body.appendChild(ov);
    ov.onclick = function(ev){ var b = ev.target.closest('[data-x]'); if (ev.target === ov) return ov.remove(); if (!b) return;
      if (b.getAttribute('data-x') === 'ok') { var g = function(k){ return String((document.getElementById('rdo-' + k) || {}).value || '').trim(); };
        var em = g('email'); if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { say('Check the email address'); return; }
        p.ownerName = g('name'); p.ownerEmail = em; p.ownerPhone = g('phone'); p.updatedAt = iso(); persist(); }
      ov.remove(); draw(); };
  }
  function waiveSheet(u){
    var acc = account(u, V.k), fees = acc.rows.filter(function(r){ return r.kind === 'late'; });
    var ov = document.createElement('div'); ov.id = 'rd-waive';
    ov.style.cssText = 'position:fixed;inset:0;z-index:2147482600;background:rgba(0,0,0,.55);display:flex;align-items:' + (MAC ? 'center' : 'flex-end') + ';justify-content:center';
    ov.innerHTML = '<div style="background:var(--card,#1c1c1e);color:var(--text,#fff);width:100%;max-width:520px;border-radius:' + (MAC ? '18px' : '18px 18px 0 0') + ';padding:18px 16px calc(18px + env(safe-area-inset-bottom,0px));font-family:inherit"><div style="font-size:19px;font-weight:900">Waive a late fee</div>'
      + fees.map(function(r){ return '<button data-w="' + E(r.k) + '" style="' + BTN('transparent', '#FF453A', 1) + '">' + E(monTxt(r.k)) + ' · ' + money(r.amt) + ' — waive</button>'; }).join('')
      + '<button data-x="close" style="' + BTN('transparent', 'var(--muted,#8e8e93)', 1) + '">Close</button></div>';
    document.body.appendChild(ov);
    ov.onclick = function(ev){ var b = ev.target.closest('[data-w]'); if (b) { u.lateWaive = u.lateWaive || {}; u.lateWaive[b.getAttribute('data-w')] = today(); u.updatedAt = iso(); persist(); ov.remove(); draw(); say('Late fee waived'); return; } if (ev.target === ov || ev.target.closest('[data-x]')) ov.remove(); };
  }
  function onClick(e){
    var b = e.target.closest('[data-a]'); if (!b) return; var a = b.getAttribute('data-a');
    if (a === 'close') return close();
    if (a === 'm-' || a === 'm+') { var w = b.getAttribute('data-w'); V[w] = addMon(V[w], a === 'm+' ? 1 : -1); return draw(); }
    if (a === 'auto') { var S = settings(); S.auto = !S.auto; S.updatedAt = iso(); persist(); draw(); return say(S.auto ? 'Automatic email is on' : 'Automatic email is off'); }
    var u = unitById(b.getAttribute('data-u')), p = job(b.getAttribute('data-p'));
    try {
      if ((a === 'spdf' || a === 'smail') && u) { var tt = u.tenant || {}; return preview(statementPdf(u, V.k), stmtEmail(u, V.k), 'stmt', u.id, V.k, 'Rent statement · ' + (tt.name || '') + ' · ' + monTxt(V.k), tt.phone, function(){ textStmt(u); }); }
      if ((a === 'ipdf' || a === 'imail') && u) return preview(invoicePdf(u, V.k), invoiceEmail(u, V.k), 'inv', u.id, V.k, 'Rent invoice · ' + u.agency.name + ' · ' + monTxt(V.k));
      if (a === 'stext' && u) return textStmt(u);
      if (a === 'waive' && u) return waiveSheet(u);
      if (a === 'owner' && p) return ownerSheet(p);
      if (a === 'pick' && p) return pickSheet(p);
      if ((a === 'lpdf' || a === 'lmail') && p) return preview(ledgerPdf(p, V.kl), ledgerEmail(p, V.kl), 'ledger', p.id, V.kl, 'Owner ledger · ' + (p.ownerName || p.name) + ' · ' + monTxt(V.kl));
    } catch(err){ console.error(err); alert('Could not make the PDF: ' + err.message); }
  }
  function textStmt(u){ var t = u.tenant || {}, txt = (A() && A().stmtText ? A().stmtText(u, V.k) : '') || ('Rent statement ' + monTxt(V.k) + ': ' + money(stmtData(u, V.k).total) + ' due ' + dayTxt(stmtData(u, V.k).due)); logSent('stmt', u.id, V.k, 'text', t.phone); location.href = 'sms:' + String(t.phone || '').replace(/\D/g, '').slice(-10) + '&body=' + encodeURIComponent(txt); draw(); }
  function onChange(e){ var el = e.target, k = el.getAttribute && el.getAttribute('data-s'); if (!k) return; var n = Math.max(1, Math.min(28, parseInt(el.value, 10) || 1)); var S = settings(); S[k] = n; S.updatedAt = iso(); persist(); draw(); }
  console.log('[BP' + (MAC ? ' Mac' : '') + '] v6.9.98 — rent statements, agency invoices + owner ledgers (all payments per unit, repairs tied to units or the building)');
})();
</script>
