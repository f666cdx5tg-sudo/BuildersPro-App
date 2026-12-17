#!/usr/bin/env python3
"""v6.9.84 — Mac X app: clicking a password box reloaded the whole page (Stan, Dec 17 2026:
"before i can enter the password it knocks me out in X build" -> "Page reloads").
In the sandboxed Mac app, focusing an <input type="password"> hands the box to macOS AutoFill, and the
web view's page process dies; the shell then reloads the page (webViewWebContentProcessDidTerminate),
so the box never takes a single letter. Fix, web side only (no Xcode rebuild needed):
inside the Mac app only, every password box becomes a plain text box whose letters are drawn as dots
(-webkit-text-security: disc), with AutoFill turned off. It still hides what you type. iPhone, iPad
and the web version keep normal password boxes.
Safe to re-run: python3 tools/patch_v6984_macpw.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = r"""
/* v6.9.84: Mac X app only - password boxes as dotted text boxes so macOS AutoFill can't crash the page (tools/patch_v6984_macpw.py) */
(function(){
  try {
    var mac = /Mac/.test(navigator.platform || '') && (navigator.maxTouchPoints || 0) < 2;   /* an iPad says "Mac" too, but has touch */
    if (!(window.BPShell && mac)) return;
    var fix = function(el){
      if (!el || el.__bp984) return; el.__bp984 = 1;
      el.setAttribute('type', 'text'); el.setAttribute('data-bp-pw', '1');
      el.setAttribute('autocomplete', 'off'); el.setAttribute('autocorrect', 'off'); el.setAttribute('autocapitalize', 'off');
      el.setAttribute('spellcheck', 'false'); el.setAttribute('data-form-type', 'other');
      el.style.setProperty('-webkit-text-security', 'disc');
    };
    var sweep = function(root){ try { (root.querySelectorAll ? root : document).querySelectorAll('input[type="password"]').forEach(fix); } catch(e){} };
    window.bpMacPwFix = sweep;
    new MutationObserver(function(ms){
      ms.forEach(function(m){
        if (m.type === 'attributes') { if (m.target.matches && m.target.matches('input[type="password"]')) fix(m.target); return; }
        m.addedNodes.forEach(function(n){ if (n.nodeType !== 1) return; if (n.matches && n.matches('input[type="password"]')) fix(n); else sweep(n); });
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['type'] });
    sweep(document);
    document.addEventListener('DOMContentLoaded', function(){ sweep(document); });
  } catch(e){}
})();
"""
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'bpMacPwFix' in s: print('already', f); continue
    m = re.search(r"^var APP_BUILD = '\d+';[^\n]*\n", s, re.M); assert m, f
    s = s[:m.end()] + JS.lstrip('\n') + s[m.end():]
    open(p, 'w', encoding='utf-8').write(s); print('patched', f)
