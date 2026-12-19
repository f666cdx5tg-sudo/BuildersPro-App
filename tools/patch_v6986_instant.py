#!/usr/bin/env python3
"""v6.9.86 (Stan, Dec 19: "But it's slow" ... "Build it"): instant updates.
Each device keeps a live line (Supabase Realtime) open while it is signed in and saving is on. When another
device saves a change to his rows, this device runs its normal round at once (same pull, same rules) instead of
waiting for the 20-second check, and it does so even when the Mac window is in the back. The 20-second check
stays as the backup. Needs bsp_items in the supabase_realtime publication (migration v6986_bsp_items_realtime).
Nothing on screen changes."""
import os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RT = r"""
  /* ── v6.9.86: instant updates ─────────────────────────────────────────────────
     A live line to Supabase (Realtime). When another device saves one of his rows, this device runs its
     normal round right away instead of waiting for the 20-second check, even with the Mac window in the
     back. Only a nudge comes over the line; the round still brings the changes in with the same rules.
     The 20-second check stays as the backup. If the line drops (no signal, app in the background) it
     tries again by itself, waiting a little longer each time (up to a minute). */
  var RT = { ws: null, ref: 0, hb: null, tries: 0, timer: null, joined: false, topic: '', tok: '', at: '' }, rtKick = null;
  function rtWanted(){ return isOn() && !!sess() && typeof WebSocket !== 'undefined'; }
  function rtSend(m){ try { if (RT.ws && RT.ws.readyState === 1) RT.ws.send(S(m)); } catch(e){} }
  function rtClose(){ clearInterval(RT.hb); RT.hb = null; RT.joined = false; var w = RT.ws; RT.ws = null; if (w) { try { w.onclose = null; w.close(); } catch(e){} } }
  function rtLater(){ clearTimeout(RT.timer); if (!rtWanted()) return; var d = Math.min(60000, 2000 * Math.pow(2, Math.min(RT.tries++, 5))); RT.timer = setTimeout(rtOpen, d); }
  function rtNudge(){ clearTimeout(rtKick); rtKick = setTimeout(function(){ if (isOn()) syncNow(); }, 400); }
  async function rtOpen(){
    if (!rtWanted() || RT.ws) return;
    var s = await token(); if (!s || !s.user || !s.user.id || RT.ws) return;
    var ws; try { ws = new WebSocket(SB_URL.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(SB_KEY) + '&vsn=1.0.0'); } catch(e){ rtLater(); return; }
    RT.ws = ws; RT.topic = 'realtime:bsp-' + s.user.id; RT.joined = false;
    ws.onopen = function(){
      RT.tok = s.access_token;
      rtSend({ topic: RT.topic, event: 'phx_join', ref: String(++RT.ref), join_ref: '1', payload: { config: { broadcast: { self: false }, presence: { key: '' },
        postgres_changes: [{ event: '*', schema: 'public', table: 'bsp_items', filter: 'owner=eq.' + s.user.id }] }, access_token: s.access_token } });
      clearInterval(RT.hb);
      RT.hb = setInterval(async function(){
        rtSend({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++RT.ref) });
        var t = await token();
        if (t && t.access_token !== RT.tok) { RT.tok = t.access_token; rtSend({ topic: RT.topic, event: 'access_token', payload: { access_token: t.access_token }, ref: String(++RT.ref) }); }
        if (!sess()) rtClose();
      }, 25000);
    };
    ws.onmessage = function(ev){
      var m; try { m = JSON.parse(ev.data); } catch(e){ return; }
      if (!m || m.topic !== RT.topic) return;
      var p = m.payload || {};
      if (m.event === 'phx_reply' && p.status === 'error') { rtClose(); rtLater(); return; }
      if (m.event === 'system' && p.status === 'error') { rtClose(); rtLater(); return; }
      if (m.event === 'phx_reply' && p.status === 'ok' && !RT.joined) { RT.joined = true; RT.tries = 0; RT.at = iso(); rtNudge(); return; }   /* catch up on anything sent while the line was down */
      if (m.event === 'postgres_changes') { var rec = p.data && p.data.record; if (rec && rec.device === DEV) return; rtNudge(); return; }
      if (m.event === 'phx_error' || m.event === 'phx_close') { rtClose(); rtLater(); }
    };
    ws.onclose = function(){ if (RT.ws === ws) { rtClose(); rtLater(); } };
    ws.onerror = function(){};
  }
  function rtCheck(){ try { if (rtWanted()) { if (!RT.ws) rtOpen(); } else if (RT.ws) rtClose(); } catch(e){} }
  setInterval(rtCheck, 15000);

  /* for the one-time move, tests and Claude's checks */
  window.bpSB = {"""
REPL = [
  ("\n  /* for the one-time move, tests and Claude's checks */\n  window.bpSB = {", RT),
  ("      ST.busy = false; round = null; ST.step = ''; paint();\n      return r;",
   "      ST.busy = false; round = null; ST.step = ''; paint();\n      rtCheck();   /* v6.9.86: open the live line once signed in; close it when signed out */\n      return r;"),
  ("waiting: ST.waiting }; },", "waiting: ST.waiting, live: !!RT.joined, liveSince: RT.at }; },"),
]
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    p = os.path.join(ROOT, f); s = open(p, encoding='utf-8').read()
    if 'v6.9.86: instant updates' in s: print(f, 'already'); continue
    for o, n in REPL:
        c = s.count(o)
        if c != 1: sys.exit('%s: %r found %d times' % (f, o[:60], c))
        s = s.replace(o, n)
    open(p, 'w', encoding='utf-8').write(s); print(f, 'patched')
