import { App } from "@modelcontextprotocol/ext-apps";
import { OpenAIExtensions } from "@openai/mcp-extensions/app";

const root = document.getElementById("root");
const standalone = window.parent === window;
const app = standalone ? null : new App({ name: "Doors Open", version: "0.1.0" });
if (app) new OpenAIExtensions(app);
if (standalone) document.body.classList.add("standalone");

let view;
let token;
let locked;
let working = false;
let dirty = false;
let notice = "";
let error = false;
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(label, action, className) {
  const node = el("button", label, className);
  node.type = "button";
  node.disabled = working;
  node.addEventListener("click", action);
  return node;
}

function metric(label, value, detail, hot = false) {
  const node = el("div", undefined, "metric");
  node.append(el("p", label, "readout-label"), el("strong", value, "number" + (hot ? " hot" : "")), el("small", detail));
  return node;
}

function acceptPreview(result) {
  if (result.isError) throw new Error(result.content?.find(item => item.type === "text")?.text || "The tool could not preview this plan.");
  const data = result.structuredContent;
  if (data?.kind !== "preview") throw new Error("The schedule is unavailable. Ask Doors Open to preview it again.");
  view = data;
  token = result._meta?.commitToken;
  locked = undefined;
  dirty = false;
  notice = token ? "" : "This host can show the preview. Open the browser demo to try locking the sample.";
  error = false;
  render();
}

async function tool(name, args) {
  if (app) return app.callServerTool({ name, arguments: args });
  const response = await fetch("/demo/" + name, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  return response.json();
}

async function run(action) {
  if (working) return;
  working = true;
  notice = "";
  error = false;
  render();
  try {
    await action();
  } catch (failure) {
    error = true;
    notice = failure.message || "Something interrupted the request. Try again.";
  } finally {
    working = false;
    render();
  }
}

function revisedPlan() {
  const values = new Map(Array.from(root.querySelectorAll("input[data-job]"), input => [input.dataset.job, input.value]));
  return {
    ...view.plan,
    tasks: view.plan.tasks.map(task => {
      const raw = values.get(task.id);
      const minutes = raw === undefined ? task.minutes : Number(raw);
      if (raw === "" || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
        throw new Error(`Enter whole minutes from 0 to 1,440 for ${task.label}.`);
      }
      return { ...task, minutes };
    }),
  };
}

function recalculate(skipped) {
  let plan;
  try {
    plan = revisedPlan();
  } catch (failure) {
    root.querySelector(".status").textContent = failure.message;
    root.querySelector(".status").className = "status notice";
    return;
  }
  run(async () => {
    acceptPreview(await tool("revise_run", { plan, skipped, referenceTime: view.referenceTime }));
  });
}

function save() {
  if (!token || dirty || view.result.conflicts.length) return;
  run(async () => {
    const result = await tool("lock_run", { token });
    if (result.isError) throw new Error(result.content?.find(item => item.type === "text")?.text || "Could not lock the crew sheet. Try again.");
    const receipt = result.structuredContent;
    if (receipt?.kind !== "receipt") throw new Error("No receipt arrived. Retry this lock to recover the status.");
    locked = receipt;
    notice = receipt.replay ? "Retry recovered the same receipt." : "Crew sheet locked.";
    if (app) {
      void app.updateModelContext({ content: [{ type: "text", text: `The user locked their Doors Open crew sheet. Receipt ${receipt.id}. Link: ${receipt.url}` }] }).catch(() => {});
    }
  });
}

function renderOptions(panel) {
  const { options, rows } = view.result;
  if (!options.length) return;
  const section = el("section", undefined, "section");
  const title = el("div", undefined, "section-title");
  title.append(el("h2", "Try a cut"), el("small", "What it does to doors time"));
  const buttons = el("div", undefined, "options");
  for (const option of options) {
    const row = rows.find(task => task.id === option.id);
    const pick = button(undefined, () => {
      const selected = view.skipped.filter(id => id !== row.id);
      if (!row.skipped) selected.push(row.id);
      recalculate(selected);
    }, "option");
    pick.setAttribute("aria-pressed", String(row.skipped));
    pick.append(
      el("strong", `${row.skipped ? "Restore" : "Skip"} ${row.label.toLowerCase()}`),
      el("small", option.deltaMinutes ? `${option.deltaMinutes > 0 ? "Adds" : "Saves"} ${Math.abs(option.deltaMinutes)} min` : "Changes finish by 0 min"),
    );
    buttons.append(pick);
  }
  section.append(title, buttons);
  panel.append(section);
}

function renderSchedule(panel, edits) {
  const { rows, finish, conflicts } = view.result;
  const section = el("section", undefined, "section");
  const title = el("div", undefined, "section-title");
  title.append(el("h2", "Crew timeline"), el("small", "Rust bars set the finish"));
  const list = el("div", undefined, "work");
  const scale = Math.max(1, finish, view.plan.budgetMinutes);
  for (const row of rows) {
    const line = el("div", undefined, "row");
    const label = el("div", undefined, "job" + (row.skipped ? " skipped" : ""));
    label.append(el("strong", row.label), el("small", row.skipped ? "Skipped" : `${row.kind === "machine" ? "Machine wait" : row.owner} · +${row.start} min`));
    const track = el("div", undefined, "track");
    track.style.setProperty("--doors", `${view.plan.budgetMinutes * 100 / scale}%`);
    track.setAttribute("aria-hidden", "true");
    if (!row.skipped) {
      const bar = el("div", undefined, "bar" + (row.critical ? " critical" : ""));
      bar.style.left = `${row.start * 100 / scale}%`;
      bar.style.width = `${row.duration * 100 / scale}%`;
      track.append(bar);
    }
    const runtime = el("label", undefined, "runtime");
    const input = el("input");
    input.type = "number";
    input.min = "0";
    input.max = "1440";
    input.step = "1";
    input.inputMode = "numeric";
    input.value = edits.get(row.id) ?? String(row.minutes);
    input.dataset.job = row.id;
    input.disabled = working;
    input.setAttribute("aria-label", `${row.label} minutes remaining`);
    input.addEventListener("input", () => {
      dirty = true;
      const lockButton = root.querySelector("#lock");
      if (lockButton) lockButton.disabled = true;
      root.querySelector(".status").textContent = "Estimate changed. Recalculate to review it.";
    });
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") recalculate(view.skipped);
    });
    runtime.append(input, el("small", "min"));
    line.append(label, track, runtime);
    list.append(line);
  }
  section.append(title, list);
  for (const conflict of conflicts.slice(0, 3)) {
    section.append(el("p", `${conflict.owner} is needed for both ${conflict.jobs.join(" and ")} at +${conflict.from} min. Adjust the plan in chat.`, "alert"));
  }
  if (view.result.bestPossible > view.plan.budgetMinutes) {
    section.append(el("p", `Even with every optional cut, the current estimates miss doors by ${view.result.bestPossible - view.plan.budgetMinutes} min.`, "alert"));
  }
  const sources = el("details", undefined, "source");
  sources.open = Boolean(root.querySelector(".source")?.open);
  sources.append(el("summary", "Review dependencies and source notes"));
  const items = el("ul");
  for (const row of rows) {
    const after = row.after.map(id => rows.find(job => job.id === id).label).join(", ");
    items.append(el("li", `${row.label}${after ? " after " + after : ""}. “${row.source}”`));
  }
  sources.append(items);
  section.append(sources);
  panel.append(section);
}

