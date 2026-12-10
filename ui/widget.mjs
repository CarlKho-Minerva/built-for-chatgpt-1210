import { App } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";
import { drawFan } from "./chart.mjs";

const root = document.getElementById("root");
const standalone = window.parent === window;
const app = standalone ? null : new App({ name: "Other Tomorrow", version: "0.1.0" });
const extensions = app ? new OpenAIExtensions(app) : null;
if (standalone) document.body.classList.add("standalone");

let preview;
let draft;
let previewConfirmation;
let simulation;
let openConfirmation;
let future;
let replies = [];
let band = "typical";
let pending = false;
let dirty = false;
let notice = "";
let error = false;
let chartObserver;
const requestKeys = new Map();
const questionLabels = { fork: "Who got the next loaf?", goal: "How did it look at the goal?", close: "What did you have left?" };
const bands = [["quiet", "Quiet"], ["typical", "Typical"], ["busy", "Busy"]];
const fmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat("en-US");

function percent(value) {
  if (value > 0 && value < 0.01) return "<1%";
  if (value < 1 && value > 0.99) return ">99%";
  return `${Math.round(value * 100)}%`;
}

function clock(hour) {
  if (hour === 24) return "midnight";
  return `${hour % 12 || 12} ${hour < 12 ? "a.m." : "p.m."}`;
}

