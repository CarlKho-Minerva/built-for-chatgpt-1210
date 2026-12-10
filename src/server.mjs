import { createServer } from "node:http";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { mkdir, readFile } from "node:fs/promises";
import { dirname } from "node:path";
import { McpServer, createMcpHandler } from "@modelcontextprotocol/server";
import { OpenAIExtensions } from "@openai/mcp-extensions/server";
import { RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { z } from "zod/v4";
import { PlanError, planSchema, samplePlan, selectionSchema } from "./schedule.mjs";
import { openReceipts } from "./receipts.mjs";
import { crewSheet } from "./sheet.mjs";

const port = Number(process.env.PORT || 48317);
const origin = new URL(process.env.PUBLIC_ORIGIN || `http://127.0.0.1:${port}`).origin;
const state = process.env.RECEIPTS_DB || ".local/receipts.sqlite";
await mkdir(dirname(state), { recursive: true, mode: 0o700 });
const receipts = openReceipts(state);
const widget = await readFile(new URL("../dist/widget.html", import.meta.url), "utf8");
const resourceUri = "ui://doors-open/run-planner-v1";
const referenceSchema = z.number().int().min(0).max(8_640_000_000_000_000 - 36e9);
const reviseSchema = z.object({ plan: planSchema, skipped: selectionSchema, referenceTime: referenceSchema });
const lockSchema = z.object({ token: z.string().max(50_000) });
const readAnnotations = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const widgetMeta = { ui: { resourceUri }, "openai/outputTemplate": resourceUri };
const appOnly = { ui: { visibility: ["app"] }, "openai/widgetAccessible": true };

function textResult(content, structuredContent, metadata) {
  return {
    content: [{ type: "text", text: content }],
    structuredContent,
    ...(metadata ? { _meta: metadata } : {}),
  };
}

function preview(plan, skipped, referenceTime) {
  if (referenceTime !== undefined && Math.abs(Date.now() - referenceTime) > 24 * 60 * 60_000) {
    throw new PlanError("The reference clock is out of date. Ask Doors Open to start a fresh preview.");
  }
  const { preview: view, token } = receipts.preview(plan, skipped, referenceTime);
  const { result } = view;
  const cutHints = result.options.map(option => `${option.id}: ${option.deltaMinutes > 0 ? "+" : ""}${option.deltaMinutes} min if toggled`).join(", ");
  return textResult(
    `Preview only. Estimated ready in ${result.finish} minutes against ${plan.budgetMinutes} minutes to doors. Slack: ${result.slack} minutes. Optional cut effects: ${cutHints || "none"}. Verify assumptions and use the card to approve any save.`,
    { kind: "preview", ...view },
    { commitToken: token },
  );
}

function lock({ token }) {
  const { receipt, replay } = receipts.lock(token);
  const url = `${origin}/run/${receipt.id}`;
  console.log("lock_run", replay ? "receipt_replayed" : "receipt_created");
  return textResult(
    `Crew sheet ${replay ? "already locked" : "locked"}. Receipt ${receipt.id}. ${url}`,
    { kind: "receipt", id: receipt.id, url, replay, savedAt: receipt.savedAt },
  );
}

function safe(handler) {
  return input => {
    try {
      return handler(input);
    } catch (error) {
      if (!(error instanceof PlanError)) console.error("Tool failed:", error.name);
      const message = error instanceof PlanError ? error.message : "Doors Open could not finish the request. Retry the same action.";
      return { isError: true, content: [{ type: "text", text: message }] };
    }
  };
}

const mcp = createMcpHandler(() => {
  const server = new McpServer({
    name: "doors-open",
    title: "Doors Open",
    version: "0.1.0",
  }, { instructions: "Convert the user's stated run of show into a preview. Use exact source notes, cite dependencies, ask about missing durations, and let the user lock from the card after reviewing." });
  new OpenAIExtensions(server);
  server.registerResource("doors-open", resourceUri, { mimeType: RESOURCE_MIME_TYPE }, async () => ({
    contents: [{
      uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: widget,
      _meta: {
        ui: { prefersBorder: true },
        "openai/widgetDescription": "An interactive deadline preview with optional cuts, schedule spans, and a separate confirmation to lock a crew sheet.",
        "openai/widgetPrefersBorder": true,
      },
    }],
  }));

  server.registerTool("preview_run", {
    title: "Preview a run of show",
    description: "Turn an event producer's remaining jobs and minutes to doors into an interactive schedule. Use only their estimates and dependencies. Include the user's exact source phrase for each job. Mark a cut optional only if the source explicitly says it can be skipped. Ask for missing timing or hands-on owners. This is a preview.",
    inputSchema: planSchema,
    annotations: readAnnotations,
    _meta: widgetMeta,
  }, safe(plan => preview(plan)));

  server.registerTool("open_sample", {
    title: "Try the opening-night example",
    description: "Load the synthetic, editable Opening Night demo. Use for requests to show the Doors Open demo. Use preview_run for a real plan.",
    inputSchema: z.object({}),
    annotations: readAnnotations,
    _meta: widgetMeta,
  }, safe(() => preview(samplePlan)));

  server.registerTool("revise_run", {
    title: "Recalculate the preview",
    description: "Recalculate estimates and optional cuts from the interactive card. This action previews only.",
    inputSchema: reviseSchema,
    annotations: readAnnotations,
    _meta: appOnly,
  }, safe(input => preview(input.plan, input.skipped, input.referenceTime)));

  server.registerTool("lock_run", {
    title: "Lock the reviewed crew sheet",
    description: "Save the exact preview after the producer presses Lock. Retrying the same preview returns its original crew sheet.",
    inputSchema: lockSchema,
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    _meta: appOnly,
  }, safe(lock));
  return server;
}, { legacy: "stateless" });

const types = {
  html: "text/html; charset=utf-8",
  text: "text/plain; charset=utf-8",
};
function send(body, status = 200, type = types.text) {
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
        throw new PlanError("This request is too large. Shorten the plan and try again.");
      }
      bytes.push(next.value);
    }
    return JSON.parse(Buffer.concat(bytes).toString("utf8"));
  } finally {
    reader.releaseLock();
  }
}

