import { randomInt } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { OpenAIExtensions } from "@openai/mcp-extensions/server";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod/v4";
import { composeReply, questionKey, questionSchema, timeOf } from "./messages.mjs";
import { createSeals, MESSAGE_LIMIT, openReceipts } from "./receipts.mjs";
import { dayKinds, modelSchema, PrismError, RUNS, sampleModel, simulate, validateModel } from "./simulation.mjs";

const port = Number(process.env.PORT || 48317);
const origin = new URL(process.env.PUBLIC_ORIGIN || `http://127.0.0.1:${port}`).origin;
const state = process.env.RECEIPTS_DB || ".local/other-tomorrow.sqlite";
const domainChallenge = process.env.OPENAI_APPS_CHALLENGE;
await mkdir(dirname(state), { recursive: true, mode: 0o700 });
const store = openReceipts(state);
const seals = createSeals();
const widget = await readFile(new URL("../dist/widget.html", import.meta.url), "utf8");
const resourceUri = "ui://other-tomorrow/prism-v3";
const confirmation = z.string().min(1).max(25_000);
const runSchema = z.object({ confirmation });
const editSchema = z.object({ confirmation, model: modelSchema });
const openSchema = z.object({ confirmation, band: z.enum(dayKinds) });
const inspectSchema = z.object({ futureId: z.string().uuid() });
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const writes = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const widgetMeta = { ui: { resourceUri }, "openai/outputTemplate": resourceUri };
const appOnly = { ui: { visibility: ["app"] }, "openai/widgetAccessible": true };
const instructions = [
  "Other Tomorrow compares two starting quantities for one sales day through shared simulated demand.",
  "For a new decision, extract the user's own quantities, a quiet/typical/busy expected buyer count,",
  "a sales window and goal hour, and the agreed hourly demand pattern. Capture sources.",
  "Give the decision a short, plain title without repeating the stock alternatives.",
  "If any are missing, ask the user. Do not invent baseline demand or claim a calibrated forecast.",
  "Use open_example only when the user wants a synthetic example. Never assert that an example is their plan.",
  "After opening a simulated day, use ask_future for the user's question and relay its returned words and trace facts.",
  "If a question is outside the simulated facts, say so. Never infer emotions, causality, or events not in a trace.",
].join(" ");

function toolResult(content, structuredContent, metadata) {
  return {
    content: [{ type: "text", text: content }],
    structuredContent,
    ...(metadata ? { _meta: metadata } : {}),
  };
}

function preview(input, seed, inputKind) {
  const model = validateModel(input);
  const data = { model, seed, inputKind };
  const token = seals.issue("preview", data);
  const notes = `Review the assumptions before running. A starts with ${model.branchA}, B with ${model.branchB}. Expected buyers range from ${model.demand.quiet} to ${model.demand.busy}, typical ${model.demand.typical}. The market runs from ${timeOf(model.openHour)} to ${timeOf(model.closeHour)} with the goal at ${timeOf(model.goalHour)}.`;
  return toolResult(notes, { kind: "preview", ...data }, { previewConfirmation: token });
}

function editPrism({ confirmation, model }) {
  const prior = seals.verify(confirmation, "preview");
  return preview(model, prior.seed, prior.inputKind);
}

function runPrism({ confirmation }) {
  const { model, seed, inputKind } = seals.verify(confirmation, "preview");
  const started = performance.now();
  const result = simulate(model, seed);
  const openConfirmation = seals.issue("ensemble", { model, worlds: result.worlds, inputKind });
  const percent = value => value > 0 && value < 0.01 ? "under 1%" : value < 1 && value > 0.99 ? "over 99%" : `${Math.round(value * 100)}%`;
  console.log("run_prism", "paired_trials", RUNS, "ms", Math.round(performance.now() - started));
  return toolResult(
    `${RUNS} paired simulated days under these assumptions. A has ${percent(result.a.missBeforeGoal)} and B ${percent(result.b.missBeforeGoal)} of days with a missed sale before the goal hour. The sampled days are ranked by shared demand.`,
    { kind: "simulation", model, result, inputKind },
    { openConfirmation },
  );
}

function openFuture({ confirmation, band }) {
  const future = store.open(confirmation, band, () => {
    const { model, worlds, inputKind } = seals.verify(confirmation, "ensemble");
    return { model, day: worlds[band], band, inputKind };
  });
  console.log("open_future", "ready");
  return toolResult(
    `Opened a shared ${future.band} demand day at target percentile ${future.day.target}. The same ${future.day.totalBuyers} buyers arrived in both branches. ${future.remaining} replies available.`,
    { kind: "future", future, maxReplies: MESSAGE_LIMIT },
  );
}

