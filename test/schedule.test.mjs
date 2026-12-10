import test from "node:test";
import assert from "node:assert/strict";
import { samplePlan, schedule } from "../src/schedule.mjs";

test("the demo cut saves four minutes, then one after the parallel audio branch slips", () => {
  const initial = schedule(samplePlan);
  assert.equal(initial.finish, 27);
  assert.deepEqual(initial.options, [{ id: "loop", deltaMinutes: -4 }, { id: "signs", deltaMinutes: 0 }]);
  assert.equal(schedule(samplePlan, ["loop"]).slack, 3);

  const changed = structuredClone(samplePlan);
  changed.tasks.find(task => task.id === "audio").minutes = 20;
  const updated = schedule(changed, ["loop"]);
  assert.equal(updated.slack, 0);
  assert.equal(updated.options[0].deltaMinutes, 1);
  assert.deepEqual(updated.rows.filter(row => row.critical).map(row => row.id), ["audio", "cues"]);
});

test("ties include both paths, even if both paths must be shortened to get a gain", () => {
  const tied = structuredClone(samplePlan);
  tied.tasks.find(task => task.id === "audio").minutes = 21;
  assert.equal(schedule(tied).options[0].deltaMinutes, 0);
  assert.deepEqual(schedule(tied).rows.filter(row => row.critical).map(row => row.id), ["projector", "loop", "audio", "cues"]);
});

test("rejects required cuts, missing dependencies, cycles, and unsupported optional claims", () => {
  assert.throws(() => schedule(samplePlan, ["audio"]), /required/);
  for (const [prerequisite, message] of [["outside", /missing/], ["cues", /loop/]]) {
    const bad = structuredClone(samplePlan);
    bad.tasks[0].after = [prerequisite];
    assert.throws(() => schedule(bad), message);
  }
  const noConsent = structuredClone(samplePlan);
  noConsent.tasks[2].optional = true;
  assert.throws(() => schedule(noConsent), /permission/);
  noConsent.tasks[2].source = "Audio is not optional.";
  assert.throws(() => schedule(noConsent), /permission/);
});

test("reports simultaneous hands-on work for the same owner, excluding machine waits", () => {
  const changed = structuredClone(samplePlan);
  changed.tasks.find(task => task.id === "signs").owner = "audio";
  const [conflict] = schedule(changed).conflicts;
  assert.deepEqual(conflict, { owner: "Audio", jobs: ["Soundcheck", "Put up lobby signs"], from: 0, until: 10 });
  assert.equal(schedule(changed, ["signs"]).conflicts.length, 0);
});
