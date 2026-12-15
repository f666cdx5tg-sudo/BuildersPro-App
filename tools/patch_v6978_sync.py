#!/usr/bin/env python3
"""v6.9.79 — Supabase: a change pulled from another device is saved like a change made here.
Before, applyRows saved with bpPersist() only, which (1) never told the iCloud file sync that this device's data
had changed (bp_one_dirty), so the next time the shared file moved on, the file's older copy was taken over the
pulled change and Supabase then sent that older copy back up; and (2) never refreshed the second copy
(bp_mirror_v1). Delia Avery's payments flipped back twice on the Mac this way (Dec 15 2026).
Now it saves through saveDB()/save() — the same path as a tap in the app — while `applying` keeps Supabase from
reacting to its own save. Safe to re-run: python3 tools/patch_v6978_sync.py"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
A = """      applying = true;
      try { if (typeof ensureDbShape === 'function') ensureDbShape(); } catch(e){}
      try { if (typeof window.bpPersist === 'function') window.bpPersist(); } catch(e){}
      applying = false;"""
B = """      applying = true;
      try { if (typeof ensureDbShape === 'function') ensureDbShape(); } catch(e){}
      /* v6.9.79: save like a change made here, so the iCloud file sync and the second copy get it too
         (bpPersist alone let an older iCloud copy come back and be sent up again — Delia's payments, Dec 15) */
      try { var sv = typeof window.saveDB === 'function' ? window.saveDB : (typeof window.save === 'function' ? window.save : null);
        if (sv) sv(); else if (typeof window.bpPersist === 'function') window.bpPersist(); } catch(e){ try { window.bpPersist(); } catch(e2){} }
      applying = false;"""
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if B in s: print('already', f); continue
    assert s.count(A) == 1, (f, s.count(A)); s = s.replace(A, B); open(p, 'w', encoding='utf-8').write(s); print('patched', f)
