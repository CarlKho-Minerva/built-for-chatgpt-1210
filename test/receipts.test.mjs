import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import test from "node:test";
import { createSeals, openReceipts } from "../src/receipts.mjs";
import { questionKey, composeReply } from "../src/messages.mjs";
import { sampleModel, simulate } from "../src/simulation.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "other-tomorrow-"));
  const file = join(dir, "tomorrow.sqlite");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const store = openReceipts(file);
  const day = simulate(sampleModel, 1210).worlds.busy;
  const snapshot = { model: sampleModel, band: "busy", day };
  const { id } = store.open("accepted-proof", "busy", () => snapshot);
  return { file, store, id, snapshot };
}

function ask(store, id, key, topic, hour) {
  return store.ask(id, key, questionKey({ topic, hour }), snapshot => composeReply(snapshot, { topic, hour }));
}

test("only the three accepted questions spend replies; replay does not, even after restart", t => {
  const { store, file, id } = fixture(t);
  const response = ask(store, id, "fork1234", "fork");
  assert.match(response.a, /nothing left for buyer 31/);
  assert.match(response.b, /served buyer 31/);
  assert.equal(response.remaining, 2);
  assert.throws(() => ask(store, id, "fork1234", "close"), /belongs/);
  assert.throws(() => ask(store, id, "outside13", "hour", 7), /outside/);
  assert.throws(() => ask(store, id, "happy183", "unsupported"), /wasn't simulated/);
  assert.equal(store.find(id).remaining, 2);
  assert.equal(ask(store, id, "goal1234", "goal").remaining, 1);
  assert.equal(ask(store, id, "close123", "close").remaining, 0);
  assert.throws(() => ask(store, id, "seventh1", "hour", 10), /used all/);
  store.close();

  const restarted = openReceipts(file);
  t.after(() => restarted.close());
  assert.equal(restarted.open("accepted-proof", "busy", () => assert.fail("retried open should find its receipt")).id, id);
  const recovered = ask(restarted, id, "fork1234", "fork");
  assert.equal(recovered.b, response.b);
  assert.deepEqual(recovered.evidence, response.evidence);
  assert.equal(recovered.remaining, 0);
  assert.equal(recovered.replay, true);
  assert.equal(ask(restarted, id, "fork-another-key", "fork").remaining, 0);
});

function askInProcess(file, id) {
  const program = `
    import { openReceipts } from "./src/receipts.mjs";
    import { composeReply } from "./src/messages.mjs";
    const store = openReceipts(process.argv[1]);
    const result = store.ask(process.argv[2], "same-request-k", "fork", snapshot => composeReply(snapshot, { topic: "fork" }));
    console.log(JSON.stringify(result));
    store.close();
  `;
  return new Promise((resolve, reject) => {
    const run = spawn(process.execPath, ["--input-type=module", "-e", program, file, id], {
      cwd: new URL("../", import.meta.url), stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    run.stdout.on("data", text => { out += text; });
    run.stderr.on("data", text => { err += text; });
    run.on("error", reject);
    run.on("close", code => {
      if (code) reject(new Error(err));
      else resolve(JSON.parse(out));
    });
  });
}

test("two independent calls racing with the same key spend one reply", async t => {
  const { store, file, id } = fixture(t);
  t.after(() => store.close());
  const replies = await Promise.all([askInProcess(file, id), askInProcess(file, id)]);
  assert.deepEqual(replies.map(reply => reply.replay).sort(), [false, true]);
  assert.equal(replies[0].b, replies[1].b);
  assert.equal(store.find(id).remaining, 2);
});

test("only live, exact, typed previews can start a fresh action", () => {
  let now = Date.now();
  const seals = createSeals({ now: () => now });
  const token = seals.issue("preview", { seed: 82 });
  assert.deepEqual(seals.verify(token, "preview"), { seed: 82 });
  assert.throws(() => seals.verify(token, "open"), /unavailable/);
  assert.throws(() => seals.verify(token + "x", "preview"), /unavailable/);
  now += 91 * 60 * 1000;
  assert.throws(() => seals.verify(token, "preview"), /unavailable/);
});
