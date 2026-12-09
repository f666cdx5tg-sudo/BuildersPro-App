#!/usr/bin/env python3
"""Puts tools/v6970_plans.js (Plans / blueprints) into all four apps: live field app, live Command
Center, beta field app, beta Command Center. Re-run after editing the module: python3 tools/inject_plans.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
block = open(os.path.join(ROOT, 'tools/v6970_plans.js'), encoding='utf-8').read().strip()
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if '<script id="v6970">' in s:
        s = re.sub(r'<script id="v6970">.*?</script>', lambda m: block, s, count=1, flags=re.S)
    else:
        s = s.rstrip('\n') + '\n' + block + '\n'   # these files end on a script, not </body>
    open(p, 'w', encoding='utf-8').write(s); print('plans in', f)
