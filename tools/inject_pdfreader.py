#!/usr/bin/env python3
"""Puts tools/v6977_pdfreader.js (the in-app PDF reader) into all four apps, before the rent docs block.
Safe to re-run: python3 tools/inject_pdfreader.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
block = open(os.path.join(ROOT, 'tools/v6977_pdfreader.js'), encoding='utf-8').read().strip()
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if '<script id="v6977">' in s: s = re.sub(r'<script id="v6977">.*?</script>', lambda m: block, s, count=1, flags=re.S)
    else:
        i = s.index('<script id="v6973">'); s = s[:i] + block + '\n' + s[i:]
    open(p, 'w', encoding='utf-8').write(s); print('pdf reader in', f)
