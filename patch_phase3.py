"""Phase 3: add the chat panel ("Ask the data") and the Agent tests page to the phase 2 dashboard template.
Usage: python3 patch_phase3.py <phase2 template.html> <tests json> <out template>
The data placeholder __DATA__ stays; build.py fills it as in phase 2.
"""
import sys, json
src, tests_path, out = sys.argv[1:4]
s = open(src, encoding="utf-8").read()
tests = json.load(open(tests_path, encoding="utf-8"))

def rep(old, new, count=1):
    global s
    assert s.count(old) == count, (old[:60], s.count(old))
    s = s.replace(old, new)

CSS = r"""
/* ---------- phase 3: agent chat panel ---------- */
#ask-fab{position:fixed;right:22px;bottom:22px;z-index:60;display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:11px 18px;background:var(--accent);color:#fff;font-size:14px;font-weight:600;cursor:pointer;box-shadow:0 6px 22px rgba(0,0,0,.18)}
#ask-fab:hover{filter:brightness(1.08)}
#ask{position:fixed;top:0;right:0;bottom:0;width:min(470px,100vw);z-index:70;background:var(--surface);border-left:1px solid var(--line);box-shadow:-12px 0 40px rgba(0,0,0,.12);display:none;flex-direction:column}
#ask.on{display:flex}
#ask .ah{display:flex;align-items:flex-start;gap:10px;padding:16px 18px 12px;border-bottom:1px solid var(--line)}
#ask .ah b{font-size:15px}#ask .ah small{display:block;color:var(--ink2);font-size:12px;margin-top:2px;line-height:1.4}
#ask .ah button{margin-left:auto;border:0;background:none;font-size:22px;line-height:1;color:var(--ink2);cursor:pointer}
#ask-log{flex:1;overflow-y:auto;padding:14px 18px;display:flex;flex-direction:column;gap:12px}
.am{max-width:100%;font-size:13.5px;line-height:1.5}
.am.u{align-self:flex-end;background:var(--accentbg);border-radius:12px 12px 2px 12px;padding:8px 12px;max-width:88%;white-space:pre-wrap}
.am.a{background:var(--surface2);border-radius:12px 12px 12px 2px;padding:10px 12px}
.am.a p{margin:0 0 8px}.am.a p:last-child{margin-bottom:0}.am.a ul,.am.a ol{margin:0 0 8px;padding-left:20px}
.am.a table{border-collapse:collapse;margin:4px 0 8px;font-size:12.5px;display:block;overflow-x:auto;max-width:100%}
.am.a th,.am.a td{border-bottom:1px solid var(--line);padding:4px 7px;text-align:left;white-space:nowrap}
.am.a th{color:var(--ink2);font-weight:600}
.am.a code{font-size:12px;background:var(--surface);padding:0 3px;border-radius:4px}
.am.a .srcline{color:var(--ink2);font-size:12px}
.am.err{color:#b3402f;background:var(--surface2);border-radius:10px;padding:8px 12px}
.am details.src{margin-top:8px;border-top:1px solid var(--line);padding-top:6px;font-size:12px;color:var(--ink2)}
.am details.src summary{cursor:pointer;font-weight:600;color:var(--ink)}
.am .tc{margin:6px 0 0;padding:6px 8px;border-radius:8px;background:var(--surface)}
.am .tc .tn{font-weight:600;color:var(--ink)}.am .tc .tn.bad{color:#b3402f}
.am .meta{margin-top:6px;font-size:11.5px;color:var(--faint)}
.ask-ex{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
.ask-ex button{border:1px solid var(--ctl);background:var(--surface);border-radius:999px;padding:5px 10px;font-size:12.5px;cursor:pointer;color:var(--ink);text-align:left}
.ask-ex button:hover{border-color:var(--accent)}
#ask form{display:flex;gap:8px;padding:12px 18px 16px;border-top:1px solid var(--line)}
#ask textarea{flex:1;resize:none;height:44px;max-height:140px;border:1px solid var(--ctl);border-radius:10px;padding:10px 12px;font:inherit;background:var(--surface);color:var(--ink)}
#ask form button{border:0;border-radius:10px;padding:0 16px;background:var(--accent);color:#fff;font-weight:600;cursor:pointer}
#ask form button:disabled{opacity:.5;cursor:default}
.dots::after{content:"…";animation:blink 1.2s infinite}@keyframes blink{50%{opacity:.2}}
/* agent tests page */
table.t.tt td,table.t.tt th{vertical-align:top;white-space:normal!important}.tt .q{min-width:220px;max-width:300px}.tt .x{min-width:260px;max-width:360px;font-size:12.5px;color:var(--ink2)}
.tt .ans{min-width:380px;max-width:480px}table.t.tt .am.a td,table.t.tt .am.a th{white-space:nowrap!important}.tt .ans .am.a{font-size:12.5px;max-height:260px;overflow:auto}
.ck{font-size:12px;line-height:1.45}.ck .y{color:#2f7d4f}.ck .n{color:#b3402f}
.verd{font-weight:700;font-size:13px}.verd.y{color:#2f7d4f}.verd.n{color:#b3402f}
.tbtn{border:1px solid var(--ctl);background:var(--surface);border-radius:8px;padding:5px 12px;cursor:pointer;font-size:13px;color:var(--ink)}
.tbtn.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600}
.tbtn:disabled{opacity:.5;cursor:default}
.ov button{border:1px solid var(--ctl);background:none;border-radius:6px;font-size:11px;padding:1px 6px;cursor:pointer;color:var(--ink2);margin-top:4px}
@media print{#ask-fab,#ask{display:none!important}}
"""
rep("</style>", CSS + "</style>")