function render() {
  if (!view) {
    root.querySelector(".initial").textContent = notice || "Loading the schedule…";
    return;
  }
  const edits = dirty ? new Map(Array.from(root.querySelectorAll("input[data-job]"), input => [input.dataset.job, input.value])) : new Map();
  const panel = el("section", undefined, "planner");
  const header = el("header", undefined, "heading");
  const brand = el("p", undefined, "wordmark");
  const mark = el("span");
  mark.setAttribute("aria-hidden", "true");
  brand.append(mark, document.createTextNode("Doors Open"));
  header.append(brand, el("h1", view.plan.title), el("p", `Plan starts at ${clock.format(view.referenceTime)}. Work on separate crews can run in parallel.`, "subheading"));
  panel.append(header);

  const { finish, slack } = view.result;
  const metrics = el("div", undefined, "metrics");
  metrics.append(
    metric("Doors in", `${view.plan.budgetMinutes}m`, clock.format(view.referenceTime + view.plan.budgetMinutes * 60000)),
    metric("Ready in", `${finish}m`, clock.format(view.referenceTime + finish * 60000), slack < 0),
    metric("Slack", slack === 0 ? "0m" : `${slack > 0 ? "+" : "−"}${Math.abs(slack)}m`, slack > 0 ? "Cushion" : slack === 0 ? "No cushion" : "Late", slack <= 0),
  );
  panel.append(metrics);
  renderOptions(panel);
  renderSchedule(panel, edits);

  const actions = el("footer", undefined, "actions");
  const saveButton = button(locked ? "Retry lock" : "Lock crew sheet", save, "primary");
  saveButton.id = "lock";
  saveButton.disabled ||= !token || dirty || Boolean(view.result.conflicts.length);
  const status = el("p", notice || (dirty ? "Estimate changed. Recalculate to review it." : "A locked sheet can be read by anyone with its link."), error ? "status notice" : "status");
  status.setAttribute("role", "status");
  actions.append(button("Recalculate", () => recalculate(view.skipped)), saveButton, status);
  if (locked) {
    const receipt = el("div", undefined, "receipt");
    receipt.append(el("strong", "Locked crew sheet"), el("p", locked.id, "receipt-id"));
    receipt.append(button("Open crew sheet", () => {
      if (app) {
        void app.openLink({ url: locked.url }).catch(() => {
          notice = "Open this crew sheet link: " + locked.url;
          render();
        });
      } else {
        window.open(locked.url, "_blank", "noopener,noreferrer");
      }
    }));
    const link = el("a", "Crew sheet link");
    link.href = locked.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    receipt.append(link);
    actions.append(receipt);
  }
  panel.append(actions);
  root.replaceChildren(panel);
}

if (app) {
  app.ontoolresult = result => {
    try {
      acceptPreview(result);
    } catch (failure) {
      notice = failure.message;
      error = true;
      render();
    }
  };
  app.connect().catch(() => {
    notice = "Could not connect to ChatGPT. Reopen the preview or try the browser demo.";
    render();
  });
} else {
  run(async () => acceptPreview(await tool("open_sample", {})));
}
