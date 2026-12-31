#!/usr/bin/env python3
"""v6.9.99 — edit, add and delete tenants and clients, first and last name (Stan, Dec 31 2026: "need to be able edit my
tenants I need to be able to delete and add clients first and last name"). Patches the Rentals block and the BSP client
card in all four apps. A deleted or moved-out tenant is kept in the unit's pastTenants, so Put back works."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PEOPLE = r"""  /* ══ v6.9.99 — Tenants & clients: one list to add, edit and delete people, first and last name ══
     tenant.name / contact.name stay the full name (statements, ledgers, texts read it); first and last ride beside it.
     If something else changed the name since, first / last are worked out again from it. */
  function splitName(r){
    r = r || {}; var nm = String(r.name || '').trim();
    if ((r.first || r.last) && [r.first, r.last].filter(Boolean).join(' ') === nm) return { first: r.first || '', last: r.last || '' };
    var w = nm.split(/\s+/).filter(Boolean); if (w.length < 2) return { first: w[0] || '', last: '' };
    var n = w.length > 2 && /^(jr|sr|ii|iii|iv)\.?$/i.test(w[w.length - 1]) ? 2 : 1;
    return { first: w.slice(0, -n).join(' '), last: w.slice(-n).join(' ') };
  }
  function nm1(s){ s = String(s || '').replace(/\s+/g, ' ').trim(); return tc(s); }
  function nameFields(r){ var n = splitName(r); return '<div class="rt-two"><div>' + field('First name', 'first', n.first, 'First') + '</div><div>' + field('Last name', 'last', n.last, 'Last') + '</div></div>'; }
  function say(m){ try { toast(m); } catch(e){} }
  /* the tenant leaves the unit; everything about them goes into pastTenants */
  function vacate(u, deleted){
    var t = u.tenant || {}, e = { id: id(), tenant: t, rent: u.rent, rentPays: u.rentPays || [], lease: u.lease || null, agency: u.agency || null, residents: u.residents || '', deposit: u.deposit || '', dep: u.dep || null, movedOut: today() };
    if (deleted) e.deleted = true;
    u.pastTenants = (u.pastTenants || []).concat([e]);
    if (!deleted && +u.deposit) { e.depId = id(); u.depReturns = (u.depReturns || []).concat([{ id: e.depId, tenant: t.name || '', phone: t.phone || '', email: t.email || '', amount: +u.deposit, interest: 0, moveOut: today(), forward: '', deductions: [], returned: null }]); }
    u.tenant = {}; u.agency = null; u.rentPays = []; u.lease = {}; u.residents = ''; u.deposit = ''; u.dep = {}; u.updatedAt = iso(); persist(); draw();
  }
  function deleteTenant(u){
    var t = u.tenant || {}, n = (u.rentPays || []).length;
    if (!confirm('Delete ' + (t.name || 'this tenant') + ' from ' + u.name + '?\n\n' + (n ? n + ' rent payment' + (n === 1 ? '' : 's') + ' will come off the ledger too. ' : '') + (t.name ? 'If they lived there and left, cancel and use Tenant moved out. ' : '') + 'You can put them back from Tenants & clients.')) return false;
    vacate(u, true); say('Tenant deleted'); return true;
  }
  function pastOf(u, k){ return (u.pastTenants || []).filter(function(x, i){ return (x.id || 'i' + i) === k; })[0]; }
  function pastSheet(u, k){
    var x = u && pastOf(u, k); if (!x) return;
    var o = sheet('<h3>' + E((x.tenant || {}).name || 'Tenant') + '</h3><div class="bp20-sub">' + E((job(u.jobId) || {}).name || '') + ' · ' + E(u.name) + ' · ' + (x.deleted ? 'deleted ' : 'moved out ') + dayTxt(x.movedOut) + '<br>' + (x.rent ? money(x.rent) + '/mo · ' : '') + (x.rentPays || []).length + ' payments kept</div>'
      + btns('Put back', 'Delete for good'));
    o.addEventListener('click', function(e){
      if (e.target.closest('.bp20-no')) return o.remove();
      var rm = e.target.closest('.bp20-rm'), go = e.target.closest('.bp20-go'); if (!rm && !go) return;
      u = unit(u.id) || u; x = pastOf(u, k); if (!x) return o.remove();
      if (rm) { if (!confirm('Delete ' + ((x.tenant || {}).name || 'this tenant') + ' and their rent history for good? This cannot be undone.')) return; }
      else {
        if ((u.tenant || {}).name) { say(u.name + ' has a tenant now: ' + u.tenant.name); return; }
        u.tenant = x.tenant || {}; u.rent = x.rent; u.rentPays = x.rentPays || []; u.lease = x.lease || {}; u.agency = x.agency || null; u.residents = x.residents || ''; u.deposit = x.deposit || ''; u.dep = x.dep || {};
        if (x.depId) u.depReturns = (u.depReturns || []).filter(function(r){ return r.id !== x.depId || r.returned; });
      }
      u.pastTenants = u.pastTenants.filter(function(y){ return y !== x; }); u.updatedAt = iso(); o.remove(); persist(); draw(); say(rm ? 'Deleted for good' : 'Tenant put back');
    });
  }
  function addTenantSheet(){
    var P = props(); if (!P.length) return propSheet();
    var opts = '';
    P.forEach(function(p){ units(p.id).forEach(function(u){ if (!(u.tenant || {}).name) opts += '<option value="u:' + E(u.id) + '">' + E(p.name + ' · ' + u.name + ' (vacant)') + '</option>'; }); });
    P.forEach(function(p){ opts += '<option value="p:' + E(p.id) + '">' + E('New unit at ' + p.name) + '</option>'; });
    var o = sheet('<h3>Add tenant</h3><div class="bp20-sub">Which unit are they in?</div><select class="bp20-in" data-f="where">' + opts + '</select>' + btns('Next'));
    o.addEventListener('click', function(e){
      if (e.target.closest('.bp20-no')) return o.remove();
      if (!e.target.closest('.bp20-go')) return;
      var w = val(o, 'where'); o.remove();
      if (w.charAt(0) === 'p') return unitSheet(w.slice(2));
      var u = unit(w.slice(2)); if (u) tenantSheet(u);
    });
  }

  /* clients = the Client cards in contacts. Two cards with the same name on the same job are one person here. */
  function clientKey(c){ return String(c.name || c.company || '').trim().toLowerCase() + '|' + (c.jobId || ''); }
  function clients(){
    var seen = {};
    return (DB.contacts || []).filter(function(c){ if (!c || c.type !== 'Client') return false; var k = clientKey(c); if (seen[k]) return false; return seen[k] = 1; })
      .sort(function(a, b){ return String(a.name || a.company).localeCompare(String(b.name || b.company)); });
  }
  function clientById(i){ return (DB.contacts || []).find(function(c){ return c && c.id === i; }); }
  function sameClient(c){ var k = clientKey(c); return (DB.contacts || []).filter(function(x){ return x && x.type === 'Client' && clientKey(x) === k; }); }
  function sameName(a, b){ return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
  function clientSheet(c){
    var nw = !c; c = c || {}; var cid = c.id, j = c.jobId && job(c.jobId), co = c.company && sameName(c.company, c.name);
    var free = j ? [] : (DB.jobs || []).filter(function(x){ return x && !x.archived && !String(x.client || '').trim(); });
    var o = sheet('<h3>' + (nw ? 'New client' : 'Edit client') + '</h3><div class="bp20-sub">' + (j ? 'Job: ' + E(j.name) + '. Changes here also change the job.' : 'Name or company is required.') + '</div>'
      + nameFields(co ? {} : c) + field('Company', 'company', c.company, 'Optional')
      + field('Cell', 'phone', c.phone, '(201) 555-0100', 'tel', 'tel') + field('Email', 'email', c.email, 'name@email.com', 'email', 'email')
      + (j ? '' : field('Address', 'address', c.address, 'Street, city, state'))
      + (free.length ? '<div class="bp20-l">Job</div><select class="bp20-in" data-f="job"><option value="">— no job yet —</option>' + free.map(function(x){ return '<option value="' + E(x.id) + '">' + E(x.name) + '</option>'; }).join('') + '</select>' : '')
      + btns('Save', nw ? '' : 'Delete client'));
    o.addEventListener('click', function(e){
      if (e.target.closest('.bp20-no')) return o.remove();
      if (e.target.closest('.bp20-rm')) { if (deleteClient(clientById(cid))) o.remove(); return; }
      if (!e.target.closest('.bp20-go')) return;
      var f = nm1(val(o, 'first')), l = nm1(val(o, 'last')), comp = val(o, 'company'), name = [f, l].filter(Boolean).join(' ') || comp;
      if (!name) { say('Add a name or a company'); return; }
      if (!DB.contacts) DB.contacts = [];
      var old = nw ? null : clientById(cid), list = old ? sameClient(old) : [], oldName = old ? old.name : '';
      if (!old) { old = { id: id(), type: 'Client', role: 'Client', notes: '', jobId: '', created: iso() }; DB.contacts.push(old); list = [old]; }
      var pick = val(o, 'job'), jb = job(pick || old.jobId);
      list.forEach(function(x){
        x.name = name; x.first = f; x.last = l; x.company = comp; x.phone = val(o, 'phone'); x.email = val(o, 'email');
        if (o.querySelector('[data-f="address"]')) x.address = val(o, 'address');
        if (pick) x.jobId = pick; x.updated = iso(); x.updatedAt = x.updated;
      });
      if (jb && (pick || sameName(jb.client, oldName))) { jb.client = name; jb.clientPhone = val(o, 'phone'); jb.clientEmail = val(o, 'email'); delete jb.clientCardOff; jb.updatedAt = iso(); }
      o.remove(); persist(); draw(); say('Client saved');
    });
  }
  function deleteClient(c){
    if (!c) return true;
    var j = c.jobId && job(c.jobId), ids = {}; sameClient(c).forEach(function(x){ ids[x.id] = 1; });
    if (!confirm('Delete client ' + (c.name || c.company) + '?' + (j ? '\n\nThe job ' + j.name + ' stays, and its paperwork keeps the client name.' : ''))) return false;
    if (j && sameName(j.client, c.name)) { j.clientCardOff = j.client; j.updatedAt = iso(); }   /* so saving the job does not bring the card back */
    bpRemoveFrom('contacts', function(x){ return !ids[x.id]; }); persist(); draw(); say('Client deleted'); return true;
  }
  var TRASH = '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>', PENCIL = '<path d="M4 20l1-4L16 5l3 3L8 19z"/>';
  function personRow(name, sub, ed, del, attrs){
    return '<div class="rt-row" data-a="' + ed + '" ' + attrs + '><div class="n">' + E(name) + '<small>' + E(sub) + '</small></div>'
      + '<button type="button" class="rt-ib" data-a="' + ed + '" ' + attrs + ' aria-label="Edit ' + E(name) + '" style="color:#0A84FF">' + svg(PENCIL, 20) + '</button>'
      + '<button type="button" class="rt-ib" data-a="' + del + '" ' + attrs + ' aria-label="Delete ' + E(name) + '" style="color:#FF453A">' + svg(TRASH, 20) + '</button></div>';
  }
  function peopleHtml(){
    var U = allUnits(), T = U.filter(function(u){ return (u.tenant || {}).name; }), C = clients(), past = '';
    var h = '<div class="rt-h" style="margin-top:4px"><b>Tenants' + (T.length ? ' · ' + T.length : '') + '</b><button type="button" class="rt-add" data-a="addten">' + svg(I.plus, 16) + 'Tenant</button></div><div class="rt-card">';
    if (!T.length) h += '<div class="rt-empty" style="padding:16px">No tenants yet.</div>';
    T.sort(function(a, b){ return a.tenant.name.localeCompare(b.tenant.name); }).forEach(function(u){
      h += personRow(u.tenant.name, [(job(u.jobId) || {}).name, u.name, u.tenant.phone].filter(Boolean).join(' · '), 'editten', 'delten', 'data-u="' + E(u.id) + '"'); });
    h += '</div><div class="rt-h"><b>Clients' + (C.length ? ' · ' + C.length : '') + '</b><button type="button" class="rt-add" data-a="addcli">' + svg(I.plus, 16) + 'Client</button></div><div class="rt-card">';
    if (!C.length) h += '<div class="rt-empty" style="padding:16px">No clients yet.</div>';
    C.forEach(function(c){ h += personRow(c.name || c.company || 'No name', [(job(c.jobId) || {}).name || 'No job', c.phone || c.email].filter(Boolean).join(' · '), 'editcli', 'delcli', 'data-c="' + E(c.id) + '"'); });
    h += '</div>';
    U.forEach(function(u){ (u.pastTenants || []).forEach(function(x, i){
      past += '<div class="rt-row" data-a="past" data-u="' + E(u.id) + '" data-i="' + E(x.id || 'i' + i) + '"><div class="n">' + E((x.tenant || {}).name || 'Tenant') + '<small>' + E([(job(u.jobId) || {}).name, u.name, (x.deleted ? 'Deleted ' : 'Moved out ') + dayTxt(x.movedOut)].filter(Boolean).join(' · ')) + '</small></div><div class="v" style="color:#0A84FF">Open</div></div>'; }); });
    return h + (past ? '<div class="rt-h"><b>Past tenants</b></div><div class="rt-card">' + past + '</div>' : '');
  }

  /* ── tenant ── */
"""
P = [
("  /* ── tenant ── */\n", PEOPLE),
("+ field('Unit name', 'unit', u.name, 'Unit') + field('Tenant name', 'name', t.name, 'Full name')\n", "+ nameFields(t) + field('Unit name', 'unit', u.name, 'Unit')\n"),
("btns('Save', t.name ? 'Tenant moved out' : ''));\n", "btns('Save', t.name ? 'Tenant moved out' : '') + (t.name ? '<button type=\"button\" class=\"bp20-rm\" data-del=\"1\" style=\"margin-top:0\">Delete tenant</button>' : ''));\n"),
("""      if (e.target.closest('.bp20-rm')) {
        if (!confirm(t.name + ' moved out?""", """      u = unit(u.id) || u; t = u.tenant || {};   /* a sync may have replaced the record while the form was open */
      if (e.target.closest('[data-del]')) { if (deleteTenant(u)) o.remove(); return; }
      if (e.target.closest('.bp20-rm')) {
        if (!confirm(t.name + ' moved out?"""),
("""        u.pastTenants = (u.pastTenants || []).concat([{ tenant: t, rent: u.rent, rentPays: u.rentPays || [], lease: u.lease || null, agency: u.agency || null, residents: u.residents || '', deposit: u.deposit || '', dep: u.dep || null, movedOut: today() }]);
        if (+u.deposit) u.depReturns = (u.depReturns || []).concat([{ id: id(), tenant: t.name || '', phone: t.phone || '', email: t.email || '', amount: +u.deposit, interest: 0, moveOut: today(), forward: '', deductions: [], returned: null }]);
        u.tenant = {}; u.agency = null; u.rentPays = []; u.lease = {}; u.residents = ''; u.deposit = ''; u.dep = {}; u.updatedAt = iso(); o.remove(); persist(); draw(); return;
""", "        o.remove(); vacate(u, false); return;\n"),
("      var agN = val(o, 'agName'), agA = num(val(o, 'agAmount'));   /* checked before anything is saved */\n",
"""      var fn = nm1(val(o, 'first')), ln = nm1(val(o, 'last')), full = [fn, ln].filter(Boolean).join(' ');
      if (!full && t.name) { say('Add a name. To take them out, use Tenant moved out or Delete tenant.'); return; }
      var agN = val(o, 'agName'), agA = num(val(o, 'agAmount'));   /* checked before anything is saved */
"""),
("u.tenant = { name: tc(val(o, 'name')), phone:", "u.tenant = { name: full, first: fn, last: ln, phone:"),
("draw(); try { toast('Tenant saved'); } catch(er){}\n", "draw(); say(full ? 'Tenant saved' : 'Unit saved');\n"),
("window.bpRentOpen = function(uid){ view.u = uid || null; root();", "window.bpRentOpen = function(uid){ view.u = uid || null; view.people = false; root();"),
("style.visibility = view.u ? 'visible' : 'hidden';", "style.visibility = view.u || view.people ? 'visible' : 'hidden';"),
("(unit(view.u).name || 'Unit') : 'Rentals';", "(unit(view.u).name || 'Unit') : view.people ? 'Tenants & clients' : 'Rentals';"),
("view.u ? unitHtml(unit(view.u)) : listHtml();", "view.u ? unitHtml(unit(view.u)) : view.people ? peopleHtml() : listHtml();"),
("""'Statements &amp; ledgers</button>' : '') + '</div>';
""", """'Statements &amp; ledgers</button>' : '') + '</div>'
      + '<button type="button" class="rt-add blue" data-a="people" style="width:100%;margin:0 0 12px">' + svg(I.person, 18) + 'Tenants &amp; clients</button>';   /* v6.9.99 */
"""),
("    if (a === 'back') { view.u = null; draw(); return; }\n", """    if (a === 'back') { if (view.u) view.u = null; else view.people = false; draw(); return; }
    if (a === 'people') { view.people = true; draw(); document.querySelector('#bp-rent .rt-body').scrollTop = 0; return; }
    if (a === 'addten') return addTenantSheet();
    if (a === 'addcli') return clientSheet(null);
    if (a === 'editcli') return clientSheet(clientById(b.getAttribute('data-c')));
    if (a === 'delcli') { deleteClient(clientById(b.getAttribute('data-c'))); return; }
    if (a === 'editten' || a === 'delten' || a === 'past') { var pu = unit(b.getAttribute('data-u')); if (!pu) return draw(); return a === 'past' ? pastSheet(pu, b.getAttribute('data-i')) : a === 'delten' ? void deleteTenant(pu) : tenantSheet(pu); }
"""),
("persist(); view.u = r.id; draw(); tenantSheet(r);", "persist(); if (!view.people) view.u = r.id; draw(); tenantSheet(r);"),
# a client card he deleted stays deleted until the job's client changes or he adds it back
("    if (!c) { c = { id: uid(), type: 'Client', role: 'Client', company: '',", "    if (!c && job.clientCardOff && job.clientCardOff === job.client) return null;   /* v6.9.99: he deleted this client's card */\n    if (!c) { c = { id: uid(), type: 'Client', role: 'Client', company: '',"),
]
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'function peopleHtml' in s: print('already in', f); continue
    for a, b in P:
        assert s.count(a) == 1, (f, a[:90], s.count(a)); s = s.replace(a, b)
    a = "window.bspAddContactNow = function(jobId){\n"; assert s.count(a) == 1, f
    s = s.replace(a, a + "    (DB.jobs || []).forEach(function(j){ if (j && j.id === jobId) delete j.clientCardOff; });\n")
    open(p, 'w', encoding='utf-8').write(s); print('people in', f)