async function demoApi(request, name) {
  const source = request.headers.get("origin");
  if (source !== origin) return send("Use the Doors Open demo page to run this action.", 403);
  try {
    const body = await readJson(request);
    if (name === "open_sample") return Response.json(safe(() => preview(samplePlan))());
    if (name === "revise_run") {
      const input = reviseSchema.parse(body);
      return Response.json(safe(() => preview(input.plan, input.skipped, input.referenceTime))());
    }
    if (name === "lock_run") return Response.json(safe(lock)(lockSchema.parse(body)));
    return send("Unknown demo tool.", 404);
  } catch (error) {
    if (error instanceof PlanError || error instanceof z.ZodError || error instanceof SyntaxError) {
      return Response.json({ isError: true, content: [{ type: "text", text: "The demo received an invalid request. Refresh the preview and try again." }] }, { status: 400 });
    }
    throw error;
  }
}

async function route(request) {
  const path = new URL(request.url).pathname;
  if (path === "/mcp") {
    const source = request.headers.get("origin");
    const allowed = [origin, "https://chatgpt.com", "https://platform.openai.com"];
    if (source && !allowed.includes(source)) return send("Origin unavailable.", 403);
    if (request.method === "POST") {
      try {
        const data = await readJson(request);
        return mcp.fetch(new Request(request.url, { method: request.method, headers: request.headers, body: JSON.stringify(data) }));
      } catch (error) {
        if (error instanceof PlanError) return send(error.message, 413);
        if (error instanceof SyntaxError) return send("Send a valid JSON-RPC request.", 400);
        throw error;
      }
    }
    return mcp.fetch(request);
  }
  if (request.method === "GET") {
    if (path === "/health") return send("Doors Open is up.\n");
    if (path === "/") return send(widget, 200, types.html);
    if (path === "/privacy") return send("Doors Open stores the plan and estimates when you lock a crew sheet. Anyone with the sheet link can read that plan. Sheets are kept in the demo database until its operator retires the database. This service has no account or calendar access. Use non-sensitive details.\n");
    if (path === "/usage") return send("Use Doors Open with sample or non-sensitive event plans. Results depend on the timing and dependencies you supply. Check the crew sheet before using it to run an event. The hackathon deployment is temporary.\n");
    if (path.startsWith("/run/")) {
      const receipt = receipts.find(path.slice(5));
      return receipt ? send(crewSheet(receipt), 200, types.html) : send("Crew sheet unavailable. Check the link.", 404);
    }
  }
  if (request.method === "POST" && path.startsWith("/demo/")) return demoApi(request, path.slice(6));
  return send("That Doors Open route does not exist.", 404);
}

const http = createServer({ requestTimeout: 30_000, headersTimeout: 15_000 }, async (req, res) => {
  try {
    const headers = new Headers();
    for (const [name, value] of Object.entries(req.headers)) {
      if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    }
    // Resolve against the configured server origin, never a caller-supplied Host header.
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
    console.error("HTTP request failed:", error.name);
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end("Doors Open could not finish this request. Retry the same action.");
  }
}).listen(port, "127.0.0.1", () => console.log(`Doors Open listening on ${port}`));

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => http.close(() => receipts.close()));
}
