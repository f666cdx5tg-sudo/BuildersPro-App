#!/usr/bin/env python3
"""v6.9.85 (Stan, Dec 18: "The app time out before I can enter my password").
Cause: while Supabase saving is on and the device is signed out, a sync round runs every 20 s (and on focus).
Each round repaints the Supabase card, and every repaint rebuilt the whole card, login boxes included, so what
he typed was wiped and the keyboard closed. Fix: the login boxes sit in their own block; a repaint updates only
the lines above and below them and leaves the boxes (and what is typed in them) alone."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OLD_PAINT = "var h = cardHTML(); if (card.__h !== h) { card.__h = h; card.innerHTML = h; }"
NEW_PAINT = ("var h = cardHTML(); if (card.__h !== h) { card.__h = h;\n"
  "        /* v6.9.85: keep the login boxes (and what is typed in them) when only the lines around them change */\n"
  "        var fa = h.indexOf('<!--bp937f-->'), fz = h.indexOf('<!--/bp937f-->');\n"
  "        if (fa >= 0 && fz > fa) {\n"
  "          var pre = h.slice(0, fa), fh = h.slice(fa + 13, fz), post = h.slice(fz + 14);\n"
  "          var fEl = document.getElementById('bp937-form'), tp = document.getElementById('bp937-top'), bt = document.getElementById('bp937-bot');\n"
  "          if (fEl && tp && bt && fEl.parentNode === card && card.__fh === fh) {\n"
  "            if (tp.__h !== pre) { tp.__h = pre; tp.innerHTML = pre; }\n"
  "            if (bt.__h !== post) { bt.__h = post; bt.innerHTML = post; }\n"
  "          } else { card.__fh = fh; card.innerHTML = '<div id=\"bp937-top\">' + pre + '</div>' + fh + '<div id=\"bp937-bot\">' + post + '</div>'; }\n"
  "        } else { card.__fh = null; card.innerHTML = h; }\n"
  "      }")
REPL = [
  ("form(true)", "fw(true)"),
  ("h += form(false);", "h += fw(false);"),
  ("  function cardHTML(){", "  function fw(c){ return '<!--bp937f--><div id=\"bp937-form\">' + form(c) + '</div><!--/bp937f-->'; }   /* v6.9.85 */\n  function cardHTML(){"),
  (OLD_PAINT, NEW_PAINT),
]
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'v6.9.85: keep the login boxes' in s: print(f, 'already'); continue
    for o, n in REPL:
        c = s.count(o)
        if c != 1: sys.exit('%s: %r found %d times' % (f, o, c))
        s = s.replace(o, n)
    open(p, 'w', encoding='utf-8').write(s); print(f, 'patched')