function askFuture(input) {
  const key = questionKey(input);
  const reply = store.ask(input.futureId, input.idempotencyKey, key, future => composeReply(future, input));
  console.log("ask_future", reply.replay ? "replayed" : "spent", "remaining", reply.remaining);
  return toolResult(
    `Simulated replies from the ${reply.band} demand day (target percentile ${reply.target}).\nA: ${reply.a}\nB: ${reply.b}\nTrace: ${reply.evidence.map(evidence => evidence.id).join(", ")}. Replies available: ${reply.remaining}.`,
    { kind: "reply", ...reply },
  );
}

function inspectFuture({ futureId }) {
  const future = store.find(futureId);
  if (!future) throw new PrismError("This future is unavailable. Open a simulated day from the chart.");
  return toolResult(
    `Trace for the opened ${future.band} demand day. Both options saw ${future.day.totalBuyers} buyers. Use ask_future for a reply to a new question.`,
    { kind: "trace", future },
  );
}

function safe(handler) {
  return input => {
    try {
      return handler(input);
    } catch (error) {
      if (!(error instanceof PrismError)) console.error("Tool failed:", error.name);
      const message = error instanceof PrismError ? error.message : "Other Tomorrow could not finish the request. Retry the same action.";
      return { isError: true, content: [{ type: "text", text: message }] };
    }
  };
}

const definitions = {
  create_prism: {
    title: "Preview an inventory comparison",
    description: "Turn the user's sales-day plan already in chat into a reviewable inventory decision. Ask for missing estimates, hours, goal or demand pattern. Quote user sources for each. This previews assumptions and runs zero trials.",
    inputSchema: modelSchema, annotations: readOnly, _meta: widgetMeta,
    handler: model => preview(model, randomInt(0x1_0000_0000), "conversation"),
  },
  open_example: {
    title: "Open the Saturday bakery example",
    description: "Load the synthetic Other Tomorrow bakery plan. Use only when the user asks for an example.",
    inputSchema: z.object({}), annotations: readOnly, _meta: widgetMeta,
    handler: () => preview(sampleModel, 1210, "synthetic"),
  },
  open_prism_panel: {
    title: "Other Tomorrow prism",
    description: "Open the simulation controls beside the conversation. The panel starts with the editable synthetic example.",
    inputSchema: z.object({}), annotations: readOnly,
    _meta: {
      ...widgetMeta, ui: { resourceUri, visibility: ["app"] },
      "openai/ui": { entrypoints: [{ type: "thread" }] },
    },
    handler: () => preview(sampleModel, 1210, "synthetic"),
  },
  edit_prism: {
    title: "Preview the edited assumptions",
    description: "Validate and preview the values visible in the component. Keep the seed.",
    inputSchema: editSchema, annotations: readOnly, _meta: appOnly, handler: editPrism,
  },
  run_prism: {
    title: "Simulate both futures",
    description: "Run a user-reviewed assumption preview through simultaneous, seeded Monte Carlo trials.",
    inputSchema: runSchema, annotations: readOnly, _meta: appOnly, handler: runPrism,
  },
  open_future: {
    title: "Open a three-reply conversation",
    description: "Open the exact user-selected simulated day after they press Open. Save only that trace and its correspondence state.",
    inputSchema: openSchema, annotations: writes, _meta: appOnly, handler: openFuture,
  },
  ask_future: {
    title: "Ask the other tomorrow",
    description: "After the user opens a future and asks a question, send that question to the exact opened future. Map it to fork (first buyer treated differently), goal (how things stood at goal), close, or hour (integer starting hour). Use unsupported for unsimulated facts. Read the returned A and B replies and evidence exactly. This uses one of three replies. Reuse the idempotencyKey on retry.",
    inputSchema: questionSchema, annotations: writes, _meta: { "openai/widgetAccessible": true }, handler: askFuture,
  },
  inspect_future: {
    title: "Check this future's trace",
    description: "Read the hour-by-hour evidence for an already opened future ID. For a new correspondence question use ask_future.",
    inputSchema: inspectSchema, annotations: readOnly, handler: inspectFuture,
  },
};

const mcp = createMcpHandler(() => {
  const server = new McpServer({ name: "other-tomorrow", title: "Other Tomorrow", version: "0.1.0" }, { instructions });
  new OpenAIExtensions(server);
  // Existing ChatGPT installs can still hold the original resource URI until they refresh.
  const resources = [
    ["other-tomorrow", resourceUri],
    ["other-tomorrow-v1", "ui://other-tomorrow/prism-v1"],
    ["other-tomorrow-v2", "ui://other-tomorrow/prism-v2"],
  ];
  for (const [name, uri] of resources) {
    server.registerResource(name, uri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
      contents: [{
        uri, mimeType: RESOURCE_MIME_TYPE, text: widget,
        _meta: {
          ui: { prefersBorder: true },
          "openai/widgetDescription": "Compare two simulated futures, change an assumption, and ask questions about an exact sampled day.",
          "openai/widgetPrefersBorder": true,
        },
      }],
    }));
  }
  for (const [name, definition] of Object.entries(definitions)) {
    const { handler, ...details } = definition;
    server.registerTool(name, details, safe(handler));
  }
  return server;
}, { legacy: "stateless" });

