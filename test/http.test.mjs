import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

async function start(t) {
  const dir = await mkdtemp(join(tmpdir(), "prism-http-"));
  const cwd = new URL("../", import.meta.url);
  const command = spawn(process.execPath, ["src/server.mjs"], {
    cwd, stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: "0", PUBLIC_ORIGIN: "https://test.invalid", RECEIPTS_DB: join(dir, "http.sqlite") },
  });
  const stopped = once(command, "exit");
  t.after(async () => {
    command.kill();
    await stopped;
    await rm(dir, { recursive: true, force: true });
  });
  let err = "";
  command.stderr.on("data", bytes => { err += bytes; });
  const uri = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error("Server did not report its port.")), 7000);
    command.stdout.on("data", chunk => {
      const match = chunk.toString().match(/Other Tomorrow listening on (\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(`http://127.0.0.1:${match[1]}`);
      }
    });
    command.once("exit", code => {
      clearTimeout(timeout);
      reject(new Error(`Server exited ${code}: ${err}`));
    });
  });
  return uri;
}

test("public video supports polling and exact byte ranges without opening other files", async t => {
  const base = await start(t);
  const bytes = await readFile(new URL("../demo.mp4", import.meta.url));
  const file = await fetch(base + "/demo.mp4", { method: "HEAD" });
  assert.equal(file.status, 200);
  assert.equal(file.headers.get("content-length"), String(bytes.length));
  assert.equal(file.headers.get("accept-ranges"), "bytes");

  const range = await fetch(base + "/demo.mp4", { headers: { range: "bytes=24-31" } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get("content-range"), `bytes 24-31/${bytes.length}`);
  assert.deepEqual(Buffer.from(await range.arrayBuffer()), bytes.subarray(24, 32));

  const invalid = await fetch(base + "/demo.mp4", { headers: { range: "bytes=20-12" } });
  assert.equal(invalid.status, 416);
  assert.equal((await fetch(base + "/package.json")).status, 404);
  assert.equal((await fetch(base + "/demo.mp4", { method: "POST" })).status, 404);
});

test("HTTP rejects unsupported cross-origin requests, invalid JSON and unreviewed simulations", async t => {
  const base = await start(t);
  const request = (path, body, origin = "https://test.invalid") => fetch(base + path, {
    method: "POST", headers: { origin, "content-type": "application/json" }, body,
  });
  assert.equal((await request("/prism/mcp", "{}", "https://unrelated.invalid")).status, 403);
  assert.equal((await request("/prism/mcp", ":bad")).status, 400);
  assert.equal((await request("/prism/mcp", JSON.stringify("a".repeat(70_000)))).status, 413);

  const denied = await request("/demo/run_prism", JSON.stringify({ confirmation: "unreviewed" }));
  const data = await denied.json();
  assert.equal(data.isError, true);
  assert.match(data.content[0].text, /fresh preview/);
  assert.equal((await request("/demo/open_example", "{}", "https://unrelated.invalid")).status, 403);
});
