// v6.9.85 check: the login boxes keep what is typed while sync rounds run (signed out, switch on)
const fs=require('fs'); const {JSDOM}=require(process.env.JSDOM||'jsdom');
const file=process.argv[2]; const HTML=fs.readFileSync(file,'utf8');
const i=HTML.indexOf('<script id="v6937">'); const SRC=HTML.slice(i+19, HTML.indexOf('</script>', i));
const dom=new JSDOM('<!doctype html><body><div id="bp-cksync-card" class="card"></div></body>',{runScripts:'outside-only',url:'https://example.test/'});
const w=dom.window, idb={};
w.idbGet=(k,cb)=>Promise.resolve().then(()=>cb(idb[k]===undefined?undefined:JSON.parse(idb[k])));
w.idbSet=(k,v,cb)=>Promise.resolve().then(()=>{idb[k]=JSON.stringify(v);cb&&cb(true);});
w.DB={jobs:[{id:'j1',name:'Smith'}],nextId:2}; w.bpPersist=()=>{}; w.save=()=>'saved';
w.bpSplitBlobs=(n,b)=>JSON.parse(JSON.stringify(n)); w.bpJoinBlobs=(n)=>JSON.parse(JSON.stringify(n));
w.fetch=async()=>{throw new TypeError('Failed to fetch');};
w.localStorage.setItem('bp_sb_on','1'); w.localStorage.setItem('bp_sb_joined','1');
w.setInterval=()=>0;
let errs=[]; w.addEventListener('error',e=>errs.push(e.message));
w.eval(SRC);
(async()=>{
  await new Promise(r=>setTimeout(r,50));
  const em=w.document.getElementById('bp937-em'), pw=w.document.getElementById('bp937-pw');
  if(!em||!pw){ console.log('FAIL no form shown'); process.exit(1); }
  em.value='me@test.x'; pw.value='secret123'; pw.focus();
  for(let k=0;k<3;k++){ await w.bpSB.syncNow(); await new Promise(r=>setTimeout(r,20)); }
  w.dispatchEvent(new w.Event('focus')); await new Promise(r=>setTimeout(r,100));
  const em2=w.document.getElementById('bp937-em'), pw2=w.document.getElementById('bp937-pw');
  const same = em2===em && pw2===pw, kept = em2 && em2.value==='me@test.x' && pw2.value==='secret123', focus = w.document.activeElement===pw2;
  const status = (w.document.getElementById('bp937').textContent.match(/Not signed in|No signal[^.]*/)||['(none)'])[0];
  console.log(file, '| same boxes:', same, '| typing kept:', !!kept, '| focus kept:', focus, '| status line:', status, '| errors:', errs.length);
  // Sign in button still wired: it should try and show a note (no signal)
  w.document.getElementById('bp937-in').click(); await new Promise(r=>setTimeout(r,100));
  console.log('  after Sign in tap note:', (w.document.getElementById('bp937-bot')||w.document.getElementById('bp937')).textContent.slice(0,90));
  process.exit(same&&kept&&focus&&!errs.length?0:1);
})();
