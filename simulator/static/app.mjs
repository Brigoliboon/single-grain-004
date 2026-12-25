import {initial, advance, estimates, WRITER} from "./model.mjs";
'use strict';
let sample = null;
const handling={
  repeat: ["Repeated ID", "Count the first occurrence once. Ignore the duplicate after comparing tenant, event ID and content without receipt time."],
  late: ["Late receipt", "Keep both timestamps. A retry arriving late cannot establish the original dashboard latency."],
  negative_lag: ["Clock discrepancy", "Preserve the client clock discrepancy. Use trusted receipt time for live windows."],
  contact_fields: ["Contact fields", "Strip contact values before logging or appending. Never link identities by email alone."],
  legacy_shape: ["Legacy format", "Map the old pageview type and aliases to their canonical fields at collection."],
  missing_or_bad_receipt: ["Missing receipt", "Leave receipt time unknown. Exclude this record from receipt latency estimates."],
  no_tenant: ["Unresolved tenant", "Use trusted integration context to resolve scope. Isolate the event if that fails."],
  privacy_control: ["Privacy request", "Verify authority, block affected replays and track deletion separately from behavior counts."],
  client_count: ["Client-reported count", "Recompute from eligible server events. A client count alone must never trigger an offer."],
  malformed: ["Invalid JSON", "Keep restricted rejection metadata only. Treat the apparent ID as untrusted and continue processing."],
  rapid_views: ["Rapid views", "Hold personalization for review. Multiple paths in a burst suggest automation but do not prove it."]
};

