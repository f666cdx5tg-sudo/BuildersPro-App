<script id="v6976ch">
/* ══ v6.9.76 — Open Beta / Back to live app, inside the BuildersPro app (X) ═══════════════════════════
   The X app always loaded the live web app, so a beta feature that needs the iPhone's camera (the new
   room scanner) could not be tried in it. The side menu now has Open Beta (and, in the beta, Back to
   live app). The beta keeps its own data; switching back opens the live app where it was. ═══════════ */
(function(){
  'use strict';
  if (window.__bp6976ch) return; window.__bp6976ch = 1;
  var IS_DESK = !!document.getElementById('modal-new-room'), BETA = /\/beta\//.test(location.pathname);
  function inApp(){ try { return !!(window.BPShell && window.BPShell.caps && window.BPShell.caps.channel); } catch(e){ return false; } }
  var IC = '<svg viewBox="0 0 24 24" style="fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round"><path d="M9 3h6M10 3v6l-5 9a2 2 0 001.8 3h10.4A2 2 0 0019 18l-5-9V3"/><path d="M7.5 14h9"/></svg>';
  function go(){
    if (BETA === false && !confirm('Open the beta? It is a test copy with its own data. Use Back to live app in its menu to return.')) return;
    try { if (window.bpSaveNow) window.bpSaveNow('channel'); } catch(e){}
    try { window.webkit.messageHandlers.bp.postMessage({ kind: 'channel', beta: !BETA }); } catch(e){}
  }
  function add(){
    if (!inApp() || document.getElementById('nav-channel') || document.getElementById('ni-channel')) return;
    var lbl = BETA ? 'Back to live app' : 'Open Beta';
    if (!IS_DESK) {
      var after = document.getElementById('nav-ai') || document.getElementById('nav-roomscan') || document.getElementById('nav-colormatch');
      if (!after) return;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'nav-btn bp-tool'; b.id = 'nav-channel';
      b.innerHTML = IC + '<span class="bp-lbl">' + lbl + '</span>';
      b.onclick = function(){ try { closeNavDrawer(); } catch(e){} go(); };
      after.parentNode.insertBefore(b, after.nextSibling);
    } else {
      var a = document.getElementById('ni-ai') || document.querySelector('.sidebar [onclick="showView(\'calendar\')"]');
      if (!a) return;
      var n = document.createElement('button'); n.className = 'ni c-blue'; n.id = 'ni-channel';
      n.innerHTML = IC.replace('<svg ', '<svg width="18" height="18" ') + ' ' + lbl; n.onclick = go;
      a.parentNode.insertBefore(n, a.nextSibling);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ add(); setTimeout(add, 1500); });
  else { add(); setTimeout(add, 1500); }
  window.bpChannelMenu = add;
})();
</script>
