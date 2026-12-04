#!/usr/bin/env python3
"""Snapshot the current index.html into /beta (the testers' copy).
Run ONLY when you want testers to get a new build:  python3 release_beta.py
Testers' data is fully separate from the main app (own database + own settings)."""
import os, re, shutil
src = open('index.html', encoding='utf-8').read()
ver = re.search(r"var APP_VERSION = '([0-9.]+)'", src).group(1)
os.makedirs('beta', exist_ok=True)

DEMO = """<script>/* BETA only: an empty beta gets a one-tap sample job so every screen can be tried without touching real data */
(function(){ function sv(){ try { (typeof save==='function'?save:saveDB)(); } catch(e){} }
function seed(){ var d=new Date(), t=d.toISOString().slice(0,10), id=function(){ return 'demo'+Math.random().toString(36).slice(2,9); };
  var j1=id(), j2=id(), r1=id(), r2=id(), r3=id();
  DB.jobs=(DB.jobs||[]).concat([{id:j1,name:'1536 N. Peach St Full Gut Renovation',client:'Maria Johnson',clientEmail:'maria@example.com',clientPhone:'215-555-0142',address:'1536 N Peach St',city:'Philadelphia',state:'PA',zip:'19131',contract:85000,status:'Active',startDate:t,created:t},
    {id:j2,name:'Shedwick Kitchen Remodel',client:'Tom Rivera',address:'22 Shedwick Ave',city:'Bergenfield',state:'NJ',contract:32000,status:'Active',created:t}]);
  DB.rooms=(DB.rooms||[]).concat([{id:r1,jobId:j1,name:'Kitchen',order:1},{id:r2,jobId:j1,name:'Primary Bathroom',order:2},{id:r3,jobId:j1,name:'Basement',order:3}]);
  var P=[['Rough plumbing for sink',r1,true],['Hang upper cabinets',r1,false],['Install tile backsplash',r1,false],['Set toilet',r2,false],['Pressure test supply lines',r2,true],['Run new 1-1/2 in. drain',r3,false],['Seal foundation crack',r3,false]];
  DB.punchlist=(DB.punchlist||[]).concat(P.map(function(p){ return {id:id(),jobId:j1,roomId:p[1],text:p[0],done:p[2],completedAt:p[2]?new Date().toISOString():'',created:t}; }));
  DB.expenses=(DB.expenses||[]).concat([{id:id(),jobId:j1,amount:1234.56,vendor:'Home Depot',desc:'Tile and thinset',date:t,category:'Materials'},{id:id(),jobId:j1,amount:389.99,vendor:'Ferguson',desc:'PEX fittings',date:t,category:'Materials'}]);
  DB.invoices=(DB.invoices||[]).concat([{id:id(),jobId:j1,amount:25000,status:'Paid',desc:'Deposit',date:t},{id:id(),jobId:j1,amount:20000,status:'Sent',desc:'Progress payment 1',date:t}]);
  DB.contractors=(DB.contractors||[]).concat([{id:id(),jobId:j1,name:'Luis Ortega',company:'Ortega Electric',phone:'215-555-0177',value:9500,skills:['Electrical']}]);
  DB.shopping=(DB.shopping||[]).concat([{id:id(),jobId:j1,text:'Wax ring',qty:2,unit:'ea',price:6.98,created:t},{id:id(),jobId:j1,text:'3/4 in. PEX',qty:100,unit:'ft',price:0.62,created:t}]);
  sv(); try { localStorage.setItem('bp_active_job', j1); } catch(e){} location.reload(); }
function offer(){ if (!window.DB || (DB.jobs||[]).length || document.getElementById('bp-beta-demo')) return;
  try { if (localStorage.getItem('bp_beta_demo_hide')) return; } catch(e){}
  /* small chip bottom-left, clear of the dock and mic; X hides it for good */
  var w=document.createElement('div'); w.id='bp-beta-demo';
  w.style.cssText='position:fixed;left:10px;bottom:calc(env(safe-area-inset-bottom) + 10px);z-index:90;display:flex;align-items:center;gap:2px;border-radius:999px;background:rgba(24,28,33,.9);-webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px);border:1px solid rgba(200,129,74,.5);box-shadow:0 4px 14px rgba(0,0,0,.3);font:700 12px -apple-system,sans-serif';
  var b=document.createElement('button'); b.type='button'; b.textContent='Load sample job';
  b.style.cssText='all:unset;cursor:pointer;padding:7px 4px 7px 12px;color:#E3A66F';
  var x=document.createElement('button'); x.type='button'; x.setAttribute('aria-label','Hide'); x.textContent='\u00d7';
  x.style.cssText='all:unset;cursor:pointer;padding:5px 10px 7px 6px;color:#9aa3ad;font-size:15px;line-height:1';
  b.onclick=seed; x.onclick=function(){ try { localStorage.setItem('bp_beta_demo_hide','1'); } catch(e){} w.remove(); };
  w.appendChild(b); w.appendChild(x); document.body.appendChild(w); }
setTimeout(offer, 2500); setTimeout(offer, 6000); })();
</script>
"""

