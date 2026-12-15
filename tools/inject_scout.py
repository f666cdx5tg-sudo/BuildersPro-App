#!/usr/bin/env python3
"""Puts tools/v6949_scout.js (Property Scout) into all four apps. The beta keeps its own header
color line (var(--bp-brand-t,...)). Run after editing Scout: python3 tools/inject_scout.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
block = open(os.path.join(ROOT, 'tools/v6949_scout.js'), encoding='utf-8').read().strip()
LIVE_GREET = "background:linear-gradient(135deg,#0A84FF,#FFAA33);-webkit-background-clip:te"
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    m = re.search(r'<script id="v6949">.*?</script>', s, re.S); assert m, f
    b = block
    if f.startswith('beta/'):
        old = re.search(r"'\.sc-hd-greet\{[^\n]*", m.group(0)).group(0)
        new = re.search(r"'\.sc-hd-greet\{[^\n]*", b).group(0)
        b = b.replace(new, old)
    s = s[:m.start()] + b + s[m.end():]
    open(p, 'w', encoding='utf-8').write(s); print('scout in', f)
