#!/usr/bin/env python3
"""v6.9.98 — rent split between a tenant and an agency (Stan, Dec 30 2026: Dignity Housing gets an invoice for
$1,581 and the ledger, Delia Avery gets a rent statement for $119). Patches the Rentals block in all four apps;
the statement / invoice / ledger part lives in tools/v6973_rentdocs.js (python3 tools/inject_rentdocs.py)."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = [
("  function monthsFor(u, ahead){\n",
"""  /* v6.9.98 — an agency (housing program) can pay part of the rent: u.agency = {name, contact, email, amount, from:'YYYY-MM'}.
     Months before `from` are the tenant's, as before. A payment carries by:'agency'|'tenant'; one without it is
     matched by amount (the agency's amount = agency, the full rent = both, anything else = tenant). */
  var SPLIT = window.bpRentSplit = {
    on: function(u, k){ var a = u && u.agency; return !!(a && a.name && +a.amount > 0 && (!a.from || k >= a.from)); },
    agencyDue: function(u, k){ return SPLIT.on(u, k) ? Math.min(+u.agency.amount, +u.rent || 0) : 0; },
    tenantDue: function(u, k){ return Math.round(((+u.rent || 0) - SPLIT.agencyDue(u, k)) * 100) / 100; },
    part: function(u, x, who){   /* how much of payment x counts for who */
      var k = x.month || String(x.date || '').slice(0, 7), amt = +x.amount || 0, ag = SPLIT.agencyDue(u, k);
      if (!ag) return who === 'tenant' ? amt : 0;
      if (x.by) return x.by === who ? amt : 0;
      if (Math.abs(amt - (+u.rent || 0)) < 0.005) return who === 'agency' ? ag : Math.round((amt - ag) * 100) / 100;
      return (Math.abs(amt - ag) < 0.005 ? 'agency' : 'tenant') === who ? amt : 0; },
    paid: function(u, k, who){ return (u.rentPays || []).filter(function(x){ return x.month === k; }).reduce(function(s, x){ return s + SPLIT.part(u, x, who); }, 0); },
    payer: function(u, x){ var k = x.month || String(x.date || '').slice(0, 7); if (!SPLIT.on(u, k)) return ''; var a = SPLIT.part(u, x, 'agency'), t = SPLIT.part(u, x, 'tenant'); return a && t ? '' : a ? u.agency.name : (u.tenant || {}).name || 'Tenant'; }
  };
  function monthsFor(u, ahead){
"""),
("+ (u.deposit ? ' · Deposit ' + money(u.deposit) : '') + '</div>'\n",
"+ (u.deposit ? ' · Deposit ' + money(u.deposit) : '') + '</div>'\n        + (u.agency && +u.agency.amount ? '<div class=\"ln\">' + E(u.agency.name) + ' pays ' + money(u.agency.amount) + ' · tenant pays ' + money((+u.rent || 0) - u.agency.amount) + (u.agency.from ? ' · from ' + monTxt(u.agency.from) : '') + '</div>' : '')\n"),
("return dayTxt(x.date) + (x.method ? ' ' + x.method : '') +", "return dayTxt(x.date) + (x.method ? ' ' + x.method : '') + (SPLIT.payer(u, x) ? ' ' + SPLIT.payer(u, x) : '') +"),
("      + '<div class=\"bp20-l\" style=\"margin-top:18px\">Emergency contact</div>'",
"""      + '<div class="bp20-l" style="margin-top:18px">Agency that pays part of the rent (optional)</div><input class="bp20-in" data-f="agName" placeholder="e.g. Dignity Housing" value="' + E((u.agency || {}).name || '') + '"/>'
      + '<div class="rt-two" style="margin-top:8px"><div><input class="bp20-in" data-f="agAmount" inputmode="decimal" placeholder="Agency pays $" value="' + E(+(u.agency || {}).amount ? (+u.agency.amount).toFixed(2) : '') + '"/></div><div><input class="bp20-in" data-f="agFrom" type="month" aria-label="Starting month" value="' + E((u.agency || {}).from || '') + '"/></div></div>'
      + '<div class="rt-two" style="margin-top:8px"><div><input class="bp20-in" data-f="agContact" placeholder="Contact name" value="' + E((u.agency || {}).contact || '') + '"/></div><div><input class="bp20-in" data-f="agEmail" type="email" inputmode="email" placeholder="Invoice email" value="' + E((u.agency || {}).email || '') + '"/></div></div>'
      + '<div class="bp20-l" style="margin-top:18px">Emergency contact</div>'"""),
("lease: u.lease || null, residents:", "lease: u.lease || null, agency: u.agency || null, residents:"),
("u.tenant = {}; u.rentPays = []; u.lease = {};", "u.tenant = {}; u.agency = null; u.rentPays = []; u.lease = {};"),
("      var dd = Math.max(1, Math.min(31, parseInt(val(o, 'dueDay'), 10) || 1));\n",
"""      var agN = val(o, 'agName'), agA = num(val(o, 'agAmount'));   /* checked before anything is saved */
      if (agN && !(agA > 0 && agA <= (num(val(o, 'rent')) || 0))) { try { toast('Agency amount must be more than $0 and no more than the rent'); } catch(er){} return; }
      var dd = Math.max(1, Math.min(31, parseInt(val(o, 'dueDay'), 10) || 1));
      u.agency = agN ? { name: agN, contact: val(o, 'agContact'), email: val(o, 'agEmail'), amount: agA, from: val(o, 'agFrom') || ((u.agency || {}).from) || monKey(new Date()) } : null;
"""),
("    var left = Math.max(0, (+u.rent || 0) - paidIn(u, cur));\n",
"""    var left = Math.max(0, (+u.rent || 0) - paidIn(u, cur));
    var split = SPLIT.on(u, cur), leftOf = function(w){ return Math.max(0, (w === 'agency' ? SPLIT.agencyDue(u, cur) : SPLIT.tenantDue(u, cur)) - SPLIT.paid(u, cur, w)); };
    var by = split ? (leftOf('agency') > 0.004 ? 'agency' : 'tenant') : ''; if (split) left = leftOf(by);
"""),
("      + field('Amount', 'amount', (left || +u.rent || 0).toFixed(2), '$0.00', 'text', 'decimal') + field('Paid on',",
"""      + (split ? '<div class="bp20-l">Paid by</div><div class="bp20-seg" data-f="by"><button type="button" data-v="agency">' + E(u.agency.name) + '</button><button type="button" data-v="tenant">Tenant</button></div>' : '')
      + field('Amount', 'amount', (left || (split ? 0 : +u.rent) || 0).toFixed(2), '$0.00', 'text', 'decimal') + field('Paid on',"""),
("    seg(o, 'method', method);\n    o.addEventListener('click', function(e){\n",
"""    seg(o, 'method', method); if (split) seg(o, 'by', by);
    o.addEventListener('click', function(e){
      var bb = e.target.closest('[data-f="by"] button'); if (bb) { by = bb.getAttribute('data-v'); seg(o, 'by', by); o.querySelector('[data-f="amount"]').value = leftOf(by).toFixed(2); return; }
"""),
("      u.rentPays = (u.rentPays || []).concat([{ id: id(), month: val(o, 'month') || cur, amount: amt, date: val(o, 'date') || today(), method: method }]);",
"""      var pm = val(o, 'month') || cur, rec = { id: id(), month: pm, amount: amt, date: val(o, 'date') || today(), method: method };
      if (by && SPLIT.on(u, pm)) rec.by = by;
      u.rentPays = (u.rentPays || []).concat([rec]);"""),
("rent = +u.rent || 0;\n    var due = dueDate(k, u), past = 0, s = rentState(u); if (s.k === 'late') past = s.owed || 0;\n    var pre = paidIn(u, k), total",
"""rent = SPLIT.tenantDue(u, k);   /* v6.9.98: the tenant's share only */
    var due = dueDate(k, u), past = 0, td = today();
    monthsFor(u, 0).forEach(function(m){ if (m < k && dueDate(m, u) <= td) past += Math.max(0, SPLIT.tenantDue(u, m) - SPLIT.paid(u, m, 'tenant')); });
    var pre = SPLIT.paid(u, k, 'tenant'), total"""),
("'Rent for ' + monTxt(k) + ': ' + money(rent)];", "(SPLIT.on(u, k) ? 'Your share of the rent for ' : 'Rent for ') + monTxt(k) + ': ' + money(rent)];"),
(" : money(u.rent) + ' due ' + dayTxt(dueDate(k, u))) + '</small></div>'", " : money(SPLIT.tenantDue(u, k)) + ' due ' + dayTxt(dueDate(k, u))) + '</small></div>'"),
]
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'window.bpRentSplit' in s: print('already in', f); continue
    for a, b in P:
        assert s.count(a) == 1, (f, a[:70], s.count(a)); s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s); print('rent split in', f)