function el(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function button(label, action, name, className) {
  const item = el("button", label, className);
  item.type = "button";
  item.disabled = pending;
  item.dataset.action = name;
  item.addEventListener("click", action);
  return item;
}

function section(header, note, className = "") {
  const item = el("section", undefined, "section " + className);
  const row = el("div", undefined, "section-title");
  row.append(el("h2", header));
  if (note) row.append(el("span", note, "small"));
  item.append(row);
  return item;
}

function extract(result, kind) {
  if (result.isError) throw new Error(result.content?.find(item => item.type === "text")?.text || "The tool could not finish the request.");
  const data = result.structuredContent;
  if (data?.kind !== kind) throw new Error("The tool returned an unexpected result. Retry the same action.");
  return data;
}

async function tool(name, args) {
  if (app) return app.callServerTool({ name, arguments: args });
  const result = await fetch("/demo/" + name, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  if (!result.headers.get("content-type")?.includes("application/json")) throw new Error("The demo server could not finish the request. Try again.");
  return result.json();
}

async function run(action) {
  if (pending) return;
  pending = true;
  notice = "";
  error = false;
  render();
  try {
    await action();
  } catch (failure) {
    error = true;
    notice = failure.message || "Something interrupted the request. Try again.";
  } finally {
    pending = false;
    render();
  }
}

function updateContext(context, title) {
  if (!app) return;
  const content = context ? [{
    type: "text", text: context,
    ...(title ? { _meta: { "openai/group": { title } } } : {}),
  }] : [];
  const next = extensions.modelContext?.update({ content }) ?? app.updateModelContext({ content });
  void next.catch(reason => {
    console.warn("Other Tomorrow model context unavailable:", reason.name);
  });
}

function attachSelectedDay() {
  if (!future) return;
  const title = `${future.band[0].toUpperCase()}${future.band.slice(1)} day · P${future.day.target}`;
  updateContext(
    `The user opened Other Tomorrow future ID ${future.id}, a ${future.band} demand day at target percentile ${future.day.target}. When the user asks about this day, use ask_future with this exact futureId and repeat the returned replies verbatim. A new supported question uses one of three replies. Unsupported details were not simulated. Opening or attaching a day is not a request for a reply.`,
    title,
  );
}

function receivePreview(result) {
  preview = extract(result, "preview");
  draft = structuredClone(preview.model);
  previewConfirmation = result._meta?.previewConfirmation;
  simulation = undefined;
  openConfirmation = undefined;
  future = undefined;
  replies = [];
  band = "typical";
  dirty = false;
}

function edit(property, value) {
  const parent = property.startsWith("demand.") ? draft.demand : draft;
  const key = property.split(".").at(-1);
  parent[key] = value;
  dirty = true;
  const control = root.querySelector('[data-action="open-future"]');
  if (control) control.disabled = true;
  for (const item of root.querySelectorAll(".conversation button")) item.disabled = true;
  const state = root.querySelector(".status");
  if (state) state.textContent = "Changes are ready to simulate.";
}

function runModel() {
  if (!previewConfirmation) return;
  const firstRun = !simulation;
  run(async () => {
    if (dirty) {
      const checked = await tool("edit_prism", { confirmation: previewConfirmation, model: draft });
      const data = extract(checked, "preview");
      preview = data;
      draft = structuredClone(data.model);
      previewConfirmation = checked._meta?.previewConfirmation;
      if (!previewConfirmation) throw new Error("ChatGPT did not return the reviewed assumptions. Reopen the preview.");
      dirty = false;
      // A changed model needs a fresh successful result before its days can be opened.
      openConfirmation = undefined;
      simulation = undefined;
      future = undefined;
    }
    const result = await tool("run_prism", { confirmation: previewConfirmation });
    simulation = extract(result, "simulation");
    if (firstRun) root.querySelector(".assumptions").open = false;
    openConfirmation = result._meta?.openConfirmation;
    future = undefined;
    replies = [];
    notice = openConfirmation ? "" : "This host returned the simulation without its private confirmation. Reopen the preview to try correspondence.";
    updateContext();
  });
}

function openDay() {
  if (dirty || !openConfirmation) return;
  run(async () => {
    const result = await tool("open_future", { confirmation: openConfirmation, band });
    showFuture(extract(result, "future").future);
    attachSelectedDay();
  });
}

function showFuture(snapshot) {
  future = snapshot;
  replies = snapshot.replies.map(({ question, reply }) => {
    const [topic, selectedHour] = question.split(":");
    const label = questionLabels[topic] || `What happened at ${clock(Number(selectedHour))}?`;
    return { key: `${snapshot.id}:${topic}:${selectedHour ?? ""}`, label, reply };
  });
}

function refreshReplies() {
  if (!future) return;
  run(async () => showFuture(extract(await tool("inspect_future", { futureId: future.id }), "trace").future));
}

function ask(topic, label, selectedHour) {
  if (!future || dirty) return;
  const key = `${future.id}:${topic}:${selectedHour ?? ""}`;
  const idempotencyKey = requestKeys.get(key) || crypto.randomUUID();
  requestKeys.set(key, idempotencyKey);
  run(async () => {
    const result = await tool("ask_future", {
      futureId: future.id, topic, idempotencyKey,
      ...(selectedHour === undefined ? {} : { hour: selectedHour }),
    });
    const reply = extract(result, "reply");
    future.remaining = reply.remaining;
    const previous = replies.find(item => item.key === key);
    if (previous) {
      previous.reply = reply;
    } else {
      replies = [...replies, { key, label, reply }];
    }
    notice = reply.replay ? "Same reply recovered. No additional reply used." : "";
  });
}

function numberField(label, property, value, min, max) {
  const row = el("label", label, "field");
  const input = el("input");
  input.type = "number";
  input.min = String(min);
  input.max = String(max);
  input.step = "1";
  input.value = value ?? "";
  input.disabled = pending;
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => edit(property, input.value === "" ? null : Number(input.value)));
  row.append(input);
  return row;
}

function textField(label, property, value, translate) {
  const row = el("label", label, "field");
  const input = el("input");
  input.type = "text";
  input.dataset.wide = "";
  input.value = value;
  input.disabled = pending;
  input.setAttribute("aria-label", label);
  input.addEventListener("input", () => edit(property, translate(input.value)));
  row.append(input);
  return row;
}

function fieldset(title, children) {
  const set = el("fieldset");
  set.append(el("legend", title), ...children);
  return set;
}

function showAssumptions(container, beforeRunning, wasOpen) {
  const form = el("section", undefined, "section");
  const detail = el("details", undefined, "assumptions");
  detail.open = beforeRunning || wasOpen;
  detail.append(el("summary", beforeRunning ? "Review the assumptions" : "Edit all assumptions"));
  const groups = el("div", undefined, "fieldgroups");
  groups.append(
    fieldset("Two choices", [
      textField("Decision name", "decision", draft.decision, value => value),
      textField("Item", "item", draft.item, value => value),
      numberField("A starting stock", "branchA", draft.branchA, 0, 240),
      numberField("B starting stock", "branchB", draft.branchB, 0, 240),
    ]),
    fieldset("Expected buyers", [
      numberField("Quiet day", "demand.quiet", draft.demand.quiet, 0, 480),
      numberField("Typical day", "demand.typical", draft.demand.typical, 0, 480),
      numberField("Busy day", "demand.busy", draft.demand.busy, 0, 480),
    ]),
    fieldset("Local hours (24-hour clock)", [
      numberField("Open", "openHour", draft.openHour, 0, 23),
      numberField("Close", "closeHour", draft.closeHour, 1, 24),
      numberField("Goal hour", "goalHour", draft.goalHour, 1, 24),
    ]),
    fieldset("Traffic pattern", [
      textField("Hourly weights", "hourlyWeights", draft.hourlyWeights.join(", "), value => value.split(",").map(value => value.trim() === "" ? null : Number(value))),
      el("p", "Enter one relative weight per hour. Each buyer wants one item. No stock arrives mid-day.", "small traffic"),
    ]),
  );
  const notes = el("details", undefined, "evidence");
  notes.append(el("summary", "Where these estimates came from"));
  const list = el("ul", undefined, "source-notes");
  for (const note of Object.values(preview.model.sources)) list.append(el("li", note));
  notes.append(list);
  detail.append(groups, el("p", `The three estimates shape expected demand. Actual buyer counts can fall outside them. Both branches reuse seed ${preview.seed}.`, "small summary-note"), notes);
  form.append(detail);
  const actions = el("div", undefined, "flow");
  const launch = button(beforeRunning ? "Simulate both futures" : "Run with these assumptions", runModel, "run", "primary");
  if (!previewConfirmation) launch.disabled = true;
  actions.append(launch);
  form.append(actions);
  container.append(form);
}

function branchCase(model, result, world, key, charts) {
  const branch = key === "a" ? "A" : "B";
  const panel = el("article", undefined, "case " + key);
  const title = el("div", undefined, "case-title");
  title.append(el("span", "Branch " + branch, "case-code"), el("h3", `Bake ${model["branch" + branch]}`));
  const risk = el("div", undefined, "risk");
  risk.append(el("strong", percent(result[key].missBeforeGoal)), el("span", `miss a sale by ${clock(model.goalHour)}`, "micro"));
  const note = el("p", `${percent(result[key].leftoverAtClose)} close with leftovers · ${fmt.format(result[key].meanLeft)} ${model.item} left on average`, "micro");
  const plot = el("canvas", undefined, "chart");
  plot.setAttribute("role", "img");
  plot.setAttribute("aria-label", `Branch ${branch} inventory. Median at close ${result[key].fan.at(-1)[1]}. The dashed line is this simulated day's inventory.`);
  charts.push({ plot, args: { model, fan: result[key].fan, selected: world[key].remaining, branch } });
  panel.append(title, risk, note, plot);
  return panel;
}

function showEnsemble(container, charts) {
  const { model, result } = simulation;
  const home = section("Two versions of the same day", `${whole.format(result.trials)} paired runs`);
  const cards = el("div", undefined, "cases");
  const world = result.worlds[band];
  cards.append(branchCase(model, result, world, "a", charts), branchCase(model, result, world, "b", charts));
  home.append(cards, el("p", "Stock left by hour. Shading covers the middle 80% at each hour. Dashed lines mark the same sampled day.", "small summary-note"));
  const controls = el("div", undefined, "controls");
  const label = el("label", "Branch B batch");
  const knob = el("input");
  knob.type = "range";
  knob.id = "batch-knob";
  knob.min = "0";
  knob.max = String(Math.max(80, model.branchB, draft.branchB || 0));
  knob.value = draft.branchB ?? model.branchB;
  knob.disabled = pending;
  knob.setAttribute("aria-label", "Branch B batch");
  label.htmlFor = knob.id;
  const value = el("output", knob.value);
  knob.addEventListener("input", () => {
    value.textContent = knob.value;
    edit("branchB", Number(knob.value));
  });
  knob.addEventListener("change", runModel);
  controls.append(label, knob, value);
  home.append(controls);
  container.append(home);

  const picker = section("Pick a day to talk to");
  const choices = el("div", undefined, "toggle-row");
  for (const [key, name] of bands) {
    const option = button(`${name} · P${result.worlds[key].target}`, () => {
      if (band === key) return;
      band = key;
      future = undefined;
      replies = [];
      updateContext();
      render();
    }, "band-" + key);
    option.setAttribute("aria-pressed", String(key === band));
    choices.append(option);
  }
  const rank = world.rank.map(value => fmt.format(value));
  picker.append(
    choices,
    el("p", `${world.totalBuyers} buyers in both branches. This demand count covers percentiles ${rank[0]} to ${rank[1]} in the simulation.`, "anchor"),
  );
  if (world.divergentBuyer) {
    const event = world.divergentBuyer;
    picker.append(el("p", `Buyer ${event.ordinal} arrives between ${clock(event.hour)} and ${clock(event.hour + 1)} and can buy only in branch ${event.servedBy}.`, "anchor"));
  } else {
    picker.append(el("p", "Every buyer gets the same outcome in both branches on this draw.", "anchor"));
  }
  const bar = el("div", undefined, "flow");
  const open = button(future ? "Conversation open" : "Open a three-reply conversation", openDay, "open-future", "primary");
  open.disabled ||= dirty || !openConfirmation || Boolean(future);
  bar.append(open);
  picker.append(bar, el("p", "Opening saves this simulated trace and its replies. Use non-sensitive inputs.", "small summary-note"));
  container.append(picker);
}

function evidenceTable(snapshot) {
  const table = el("table");
  const head = el("thead");
  const header = el("tr");
  for (const label of ["Starts", "Arrivals", "A serves", "B serves"]) {
    const column = el("th", label);
    column.scope = "col";
    header.append(column);
  }
  head.append(header);
  const body = el("tbody");
  snapshot.day.buyers.forEach((buyers, index) => {
    const row = el("tr");
    for (const value of [clock(snapshot.model.openHour + index), buyers, snapshot.day.a.served[index], snapshot.day.b.served[index]]) {
      row.append(el("td", value));
    }
    body.append(row);
  });
  table.append(head, body);
  return table;
}

function showCorrespondence(container, evidenceOpen) {
  const mail = section("Messages from this day", `${future.remaining} of 3 replies left`, "conversation");
  mail.append(el("p", `Simulated ${future.band} demand day · P${future.day.target} · ${future.day.totalBuyers} buyers`, "small"));
  const asks = el("div", undefined, "toggle-row");
  for (const [topic, label] of Object.entries(questionLabels)) {
    const action = button(label, () => ask(topic, label), "ask-" + topic);
    action.disabled ||= dirty || (future.remaining === 0 && !replies.some(item => item.reply.topic === topic));
    asks.append(action);
  }
  const hourAsk = el("div", undefined, "hour-ask");
  const hour = el("input");
  hour.type = "number";
  hour.min = String(future.model.openHour);
  hour.max = String(future.model.closeHour - 1);
  hour.value = String(future.model.openHour);
  hour.disabled = pending || dirty;
  hour.setAttribute("aria-label", "Ask about a starting hour");
  const askHour = button("Ask about this hour", () => ask("hour", `What happened at ${clock(Number(hour.value))}?`, Number(hour.value)), "ask-hour");
  askHour.disabled ||= dirty || future.remaining === 0;
  hourAsk.append(hour, askHour);
  asks.append(hourAsk);
  mail.append(asks);

  for (const { label, reply } of [...replies].reverse()) {
    const pair = el("div", undefined, "replypair");
    pair.append(el("h3", label));
    const versions = el("div", undefined, "cases");
    for (const key of ["a", "b"]) {
      const quote = el("blockquote", undefined, "reply " + key);
      quote.append(el("strong", `Version ${key.toUpperCase()}`, "case-code"), el("p", reply[key]));
      versions.append(quote);
    }
    pair.append(versions, el("p", `Trace ${reply.evidence.map(record => record.id).join(", ")}`, "small"));
    mail.append(pair);
  }

  const proof = el("details", undefined, "evidence");
  proof.open = evidenceOpen;
  proof.append(el("summary", "See the hour-by-hour evidence"), evidenceTable(future));
  proof.append(el("p", "Future ID " + future.id, "small summary-note"));
  mail.append(proof);
  if (app) {
    const sync = el("div",undefined,"flow");
    sync.append(button("Attach this day to chat", attachSelectedDay, "attach"), button("Refresh replies", refreshReplies, "refresh"));
    mail.append(sync);
  }
  container.append(mail);
}

function render() {
  if (!preview) {
    root.querySelector(".loading").textContent = notice || "Opening the prism…";
    return;
  }
  const previousFormOpen = Boolean(root.querySelector(".assumptions")?.open);
  const evidenceOpen = Boolean(root.querySelector(".conversation details")?.open);
  const charts = [];
  const container = el("section", undefined, "prism");
  const title = el("header", undefined, "heading");
  const brand = el("span", undefined, "brand");
  const mark = el("i");
  mark.setAttribute("aria-hidden", "true");
  brand.append(mark, document.createTextNode("Other Tomorrow"));
  title.append(
    brand,
    el("h1", simulation?.model.decision || preview.model.decision),
    el("p", preview.inputKind === "synthetic" ? "Synthetic example · same buyers, two choices" : "A simulation based on the estimates you review"),
  );
  container.append(title);
  if (simulation) {
    showEnsemble(container, charts);
    if (future) showCorrespondence(container, evidenceOpen);
  }
  showAssumptions(container, !simulation, previousFormOpen);
  const status = el("div", undefined, "section");
  const line = el("p", notice || (pending ? "Working on the same decision…" : simulation && dirty ? "Changes are ready to simulate." : simulation ? "Probabilities describe the assumed model." : "No futures have been run yet."), error ? "status error" : "status");
  line.setAttribute("role", "status");
  status.append(line);
  container.append(status);
  chartObserver?.disconnect();
  root.replaceChildren(container);
  const byPlot = new Map(charts.map(({ plot, args }) => [plot, args]));
  chartObserver = new ResizeObserver(entries => {
    for (const { target } of entries) drawFan(target, byPlot.get(target));
  });
  for (const { plot, args } of charts) {
    drawFan(plot, args);
    chartObserver.observe(plot);
  }
}

if (app) {
  app.ontoolresult = result => {
    const kind = result.structuredContent?.kind;
    if (kind === "reply" && result.structuredContent.futureId === future?.id) {
      future.remaining = result.structuredContent.remaining;
      render();
      return;
    }
    if (kind !== "preview") return;
    try {
      receivePreview(result);
      render();
    } catch (failure) {
      notice = failure.message;
      render();
    }
  };
  app.connect().catch(() => {
    notice = "Could not connect to ChatGPT. Reopen the preview or use the browser demo.";
    render();
  });
} else {
  run(async () => receivePreview(await tool("open_example", {})));
}
