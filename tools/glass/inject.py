#!/usr/bin/env python3
"""Puts the glass look (art, glass.css, glass.js) at the very end of all four pages. Safe to run again.
Take it out again with:  python3 tools/glass/inject.py --remove"""
import os, sys, urllib.parse
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE))
rd = lambda p: open(p, encoding='utf-8').read()
css = rd(os.path.join(HERE, 'glass.css'))
for m in ('wide', 'tall'):
    for t in ('dark', 'light'): css = css.replace('@@%s_%s@@' % (m, t), 'data:image/svg+xml,' + urllib.parse.quote(rd(os.path.join(HERE, 'art_%s_%s.svg' % (m, t))), safe=" '=:/;,().-+?&!*").replace('%22', "'").replace("'", '%27'))
A, Z = '<!-- bp-glass:start -->\n', '<!-- bp-glass:end -->\n'
block = A + '<style id="bp-glass-look">\n' + css + '</style>\n<script>\n' + rd(os.path.join(HERE, 'glass.js')) + '</script>\n' + Z
for f in ('index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html'):
    p = os.path.join(ROOT, f); s = rd(p)
    if A in s: i, j = s.index(A), s.index(Z) + len(Z); s = s[:i] + s[j:]
    if '--remove' not in sys.argv: s = s.rstrip('\n') + '\n' + block
    open(p, 'w', encoding='utf-8').write(s); print(f, len(s) // 1024, 'KB')