iso = """<script>/* BETA copy: private storage so it never touches the main app's data */
(function(){var ls=window.localStorage,P='beta_';var w={getItem:function(k){return ls.getItem(P+k)},setItem:function(k,v){ls.setItem(P+k,v)},removeItem:function(k){ls.removeItem(P+k)},key:function(i){var ks=[];for(var j=0;j<ls.length;j++){var k=ls.key(j);if(k.indexOf(P)===0)ks.push(k.slice(P.length))}return ks[i]===undefined?null:ks[i]},clear:function(){var ks=[];for(var j=0;j<ls.length;j++){var k=ls.key(j);if(k.indexOf(P)===0)ks.push(k)}ks.forEach(function(k){ls.removeItem(k)})}};Object.defineProperty(w,'length',{get:function(){var n=0;for(var j=0;j<ls.length;j++)if(ls.key(j).indexOf(P)===0)n++;return n}});try{Object.defineProperty(window,'localStorage',{value:w,configurable:true})}catch(e){}})();
</script>
<style>body::after{content:"BETA";position:fixed;top:calc(env(safe-area-inset-top) + 2px);right:6px;z-index:2147483647;font:800 8px -apple-system,sans-serif;letter-spacing:.06em;color:#fff;background:#B06A33;padding:1px 4px;border-radius:4px;pointer-events:none;opacity:.75}</style>
"""
out = src.replace('<meta charset="UTF-8"/>', '<meta charset="UTF-8"/>\n' + iso, 1)
out = out.replace("indexedDB.open('bp_idb'", "indexedDB.open('bp_idb_beta'")
out = out.replace('href="splash/', 'href="../splash/')
out = out.replace('<title>BuildersPro</title>', '<title>BuildersPro Beta</title>')
out = out.replace("register('sw.js')", "register('sw.js')")  # beta/sw.js (own scope)
assert "bp_idb_beta" in out
out = out + DEMO
open('beta/index.html', 'w', encoding='utf-8').write(out)
# v7.0: Command Center beta too (Mac / iPad), same private beta storage as the beta field app
dsrc = open('desktop.html', encoding='utf-8').read()
dout = dsrc.replace('<meta charset="UTF-8"/>', '<meta charset="UTF-8"/>\n' + iso, 1) if '<meta charset="UTF-8"/>' in dsrc else dsrc.replace('<head>', '<head>\n' + iso, 1)
dout = dout.replace("indexedDB.open('bp_idb'", "indexedDB.open('bp_idb_beta'")
dout = dout.replace('href="splash/', 'href="../splash/').replace('src="assets/', 'src="../assets/').replace("'assets/", "'../assets/")
dout = dout.replace('<title>BuildersPro', '<title>BuildersPro Beta', 1)
assert "bp_idb_beta" in dout and 'beta_' in dout
dout = dout + DEMO
open('beta/desktop.html', 'w', encoding='utf-8').write(dout)
open('beta/manifest.webmanifest', 'w').write('{\n  "name": "BuildersPro Beta",\n  "short_name": "BP Beta",\n  "start_url": "./index.html",\n  "scope": "./",\n  "display": "standalone",\n  "background_color": "#f0f5ff",\n  "theme_color": "#f0f5ff"\n}\n')
sw = open('sw.js').read().replace("'bp-app-v1'", "'bp-beta-v1'")
open('beta/sw.js', 'w').write(sw)
print('beta snapshot = v' + ver)