# nav tab + page
rep("['model','Demand model'],['method','Data & method']]", "['model','Demand model'],['agent','Agent & tests'],['method','Data & method']]")
rep("  model:'<path d=\"M2 13.5l3.5-4 3 2.5L14 4\"/><path d=\"M10.5 4H14v3.5\"/>'};",
    "  model:'<path d=\"M2 13.5l3.5-4 3 2.5L14 4\"/><path d=\"M10.5 4H14v3.5\"/>',\n  agent:'<path d=\"M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z\"/><path d=\"M5.5 7h5\"/>'};")

PAGE = r"""
    <section class="page" id="p-agent">
      <header class="phead"><h1 class="ptitle">AI agent: ask the data</h1><p class="how">a chat panel (button at the bottom right of every page) where a manager asks in plain language. The agent answers only with numbers from tools that read this dashboard's data and run the phase 2 models, and shows under each answer which tool and which data each number came from.</p></header>
      <div class="grid g2e">
        <div class="card"><h2>The agent's tools</h2><div class="csub">The language model chooses the tools; the tools compute every number</div><div class="tbl-wrap" id="ag-tools"></div></div>
        <div class="card"><h2>How it works</h2><ul class="method" id="ag-how" style="margin:6px 0 0;padding-left:18px"></ul></div>
      </div>
      <div class="card stack">
        <div class="toolbar"><h2 style="margin:0 10px 0 0">Test: 10 questions with expected answers</h2>
          <button class="tbtn pri" id="tt-run">Run all 10</button><button class="tbtn" id="tt-dl" disabled>Download results (JSON)</button>
          <span class="csub" id="tt-score" style="margin-left:6px"></span></div>
        <div class="csub" style="margin:4px 0 10px">Expected answers were computed directly from the CSV with pandas (tests/make_expected.py), separately from the agent's tools. Auto-check: the answer must contain the expected numbers (within rounding), the agent must have called the right tool, and questions outside the data must be refused without a made-up number. The ✓/✗ buttons let a reviewer overrule the auto-check.</div>
        <div class="tbl-wrap scroll" id="tt-table"></div>
      </div>
    </section>
"""
rep("    <section class=\"page method\" id=\"p-method\">", PAGE + "\n    <section class=\"page method\" id=\"p-method\">")

PANEL = r"""<button id="ask-fab" type="button" aria-label="Ask the data"><svg width="17" height="17" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="M2.5 3.5h11v7h-6l-3 2.5v-2.5h-2z"/></svg>Ask the data</button>
<aside id="ask" aria-label="Ask the data"><div class="ah"><div><b>Ask the data</b><small>Answers use only this dashboard's data and phase 2 models. Each answer shows which tool produced its numbers. Data ends the week of 9 Nov 2026.</small></div><button type="button" id="ask-x" aria-label="Close">×</button></div>
<div id="ask-log"></div>
<form id="ask-f"><textarea id="ask-q" placeholder="Ask about prices, elasticities, rival gaps, what-ifs, segments…" aria-label="Question"></textarea><button type="submit" id="ask-go">Ask</button></form></aside>
<script type="application/json" id="agent-tests">__TESTS__</script>
"""
rep('<div id="tip"></div>', '<div id="tip"></div>\n' + PANEL)
s = s.replace("__TESTS__", json.dumps(tests, ensure_ascii=False).replace("</", "<\\/"))

