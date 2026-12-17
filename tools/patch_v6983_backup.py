#!/usr/bin/env python3
"""v6.9.83 / beta 7.0.18 (Stan, Dec 17 2026): "what about GitHub backup" -> GitHub stays code only;
the daily backup file must hold the newest Supabase data. Before the daily file is written, BSP now
finishes a Supabase round first (send + bring in, up to 90 s), so the file has everything Supabase has.
The file also records the Supabase state it was made from (last sync, sent, brought in, any error).
If there is no signal or Supabase is off, the file is still written from what is on the device.
Idempotent: run again and nothing changes. Patches all four apps."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']
MARK = '/* v6.9.83: Supabase first */'
OLD1 = "    busy = true; paint();\n    try {\n      var blobs = {}, lean = bpSplitBlobs(DB, blobs);"
NEW1 = ("    busy = true; paint();\n    try {\n      " + MARK + "\n"
        "      var sbInfo = null;\n"
        "      try {\n"
        "        if (window.bpSB && bpSB.isOn() && bpSB.status().signedIn && navigator.onLine !== false) {\n"
        "          var r0 = await Promise.race([bpSB.syncNow(), new Promise(function(res){ setTimeout(function(){ res({ timedOut: true }); }, 90000); })]);\n"
        "          var st0 = bpSB.status();\n"
        "          sbInfo = { synced: !r0.timedOut && !st0.err, last: st0.last || '', sent: r0.sent || 0, got: r0.got || 0, err: r0.timedOut ? 'no answer in 90 s' : (st0.err || '') };\n"
        "        } else if (window.bpSB) { sbInfo = { synced: false, err: !bpSB.isOn() ? 'Supabase off' : (navigator.onLine === false ? 'no signal' : 'not signed in') }; }\n"
        "      } catch(e0){ sbInfo = { synced: false, err: (e0 && e0.message) || String(e0) }; }\n"
        "      window.__bpBackupSB = sbInfo;\n"
        "      var blobs = {}, lean = bpSplitBlobs(DB, blobs);")
OLD2 = "note: 'Daily automatic backup. Photos are embedded.', db: lean });"
NEW2 = "note: 'Daily automatic backup. Photos are embedded.', supabase: sbInfo, db: lean });"
OLD3 = "    if (r.ok) { ls(KEY_AT, today()); ls(KEY_INFO, JSON.stringify({ at: new Date().toISOString(), where: r.where, name: r.name, bytes: r.bytes })); }"
NEW3 = "    if (r.ok) { ls(KEY_AT, today()); ls(KEY_INFO, JSON.stringify({ at: new Date().toISOString(), where: r.where, name: r.name, bytes: r.bytes, sb: window.__bpBackupSB || null })); }"
OLD4 = "+ '<br><span style=\"color:var(--muted)\">' + esc(info.where || '') + '</span>'"
NEW4 = ("+ '<br><span style=\"color:var(--muted)\">' + esc(info.where || '') + '</span>'"
        " + (info.sb ? '<br><span style=\"color:' + (info.sb.synced ? '#30D158' : '#FF9F0A') + '\">' + (info.sb.synced ? 'Includes the newest Supabase data' : 'Made from this device only (' + esc(info.sb.err || 'Supabase not reached') + ')') + '</span>' : '')")
bad = 0
for f in FILES:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if MARK in s: print(f, 'already patched'); continue
    for o, n in [(OLD1, NEW1), (OLD2, NEW2), (OLD3, NEW3), (OLD4, NEW4)]:
        if s.count(o) != 1: print(f, 'anchor count', s.count(o), repr(o[:60])); bad = 1; break
        s = s.replace(o, n)
    else:
        open(p, 'w', encoding='utf-8').write(s); print(f, 'patched')
sys.exit(bad)
