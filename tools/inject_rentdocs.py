#!/usr/bin/env python3
"""Puts tools/v6973_rentdocs.js (rent statements + owner ledgers) into all four apps and wires the
Rentals tab to it. Safe to re-run: python3 tools/inject_rentdocs.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
block = open(os.path.join(ROOT, 'tools/v6973_rentdocs.js'), encoding='utf-8').read().strip()
PATCHES = [
  ("  window.bpRentStatement = stmtText;\n",
   "  window.bpRentStatement = stmtText;\n  window.bpRentAPI = { persist: persist, draw: function(){ try { draw(); } catch(e){} }, stmtText: stmtText };   /* v6.9.73: statements & ledgers screen */\n"),
  ("'Repair from text</button>' : '') + '</div>';",
   "'Repair from text</button>' : '')\n      + (U.length ? '<button type=\"button\" class=\"rt-add blue\" data-a=\"docs\">' + svg('<rect x=\"4\" y=\"3\" width=\"16\" height=\"18\" rx=\"2\"/><path d=\"M8 8h8M8 12h8M8 16h5\"/>', 18) + 'Statements &amp; ledgers</button>' : '') + '</div>';"),
  ("    if (a === 'stmts') return window.bpRentStatements();",
   "    if (a === 'docs' || a === 'stmts') return window.bpRentDocs ? window.bpRentDocs() : window.bpRentStatements();   /* v6.9.73 */"),
  # v6.9.74: the Rent / Late cards on Rentals were cutting off "$1,700.00" on iPhone
  (".rt-sum b{display:block;font-size:18px;font-weight:900;white-space:nowrap}",
   ".rt-sum b{display:block;font-size:clamp(14px,4.6vw,18px);font-weight:900;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"),
  ("h += '<div class=\"rt-sum\"><div><span>Rent</span><b>' + money(monthRent) + '</b></div><div><span>Late</span><b style=\"color:' + (late ? '#FF453A' : '#30D158') + '\">' + (late ? money(owed) : 'None')",
   "var sumMoney = function(n){ n = Math.round((+n || 0) * 100) / 100; return n % 1 ? money(n) : '$' + n.toLocaleString('en-US'); };   /* v6.9.74: whole dollars fit the card */\n    h += '<div class=\"rt-sum\"><div><span>Rent</span><b>' + sumMoney(monthRent) + '</b></div><div><span>Late</span><b style=\"color:' + (late ? '#FF453A' : '#30D158') + '\">' + (late ? sumMoney(owed) : 'None')"),
]
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    for a, b in PATCHES:
        if b in s: continue
        assert s.count(a) == 1, (f, a[:50], s.count(a)); s = s.replace(a, b)
    if '<script id="v6973">' in s: s = re.sub(r'<script id="v6973">.*?</script>', lambda m: block, s, count=1, flags=re.S)
    else: s = s.rstrip('\n') + '\n' + block + '\n'
    open(p, 'w', encoding='utf-8').write(s); print('rent docs in', f)