JS = r"""
/* ---------- phase 3: AI agent chat panel ---------- */
const AGENT_URL = '/api/chat';
const TOOLNAME = {dataset_info:'Data coverage',rank_skus:'Ranked SKU list',get_sku:'SKU lookup',what_if_price:'What-if (demand model)',
  rival_gap:'Rival price gap',explain_segment:'Pricing roles (segments)',flags:'Flags list',model_performance:'Model accuracy'};
const TOOLDESC = [
  ['rank_skus','Filters and sorts the SKU list by elasticity, revenue, units, price, price index, rival gap, promo share or YoY change','SKU explorer'],
  ['get_sku','Everything about one SKU in one country: prices, rival and gap, units, revenue, elasticity, role, flags, model accuracy','SKU detail'],
  ['what_if_price','Runs the demand model for a price change (% or new price) on one SKU, a list, or a filtered group','What-if box'],
  ['rival_gap','Own vs closest rival net price for any filter and period (latest week, 4 weeks, a month)','Brand ladder'],
  ['explain_segment','A SKU\'s pricing role and why (its four features vs the segment centres), or the segment profiles','Segments'],
  ['flags','The ranked phase 1 flags (F1–F4) with the model\'s view and revenue at stake','Flags'],
  ['model_performance','Held-out WAPE vs baselines, drivers, where the model is wrong, worst lines','Demand model'],
  ['dataset_info','What the data covers and what it does not (used to refuse questions outside the data)','Data & method']];
const ASK = {hist:[],busy:false,code:(()=>{ try{ return sessionStorage.getItem('uc02-code')||''; }catch(e){ return ''; } })()};
const EXAMPLES = ['Which 5 of our SKUs have the most elastic demand, and what happens to their revenue if we cut the price by 5%?',
  'What is the price gap to the closest rival for our dishwashers this month?','Which pricing role does GRU-WM-M210 in the UK have, and why?',
  'How many ladder inversions are there right now, and which one has the biggest gap?'];

function mdInline(t){ return esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/`([^`]+)`/g,'<code>$1</code>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g,'$1<i>$2</i>'); }
function md(src){
  const lines=String(src||'').replace(/\r/g,'').split('\n'); let h='', i=0;
  const isRow=l=>/^\s*\|.*\|\s*$/.test(l), cells=l=>l.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
  while(i<lines.length){ const l=lines[i];
    if(isRow(l)&&i+1<lines.length&&/^\s*\|?\s*:?-{2,}/.test(lines[i+1])){ const hd=cells(l); i+=2; let b='';
      while(i<lines.length&&isRow(lines[i])){ b+='<tr>'+cells(lines[i]).map(c=>`<td>${mdInline(c)}</td>`).join('')+'</tr>'; i++; }
      h+=`<table><thead><tr>${hd.map(c=>`<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${b}</tbody></table>`; continue; }
    if(/^\s*[-*•]\s+/.test(l)){ let b=''; while(i<lines.length&&/^\s*[-*•]\s+/.test(lines[i])){ b+=`<li>${mdInline(lines[i].replace(/^\s*[-*•]\s+/,''))}</li>`; i++; } h+=`<ul>${b}</ul>`; continue; }
    if(/^\s*\d+[.)]\s+/.test(l)){ let b=''; while(i<lines.length&&/^\s*\d+[.)]\s+/.test(lines[i])){ b+=`<li>${mdInline(lines[i].replace(/^\s*\d+[.)]\s+/,''))}</li>`; i++; } h+=`<ol>${b}</ol>`; continue; }
    if(/^\s*#{1,4}\s+/.test(l)){ h+=`<p><b>${mdInline(l.replace(/^\s*#+\s+/,''))}</b></p>`; i++; continue; }
    if(!l.trim()){ i++; continue; }
    let p=[]; while(i<lines.length&&lines[i].trim()&&!isRow(lines[i])&&!/^\s*([-*•]|\d+[.)]|#{1,4})\s+/.test(lines[i])){ p.push(lines[i]); i++; }
    const txt=p.join(' '); h+=`<p${/^\s*(\*\*)?sources?:/i.test(txt)?' class="srcline"':''}>${mdInline(txt)}</p>`; }
  return h;
}
function argText(a){ const e=Object.entries(a||{}); if(!e.length) return 'no inputs';
  return e.map(([k,v])=>`${k.replace(/_/g,' ')}: ${Array.isArray(v)?v.map(x=>typeof x==='object'?Object.values(x).join(' '):x).join(', '):v}`).join(' · '); }
function traceHtml(tr){
  if(!tr||!tr.length) return `<details class="src"><summary>Where the numbers come from</summary><div class="tc">No tool was called, so this answer contains no numbers from the data.</div></details>`;
  return `<details class="src"><summary>Where the numbers come from (${tr.length} tool call${tr.length>1?'s':''})</summary>`+tr.map((t,k)=>{ const s=t.source||{};
    return `<div class="tc"><div class="tn${t.ok?'':' bad'}">${k+1}. ${esc(TOOLNAME[t.tool]||t.tool)}${t.ok?'':' — '+esc(typeof t.error==='string'?t.error:'error')}</div>
      <div>Inputs: ${esc(argText(t.args))}</div>${s.data?`<div>Data: ${esc(s.data)}</div>`:''}${s.line?`<div>Line: ${esc(s.line)}</div>`:''}
      ${s.columns?`<div>Columns: ${esc(s.columns.join(', '))}</div>`:''}${s.period?`<div>Weeks: ${esc(s.period)}</div>`:''}${s.model?`<div>Model: ${esc(s.model)}</div>`:''}${s.rows_used!=null?`<div>Rows used: ${s.rows_used}</div>`:''}</div>`; }).join('')+`</details>`;
}
const answerHtml = r => `<div class="am a">${md(r.answer)}${traceHtml(r.trace)}<div class="meta">${esc(r.model||'')} · ${r.rounds||'?'} model call${r.rounds>1?'s':''} · ${((r.ms||0)/1000).toFixed(1)} s</div></div>`;
async function callAgent(question,history){
  if(location.protocol==='file:') throw new Error('The agent runs on the deployed site (it needs the small backend that holds the API key). Open the dashboard link instead of the local file.');
  for(let attempt=0;attempt<2;attempt++){
    const res=await fetch(AGENT_URL,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question,history,code:ASK.code})});
    let j={}; try{ j=await res.json(); }catch(e){}
    if(res.status===401&&attempt===0){ const c=prompt('Access code for the agent:'); if(!c) throw new Error('Access code needed.'); ASK.code=c; try{ sessionStorage.setItem('uc02-code',c); }catch(e){} continue; }
    if(!res.ok) throw new Error(j.error||(res.status===504?'The agent took too long to answer (timeout). Please ask again.':'Agent error '+res.status));
    return j;
  }
}
function askAdd(html){ const log=$('ask-log'); log.insertAdjacentHTML('beforeend',html); log.scrollTop=log.scrollHeight; }
function askIntro(){ $('ask-log').innerHTML=`<div class="am a"><p>Ask me about prices, rival gaps, elasticities, what-if price changes, pricing roles, flags or the model. I only answer from this dashboard's data (Nov 2024 to 9 Nov 2026) and its phase 2 models, and say so when a question is outside it.</p><div class="ask-ex">${EXAMPLES.map(q=>`<button type="button">${esc(q)}</button>`).join('')}</div></div>`;
  $('ask-log').querySelectorAll('.ask-ex button').forEach(b=>b.onclick=()=>askSend(b.textContent)); }
async function askSend(q){
  q=(q||'').trim(); if(!q||ASK.busy) return; ASK.busy=true; $('ask-go').disabled=true; $('ask-q').value='';
  askAdd(`<div class="am u">${esc(q)}</div>`); askAdd(`<div class="am a" id="ask-wait"><span class="dots">Running tools</span></div>`);
  try{ const r=await callAgent(q,ASK.hist); $('ask-wait').remove(); askAdd(answerHtml(r));
    ASK.hist.push({role:'user',content:q},{role:'assistant',content:r.answer}); ASK.hist=ASK.hist.slice(-6); }
  catch(e){ const w=$('ask-wait'); if(w) w.remove(); askAdd(`<div class="am err">${esc(e.message)}</div>`); }
  ASK.busy=false; $('ask-go').disabled=false; $('ask-q').focus();
}
$('ask-fab').onclick=()=>{ $('ask').classList.add('on'); $('ask-fab').style.display='none'; if(!$('ask-log').children.length) askIntro(); $('ask-q').focus(); };
$('ask-x').onclick=()=>{ $('ask').classList.remove('on'); $('ask-fab').style.display=''; };
$('ask-f').onsubmit=e=>{ e.preventDefault(); askSend($('ask-q').value); };
$('ask-q').onkeydown=e=>{ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); askSend($('ask-q').value); } };

/* ---------- phase 3: test harness ---------- */
const TESTS = JSON.parse($('agent-tests').textContent);
const TR = {}; let TT_RUNNING=false;
const REFUSE = /not (in|part of|covered by|included in|available in) (the |our |this )?(data|dataset)|(data|dataset)( does not| doesn't| do not| don't)( \w+){0,3} (include|cover|contain|have)|no (cost|margin|profit)|not available|outside (the|our|this) (data|dataset)|isn't in the data|is not in the data|can(no|')t (answer|give|provide|calculate|compute)|veri(de|seti) (yok|bulunm)/i;
function numsIn(t){
  t=String(t).replace(/[−–]/g,'-'); const out=new Set();
  for(const m of t.matchAll(/\d[\d,]*(\.\d+)?/g)) out.add(+m[0].replace(/,/g,''));      // 12,345.6
  for(const m of t.matchAll(/\d{1,3}(\.\d{3})+(,\d+)?|\d+,\d+/g)) out.add(+m[0].replace(/\./g,'').replace(',','.'));   // 12.345,6 (Turkish)
  return [...out].filter(isFinite);
}
function checkTest(t,r){
  const txt=r.answer||'', ns=numsIn(txt), used=new Set((r.trace||[]).filter(x=>x.ok).map(x=>x.tool)), res=[];
  const near=(v,tol)=>ns.some(n=>Math.abs(n-Math.abs(v))<=tol+1e-9);
  for(const c of t.checks){ let ok=false;
    if(c.type==='num') ok=near(c.v,c.tol); else if(c.type==='anynum') ok=c.vs.some(([v,tol])=>near(v,tol));
    else if(c.type==='text') ok=c.any.some(a=>txt.toLowerCase().includes(a.toLowerCase()));
    else if(c.type==='refusal') ok=REFUSE.test(txt); else if(c.type==='notre') ok=!new RegExp(c.re,'i').test(txt);
    res.push({label:c.label,ok}); }
  for(const tl of t.tools) res.push({label:`called ${TOOLNAME[tl]||tl}`,ok:used.has(tl)});
  return {checks:res,auto:res.every(x=>x.ok)};
}
const verdict = id => { const x=TR[id]; if(!x||x.error) return x&&x.error?false:null; return x.override!=null?x.override:x.auto; };
function renderAgentTests(){
  $('ag-tools').innerHTML=`<table class="t"><thead><tr><th>Tool</th><th>What it does</th><th>Same as page</th></tr></thead><tbody>`+
    TOOLDESC.map(([k,d,p])=>`<tr><td><b>${esc(TOOLNAME[k])}</b><br><code style="font-size:11.5px">${k}</code></td><td style="white-space:normal">${esc(d)}</td><td>${esc(p)}</td></tr>`).join('')+`</tbody></table>`;
  $('ag-how').innerHTML=['The browser sends the question to a small serverless function (/api/chat). The API key lives only there, as an environment variable.',
    'The function sends the question and the tool list to the language model. The model picks tools and inputs; the function runs them on the phase 2 data and models and sends the results back, up to 6 rounds.',
    'The model writes the answer from the tool results only and ends with a Sources line. The panel also lists every tool call with its inputs, data columns, weeks and model.',
    'Questions outside the data (costs, margins, other countries, dates after 9 Nov 2026…) are refused: the tools reject unknown values and list what is covered.',
    'The what-if uses the same formula as the what-if box: units × (new price ÷ current price)^elasticity, starting from the latest week, rival price held fixed.'].map(x=>`<li>${esc(x)}</li>`).join('');
  const done=TESTS.filter(t=>verdict(t.id)!=null), ok=done.filter(t=>verdict(t.id));
  $('tt-score').innerHTML=done.length?`<b>${ok.length} / ${done.length}</b> correct${done.length<TESTS.length?` (${TESTS.length-done.length} not run yet)`:''}`:'not run yet';
  $('tt-table').innerHTML=`<table class="t tt"><thead><tr><th>#</th><th>Question</th><th>Expected answer</th><th>Agent's answer</th><th>Check</th><th></th></tr></thead><tbody>`+
    TESTS.map(t=>{ const x=TR[t.id], v=verdict(t.id);
      const ans=!x?'<span class="csub">–</span>':x.running?'<span class="dots">running</span>':x.error?`<div class="am err">${esc(x.error)}</div>`:answerHtml(x.r);
      const ck=x&&x.c?`<div class="verd ${v?'y':'n'}">${v?'✓ correct':'✗ wrong'}${x.override!=null?' (reviewer)':''}</div><div class="ck">${x.c.checks.map(c=>`<div class="${c.ok?'y':'n'}">${c.ok?'✓':'✗'} ${esc(c.label)}</div>`).join('')}</div>
        <div class="ov"><button data-ov="${t.id}" data-v="1">mark ✓</button> <button data-ov="${t.id}" data-v="0">mark ✗</button></div>`:(x&&x.error?'<div class="verd n">✗ error</div>':'');
      return `<tr><td>${t.id}</td><td class="q">${esc(t.q)}</td><td class="x">${esc(t.expected)}</td><td class="ans">${ans}</td><td style="min-width:170px">${ck}</td><td><button class="tbtn" data-run="${t.id}"${TT_RUNNING?' disabled':''}>Run</button></td></tr>`; }).join('')+`</tbody></table>`;
  $('tt-table').querySelectorAll('[data-run]').forEach(b=>b.onclick=()=>runTests([+b.dataset.run]));
  $('tt-table').querySelectorAll('[data-ov]').forEach(b=>b.onclick=()=>{ const x=TR[+b.dataset.ov]; x.override=b.dataset.v==='1'; renderAgentTests(); });
  $('tt-run').disabled=TT_RUNNING; $('tt-dl').disabled=!Object.keys(TR).length;
}
async function runTests(ids){
  TT_RUNNING=true;
  for(const id of ids){ const t=TESTS.find(x=>x.id===id); TR[id]={running:true}; renderAgentTests();
    try{ const r=await callAgent(t.q,[]); TR[id]={r,c:checkTest(t,r)}; TR[id].auto=TR[id].c.auto; }
    catch(e){ TR[id]={error:e.message}; }
    if(S.tab==='agent') renderAgentTests(); }
  TT_RUNNING=false; if(S.tab==='agent') renderAgentTests();
}
$('tt-run').onclick=()=>runTests(TESTS.map(t=>t.id));
$('tt-dl').onclick=()=>{ const out={run_at:new Date().toISOString(),page:location.href,score:`${TESTS.filter(t=>verdict(t.id)).length}/${TESTS.length}`,
    results:TESTS.map(t=>{ const x=TR[t.id]||{}; return {id:t.id,question:t.q,expected:t.expected,answer:x.r?x.r.answer:null,error:x.error||null,
      tools_called:x.r?x.r.trace.map(c=>({tool:c.tool,args:c.args,ok:c.ok})):[],checks:x.c?x.c.checks:[],auto_check:x.auto??null,reviewer:x.override??null,final:verdict(t.id),
      model:x.r?x.r.model:null,seconds:x.r?(x.r.ms/1000):null,tokens:x.r?x.r.usage:null}; })};
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:'application/json'})); a.download='agent_test_results.json'; a.click(); };
"""
rep("buildFilters(); computeFlags(); render();", JS + "\nbuildFilters(); computeFlags(); render();")
rep("  else if(S.tab==='model') renderModel();", "  else if(S.tab==='model') renderModel();\n  else if(S.tab==='agent') renderAgentTests();")
open(out, "w", encoding="utf-8").write(s)
print("patched ->", out)
