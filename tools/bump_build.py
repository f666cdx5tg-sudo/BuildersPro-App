#!/usr/bin/env python3
"""One step for every shipped change (Stan, Dec 15 2026: "update build #'s for each change so i can
monitor each build"). Bumps, all together:
  - APP_VERSION in all four files, live and beta on the same number. Stan, Dec 31 2026: "new build version #8.0.
    we have 10 builds per version number": 8.0, 8.1 ... 8.9, then 9.0
  - APP_BUILD in all four files and CURRENT_PROJECT_VERSION in native/project.yml (+1)
  - MARKETING_VERSION in native/project.yml
  - the version strings the current tests expect
The app shows only the version:  v8.0 W  (W web / X Xcode app). Stan, Dec 15: "should be version updates".
APP_BUILD is kept in the code (and native CURRENT_PROJECT_VERSION, which the App Store needs) but not shown.
Run:  python3 tools/bump_build.py          (or give the number yourself: python3 tools/bump_build.py 8.0)"""
import os, re, sys, glob
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(ROOT, f), encoding='utf-8').read()
def wr(f, s): open(os.path.join(ROOT, f), 'w', encoding='utf-8').write(s)
def nxt(v):
    a, b = map(int, v.split('.'))   # ten builds per version number
    return '%d.%d' % ((a, b + 1) if b < 9 else (a + 1, 0))
live = re.search(r"^var APP_VERSION = '([^']+)';", rd('index.html'), re.M).group(1)
beta = re.search(r"^var APP_VERSION = '([^']+)';", rd('beta/index.html'), re.M).group(1)
yml = rd('native/project.yml'); build = int(re.search(r'CURRENT_PROJECT_VERSION: "(\d+)"', yml).group(1))
L = sys.argv[1] if len(sys.argv) > 1 else nxt(live)
assert re.fullmatch(r'\d+\.\d', L), 'version must look like 8.0'
B, N = L, build + 1
for f, old, new in [('index.html', live, L), ('desktop.html', live, L), ('beta/index.html', beta, B), ('beta/desktop.html', beta, B)]:
    s = rd(f)
    s = re.sub(r"^var APP_VERSION = '[^']+';", "var APP_VERSION = '%s';" % new, s, count=1, flags=re.M)
    if re.search(r"^var APP_BUILD = '\d+';", s, re.M): s = re.sub(r"^var APP_BUILD = '\d+';", "var APP_BUILD = '%d';" % N, s, count=1, flags=re.M)
    else: s = re.sub(r"^(var APP_VERSION = '[^']+';)", r"\1\nvar APP_BUILD = '%d';   /* build number: goes up by one on every shipped change (tools/bump_build.py) */" % N, s, count=1, flags=re.M)
    wr(f, s)
yml = yml.replace('MARKETING_VERSION: "%s"' % live, 'MARKETING_VERSION: "%s"' % L).replace('CURRENT_PROJECT_VERSION: "%d"' % build, 'CURRENT_PROJECT_VERSION: "%d"' % N)
wr('native/project.yml', yml)
for f in glob.glob(os.path.join(ROOT, 'test_*.py')):
    s = open(f, encoding='utf-8').read(); t = s
    for o, n in [(live, L), (beta, B)]:
        t = t.replace("'%s', **" % o, "'%s', **" % n).replace("'%s', True, **" % o, "'%s', True, **" % n).replace("'%s', False, **" % o, "'%s', False, **" % n).replace("== '%s'" % o, "== '%s'" % n).replace("version %s'" % o, "version %s'" % n).replace("version:'%s'" % o, "version:'%s'" % n)
    if t != s: open(f, 'w', encoding='utf-8').write(t)
print('live %s -> %s · beta %s -> %s · build %d -> %d' % (live, L, beta, B, build, N))
