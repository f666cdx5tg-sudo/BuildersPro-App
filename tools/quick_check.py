#!/usr/bin/env python3
"""Seconds-fast checks to run before the browser tests (no browser needed).
  1. every inline <script> in the field app, the Mac Command Center and the beta copy parses
     (a typo that would stop the app from starting fails here, with the line number)
  2. the three apps carry the same version number (check_versions.sh)
  3. the Supabase sync logic unit test (node test_v6937_supabase_logic.js)
Run from anywhere:  python3 tools/quick_check.py      Exit 0 = all good."""
import os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAGES = ['index.html', 'desktop.html', 'beta/index.html']
fails = []
def run(label, cmd):
    r = subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True)
    print('  %-16s %s' % (label, 'ok' if r.returncode == 0 else 'FAILED'))
    if r.returncode: fails.append(label + ': ' + (r.stdout + r.stderr).strip()[-400:])
print('Quick checks')
r = subprocess.run(['node', os.path.join(ROOT, 'tools', 'parse_scripts.js')] + PAGES, cwd=ROOT, capture_output=True, text=True)
print(r.stdout.rstrip())
if r.returncode: fails.append('a script in the app does not parse (see above)')
run('same version', ['bash', 'check_versions.sh'])
if os.path.exists(os.path.join(ROOT, 'test_v6937_supabase_logic.js')): run('supabase logic', ['node', 'test_v6937_supabase_logic.js'])
for f in fails: print('FAIL ' + f)
print('quick checks: ' + ('all good' if not fails else '%d problem(s)' % len(fails)))
sys.exit(1 if fails else 0)
