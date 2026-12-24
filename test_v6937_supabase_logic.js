/* v6.9.37 — Supabase saving, the logic: no signal, nothing doubled, delete wins, restore, newest wins,
   pull-only join, nothing sent while the switch is off. Runs the real v6937 block from index.html against a
   stand-in for Supabase that follows the same rules as the bsp_items table's guard.
   Run from repo root: node test_v6937_supabase_logic.js      Exit 0 = all pass. */
const fs=require('fs'), vm=require('vm');
const HTML=fs.readFileSync(require('path').join(__dirname,'index.html'),'utf8');
const SRC=HTML.slice(HTML.indexOf('<script id="v6937">')+19, HTML.indexOf('</script>', HTML.indexOf('<script id="v6937">')));
// fake supabase
const server={rows:new Map(), clock:1000, users:{u1:{email:'t@x',pw:'pw'}}};
function now(){ server.clock+=1; return new Date(Date.UTC(2026,11,2,0,0,0)+server.clock).toISOString(); }
function canon(x){ return JSON.parse(JSON.stringify(x)); }
async function fakeFetch(url,opt){
  const u=new URL(url), path=u.pathname, body=opt.body?JSON.parse(opt.body):null;
  const res=(status,j)=>({ok:status<300,status,json:async()=>j,text:async()=>JSON.stringify(j)});
  if(server.offline) throw new TypeError('Failed to fetch');
  if(path==='/auth/v1/token'){ if(u.searchParams.get('grant_type')==='password'){ if(body.password!=='pw') return res(400,{error_description:'Invalid login credentials'}); }
    return res(200,{access_token:'at',refresh_token:'rt',expires_in:3600,user:{id:'u1',email:'t@x'}}); }
  if(path==='/rest/v1/bsp_items' && opt.method==='POST'){
    const ts=now();
    for(const r of body){ const k=r.owner+'|'+r.kind+'|'+r.id, old=server.rows.get(k); const n=canon(r); n.server_at=ts;
      // sort data keys like jsonb (shuffle order to test canon)
      if(n.data){ const d={}; Object.keys(n.data).reverse().forEach(x=>d[x]=n.data[x]); n.data=d; }
      if(old){ n.owner=old.owner;
        if(old.deleted_at){ if(!(n.deleted_at==null && n.data._restoredAt && Date.parse(n.data._restoredAt)>=Date.parse(old.deleted_at))) continue; }
        else if(n.deleted_at==null && Date.parse(n.updated_at)<Date.parse(old.updated_at)) continue; }
      server.rows.set(k,n); }
    return res(201,null); }
  if(path==='/rest/v1/bsp_items' && opt.method==='GET'){
    const from=u.searchParams.get('server_at').replace('gte.',''), lim=+u.searchParams.get('limit'), off=+u.searchParams.get('offset');
    let rows=[...server.rows.values()].filter(r=>r.server_at>=from).sort((a,b)=>a.server_at<b.server_at?-1:a.server_at>b.server_at?1:(a.kind+a.id<b.kind+b.id?-1:1));
    return res(200,canon(rows.slice(off,off+lim))); }
  return res(404,{});
}
function device(name, db){
  const store={}, idb={};
  const win={ console:{log(){}}, setTimeout:(f,ms)=>0, clearTimeout(){}, setInterval(){}, fetch:fakeFetch, navigator:{onLine:true},
    localStorage:{getItem:k=>k in store?store[k]:null,setItem:(k,v)=>store[k]=String(v),removeItem:k=>delete store[k]},
    document:{ getElementById:()=>null, addEventListener(){}, hidden:false, body:{appendChild(){}}, createElement:()=>({style:{},remove(){}}) },
    addEventListener(){}, MutationObserver:function(){ this.observe=()=>{}; },
    idbGet:(k,cb)=>Promise.resolve().then(()=>cb(idb[k]===undefined?undefined:JSON.parse(idb[k]))),
    idbSet:(k,v,cb)=>Promise.resolve().then(()=>{idb[k]=JSON.stringify(v);cb&&cb(true);}),
    persisted:0, URL, Promise, JSON, Object, Array, Date, Math, String, encodeURIComponent };
  win.window=win; win.DB=db; win.__bpDbIn=1; win.bpPersist=()=>{win.persisted++;}; win.save=function(){ return 'saved'; };
  win.bpSplitBlobs=(n,b)=>JSON.parse(JSON.stringify(n,(k,v)=>typeof v==='string'&&v.startsWith('data:')?(b['bpb:'+v.length]=v,'bpb:'+v.length):v));
  win.bpJoinBlobs=(n,b)=>JSON.parse(JSON.stringify(n,(k,v)=>typeof v==='string'&&b[v]?b[v]:v));
  vm.createContext(win); vm.runInContext(SRC,win); win.store=store; win.idb=idb; win.name=name; return win;
}