const $=id=>document.getElementById(id);
const icon=name=>'<svg class="icon" aria-hidden="true"><use href="#i'+name+'"/></svg>';
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
const n=x=>Math.round(x).toLocaleString('en-US');
const clock=s=>[Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(v=>String(v).padStart(2,'0')).join(':');
const stages=[
 ['PanelsTopLeft','Web SDK','Capture','The SDK sends visitor actions. The model starts counting only when the stream accepts an event.'],
 ['Funnel','Collector','Validate','Check the tenant and remove sensitive fields. Acknowledge each event once Kinesis confirms the write.'],
 ['Waves','Kinesis','Buffer','Accepted events wait here until the worker can write them. A separate reader copies batches to S3.'],
 ['CodeXml','Worker','Normalize','Normalize fields and suppress duplicates. The worker advances its checkpoint after the database commits.'],
 ['Database','PostgreSQL','Commit','The database commits up to 8,000 events per second. Spare capacity clears the backlog.'],
 ['ChartNoAxesCombined','Dashboard','Display','The dashboard reads committed events. The target is less than five seconds from capture to display.'],
 ['Archive','S3 archive','Archive','An independent reader copies batches from Kinesis to S3. Database downtime does not block this path.']
];
$('graph').innerHTML=stages.slice(0,6).map(([i,title,sub],index)=>
 '<div class="stage"><button class="node" id="stage'+index+'"><span class="glyph">'+icon(i)+'</span><b>'+title+'</b><small>'+sub+'</small></button>'+(index===5?'':'<i aria-hidden="true" class="wire '+(index>=2?'blocked':'')+'"></i>')+'</div>'
).join('')+'<div id="branch"><i class="branch" aria-hidden="true"></i><button id="archive">'+icon('Archive')+'S3 archive <small><span class="desktop">Independent reader</span><span class="mobile">From Kinesis</span></small></button></div>';
const nodes=[...document.querySelectorAll('.node,#archive')];
let state=initial(),paused=false,historyQ=[],recovered=false;
function selectStage(index){
 nodes.forEach((b,j)=>b.setAttribute('aria-pressed',index===j));
 const [i,title,,desc]=stages[index];
 $('detailTitle').innerHTML=icon(i)+title;
 $('desc').textContent=index===4&&state.down?'Writes have stopped. Kinesis is buffering arrivals while the S3 reader continues. Restore the database to drain the queue.':desc;
}
nodes.forEach((b,i)=>b.onclick=()=>selectStage(i));
function snapshot(){
 historyQ.push(state.queue);
 if(historyQ.length>60)historyQ.shift();
}
function advanceBy(seconds){
 const old=state.queue;
 state=advance(state,seconds);
 if(old&&!state.queue)recovered=true;
 snapshot();
}
function graph(){
 const max=Math.max(1,...historyQ),line=historyQ.length===1?[...historyQ,...historyQ]:historyQ;
 const path=line.map((q,j)=>(j?'L':'M')+(j*240/(line.length-1)).toFixed(2)+' '+(28-25*q/max).toFixed(2)).join(' ');
 $('trend').innerHTML='<svg viewBox="0 0 240 32" preserveAspectRatio="none" role="img" aria-label="Queue over '+historyQ.length+' steps, peak '+n(Math.max(...historyQ))+' events"><path d="'+path+' L240 32 H0 Z" fill="#fde8d3"/><path d="'+path+'" fill="none" vector-effect="non-scaling-stroke" stroke="#ab5208" stroke-width="2"/></svg>';
}
function paint(){
 const {queue,elapsed,down,load,written,accepted,throughput}=state;
 const {rate,latency,cost,drain}=estimates(state);
 const phase=down?'Database offline':queue?'Recovering':recovered?'Recovered':'All stages online';
 const label=(paused?'Paused · ':'')+phase;
 if($('phase').textContent!==label)$('phase').innerHTML=icon(paused?'CirclePause':down?'TriangleAlert':queue?'History':'CircleCheck')+label;
 $('status').textContent=down?n(queue)+' queued · Writes stopped · S3 active':queue?n(queue)+' queued · '+clock(drain)+' to drain at '+load+'×':recovered?'Queue cleared · All stages online':'Select a stage to inspect it';
 $('flow').className=(paused?'paused ':'')+(down?'down':queue?'draining':'');
 $('flow').style.setProperty('--run',(1.8-load*.12)+'s');
 $('time').textContent=clock(elapsed);
 $('loadLabel').textContent=load+'×';
 $('load').value=load;
 $('load').setAttribute('aria-valuetext',load+' times baseline');
 $('load').style.setProperty('--percent',100*(load-1)/9+'%');
 $('rate').textContent=n(rate)+' events/s';
 $('power').className=down?'primary':'danger';
 $('power').innerHTML=icon('Power')+(down?'Restore database':'Stop database');
 $('drill').hidden=down;
 $('pause').innerHTML=paused?icon('Play')+'Resume':icon('Pause')+'Pause';
 const labels=down?['Capture','Validate','Buffering','Waiting','Offline','Stale']:['Capture','Validate',queue?'Draining':'Buffer',queue?'Replaying':'Normalize','Commit',queue?'Catching up':'Display'];
 labels.forEach((l,j)=>nodes[j].querySelector('small').textContent=l);
 $('stage4').querySelector('.glyph').innerHTML=icon(down?'Unplug':'Database');
 $('writes').innerHTML=n(throughput)+' <small>events/s</small>';
 $('usage').firstChild.style.width=100*throughput/WRITER+'%';
 $('util').textContent=n(100*throughput/WRITER)+'% of 8,000/s capacity';
 $('queue').innerHTML=n(queue)+' <small>events</small>';
 $('waiting').textContent=queue?(down?'Waiting for PostgreSQL':'Clearing backlog'):recovered?'Backlog cleared':'No pending writes';
 graph();
 $('latency').innerHTML=down?'Stalled':latency.toFixed(1)+' <small>seconds</small>';
 $('latency').style.color=down||latency>=5?'var(--red)':'';
 $('delay').firstChild.style.width=Math.min(100,10*latency)+'%';
 $('delay').firstChild.style.background=latency>=5?'var(--red)':'';
 $('target').textContent=down?'Writes paused':(latency<5?'Within':'Above')+' 5 s target';
 $('cost').textContent=cost.toLocaleString('en-US',{style:'currency',currency:'USD'});
 $('spend').firstChild.style.width=100*cost/50000+'%';
 $('budget').textContent=(cost/500).toFixed(1)+'% of $50k budget';
 $('ledger').innerHTML='<b>'+n(accepted)+'</b> accepted = <b>'+n(written)+'</b> written + <b>'+n(queue)+'</b> queued';
}
function start(outage){
 state=initial();paused=outage;recovered=false;historyQ=[0];
 $('speed').value=outage?60:1;
 if(outage){state.load=10;state.down=true;for(let i=0;i<30;i++)advanceBy(10)}
 else advanceBy(1);
 selectStage(outage?4:2);paint();
}
$('load').oninput=()=>{state.load=+$('load').value;paint()};
$('drill').onclick=()=>{start(true);$('power').focus({preventScroll:true})};
$('power').onclick=()=>{
 state.down=!state.down;recovered=false;
 if(state.down)state.throughput=0;
 paused=false;
 selectStage(4);paint();
};
$('pause').onclick=()=>{paused=!paused;paint()};
$('reset').onclick=()=>start(false);
setInterval(()=>{if(!paused&&!document.hidden&&!$('sim').hidden&&!$('modal').open){advanceBy(+$('speed').value);paint()}},1000);
const idOf=e=>e.payload?.event_id||'Invalid JSON';
const has=(e,r)=>e.findings.some(f=>f.rule===r);
function route(e){
 if(!e.payload)return 'Collector → Reject';
 if(has(e,'no_tenant'))return 'Collector → Verify tenant';
 if(has(e,'privacy_control'))return 'Collector → Deletion workflow';
 if(e.findings.some(f=>f.rule==='repeat'&&e.line!==f.lines[0]))return 'Kinesis → Suppress retry';
 if(has(e,'rapid_views'))return 'Worker → Hold trigger';
 if(has(e,'contact_fields'))return 'Collector → Filter → Kinesis';
 if(e.payload.type==='identify')return 'Collector → Verify identity link';
 return 'Collector → Kinesis → Worker → PostgreSQL';
}
const tag=e=>e.findings.length?'<span class="flag">'+icon('Flag')+'Flagged</span>':'<span class="clear">'+icon('Check')+'Clear</span>';
const compact=matchMedia('(max-width:839px)');
let current=5,results=[],timer=null;
function add(el,type,value,css=''){
 const item=document.createElement(type); item.className=css;item.textContent=value;el.append(item);return item
}
function inspect(e,open=true){
 current=e.line;
 if(open)$('split').classList.add('view-detail');
 for(const row of $('rows').children){
  const on=+row.dataset.line===current;
  row.setAttribute('aria-pressed',on);
  if(on){
   const box=$('rows').getBoundingClientRect(),r=row.getBoundingClientRect();
   if(r.top<box.top)$('rows').scrollTop+=r.top-box.top;
   if(r.bottom>box.bottom)$('rows').scrollTop+=r.bottom-box.bottom;
  }
 }
 $('line').textContent='Line '+current+' / '+sample.lines;$('tag').innerHTML=tag(e);
 $('eventTitle').textContent=idOf(e);if(e.payload)add($('eventTitle'),'span',' · '+e.payload.type);
 $('route').textContent=route(e);
 $('findings').replaceChildren();$('handling').replaceChildren();
 for(const f of e.findings){
  const [title,action]=handling[f.rule];
  const div=add($('findings'),'div','','finding');
  add(div,'b',title+' · '+(f.lines.length===1?'Line ':'Lines ')+f.lines.join(', '));
  const proof=f.rule==='late'?f.evidence.seconds+' s from client timestamp to receipt':f.rule==='negative_lag'?'Client time is '+Math.abs(f.evidence.seconds).toLocaleString('en-US')+' s ahead of receipt.':f.rule==='repeat'?f.evidence.receipts.map((s,j)=>'Line '+f.lines[j]+'   '+s.slice(11,23)+' UTC').join('\n'):Object.entries(f.evidence).map(([k,v])=>k.replaceAll('_',' ')+' = '+v).join(' · ');
  if(proof)add(div,'code',proof,'facts');
  add($('handling'),'p',action);
 }
 if(!e.findings.length)add($('findings'),'p','No rules matched this line.','finding muted');
 $('payload').textContent=e.payload?JSON.stringify(e.payload,null,2):'Malformed input withheld. The ID hint is untrusted.';
 $('detail').scrollTop=0;
}
function replayLabel(){
 $('replay').innerHTML=timer?icon('Pause')+'Stop':icon('Play')+'Replay<span class="desktop">'+($('flag').checked||$('search').value?'results':'sample')+'</span>';
}
function stop(){clearInterval(timer);timer=null;replayLabel()}
function filter(){
 stop();$('split').classList.remove('view-detail');
 if(!sample)return;
 const q=$('search').value.trim().toLowerCase();
 results=sample.events.filter(e=>(!$('flag').checked||e.findings.length)&&[idOf(e),e.payload?.type,'line '+e.line,...e.findings.flatMap(f=>[f.rule,handling[f.rule][0]])].join(' ').toLowerCase().includes(q));
 $('rows').replaceChildren();$('count').textContent=results.length+' of '+sample.lines+' lines';
 $('empty').hidden=!!results.length;$('detail').hidden=!results.length;
 $('prev').disabled=$('next').disabled=$('replay').disabled=!results.length;
 for(const e of results){
  const b=add($('rows'),'button','','entry');b.dataset.line=e.line;
  add(b,'em',e.line);add(b,'b',idOf(e));add(b,'span',e.payload?.type||'Malformed');
  b.insertAdjacentHTML('beforeend',tag(e));
  b.onclick=()=>{stop();inspect(e);if(compact.matches)$('back').focus({preventScroll:true})};
 }
 if(results.length)inspect(results.find(e=>e.line===current)||results[0],false);
}
$('search').oninput=$('flag').onchange=filter;
$('clear').onclick=()=>{$('flag').checked=false;$('search').value='';filter();$('search').focus()};
$('back').onclick=()=>{stop();$('split').classList.remove('view-detail');$('rows').querySelector('[aria-pressed=true]').focus()};
function step(d){stop();inspect(results[(results.findIndex(e=>e.line===current)+d+results.length)%results.length])}
$('next').onclick=()=>step(1);$('prev').onclick=()=>step(-1);
$('replay').onclick=()=>{
 if(timer)return stop();
 let j=0;inspect(results[0]);if(results.length===1)return;
 timer=setInterval(()=>{if(document.hidden||$('modal').open)return;inspect(results[++j]);if(j===results.length-1)stop()},1500);
 replayLabel();
};
function navigate(events){
 stop();$('sim').hidden=events;$('events').hidden=!events;
 $(events?'simNav':'evNav').removeAttribute('aria-current');$(events?'evNav':'simNav').setAttribute('aria-current','page');
 if(events){$('split').classList.remove('view-detail');if(results.length)inspect(results.find(e=>e.line===current)||results[0],false)}
 window.scrollTo(0,0);$(events?'evTitle':'simTitle').focus({preventScroll:true});
}
$('simNav').onclick=()=>navigate(false);$('evNav').onclick=()=>navigate(true);
function modal(tour){
 $('modalTitle').textContent=tour?'90-second walkthrough':'Model notes';
 $('tourText').hidden=!tour;$('modelText').hidden=tour;$('modal').showModal();$('modal').scrollTop=0;
}
$('guide').onclick=()=>modal(true);$('notes').onclick=()=>modal(false);$('close').onclick=()=>$('modal').close();
$('startTour').onclick=()=>{$('modal').close();navigate(false);$('load').focus()};
function sampleError(){
 $('observed').textContent='Sample unavailable';$('rules').textContent='';$('digest').textContent='Unavailable';
 $('rows').replaceChildren();$('empty').hidden=false;
 $('emptyText').textContent='Cannot load the pinned sample. Check the server and fixture in docs/LOCAL_DEV.md, then refresh.';
 $('clear').hidden=true;$('detail').hidden=true;
 $('prev').disabled=$('next').disabled=$('replay').disabled=true;
}
async function loadSample(){
 $('observed').textContent='Loading sample…';$('rules').textContent='';
 $('empty').hidden=false;$('emptyText').textContent='Loading synthetic sample…';$('clear').hidden=true;
 try{
  const response=await fetch('/api/sample');
  if(!response.ok)throw new Error('Sample request failed');
  const data=await response.json();
  if(!Array.isArray(data.events)||!Number.isFinite(data.lines)||!Number.isFinite(data.flagged)||!data.counts||!data.sha256)throw new Error('Unexpected sample');
  sample=data;
  $('observed').textContent=data.flagged+' of '+data.lines+' lines flagged';
  $('rules').textContent=Object.keys(data.counts).length+' rules matched';
  $('digest').textContent=data.sha256;
  $('emptyText').textContent='No lines match these filters.';$('clear').hidden=false;
  filter();
 }catch{sample=null;sampleError()}
}
$('prev').disabled=$('next').disabled=$('replay').disabled=true;
replayLabel();start(false);loadSample();
