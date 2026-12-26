#!/usr/bin/env python3
"""v6.9.92 — sort by date, open above complete (punch lists + jobs), live and beta, iPhone + Mac/iPad.
Puts the two sort blocks in and makes the small edits in the list renderers. Safe to re-run: python3 tools/patch_v6992_sort.py"""
import os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def rd(f): return open(os.path.join(ROOT, f), encoding='utf-8').read()
HELP, FIELD = rd('tools/v6992_sort_helpers.html').strip(), rd('tools/v6992_sort_field.html').strip()

FIELD_EDITS = [
  ("  el.innerHTML = DB.jobs.slice().reverse().map(function(j){ return buildJobCard(j); }).join('');",
   "  var sj = bpSortJobs(DB.jobs), cards = function(l){ return l.map(function(j){ return buildJobCard(j); }).join(''); }, sel = bpSortSelect('jobs');   /* v6.9.92: open jobs first, then complete, by date */\n"
   "  el.innerHTML = (sj.open.length ? bpSortHead('Open', sj.open.length, 'open', sel) + cards(sj.open) : '')\n"
   "    + (sj.closed.length ? bpSortHead('Complete', sj.closed.length, 'done', sj.open.length ? '' : sel) + cards(sj.closed) : '');"),
]
DESK_EDITS = [
  # Jobs table
  ("    + DB.jobs.slice().reverse().map(function(j){\n        var pct=jobProgress(j.id).pct;",
   "    + (function(row){   /* v6.9.92: open jobs first, then complete, by date */\n"
   "        var sj=bpSortJobs(DB.jobs), hd=function(t,n,c,r){ return '<tr class=\"bp-sort-tr\"><td colspan=\"4\">'+bpSortHead(t,n,c,r)+'</td></tr>'; };\n"
   "        return (sj.open.length?hd('Open',sj.open.length,'open',bpSortSelect('jobs'))+sj.open.map(row).join(''):'')\n"
   "          +(sj.closed.length?hd('Complete',sj.closed.length,'done',sj.open.length?'':bpSortSelect('jobs'))+sj.closed.map(row).join(''):'');\n"
   "      })(function(j){\n        var pct=jobProgress(j.id).pct;"),
  ("Delete</button>'\n          +'</div></td></tr>';\n      }).join('')\n    +'</tbody></table></div>';",
   "Delete</button>'\n          +'</div></td></tr>';\n      })\n    +'</tbody></table></div>';"),
  # Punch table
  ("  if(window.bpDeskPunchFilter) allItems=window.bpDeskPunchFilter(allItems);",
   "  var scoped=allItems;   /* v6.9.92: everything here before Open / Complete is applied */\n  if(window.bpDeskPunchFilter) allItems=window.bpDeskPunchFilter(allItems);"),
  ("  var pw=document.getElementById('punchlist-table-wrap');\n  if(pw){\n    var summaryHtml=buildPunchCategorySummary(allItems);\n    if(!items.length){",
   "  /* v6.9.92: finished items sit in a fold under the open ones */\n"
   "  var DF=window._bpDF||{}, folded=[];\n"
   "  if(DF.show==='open'){ DF.show='done'; try{ folded=window.bpDeskPunchFilter(scoped); }finally{ DF.show='open'; }\n"
   "    if(_punchCategoryFilter) folded=folded.filter(function(x){return x.trade===_punchCategoryFilter;}); }\n"
   "  var pw=document.getElementById('punchlist-table-wrap');\n  if(pw){\n    var summaryHtml=buildPunchCategorySummary(allItems);\n    if(!items.length&&!folded.length){"),
  ("        +'<tbody>'+items.slice().reverse().map(function(it){\n",
   "        +'<tbody>'+(function(row){\n"
   "          var op=items.filter(function(x){return !x.done;}), dn=items.filter(function(x){return x.done;}), sel=bpSortSelect('punch',true);\n"
   "          var line=function(h){ return '<tr class=\"bp-sort-tr\"><td colspan=\"12\">'+h+'</td></tr>'; };\n"
   "          var srt=function(l,how){ l=bpSortPunch(l,how); if(bpSortMode()!=='space') return l;\n"
   "            var nm={}; (DB.rooms||[]).forEach(function(r){ nm[r.id]=r.name||''; });\n"
   "            return l.map(function(x,i){return {x:x,i:i,n:nm[x.roomId]||'\\uffff'};}).sort(function(a,b){return a.n.localeCompare(b.n)||a.i-b.i;}).map(function(o){return o.x;}); };\n"
   "          var h=''; if(DF.show!=='done') h+=line(bpSortHead('Open',op.length,'open',sel))+(op.length?srt(op,'open').map(row).join(''):'<tr><td colspan=\"12\" style=\"color:var(--muted);text-align:center;padding:16px\">No open items</td></tr>');\n"
   "          if(dn.length) h+=line(bpSortHead('Complete',dn.length,'done',DF.show==='done'?sel:''))+srt(dn,'done').map(row).join('');\n"
   "          if(folded.length){ var o=bpSortDoneOpen(); h+=line(bpSortDoneBar(folded.length,o))+(o?srt(folded,'done').map(row).join(''):''); }\n"
   "          return h;\n"
   "        })(function(it){\n"),
  ("onclick=\"deletePunch(\\''+it.id+'\\')\">🗑</button></td>'\n            +'</tr>';\n        }).join('')\n",
   "onclick=\"deletePunch(\\''+it.id+'\\')\">🗑</button></td>'\n            +'</tr>';\n        })\n"),
  ("            +'<td>'+esc(it.text)+(it.done&&!it.completionPhoto?",
   "            +'<td>'+esc(it.text)+(function(){ var f=function(d){ d=d?new Date(d):null; return d&&!isNaN(d)?d.toLocaleDateString('en-US',{month:'short',day:'numeric'}):''; }, a=f(it.created||it.date), c=it.done?f(it.completedAt):''; return a||c?'<br/><span style=\"color:var(--muted);font-size:11px;white-space:nowrap\">'+(a?'Added '+a:'')+(c?(a?' · ':'')+'Done '+c:'')+'</span>':''; })()+(it.done&&!it.completionPhoto?"),
  # Space window
  ("  var items=(DB.punchlist||[]).filter(function(n){return n.roomId===r.id;});\n  var itemsTotal=",
   "  var items=bpSortPunch((DB.punchlist||[]).filter(function(n){return n.roomId===r.id;}));   /* v6.9.92 */\n  var itemsTotal="),
  ("  var wrap = document.getElementById('bp-desk-checklist');\n  if (!wrap) return;\n  var items = (DB.punchlist||[]).filter(function(n){\n    return n.roomId===roomId && (!trade || (n.trade||'Other')===trade); });",
   "  var wrap = document.getElementById('bp-desk-checklist');\n  if (!wrap) return;\n  var items = bpSortPunch((DB.punchlist||[]).filter(function(n){\n    return n.roomId===roomId && (!trade || (n.trade||'Other')===trade); }));   /* v6.9.92 */"),
]
def put(s, sid, block, where):
    if '<script id="%s">' % sid in s: return re.sub(r'<script id="%s">.*?</script>' % sid, lambda m: block, s, count=1, flags=re.S)
    return s.replace('</head>', block + '\n</head>', 1) if where == 'head' else s.rstrip('\n') + '\n' + block + '\n'
for f in ['index.html', 'desktop.html', 'beta/index.html', 'beta/desktop.html']:
    s = rd(f); desk = 'desktop' in f
    for a, b in (DESK_EDITS if desk else FIELD_EDITS):
        if b in s: continue
        if s.count(a) != 1: raise SystemExit('%s: expected once, found %d: %r' % (f, s.count(a), a[:90]))
        s = s.replace(a, b)
    s = put(s, 'v6992-sort', HELP, 'head')
    if not desk: s = put(s, 'v6992-field', FIELD, 'end')
    open(os.path.join(ROOT, f), 'w', encoding='utf-8').write(s); print('v6.9.92 sort in', f)
