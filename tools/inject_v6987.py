#!/usr/bin/env python3
"""v6.9.87 — Ruler in the room scan → live field app and Command Center. Safe to re-run: python3 tools/inject_v6987.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
B = open(os.path.join(ROOT, 'tools', 'v6987_ruler.js'), encoding='utf-8').read().strip()
for f in ['index.html', 'desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if '<script id="v6987">' in s: s = re.sub(r'<script id="v6987">.*?</script>', lambda m: B, s, count=1, flags=re.S)
    else: s = s.rstrip('\n') + '\n' + B + '\n'
    open(p, 'w', encoding='utf-8').write(s); print('v6.9.87 in', f)