const assert=require('assert');
(async()=>{
 const mac=device('mac',{jobs:[{id:'j1',name:'Smith'}],expenses:[{id:'e1',jobId:'j1',amount:10}],budgets:{j1:5000},nextId:7});
 // 1. switch off: nothing happens
 let r=await mac.bpSB.syncNow(); assert.ok(r.off); assert.strictEqual(server.rows.size,0);
 assert.strictEqual(mac.window.save(),'saved');
 // turn on (as the move would), mark joined, sign in
 mac.localStorage.setItem('bp_sb_on','1'); mac.localStorage.setItem('bp_sb_joined','1');
 await mac.bpSB.signIn('t@x','pw');
 // v6.9.91: while this device's own data is still loading, nothing is sent or brought in
 mac.__bpDbIn=0; r=await mac.bpSB.syncNow(); assert.ok(r.off); assert.strictEqual(server.rows.size,0); mac.__bpDbIn=1;
 r=await mac.bpSB.syncNow(); assert.strictEqual(r.sent,3,'jobs,expense,budget sent'); assert.strictEqual(server.rows.size,3);
 // 2. resend nothing: no ping-pong even though server reorders keys
 r=await mac.bpSB.syncNow(); assert.strictEqual(r.sent,0); assert.strictEqual(r.got,0,'own rows not re-applied');
 // 3. phone joins: pull-only
 const ph=device('phone',{jobs:[{id:'j1',name:'OLD NAME'}],expenses:[],nextId:3});
 ph.localStorage.setItem('bp_sb_on','1'); await ph.bpSB.signIn('t@x','pw');
 r=await ph.bpSB.syncNow(); assert.strictEqual(r.sent,0); assert.strictEqual(ph.DB.jobs[0].name,'Smith'); assert.strictEqual(ph.DB.expenses.length,1); assert.strictEqual(ph.DB.budgets.j1,5000);
 assert.strictEqual(ph.DB.nextId,3,'nextId stays device-local');
 // 3b. v6.9.45: a device joining sends what only it has, keeps what Supabase has, ignores sample rows
 server.rows.set('u1|test.expenses|t1',{owner:'u1',kind:'test.expenses',id:'t1',job_id:null,data:{id:'t1',amount:1,sample:true},updated_at:new Date().toISOString(),server_at:now(),device:'x',source:'app',deleted_at:null});
 const pad=device('pad',{jobs:[{id:'j1',name:'STALE'},{id:'j9',name:'Only on pad'}],expenses:[],nextId:1});
 pad.localStorage.setItem('bp_sb_on','1'); await pad.bpSB.signIn('t@x','pw');
 r=await pad.bpSB.syncNow(); assert.strictEqual(r.sent,1,'only the pad-only job is sent'); assert.strictEqual(pad.DB.jobs.find(j=>j.id==='j1').name,'Smith','Supabase wins on join');
 assert.ok(server.rows.get('u1|jobs|j9'),'pad-only job reached Supabase'); assert.ok(!pad.DB['test.expenses'],'sample rows stay out of the app');
 r=await pad.bpSB.syncNow(); assert.strictEqual(r.sent,0,'nothing sent twice');
 r=await mac.bpSB.syncNow(); assert.ok(mac.DB.jobs.find(j=>j.id==='j9'),'mac gets the pad-only job'); assert.ok(!mac.DB['test.expenses']);
 mac.DB.jobs=mac.DB.jobs.filter(j=>j.id!=='j9'); await mac.bpSB.syncNow(); await pad.bpSB.syncNow(); await ph.bpSB.syncNow();
 server.rows.delete('u1|test.expenses|t1');
 // 4. offline on phone: two expenses wait, survive "restart", send on signal
 server.offline=true;
 ph.DB.expenses.push({id:'e2',jobId:'j1',amount:25.5}); ph.DB.expenses.push({id:'e3',jobId:'j1',amount:4});
 r=await ph.bpSB.syncNow(); assert.ok(/No signal/.test(ph.bpSB.status().err)); assert.strictEqual(ph.bpSB.status().waiting,2);
 ph.bpSB._reset(); // app closed and reopened: line reloaded from device storage
 server.offline=false; r=await ph.bpSB.syncNow(); assert.strictEqual(r.sent,2); assert.strictEqual(ph.bpSB.status().waiting,0);
 r=await mac.bpSB.syncNow(); assert.strictEqual(mac.DB.expenses.length,3); 
 const tot=mac.DB.expenses.reduce((a,e)=>a+e.amount,0); assert.strictEqual(tot,39.5,'money not doubled');
 // 5. same item sent twice → still one row
 const before=server.rows.size; ph.bpSB._reset(); ph.idb.bp_sb_outbox=JSON.stringify({'expenses|e2':{owner:'u1',kind:'expenses',id:'e2',job_id:'j1',data:{id:'e2',jobId:'j1',amount:25.5},updated_at:new Date().toISOString(),device:'x',source:'app',deleted_at:null}});
 await ph.bpSB.push(); assert.strictEqual(server.rows.size,before);
 // 6. delete on mac wins over older phone edit made while offline
 server.offline=true; ph.DB.expenses.find(e=>e.id==='e1').amount=999; await ph.bpSB.scan(); server.offline=false;
 mac.DB.expenses=mac.DB.expenses.filter(e=>e.id!=='e1'); await mac.bpSB.syncNow();
 await ph.bpSB.syncNow(); assert.ok(!ph.DB.expenses.find(e=>e.id==='e1'),'delete wins'); await mac.bpSB.syncNow(); assert.ok(!mac.DB.expenses.find(e=>e.id==='e1'));
 assert.ok(server.rows.get('u1|expenses|e1').deleted_at);
 // 7. restore from Recently deleted comes back
 mac.DB.expenses.push({id:'e1',jobId:'j1',amount:10}); await mac.bpSB.syncNow(); assert.ok(!server.rows.get('u1|expenses|e1').deleted_at,'restore accepted');
 await ph.bpSB.syncNow(); const e1=ph.DB.expenses.find(e=>e.id==='e1'); assert.ok(e1 && e1.amount===10 && !e1._restoredAt,'restored on phone, marker stripped');
 // 8. newest edit wins
 mac.DB.jobs[0].name='Smith Kitchen'; await mac.bpSB.syncNow(); await ph.bpSB.syncNow(); assert.strictEqual(ph.DB.jobs[0].name,'Smith Kitchen');
 // 9. photo data URL travels as a reference
 const big='data:image/jpeg;base64,'+'A'.repeat(50);
 mac.DB.photos=[{id:'p1',jobId:'j1',src:big}]; await mac.bpSB.syncNow();
 assert.strictEqual(server.rows.get('u1|photos|p1').data.src,'bpb:'+big.length);
 // 10. claude-added row shows up
 server.rows.set('u1|expenses|c1',{owner:'u1',kind:'expenses',id:'c1',job_id:'j1',data:{id:'c1',jobId:'j1',amount:12.34,addedBy:'Claude'},updated_at:new Date(Date.now()+5000).toISOString(),server_at:'2026-12-02T01:00:00.000Z',device:'claude',source:'claude',deleted_at:null});
 await ph.bpSB.syncNow(); assert.ok(ph.DB.expenses.find(e=>e.id==='c1'));
 r=await ph.bpSB.syncNow(); assert.strictEqual(r.sent,0,'pulled rows are not sent back');
 // 11. v6.9.47: once the newest row is old, a round downloads only the newest rows, not everything near it
 server.clock+=600000; let gets=[]; const of=global.__f||null;
 const cnt=async(w)=>{ const f0=w.fetch; let n=0; w.fetch=async(u,o)=>{ const r=await f0(u,o); if(/rest\/v1\/bsp_items/.test(u)&&o.method==='GET'){ const j=await r.json(); n+=j.length; return {ok:true,status:200,json:async()=>j,text:async()=>''}; } return r; }; await w.bpSB.syncNow(); await w.bpSB.syncNow(); w.fetch=f0; return n; };
 const realNow=Date.now; Date.now=()=>realNow()+3600000;
 await mac.bpSB.syncNow(); const n2=await cnt(mac); Date.now=realNow;
 assert.ok(n2<=2,'settled rounds re-download at most the newest rows, got '+n2);
 // 12. v6.9.48: a page that comes up empty sends no deletes
 const big2=device('big',{jobs:Array.from({length:30},(_,i)=>({id:'bj'+i,name:'J'+i})),expenses:[],nextId:1});
 big2.localStorage.setItem('bp_sb_on','1'); await big2.bpSB.signIn('t@x','pw'); await big2.bpSB.syncNow();
 assert.ok(server.rows.get('u1|jobs|bj29'));
 big2.DB.jobs=[]; r=await big2.bpSB.syncNow(); assert.strictEqual(r.sent,0,'empty page sends nothing');
 assert.ok(!server.rows.get('u1|jobs|bj5').deleted_at,'no job marked deleted'); assert.ok(/didn.t load/.test(big2.bpSB.status().err));
 console.log('ALL PASS', server.rows.size,'rows');
})().catch(e=>{console.error('FAIL',e);process.exit(1);});
