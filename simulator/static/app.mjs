import {initial, advance, estimates} from "./model.mjs";
import {setupInspector, stopReplay} from "./inspector.mjs";

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString("en-US");
const time = seconds => [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  .map(n => String(n).padStart(2, "0")).join(":");
const icons = {
  stream:"M3 12h4l3-8 4 16 3-8h4", list:"M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11",
  info:"M12 11v5m0-9v.1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  reset:"M3 11a9 9 0 1 1 2 7M3 4v7h7", archive:"M3 4h18v5H3zM5 9v11h14V9M10 13h4",
  source:"M3 4h18v16H3zM3 9h18M6 6.5h.1M9 6.5h.1M8 14l2 2 5-4",
  collector:"M3 4h18l-7 9v6l-4 2v-8z", kinesis:"M2 6c7-6 13 6 20 0M2 12c7-6 13 6 20 0M2 18c7-6 13 6 20 0",
  worker:"M8 6l-6 6 6 6M16 6l6 6-6 6M14 4l-4 16",
  db:"M4 6c0-5 16-5 16 0S4 11 4 6v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0",
  dashboard:"M3 3v18h18M8 16v-5m5 5V6m5 10V9"
};
function icon(name, size = 17) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
}
document.querySelectorAll("[data-icon]").forEach(el => el.innerHTML = icon(el.dataset.icon));
const stages = [
  ["source","Web SDK","Capture","Visitors send events through the existing SDK. Requests that never reach the collector are outside this queue."],
  ["collector","Collector","Validate","Check tenant scope and filter sensitive fields. Acknowledge analytics events only after a confirmed stream append."],
  ["kinesis","Kinesis","Buffer","The stream holds accepted events while the database is unavailable. A separate reader copies batches to S3."],
  ["worker","Worker","Normalize","Map legacy fields and deduplicate by tenant and event ID. Advance the checkpoint after a successful commit."],
  ["db","PostgreSQL","Commit","Batched transactions update events, counters and pending actions together. On recovery, spare capacity drains the backlog."],
  ["dashboard","Dashboard","Display","Read recent counters by tenant. While the writer is stopped the dashboard stays stale, even if incoming traffic looks normal."]
];
function selectStage(stage) {
  $("stageTitle").textContent = stage[1];
  $("stageText").textContent = stage[3];
  for (const [id] of stages) $(id).setAttribute("aria-pressed", id === stage[0]);
}
stages.forEach((stage, i) => {
  const [id, title, role] = stage;
  const node = document.createElement("div");
  node.className = "stage";
  node.innerHTML = `<button id="${id}" aria-label="${title}">${icon(id,28)}</button><strong>${title}</strong><small>${role}</small>`;
  if (i < stages.length-1) node.insertAdjacentHTML("beforeend", '<span class="edge"></span>');
  $("flow").append(node);
  $(id).onclick = () => selectStage(stage);
});
selectStage(stages[2]);

const charts = [];
function chart(id, color, title) {
  const series = {label:title, data:[], borderColor:color, backgroundColor:color+"17",
                  borderWidth:2, fill:true, pointRadius:0, pointHitRadius:10};
  charts.push(new Chart($(id), {
    type:"line", data:{labels:[], datasets:[series]},
    options:{responsive:true, maintainAspectRatio:false, animation:false,
      interaction:{intersect:false,mode:"index"},
      scales:{x:{display:false},y:{display:false,beginAtZero:true}},
      plugins:{legend:{display:false}}}
  }));
}
chart("writes","#0a8264","Writes/s");
chart("backlog","#b26718","Queued");
chart("lag","#485ab8","Delay (s)");

let state = initial();
let paused = false;
let drillReady = false;
function record() {
  [state.throughput, state.queue, estimates(state).latency].forEach((value, i) => {
    const {labels, datasets} = charts[i].data;
    const data = datasets[0].data;
    labels.push(time(state.elapsed));
    data.push(value);
    if (labels.length > 45) { labels.shift(); data.shift(); }
    charts[i].update();
  });
}
function render() {
  const {down, queue, load, written, accepted, elapsed} = state;
  const {rate, latency, cost, drain} = estimates(state);
  $("clock").textContent = time(elapsed);
  $("multiple").textContent = load+"×";
  $("rate").textContent = fmt(rate)+" events/s";
  $("failure").textContent = down ? "Restore database" : "Stop database";
  $("failure").classList.toggle("restore", down);
  $("pause").textContent = paused ? "Resume" : "Pause";
  $("simulator").classList.toggle("paused", paused);
  $("simulator").classList.toggle("down", down);
  $("flow").style.setProperty("--speed", (1.7 - load * 0.12)+"s");
  const phase = down ? "Database offline" : queue ? "Recovering" : "Running";
  $("status").textContent = paused ? (down ? "Paused · Database offline" : "Paused") : phase;
  $("recovery").textContent = down ? "Writes stopped · Restore to drain the queue" :
    queue ? time(drain)+" to drain at this load" : "All stages online";
  $("throughput").textContent = fmt(state.throughput);
  $("queue").textContent = fmt(queue);
  $("latency").textContent = down ? "Stalled" : latency.toFixed(1)+" s";
  $("latency").classList.toggle("slow", down || latency >= 5);
  $("cost").textContent = cost.toLocaleString("en-US",{style:"currency", currency:"USD"});
  $("spend").value = cost;
  $("ledger").textContent = fmt(accepted)+" accepted = "+fmt(written)+" written + "+fmt(queue)+" queued";
}
function tick(seconds) {
  state = advance(state, seconds);
  record();
  render();
}
function start(drill) {
  state = initial();
  drillReady = drill;
  paused = false;
  for (const chart of charts) {
    chart.data.labels.length = 0;
    chart.data.datasets[0].data.length = 0;
  }
  $("speed").value = drill ? 60 : 1;
  $("load").value = state.load = drill ? 10 : 1;
  selectStage(stages[2]);
  if (drill) {
    state.down = true;
    for (let i=0; i<30; i++) {
      state = advance(state, 10);
      record();
    }
    paused = true;
    render();
  } else {
    tick(1);
  }
}
$("load").oninput = () => { state.load = Number($("load").value); render(); };
$("failure").onclick = () => {
  state.down = !state.down;
  if (state.down) state.throughput = 0;
  if (drillReady) paused = false;
  drillReady = false;
  selectStage(stages[4]);
  render();
};
$("pause").onclick = () => { drillReady = false; paused = !paused; render(); };
$("reset").onclick = () => start(false);
$("drill").onclick = () => start(true);
$("notes").onclick = $("assumptions").onclick = () => $("dialog").showModal();
function navigate() {
  const inspect = location.hash === "#events";
  $("events").hidden = !inspect;
  $("simulator").hidden = inspect;
  $("simLink").removeAttribute("aria-current");
  $("eventLink").removeAttribute("aria-current");
  $(inspect ? "eventLink" : "simLink").setAttribute("aria-current", "page");
  if (!inspect) stopReplay();
  window.scrollTo(0,0);
}
window.addEventListener("hashchange", navigate);
start(false);
navigate();
setupInspector();
setInterval(() => {
  if (!paused && !$("simulator").hidden && !document.hidden && !$("dialog").open) tick(Number($("speed").value));
}, 1000);
