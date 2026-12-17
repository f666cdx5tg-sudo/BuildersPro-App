#!/usr/bin/env python3
"""v6.9.82 — Supabase: "Send now" + every step shown, and the waiting line kept honest.
Stan, Dec 17 2026: iPhone 6.9.81 X showed "3507 waiting", On, signed in, no error — and Supabase got nothing.
  1. Each round now records which step it is on (getting ready, checking login, bringing in from Supabase,
     sending N of M ...). The card shows that step while it works and, if it stops, which step and why.
  2. A round that hangs for 90 seconds is let go and reported ("Stopped at: <step> — no answer for 90 s"),
     so the next round can run instead of every round waiting on the stuck one forever.
  3. "Send now" button on the Supabase card (On): runs a round right away and says what happened.
  4. Bug fix: going to the background ran scan() even on a device that had never joined Supabase, so the
     whole job file piled into the waiting line (the 3,507). Now only a joined device scans.
  5. Bug fix: a device joining throws that early pile away before it brings Supabase in. Otherwise those
     stale copies looked "newer" and blocked what is already in Supabase from coming in. The join then works as
     designed: Supabase first, then anything only this device has is sent up.
Safe to re-run: python3 tools/patch_v6982_sendnow.py"""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EDITS = [
 # 1. state
 ("var ST = { busy: false, err: '', last: ls('bp_sb_last') || '', waiting: 0 };",
  "var ST = { busy: false, err: '', last: ls('bp_sb_last') || '', waiting: 0, step: '', stepAt: 0 };\n"
  "  /* v6.9.82: which step a round is on, kept on the device so the card can say where it stopped */\n"
  "  function step(t){ ST.step = t; ST.stepAt = Date.now(); try { ls('bp_sb_step', S({ step: t, at: iso() })); } catch(e){} if (ST.busy) { try { paint(); } catch(e){} } }"),
 # 2. push progress
 ("      var part = keys.slice(i, i + BATCH), rows = part.map(function(k){ var r = clone(OUT[k]); r.owner = s.user.id; return r; });\n      await rest(",
  "      var part = keys.slice(i, i + BATCH), rows = part.map(function(k){ var r = clone(OUT[k]); r.owner = s.user.id; return r; });\n      step('Sending ' + Math.min(i + BATCH, keys.length) + ' of ' + keys.length);\n"
  "      await rest("),
 # 3. syncNow with steps + watchdog
 ("""  var round = null;
  function syncNow(){
    if (!isOn()) return Promise.resolve({ off: true });
    if (round) return round;
    round = (async function(){
      ST.busy = true; paint();
      var r = { sent: 0, got: 0 };
      try {
        if (ls('bp_sb_joined') === '1') { await scan(); if (ST.guard) throw new Error(ST.err); }   /* v6.9.48: stop the round */
        if (!sess()) throw new Error('Not signed in');
        if (navigator.onLine === false) throw new Error('No signal — saved on this ' + (IS_DESK ? 'computer' : 'phone') + ', sends when you have signal');
        if (ls('bp_sb_joined') !== '1') {""",
  """  var round = null, roundAt = 0, roundId = 0, HANG = 90000;
  function syncNow(){
    if (!isOn()) return Promise.resolve({ off: true });
    /* v6.9.82: a round with no answer for 90 s is let go, so it can't block every round after it */
    if (round && Date.now() - ST.stepAt > HANG) {
      ST.err = 'Stopped at: ' + (ST.step || 'starting') + ' — no answer for 90 seconds. Trying again.';
      ls('bp_sb_lasterr', S({ err: ST.err, at: iso() })); round = null; ST.busy = false;
    }
    if (round) return round;
    var me = ++roundId; roundAt = Date.now();
    round = (async function(){
      ST.busy = true; step('Getting ready'); paint();
      var r = { sent: 0, got: 0 };
      try {
        if (ls('bp_sb_joined') === '1') { step('Looking for changes'); await scan(); if (ST.guard) throw new Error(ST.err); }   /* v6.9.48: stop the round */
        step('Checking login');
        if (!sess()) throw new Error('Not signed in');
        if (navigator.onLine === false) throw new Error('No signal — saved on this ' + (IS_DESK ? 'computer' : 'phone') + ', sends when you have signal');
        if (!(await token())) throw new Error(ST.err || 'Not signed in');
        if (ls('bp_sb_joined') !== '1') {
          /* v6.9.82: a device that never joined sends nothing old. Anything piled up in its line before joining
             (the background scan bug) is dropped, so it can't block what is already in Supabase from coming in. */
          step('Getting ready to join'); await load();
          if (!J('bp_sb_first', null)) { OUT = {}; SNAP = {}; await keep(); }"""),
 ("          await load(); r.got = await pull();\n          ls('bp_sb_joined', '1'); await scan(); r.sent = await push();",
  "          step('Bringing in from Supabase'); r.got = await pull();\n          ls('bp_sb_joined', '1'); step('Looking for what only this device has'); await scan(); r.sent = await push();"),
 ("""        } else {
          r.sent = await push();
          r.got = await pull();
        }
        ST.err = ''; ST.last = iso(); ls('bp_sb_last', ST.last);
      } catch(e){ ST.err = (e && e.message) || String(e); if (/Failed to fetch|NetworkError|Load failed/i.test(ST.err)) ST.err = 'No signal — saved on this device, sends when you have signal'; }
      ST.busy = false; round = null; paint();
      return r;""",
  """        } else {
          step('Sending'); r.sent = await push();
          step('Bringing in from Supabase'); r.got = await pull();
        }
        if (me !== roundId) return r;   /* let go by the 90-second rule: a newer round owns the card */
        ST.err = ''; ST.last = iso(); ls('bp_sb_last', ST.last); ST.lastRound = { sent: r.sent, got: r.got, at: ST.last };
      } catch(e){
        if (me !== roundId) return r;
        ST.err = (e && e.message) || String(e); if (/Failed to fetch|NetworkError|Load failed/i.test(ST.err)) ST.err = 'No signal — saved on this device, sends when you have signal';
        if (ST.step && !/^No signal|^Not signed in|^Signed out/.test(ST.err)) ST.err = 'Stopped at: ' + ST.step + ' — ' + ST.err;
        ls('bp_sb_lasterr', S({ err: ST.err, at: iso() }));
      }
      ST.busy = false; round = null; ST.step = ''; paint();
      return r;"""),
 # 4. background scan only when joined
 ("if (document.hidden) scan(); else syncNow();",
  "if (document.hidden) { if (ls('bp_sb_joined') === '1') scan(); } else syncNow();"),
 # card: step while busy + Send now
 ("    if (ST.busy) h += '<div style=\"color:#0A84FF;font-weight:800;font-size:14px\">Saving…</div>';",
  "    if (ST.busy) h += '<div style=\"color:#0A84FF;font-weight:800;font-size:14px\">Saving…' + (ST.step ? ' ' + E(ST.step) : '') + '</div>';"),
 ("    if (!s) h += form(false);\n    if (UI.note)",
  "    if (!s) h += form(false);\n"
  "    else h += '<button type=\"button\" id=\"bp982-now\" ' + (ST.busy ? 'disabled ' : '') + 'style=\"margin-top:10px;width:100%;padding:13px;border-radius:12px;border:none;background:#0A84FF;color:#fff;font-weight:800;font-size:15px;font-family:inherit;opacity:' + (ST.busy ? '.55' : '1') + '\">' + (ST.busy ? 'Sending…' : 'Send now') + '</button>';\n"
  "    if (UI.note)"),
 ("      testWire();\n",
  "      testWire();\n"
  "      var now = document.getElementById('bp982-now');\n"
  "      if (now && !now.__w) { now.__w = 1; now.onclick = async function(){ say('', ''); var r = await syncNow();\n"
  "        if (r && r.off) say('Supabase saving is off on this device.', '#FF9F0A');\n"
  "        else if (ST.err) say(ST.err, '#FF453A');\n"
  "        else say('Done. ' + (r.sent || 0) + ' sent up, ' + (r.got || 0) + ' brought in.', '#30D158');\n"
  "        paint(); }; }\n"),
]
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'bp982-now' in s: print('already', f); continue
    for a, b in EDITS:
        assert s.count(a) == 1, (f, a[:70], s.count(a)); s = s.replace(a, b)
    open(p, 'w', encoding='utf-8').write(s); print('patched', f)