function send(body, status = 200, type = "text/plain; charset=utf-8") {
  return new Response(body, { status, headers: { "content-type": type } });
}

async function readJson(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = [];
  let length = 0;
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.length;
      if (length > 64 * 1024) {
        await reader.cancel();
        throw new PrismError("This request is too large. Shorten the decision and retry.");
      }
      bytes.push(next.value);
    }
    return JSON.parse(Buffer.concat(bytes).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

async function demoApi(request, name) {
  if (request.headers.get("origin") !== origin) return send("Use the Other Tomorrow demo page to try this action.", 403);
  if (!Object.hasOwn(definitions, name)) return send("Unknown demo tool.", 404);
  const definition = definitions[name];
  const body = await readJson(request);
  const checked = definition.inputSchema.safeParse(body);
  if (!checked.success) {
    const field = checked.error.issues[0]?.path.join(".") || "input";
    return Response.json({ isError: true, content: [{ type: "text", text: `Check ${field}, then try again.` }] }, { status: 400 });
  }
  return Response.json(safe(definition.handler)(checked.data));
}

async function demoVideo(request) {
  const file = new URL("../demo.mp4", import.meta.url);
  let size;
  try {
    ({ size } = await stat(file));
  } catch (error) {
    if (error.code === "ENOENT") return send("The recording is not available yet.", 404);
    throw error;
  }
  const headers = { "content-type": "video/mp4", "accept-ranges": "bytes" };
  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = request.headers.get("range");
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match && (match[1] || match[2])) {
      if (match[1]) {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      } else {
        start = Math.max(0, size - Number(match[2]));
      }
    } else {
      start = size;
    }
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end) {
      return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } });
    }
    status = 206;
    headers["content-range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["content-length"] = String(end - start + 1);
  const body = request.method === "HEAD" ? null : Readable.toWeb(createReadStream(file, { start, end }));
  return new Response(body, { status, headers });
}

async function route(request) {
  const path = new URL(request.url).pathname;
  if (path === "/prism/mcp") {
    const source = request.headers.get("origin");
    if (source && ![origin, "https://chatgpt.com", "https://platform.openai.com"].includes(source)) return send("Origin unavailable.", 403);
    if (request.method === "POST") {
      const data = await readJson(request);
      return mcp.fetch(new Request(request.url, { method: "POST", headers: request.headers, body: JSON.stringify(data) }));
    }
    return mcp.fetch(request);
  }
  if (path === "/demo.mp4" && ["GET", "HEAD"].includes(request.method)) return demoVideo(request);
  if (request.method === "GET") {
    if (path === "/.well-known/openai-apps-challenge" && domainChallenge) return send(domainChallenge);
    if (path === "/health") return send("Other Tomorrow is up.\n");
    if (path === "/") return send(widget, 200, "text/html; charset=utf-8");
    if (path === "/privacy") return send("Other Tomorrow stores a simulated trace when you open it, and questions and replies when you use its conversation. The demo database keeps them until the operator retires it. A random future ID can be used to access the trace and replies. Keep private data out of the demo. There is no account integration.\n");
    if (path === "/usage") return send("Use synthetic or non-sensitive plans in this temporary demo. Simulation results are conditional on the assumptions you review. It does not change what you actually bake or buy.\n");
  }
  if (request.method === "POST" && path.startsWith("/demo/")) return demoApi(request, path.slice(6));
  return send("That Other Tomorrow route does not exist.", 404);
}

const http = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, async (req, res) => {
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    }
    const path = new URL(req.url, origin);
    if (path.origin !== origin) {
      res.writeHead(400).end("Invalid request target.");
      return;
    }
    const response = await route(new Request(path, {
      method: req.method,
      headers,
      ...(["GET", "HEAD"].includes(req.method) ? {} : { body: Readable.toWeb(req), duplex: "half" }),
    }));
    res.writeHead(response.status, {
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
      "x-robots-tag": "noindex, nofollow",
      ...Object.fromEntries(response.headers),
    });
    if (response.body) await pipeline(Readable.fromWeb(response.body), res);
    else res.end();
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
    } else if (error instanceof PrismError) {
      res.writeHead(413).end(error.message);
    } else if (error instanceof SyntaxError) {
      res.writeHead(400).end("Send a valid JSON request.");
    } else {
      console.error("HTTP request failed:", error.name);
      res.writeHead(500).end("Other Tomorrow could not finish this request. Retry the same action.");
    }
  }
}).listen(port, "127.0.0.1", () => console.log(`Other Tomorrow listening on ${http.address().port}`));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => http.close(() => store.close()));
}
