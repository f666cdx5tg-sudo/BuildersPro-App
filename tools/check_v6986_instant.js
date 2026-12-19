// v6.9.86 check: the live line joins with the right message, a change from another device starts a round
// at once, his own device's echo does not, and a dropped line tries again. Runs the real v6937 block.
// node tools/check_v6986_instant.js index.html   (JSDOM env var = path to jsdom if not installed)
const fs=require('fs'); const {JSDOM}=require(process.env.JSDOM||'jsdom');
const file=process.argv[2]; const HTML=fs.readFileSync(file,'utf8');
const i=HTML.indexOf('<script id="v6937">'); const SRC=HTML.slice(i+19, HTML.indexOf('</script>', i));
const dom=new JSDOM('<!doctype html><body><div id="bp-cksync-card"></div></body>',{runScripts:'outside-only',url:'https://example.test/'});
const w=dom.window, idb={}; let gets=0, sockets=[];
w.idbGet=(k,cb)=>Promise.resolve().then(()=>cb(idb[k]===undefined?undefined:JSON.parse(idb[k])));
w.idbSet=(k,v,cb)=>Promise.resolve().then(()=>{idb[k]=JSON.stringify(v);cb&&cb(true);});
w.DB={jobs:[{id:'j1',name:'Smith'}],nextId:2}; w.bpPersist=()=>{}; w.save=()=>'saved';
w.bpSplitBlobs=(n)=>JSON.parse(JSON.stringify(n)); w.bpJoinBlobs=(n)=>JSON.parse(JSON.stringify(n));
w.fetch=async(url,opt)=>{ if(/\/rest\/v1\/bsp_items/.test(url)&&(!opt||opt.method==='GET')) gets++; return {ok:true,status:200,json:async()=>[],text:async()=>'[]'}; };
class FakeWS{ constructor(u){ this.url=u; this.sent=[]; this.readyState=0; sockets.push(this); setTimeout(()=>{this.readyState=1; this.onopen&&this.onopen();},5); }
  send(m){ this.sent.push(JSON.parse(m)); } close(){ this.readyState=3; }
  srv(m){ this.onmessage&&this.onmessage({data:JSON.stringify(m)}); } }
w.WebSocket=FakeWS;
w.localStorage.setItem('bp_sb_on','1'); w.localStorage.setItem('bp_sb_joined','1'); w.localStorage.setItem('bp_device_id','mac-me');
w.localStorage.setItem('bp_sb_session', JSON.stringify({access_token:'AT',refresh_token:'RT',expires_at:Date.now()+3600e3,user:{id:'u-1',email:'x@y.z'}}));
const errs=[]; w.addEventListener('error',e=>errs.push(e.message));
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const ok=(c,m)=>{ if(!c){ console.log('FAIL',m); process.exit(1);} console.log('  ok', m); };
w.eval(SRC);
(async()=>{
  await w.bpSB.syncNow(); await wait(50);
  ok(sockets.length===1, 'one live line opened after a round');
  const s=sockets[0]; ok(/^wss:\/\/ilhzkibhgqbrjuecgycb\.supabase\.co\/realtime\/v1\/websocket\?apikey=sb_publishable_/.test(s.url), 'right address');
  const j=s.sent[0]; ok(j.event==='phx_join' && j.topic==='realtime:bsp-u-1' && j.payload.access_token==='AT', 'join carries the login');
  ok(j.payload.config.postgres_changes[0].table==='bsp_items' && j.payload.config.postgres_changes[0].filter==='owner=eq.u-1', 'listens to his own rows only');
  let g=gets; s.srv({topic:'realtime:bsp-u-1',event:'phx_reply',payload:{status:'ok',response:{}},ref:'1'}); await wait(600);
  ok(gets>g && w.bpSB.status().live, 'joined: catches up at once');
  g=gets; s.srv({topic:'realtime:bsp-u-1',event:'postgres_changes',payload:{data:{type:'INSERT',record:{device:'dev-phone',kind:'punchlist'}}}}); await wait(600);
  ok(gets>g, 'change from the iPhone: round runs within a second');
  g=gets; s.srv({topic:'realtime:bsp-u-1',event:'postgres_changes',payload:{data:{type:'UPDATE',record:{device:'mac-me'}}}}); await wait(600);
  ok(gets===g, 'its own change: no extra round');
  w.document.dispatchEvent(new w.Event('visibilitychange')); // still visible in jsdom; just make sure nothing breaks
  s.readyState=3; s.onclose&&s.onclose(); ok(!w.bpSB.status().live, 'line dropped');
  await wait(2300); ok(sockets.length===2, 'tries again by itself after 2 s');
  w.localStorage.removeItem('bp_sb_session'); await w.bpSB.syncNow(); await wait(50);
  ok(sockets[1].readyState===3, 'signed out: line closed');
  ok(errs.length===0, 'no page errors');
  console.log('PASS', file); process.exit(0);
})();
