#!/usr/bin/env python3
"""v6.9.100 — leases that really attach (and say why not), AI fills the tenant boxes from the lease, dated rent changes.
Block: tools/v69100_lease.js. Safe to re-run. Also refreshes the statements and ledgers block
(tools/v6973_rentdocs.js), because inject_rentdocs.py stops on the button v6.9.99 added."""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = open(os.path.join(ROOT, 'tools/v69100_lease.js'), encoding='utf-8').read()
P = [
# rent math by month
("  var SPLIT = window.bpRentSplit = {\n", """  /* v6.9.100 — the rent (and the agency's part) in force in month k; see addChange */
  function rowAt(u, k, f){ var out = null; (u.rentChanges || []).forEach(function(c){ if ((c.from || '') <= k && c[f] != null && (!out || (c.from || '') >= (out.from || ''))) out = c; }); return out; }
  function rentAt(u, k){ var r = rowAt(u, k, 'rent'); return r ? +r.rent || 0 : +u.rent || 0; }
  function agencyAt(u, k){ var r = rowAt(u, k, 'agency'); return r ? +r.agency || 0 : +(u.agency || {}).amount || 0; }
  var SPLIT = window.bpRentSplit = {
    rentAt: rentAt,
"""),
("Math.min(+u.agency.amount, +u.rent || 0) : 0; }", "Math.min(agencyAt(u, k), rentAt(u, k)) : 0; }"),
("Math.round(((+u.rent || 0) - SPLIT.agencyDue(u, k)) * 100) / 100; }", "Math.round((rentAt(u, k) - SPLIT.agencyDue(u, k)) * 100) / 100; }"),
("if (Math.abs(amt - (+u.rent || 0)) < 0.005) return who === 'agency'", "if (Math.abs(amt - rentAt(u, k)) < 0.005) return who === 'agency'"),
("    var d = new Date(start.getFullYear(), start.getMonth(), 1), end = new Date(now.getFullYear(), now.getMonth() + (ahead || 0), 1);\n    while (d <= end && out",
 "    var d = new Date(start.getFullYear(), start.getMonth(), 1), end = new Date(now.getFullYear(), now.getMonth() + (ahead || 0), 1);\n    if (u.rentFrom && monKey(d) < u.rentFrom) d = new Date(+u.rentFrom.slice(0, 4), +u.rentFrom.slice(5, 7) - 1, 1);   /* v6.9.100 */\n    while (d <= end && out"),
("var short = rent - paidIn(u, k);", "var short = rentAt(u, k) - paidIn(u, k);"),
("if (curDue > t && paidIn(u, cur) < rent - 0.004)", "if (curDue > t && paidIn(u, cur) < rentAt(u, cur) - 0.004)"),
# screen
("    var body = r.querySelector('.rt-body'), st = body.scrollTop;\n", "    var body = r.querySelector('.rt-body'), st = body.scrollTop;\n    rollRents();\n"),
("""        + (u.agency && +u.agency.amount ? '<div class="ln">' + E(u.agency.name)""",
 """        + (nextChange(u) ? '<div class="ln" style="color:#0A84FF;font-weight:800">Rent goes to ' + money(nextChange(u).rent) + ' from ' + monTxt(nextChange(u).from) + '</div>' : '')
        + (u.rentFrom && t.moveIn && u.rentFrom > t.moveIn.slice(0, 7) ? '<div class="ln">Rent counted from ' + monTxt(u.rentFrom) + '</div>' : '')
        + (u.agency && +u.agency.amount ? '<div class="ln">' + E(u.agency.name)"""),
("""'Text</button>' : '')
      + '</div></div>';
""", """'Text</button>' : '')
      + '</div><div class="rt-acts" style="margin-top:8px"><button type="button" class="rt-add" data-a="lease">' + svg('<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>', 16) + ((u.lease || {}).docId ? 'Lease' : t.name ? 'Add lease' : 'Add tenant from lease') + '</button>'
      + (t.name ? '<button type="button" class="rt-add" data-a="chrent">' + svg(I.cash, 16) + (+u.rent ? 'Change rent' : 'Set rent') + '</button>' : '')
      + '</div></div>';   /* v6.9.100 */
"""),
("dd = dueDate(k, u), rent = +u.rent, pays =", "dd = dueDate(k, u), rent = rentAt(u, k), pays ="),
("(pays.length > 1 ? ' ' + money(x.amount) : ''); }).join(' · ');\n", "(pays.length > 1 ? ' ' + money(x.amount) : ''); }).join(' · ');\n        if ((u.rentChanges || []).some(function(c){ return c.from === k; })) sub = 'Rent changed to ' + money(rent) + (sub ? ' · ' + sub : '');\n"),
("    if (a === 'lease') return leaseSheet(u);\n", "    if (a === 'lease') return leaseSheet(u);\n    if (a === 'chrent') return changeSheet(u);\n"),
("dayTxt(L.start) + ' – ' + dayTxt(L.end) : 'Dates not set'", "(L.end ? dayTxt(L.start) + ' – ' + dayTxt(L.end) : 'From ' + dayTxt(L.start) + ', no end date') : 'Dates not set'"),
("<div class=\"bp20-sh rt-sh\" role=\"dialog\">' + html + '</div>';\n    o.addEventListener('click', function(e){ if (e.target === o) o.remove(); });\n    document.body.appendChild(o); return o;", "<div class=\"bp20-sh rt-sh\" role=\"dialog\">' + html + '</div>';\n    o.addEventListener('click', function(e){ if (e.target !== o) return; if (o.__keep && o.__keep()) { try { toast('Tap Save or Cancel'); } catch(er){} return; } o.remove(); });\n    document.body.appendChild(o); return o;"),
("  + '.rt-match{margin-top:8px;font-size:13.5px;font-weight:700}';", """  + '.rt-match{margin-top:8px;font-size:13.5px;font-weight:700}'
  + '.rt-sh .rt-aib{width:100%;min-height:46px;margin-top:8px;border-color:rgba(191,90,242,.55);background:rgba(191,90,242,.12);color:#BF5AF2}.rt-sh [data-ai]{border-color:#BF5AF2}'
  + '.rt-air{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--border,#333)}.rt-air > input,.rt-air > i{width:24px;height:24px;flex-shrink:0;margin:0;accent-color:#30D158}.rt-air > div{flex:1;min-width:0}'
  + '.rt-air b{display:block;font-size:14px;margin-bottom:5px}.rt-air small{display:block;margin-top:5px;font-size:13px;font-weight:600;line-height:1.4;color:var(--muted,#8e8e93)}'
  + '.rt-ck{font-size:13.5px;line-height:1.45;padding:5px 0}.rt-warn{margin-top:10px;padding:10px 12px;border-radius:12px;border:1.5px solid #FF9F0A;color:#FF9F0A;font-size:14px;font-weight:800;line-height:1.4}';"""),
# moved out / put back
("agency: u.agency || null, residents: u.residents || '', deposit: u.deposit || '', dep: u.dep || null, movedOut: today() };", "agency: u.agency || null, residents: u.residents || '', deposit: u.deposit || '', dep: u.dep || null, movedOut: today(), rentChanges: u.rentChanges || [], rentFrom: u.rentFrom || '' };"),
("u.deposit = ''; u.dep = {}; u.updatedAt = iso(); persist(); draw();\n", "u.deposit = ''; u.dep = {}; u.rentChanges = []; u.rentFrom = ''; u.updatedAt = iso(); persist(); draw();\n"),
("u.deposit = x.deposit || ''; u.dep = x.dep || {};\n", "u.deposit = x.deposit || ''; u.dep = x.dep || {}; u.rentChanges = x.rentChanges || []; u.rentFrom = x.rentFrom || '';\n"),
# tenant form
("      + field('Move-in date', 'moveIn', t.moveIn || '', '', 'date')\n", """      + field('Move-in date', 'moveIn', t.moveIn || '', '', 'date')
      + '<div data-f="rfw" style="display:none"><div class="bp20-l">Count rent from</div><select class="bp20-in" data-f="rentFrom"></select></div>'
"""),
("      + btns('Save', t.name ? 'Tenant moved out' : '')", """      + '<div data-f="chg" style="display:none"><div class="bp20-l" style="margin-top:18px">You changed the rent amount</div><div class="bp20-seg" data-f="how"><button type="button" data-v="from">New rent</button><button type="button" data-v="fix">Fix a mistake</button></div>'
      + '<div data-f="fromw"><div class="bp20-l">New rent starts</div><select class="bp20-in" data-f="chgFrom">' + monthOpts(monthsFor(u, 0)[0] || monAdd(0), monAdd(24), monAdd(1)) + '</select></div><div class="rt-match" data-f="chgsay"></div></div>'
      + btns('Save', t.name ? 'Tenant moved out' : '')"""),
("'<button type=\"button\" class=\"bp20-rm\" data-del=\"1\" style=\"margin-top:0\">Delete tenant</button>' : ''));\n", """'<button type="button" class="bp20-rm" data-del="1" style="margin-top:0">Delete tenant</button>' : ''));
    /* v6.9.100 — a new rent starts in a month; only a mistake is changed for the months already billed */
    var how = 'from', G = function(f){ return o.querySelector('[data-f="' + f + '"]'); };
    function changed(){
      var r = num(val(o, 'rent')), a = num(val(o, 'agAmount')), ag = +(u.agency || {}).amount || 0;
      return !!(t.name && +u.rent && r > 0 && (Math.abs(r - u.rent) > 0.004 || (ag && a > 0 && val(o, 'agName') && Math.abs(a - ag) > 0.004)) && (monthsFor(u, 0).length > 1 || (u.rentPays || []).length || (u.rentChanges || []).length));
    }
    function chg(){
      var on = changed(); G('chg').style.display = on ? '' : 'none'; if (!on) return; seg(o, 'how', how); G('fromw').style.display = how === 'from' ? '' : 'none';
      G('chgsay').style.color = how === 'from' ? '#30D158' : '#FF9F0A';
      G('chgsay').textContent = how === 'from' ? 'Months before ' + monTxt(val(o, 'chgFrom')) + ' do not change.' : (u.rentChanges || []).length ? 'Every month at the rent in force now changes too.' : 'Every month already billed changes too.';
    }
    function rf(auto){
      var m = val(o, 'moveIn').slice(0, 7), cur = monKey(new Date()), s = G('rentFrom'), v = s.value || u.rentFrom || '';
      if (auto && t.moveIn) v = v || keepRentStart(u, t.moveIn, val(o, 'moveIn'));
      G('rfw').style.display = m && m < cur ? '' : 'none';
      s.innerHTML = '<option value="">Move-in month</option>' + (m && m < cur ? monthOpts(m, cur, v > m ? v : '') : '');
    }
    rf(false); G('moveIn').addEventListener('change', function(){ rf(true); }); o.addEventListener('input', chg); o.addEventListener('change', chg);
    o.addEventListener('click', function(e){ var b = e.target.closest('[data-f="how"] button'); if (b) { how = b.getAttribute('data-v'); chg(); } });
"""),
("      var dd = Math.max(1, Math.min(31, parseInt(val(o, 'dueDay'), 10) || 1));\n", """      var nr = num(val(o, 'rent')), chOn = changed(), oldAg = +(u.agency || {}).amount || 0;
      if (!(nr > 0) && (u.rentChanges || []).length) { say('Type the rent'); return; }
      var dd = Math.max(1, Math.min(31, parseInt(val(o, 'dueDay'), 10) || 1));
"""),
("      u.rent = num(val(o, 'rent')); u.dueDay = dd;", """      u.rentFrom = val(o, 'rentFrom');
      (u.rentChanges || []).forEach(function(c){ if (!agN) delete c.agency; });
      if (chOn && how === 'from') { if (u.agency && oldAg) u.agency.amount = oldAg; addChange(u, val(o, 'chgFrom'), nr, agN && oldAg ? agA : null); }
      else {
        u.rent = nr; var nk = monKey(new Date()), rr = rowAt(u, nk, 'rent'), ra = rowAt(u, nk, 'agency');
        if (rr) rr.rent = nr; if (ra && agN) ra.agency = agA;
      }
      u.dueDay = dd;"""),
# payment form follows the month
("if (paidIn(u, ms[i]) < (+u.rent) - 0.004 && (dueDate", "if (paidIn(u, ms[i]) < rentAt(u, ms[i]) - 0.004 && (dueDate"),
("    var left = Math.max(0, (+u.rent || 0) - paidIn(u, cur));\n", "    var left = Math.max(0, rentAt(u, cur) - paidIn(u, cur));\n"),
("(left || (split ? 0 : +u.rent) || 0).toFixed(2)", "(left || (split ? 0 : rentAt(u, cur)) || 0).toFixed(2)"),
("    seg(o, 'method', method); if (split) seg(o, 'by', by);\n    o.addEventListener('click', function(e){\n", """    seg(o, 'method', method); if (split) seg(o, 'by', by);
    var typed = false; o.querySelector('[data-f="amount"]').addEventListener('input', function(){ typed = true; });
    o.querySelector('[data-f="month"]').addEventListener('change', function(){ cur = this.value; if (!typed) o.querySelector('[data-f="amount"]').value = (by && SPLIT.on(u, cur) ? leftOf(by) : Math.max(0, rentAt(u, cur) - paidIn(u, cur)) || rentAt(u, cur)).toFixed(2); });
    o.addEventListener('click', function(e){
      u = unit(u.id) || u;   /* a sync may have replaced the record while the form was open */
"""),
]
DOCS = open(os.path.join(ROOT, 'tools/v6973_rentdocs.js'), encoding='utf-8').read().strip()
def once(s, a, b, f): assert s.count(a) == 1, (f, a[:100], s.count(a)); return s.replace(a, b)
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'function changeSheet(u)' in s:   # already patched: refresh the block only
        i = s.index('  /* ══ v6.9.100 — the lease form:'); j = s.index('  function utilSheet(u, k){\n'); s = s[:i] + JS + s[j:]
    else:
        for a, b in P: s = once(s, a, b, f)
        i = s.index('  function leaseSheet(u){\n'); j = s.index('  function utilSheet(u, k){\n'); s = s[:i] + JS + s[j:]
        i = s.index('\nfunction toast(msg) {'); j = s.index('\n}', i); t = s[i:j]   # messages show above every screen
        n = re.sub(r'z-index:\s*(999|9999)\b', 'z-index:2147483000;pointer-events:none', t); assert n != t, (f, 'toast'); s = s[:i] + n + s[j:]
    s, n = re.subn(r'<script id="v6973">.*?</script>', lambda m: DOCS, s, flags=re.S); assert n == 1, f
    open(p, 'w', encoding='utf-8').write(s); print('lease + rent changes in', f)
