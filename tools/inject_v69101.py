#!/usr/bin/env python3
"""Puts tools/v69101_desktop_fit.js into desktop.html and beta/desktop.html (safe to run again)."""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
js = open(os.path.join(ROOT, 'tools/v69101_desktop_fit.js'), encoding='utf-8').read()
A, Z = '<script>/* v69101-fit:start */\n', '/* v69101-fit:end */</script>\n'
for f in ['desktop.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if A in s: i, j = s.index(A), s.index(Z) + len(Z); s = s[:i] + s[j:]
    k = s.rindex('</body>') if '</body>' in s[-3000:] else len(s)
    open(p, 'w', encoding='utf-8').write(s[:k] + A + js + Z + s[k:]); print('fit in', f)
