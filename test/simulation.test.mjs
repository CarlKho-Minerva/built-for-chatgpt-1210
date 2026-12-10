import assert from "node:assert/strict";
import test from "node:test";
import { sampleModel, simulate } from "../src/simulation.mjs";

test("same seed regenerates the identical ensemble and exact sampled worlds", () => {
  const first = simulate(sampleModel, 18, 1000);
  assert.deepEqual(first, simulate(sampleModel, 18, 1000));
  assert.notDeepEqual(first.worlds, simulate(sampleModel, 19, 1000).worlds);
});

test("both branches see each buyer and conserve inventory", () => {
  const { a, b, worlds } = simulate(sampleModel, 1210);
  assert.ok(a.missBeforeGoal >= b.missBeforeGoal);
  assert.ok(a.leftoverAtClose <= b.leftoverAtClose);
  assert.equal(a.fan[0][1], sampleModel.branchA);
  assert.equal(b.fan[0][1], sampleModel.branchB);
  for (const day of Object.values(worlds)) {
    for (const branch of [day.a, day.b]) {
      assert.equal(branch.sold + branch.left, branch.start);
      assert.equal(branch.sold + branch.unserved, day.totalBuyers);
      branch.served.forEach((sold, i) => assert.equal(sold + branch.missed[i], day.buyers[i]));
    }
  }
  assert.equal(worlds.busy.divergentBuyer.ordinal, sampleModel.branchA + 1);
  assert.equal(worlds.busy.divergentBuyer.servedBy, "B");
});

test("identical decisions agree, and zero demand creates no phantom shoppers", () => {
  const model = {
    ...sampleModel,
    branchA: 31,
    branchB: 31,
    demand: { quiet: 0, typical: 0, busy: 0 },
  };
  const { a, b, worlds } = simulate(model, 1, 256);
  assert.deepEqual(a, b);
  assert.equal(a.meanLeft, 31);
  assert.equal(a.missBeforeGoal, 0);
  assert.equal(worlds.typical.divergentBuyer, null);
  assert.deepEqual(worlds.typical.rank, [0, 100]);
});

test("bad and incomplete assumptions stop before simulation", () => {
  assert.throws(() => simulate({ ...sampleModel, hourlyWeights: [0, 0] }, 3), /traffic weight/);
  assert.throws(() => simulate({ ...sampleModel, demand: { quiet: 10, typical: 8, busy: 12 } }, 3), /increase/);
  assert.throws(() => simulate({ ...sampleModel, demand: undefined }, 3), /Check demand/);
});
