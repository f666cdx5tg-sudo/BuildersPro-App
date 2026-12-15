#!/usr/bin/env python3
"""v6.9.76 / Beta 7.0.11. Safe to re-run: python3 tools/inject_v6976.py
  - rent docs (all payments per unit, repairs tied to units) and the Open Beta switch → all four apps
  - room scanner upgrade (plan editor, walls, 3D, PDF, materials, whole house, corners, outdoor) → beta only"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def blk(n): return open(os.path.join(ROOT, 'tools', n), encoding='utf-8').read().strip()
RENT, CH, PLAN = blk('v6973_rentdocs.js'), blk('v6976_channel.js'), blk('v6976_planner.js')
SCAN_PATCHES = [  # v6.9.18 room-scan block: let the chooser start whole-house / corner / outdoor scans
  ("  window.bpScanFromSpace = function(rid){\n    var r = room(rid); if (!r) return;\n    if (!caps().roomScan) { say('Room scan needs an iPhone Pro or iPad Pro (LiDAR) in the BuildersPro app'); return; }\n    pending = { roomId: rid, jobId: r.jobId, at: Date.now() };\n    post({ kind: 'roomScan' });",
   "  window.bpScanFromSpace = function(rid, opts){\n    var r = room(rid); if (!r) return;\n    if (!(opts && opts.kind === 'cornerScan' ? caps().cornerScan : caps().roomScan)) { say('Room scan needs an iPhone Pro or iPad Pro (LiDAR) in the BuildersPro app'); return; }\n    pending = { roomId: rid, jobId: r.jobId, at: Date.now() };\n    post(Object.assign({ kind: 'roomScan' }, opts || {}));   /* v6.9.76: house / corner / outdoor */"),
  ("(caps().roomScan ? '<button type=\"button\" class=\"bp-sc-add\" onclick=\"bpScanFromSpace(\\'' + rid + '\\')\">' + SCAN_IC + 'Scan</button>' : '')",
   "'<button type=\"button\" class=\"bp-sc-add\" onclick=\"bpScanFromSpace(\\'' + rid + '\\')\">' + SCAN_IC + (caps().roomScan || caps().cornerScan ? 'Scan' : 'Add plan') + '</button>'   /* v6.9.76: hand-entered plans anywhere */"),
  ("    if (!list.length && !caps().roomScan && !MAC) { sec.innerHTML = ''; sec.setAttribute('data-sig', sig); return; }",
   "    /* v6.9.76: always shown — a plan can be entered by hand on any device */"),
  ("' — scan from the BuildersPro app on an iPhone Pro or iPad Pro.')",
   "' — tap Add plan to type the size, or scan from the BuildersPro app on an iPhone.')"),
]
def put(s, sid, block):
    if '<script id="%s">' % sid in s: return re.sub(r'<script id="%s">.*?</script>' % re.escape(sid), lambda m: block, s, count=1, flags=re.S)
    return s.rstrip('\n') + '\n' + block + '\n'
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    s = put(s, 'v6973', RENT); s = put(s, 'v6976ch', CH)
    if f.startswith('beta/'):
        for a, b in SCAN_PATCHES:
            if b in s: continue
            assert s.count(a) == 1, (f, a[:60], s.count(a)); s = s.replace(a, b)
        s = put(s, 'v6976', PLAN)
    open(p, 'w', encoding='utf-8').write(s); print('v6.9.76 in', f)
