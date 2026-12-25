const $ = id => document.getElementById(id);
const handling = {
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
let events = [];
let selection = 5;
let timer;
const idOf = row => row.payload?.event_id ?? "Invalid JSON";
const has = (row, rule) => row.findings.some(item => item.rule === rule);
function proposedRoute(row) {
  if (!row.payload) return "Collector → Reject";
  if (has(row, "no_tenant")) return "Collector → Verify tenant";
  if (has(row, "privacy_control")) return "Collector → Deletion workflow";
  if (row.findings.some(f => f.rule === "repeat" && row.line !== f.lines[0])) return "Kinesis → Suppress retry";
  if (has(row, "rapid_views")) return "Worker → Hold trigger";
  if (has(row, "contact_fields")) return "Collector → Filter → Kinesis";
  if (row.payload.type === "identify") return "Collector → Verify identity link";
  return "Collector → Kinesis → Worker → PostgreSQL";
}
function textNode(parent, tag, content, className = "") {
  const node = document.createElement(tag);
  node.textContent = content;
  node.className = className;
  parent.append(node);
  return node;
}
function inspect(row) {
  selection = row.line;
  for (const button of $("rows").children) {
    const selected = Number(button.dataset.line) === selection;
    button.setAttribute("aria-pressed", selected);
    if (selected) {
      const list = $("rows").getBoundingClientRect();
      const rect = button.getBoundingClientRect();
      if (rect.bottom > list.bottom) $("rows").scrollTop += rect.bottom - list.bottom;
      if (rect.top < list.top) $("rows").scrollTop -= list.top - rect.top;
    }
  }
  $("line").textContent = "Line "+row.line+" / "+events.length;
  $("eventTitle").textContent = idOf(row)+(row.payload ? " · "+row.payload.type : "");
  $("route").textContent = "Proposed · "+proposedRoute(row);
  const block = $("findings");
  block.replaceChildren();
  for (const finding of row.findings) {
    const [name, action] = handling[finding.rule];
    const entry = textNode(block, "div", "", "finding");
    textNode(entry, "strong", name+" · Lines "+finding.lines.join(", "));
    if (Object.keys(finding.evidence).length) {
      textNode(textNode(entry, "p", ""), "code", JSON.stringify(finding.evidence));
    }
    textNode(entry, "p", "Proposed handling · "+action);
  }
  if (!row.findings.length) textNode(block, "p", "No analyzer rules matched this line.", "finding");
  $("payload").textContent = row.payload ? JSON.stringify(row.payload,null,2) : "Malformed input withheld. The hint above is untrusted.";
}
function matches() {
  const query = $("search").value.trim().toLowerCase();
  return events.filter(row => (!$("flagged").checked || row.findings.length) &&
    [idOf(row), row.payload?.type, ...row.findings.flatMap(f => [f.rule,handling[f.rule][0]])]
      .join(" ").toLowerCase().includes(query));
}
function listRows() {
  stopReplay();
  const rows = matches();
  $("rows").replaceChildren();
  $("replay").disabled = $("next").disabled = !rows.length;
  document.querySelector(".detail").hidden = !rows.length;
  if (!rows.length) {
    textNode($("rows"), "p", "No matching events. Clear your filters.", "filters");
    return;
  }
  for (const row of rows) {
    const button = document.createElement("button");
    button.dataset.line = row.line;
    textNode(button, "small", row.line);
    textNode(button, "strong", idOf(row));
    textNode(button, "span", row.payload?.type || "Malformed");
    if (row.findings.length) textNode(button, "span", "Flagged", "mark");
    button.onclick = () => { stopReplay(); inspect(row); };
    $("rows").append(button);
  }
  inspect(rows.find(row => row.line === selection) ?? rows[0]);
}
export function stopReplay() {
  clearInterval(timer);
  timer = null;
  $("replay").textContent = "Replay sample";
}
export async function setupInspector() {
  try {
    const response = await fetch("/api/sample");
    if (!response.ok) throw new Error("Sample unavailable");
    const sample = await response.json();
    events = sample.events;
    $("summary").textContent = sample.flagged+" of "+sample.lines+" lines";
    $("summaryDetail").textContent = "Referenced by findings";
    $("sampleInfo").textContent = sample.lines+" lines · "+sample.flagged+" flagged · "+
      Object.keys(sample.counts).length+" rules matched. A flag may involve multiple lines and does not mean loss.";
    $("digest").textContent = "Fixture SHA-256 · "+sample.sha256;
  } catch {
    $("summary").textContent = "Unavailable";
    $("sampleInfo").textContent = "Cannot load the pinned sample. Check the server and fixture in docs/LOCAL_DEV.md, then refresh.";
    return;
  }
  $("inspector").hidden = false;
  $("flagged").onchange = $("search").oninput = listRows;
  $("next").onclick = () => {
    stopReplay();
    const rows = matches();
    inspect(rows.find(row => row.line > selection) ?? rows[0]);
  };
  $("replay").onclick = () => {
    if (timer) return stopReplay();
    const rows = matches();
    let index = 0;
    inspect(rows[index]);
    if (rows.length === 1) return;
    $("replay").textContent = "Stop replay";
    timer = setInterval(() => {
      if (document.hidden || $("dialog").open) return;
      inspect(rows[++index]);
      if (index === rows.length-1) stopReplay();
    }, 1500);
  };
  listRows();
}
