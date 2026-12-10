import { z } from "zod/v4";

export const RUNS = 8192;
export const MAX_STOCK = 240;
const MAX_DEMAND = 480;
const count = z.number().int().min(0).max(MAX_STOCK);
const hour = z.number().int().min(0).max(24);
const estimate = z.number().int().min(0).max(MAX_DEMAND);
const note = z.string().trim().min(1).max(220);
export const dayKinds = ["quiet", "typical", "busy"];
export const seedSchema = z.number().int().min(0).max(0xffff_ffff);
export class PrismError extends Error {}

export const modelSchema = z.object({
  decision: z.string().trim().min(1).max(100),
  item: z.string().trim().min(1).max(40),
  branchA: count,
  branchB: count,
  openHour: hour,
  closeHour: hour,
  goalHour: hour,
  demand: z.object({ quiet: estimate, typical: estimate, busy: estimate }),
  hourlyWeights: z.array(z.number().int().min(0).max(100)).min(1).max(12),
  sources: z.object({ batches: note, demand: note, hours: note, traffic: note }),
});

export const sampleModel = {
  decision: "Saturday at the bakery",
  item: "loaves",
  branchA: 30,
  branchB: 40,
  openHour: 9,
  closeHour: 14,
  goalHour: 12,
  demand: { quiet: 26, typical: 42, busy: 62 },
  hourlyWeights: [1, 2, 4, 3, 1],
  sources: {
    batches: "Synthetic example: compare baking 30 or 40 loaves.",
    demand: "Synthetic example: expect 26 buyers on a quiet day, 42 on a typical one and 62 on a busy one.",
    hours: "Synthetic example: open 9 a.m. to 2 p.m. and compare missed sales before noon.",
    traffic: "Synthetic example: the strongest demand is right before and after noon, with weights 1, 2, 4, 3, 1.",
  },
};

export function validateModel(input) {
  const parsed = modelSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new PrismError(`Check ${issue.path.join(".") || "the input"} and enter a supported value. ${issue.message}`);
  }
  const model = parsed.data;
  const { openHour, closeHour, goalHour, demand, hourlyWeights } = model;
  const hours = closeHour - openHour;
  if (hours < 1 || hours > 12) throw new PrismError("Choose a same-day sales window from 1 to 12 whole hours.");
  if (goalHour <= openHour || goalHour > closeHour) {
    throw new PrismError("Choose a goal time after opening and no later than closing.");
  }
  if (hourlyWeights.length !== hours || !hourlyWeights.some(weight => weight > 0)) {
    throw new PrismError("Enter one traffic weight per opening hour, with at least one weight above zero.");
  }
  if (demand.quiet > demand.typical || demand.typical > demand.busy) {
    throw new PrismError("Demand has to increase from quiet to typical to busy. Equal values are allowed.");
  }
  return model;
}

// A 32-bit seeded generator. Starting each draw at a derived seed allows exact random access.
function rng(seed, index) {
  let state = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ value >>> 15, value | 1);
    value ^= value + Math.imul(value ^ value >>> 7, value | 61);
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function triangular(low, mode, high, draw) {
  if (low === high) return low;
  const fraction = (mode - low) / (high - low);
  return draw < fraction
    ? low + Math.sqrt(draw * (high - low) * (mode - low))
    : high - Math.sqrt((1 - draw) * (high - low) * (high - mode));
}

function poisson(lambda, draw) {
  if (lambda === 0) return 0;
  // The sum of independent Poisson counts is Poisson. Splitting bounds the product loop.
  const pieces = Math.ceil(lambda / 24);
  const cutoff = Math.exp(-lambda / pieces);
  let total = 0;
  for (let part = 0; part < pieces; part++) {
    let product = draw();
    while (product > cutoff) {
      total++;
      product *= draw();
    }
  }
  return total;
}

function prepare(input) {
  const model = validateModel(input);
  const totalWeight = model.hourlyWeights.reduce((sum, weight) => sum + weight, 0);
  return {
    model,
    weights: model.hourlyWeights.map(weight => weight / totalWeight),
    goalIndex: model.goalHour - model.openHour,
  };
}

function buyersFor(prepared, seed, index) {
  const draw = rng(seed, index);
  const { quiet, typical, busy } = prepared.model.demand;
  const mean = triangular(quiet, typical, busy, draw());
  return prepared.weights.map(weight => poisson(mean * weight, draw));
}

