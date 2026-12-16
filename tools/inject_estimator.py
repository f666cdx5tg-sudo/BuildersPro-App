#!/usr/bin/env python3
"""v6.9.80 / Beta 7.0.15 — cost estimator. Puts tools/v6980_estimator.js into all four apps (live field app,
live Command Center, beta field app, beta Command Center), and refreshes the beta room-scan block
(tools/v6976_planner.js) so scan quantities keep their units for the price book.
Safe to re-run: python3 tools/inject_estimator.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def blk(n): return open(os.path.join(ROOT, 'tools', n), encoding='utf-8').read().strip()
EST, PLAN = blk('v6980_estimator.js'), blk('v6976_planner.js')
def put(s, sid, block):
    if '<script id="%s">' % sid in s:
        return re.sub(r'<script id="%s">.*?</script>' % re.escape(sid), lambda m: block, s, count=1, flags=re.S)
    return s.rstrip('\n') + '\n' + block + '\n'   # these files end on a script, not </body>
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    s = put(s, 'v6980', EST)
    if f.startswith('beta/') and '<script id="v6976">' in s:
        s = put(s, 'v6976', PLAN)
    open(p, 'w', encoding='utf-8').write(s); print('estimator in', f)
