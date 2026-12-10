import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { openReceipts } from "../src/receipts.mjs";
import { samplePlan } from "../src/schedule.mjs";

test("retry survives expiry and key rotation, while an unused token gets a new preview", async t => {
  const dir = await mkdtemp(join(tmpdir(), "doors-open-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "receipts.sqlite");
  let now = 1_000_000;
  const first = openReceipts(file, { now: () => now });
  const { token } = first.preview(samplePlan, ["loop"]);
  const locked = first.lock(token);
  const unused = first.preview(samplePlan).token;
  assert.equal(locked.replay, false);
  assert.equal(locked.receipt.result.finish, 23);
  assert.throws(() => first.lock(token + "x"), /unavailable/);
  now += 31 * 60 * 1000;
  assert.throws(() => first.lock(unused), /expired/);
  assert.equal(first.lock(token).receipt.id, locked.receipt.id);
  first.close();

  const restarted = openReceipts(file, { now: () => now });
  t.after(() => restarted.close());
  assert.throws(() => restarted.lock(unused), /unavailable/);
  const replay = restarted.lock(token);
  assert.equal(replay.replay, true);
  assert.deepEqual(restarted.find(replay.receipt.id), locked.receipt);
});

function lockFromProcess({ file, token, key }) {
  const run = `
    import { openReceipts } from "./src/receipts.mjs";
    let input = "";
    for await (const data of process.stdin) input += data;
    const { file, token, key } = JSON.parse(input);
    const receipts = openReceipts(file, { key: Buffer.from(key, "hex") });
    process.stdout.write(JSON.stringify(receipts.lock(token)));
    receipts.close();
  `;
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ["--input-type=module", "-e", run], {
      cwd: new URL("../", import.meta.url), stdio: ["pipe", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    proc.stdout.on("data", chunk => { out += chunk; });
    proc.stderr.on("data", chunk => { err += chunk; });
    proc.on("error", reject);
    proc.on("close", code => {
      if (code) reject(new Error(err));
      else resolve(JSON.parse(out));
    });
    proc.stdin.end(JSON.stringify({ file, token, key }));
  });
}

test("two independent processes lock the same preview only once", async t => {
  const dir = await mkdtemp(join(tmpdir(), "doors-race-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "receipts.sqlite");
  const key = "48".repeat(32);
  const receipts = openReceipts(file, { key: Buffer.from(key, "hex") });
  const { token } = receipts.preview(samplePlan);
  receipts.close();
  const request = { file, token, key };
  const pair = await Promise.all([lockFromProcess(request), lockFromProcess(request)]);
  assert.equal(pair[0].receipt.id, pair[1].receipt.id);
  assert.deepEqual(pair.map(result => result.replay).sort(), [false, true]);
});