function branchFor(stock, buyers, goalIndex) {
  let left = stock;
  let unserved = 0;
  let missedByGoal = 0;
  const remaining = [stock];
  const served = [];
  const missed = [];
  for (let index = 0; index < buyers.length; index++) {
    const sold = Math.min(left, buyers[index]);
    const lost = buyers[index] - sold;
    left -= sold;
    unserved += lost;
    if (index < goalIndex) missedByGoal += lost;
    remaining.push(left);
    served.push(sold);
    missed.push(lost);
  }
  return { start: stock, sold: stock - left, left, unserved, missedByGoal, remaining, served, missed };
}

function totalOf(values) {
  return values.reduce((sum, count) => sum + count, 0);
}

function world(prepared, seed, index, buyers) {
  const { model, goalIndex } = prepared;
  const a = branchFor(model.branchA, buyers, goalIndex);
  const b = branchFor(model.branchB, buyers, goalIndex);
  const ordinal = Math.min(model.branchA, model.branchB) + 1;
  let divergentBuyer = null;
  let seen = 0;
  for (const [index, buyersThisHour] of buyers.entries()) {
    seen += buyersThisHour;
    if (seen >= ordinal && model.branchA !== model.branchB) {
      divergentBuyer = { ordinal, hour: model.openHour + index, servedBy: a.start > b.start ? "A" : "B" };
      break;
    }
  }
  return { index, seed, buyers, totalBuyers: totalOf(buyers), a, b, divergentBuyer };
}

function accumulator(hours) {
  return {
    histogram: Array.from({ length: hours + 1 }, () => new Uint32Array(MAX_STOCK + 1)),
    missedByGoal: 0,
    leftAtClose: 0,
    totalMissed: 0,
    totalLeft: 0,
  };
}

function accumulate(acc, branch) {
  for (const [slot, left] of branch.remaining.entries()) acc.histogram[slot][left]++;
  if (branch.missedByGoal > 0) acc.missedByGoal++;
  if (branch.left > 0) acc.leftAtClose++;
  acc.totalMissed += branch.unserved;
  acc.totalLeft += branch.left;
}

function percentile(histogram, at, trials) {
  const rank = Math.ceil(at * trials);
  let count = 0;
  for (let value = 0; value < histogram.length; value++) {
    count += histogram[value];
    if (count >= rank) return value;
  }
  throw new Error("Distribution is incomplete.");
}

function summary(acc, trials) {
  return {
    fan: acc.histogram.map(slot => [10, 50, 90].map(p => percentile(slot, p / 100, trials))),
    missBeforeGoal: acc.missedByGoal / trials,
    leftoverAtClose: acc.leftAtClose / trials,
    meanMissed: acc.totalMissed / trials,
    meanLeft: acc.totalLeft / trials,
  };
}

export function simulate(input, seed, trials = RUNS) {
  const prepared = prepare(input);
  const { model } = prepared;
  seedSchema.parse(seed);
  if (!Number.isInteger(trials) || trials < 1 || trials > RUNS) throw new RangeError("Invalid trial count.");

  const a = accumulator(prepared.weights.length);
  const b = accumulator(prepared.weights.length);
  const population = [];
  for (let index = 0; index < trials; index++) {
    const buyers = buyersFor(prepared, seed, index);
    const branchA = branchFor(model.branchA, buyers, prepared.goalIndex);
    const branchB = branchFor(model.branchB, buyers, prepared.goalIndex);
    accumulate(a, branchA);
    accumulate(b, branchB);
    population.push({ index, total: totalOf(buyers) });
  }
  population.sort((left, right) => left.total - right.total || left.index - right.index);
  const worlds = Object.fromEntries(dayKinds.map((kind, kindIndex) => {
    const target = [10, 50, 90][kindIndex];
    const at = Math.ceil(target / 100 * trials) - 1;
    const { index, total } = population[at];
    let low = at;
    let high = at;
    while (population[low - 1]?.total === total) low--;
    while (population[high + 1]?.total === total) high++;
    const sample = world(prepared, seed, index, buyersFor(prepared, seed, index));
    return [kind, { ...sample, target, rank: [100 * low / trials, 100 * (high + 1) / trials] }];
  }));
  return { trials, seed, a: summary(a, trials), b: summary(b, trials), worlds };
}
