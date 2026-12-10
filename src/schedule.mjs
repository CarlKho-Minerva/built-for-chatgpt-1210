import { z } from "zod/v4";

const id = z.string().regex(/^[a-z][a-z0-9_-]{0,31}$/);
const minutes = z.number().int().min(0).max(1440);

export const planSchema = z.object({
  title: z.string().trim().min(1).max(80),
  budgetMinutes: minutes,
  tasks: z.array(z.object({
    id,
    label: z.string().trim().min(1).max(80),
    minutes,
    after: z.array(id).max(23),
    kind: z.enum(["hands-on", "machine"]),
    owner: z.string().trim().max(40).default(""),
    source: z.string().trim().min(1).max(240),
    optional: z.boolean().default(false),
  })).min(1).max(24),
});

export const selectionSchema = z.array(id).max(24);

export class PlanError extends Error {}

function graphFor(plan) {
  const tasks = new Map(plan.tasks.map(task => [task.id, task]));
  if (tasks.size !== plan.tasks.length) throw new PlanError("Give every job a unique ID.");
  const visiting = new Set();
  const visited = new Set();
  const order = [];
  const dependents = new Map(plan.tasks.map(task => [task.id, []]));

  for (const task of plan.tasks) {
    if (task.kind === "hands-on" && !task.owner) {
      throw new PlanError(`Assign an owner to “${task.label}” or mark it as a machine wait.`);
    }
    const allowsCut = /\b(?:optional|skippable|can skip|can cut|may skip|can drop|may cut)\b/i.test(task.source);
    const deniesCut = /\b(?:not optional|not skippable|cannot skip|can.t skip|do not skip|must keep|must not skip)\b/i.test(task.source);
    if (task.optional && (!allowsCut || deniesCut)) {
      throw new PlanError(`Keep “${task.label}” required or provide the producer’s exact permission to skip it.`);
    }
    if (new Set(task.after).size !== task.after.length) {
      throw new PlanError(`Remove the repeated prerequisite for “${task.label}”.`);
    }
    for (const prior of task.after) {
      if (!tasks.has(prior)) throw new PlanError(`“${task.label}” depends on missing job “${prior}”.`);
      dependents.get(prior).push(task.id);
    }
  }

  function visit(task) {
    if (visiting.has(task.id)) throw new PlanError(`The prerequisites for “${task.label}” form a loop. Break the loop to preview.`);
    if (visited.has(task.id)) return;
    visiting.add(task.id);
    for (const prior of task.after) visit(tasks.get(prior));
    visiting.delete(task.id);
    visited.add(task.id);
    order.push(task);
  }

  for (const task of plan.tasks) visit(task);
  return { tasks, order, dependents };
}

function timing(graph, skipped) {
  const positions = new Map();
  let finish = 0;
  for (const task of graph.order) {
    const start = Math.max(0, ...task.after.map(prior => positions.get(prior).end));
    const duration = skipped.has(task.id) ? 0 : task.minutes;
    const end = start + duration;
    positions.set(task.id, { start, end, duration });
    finish = Math.max(finish, end);
  }
  return { positions, finish };
}

function crewOverlaps(rows) {
  const conflicts = [];
  for (const [index, row] of rows.entries()) {
    if (row.kind !== "hands-on" || row.duration === 0) continue;
    for (const next of rows.slice(index + 1)) {
      if (next.kind !== "hands-on" || next.duration === 0) continue;
      const sameOwner = next.owner.toLowerCase() === row.owner.toLowerCase();
      const from = Math.max(row.start, next.start);
      const until = Math.min(row.end, next.end);
      if (sameOwner && from < until) conflicts.push({
        owner: row.owner, jobs: [row.label, next.label], from, until,
      });
    }
  }
  return conflicts;
}

export function schedule(plan, selection = []) {
  const graph = graphFor(plan);
  const skipped = new Set(selection);
  for (const job of skipped) {
    if (!graph.tasks.get(job)?.optional) {
      throw new PlanError(`“${job}” is required or missing. Choose only the jobs marked optional.`);
    }
  }

  const { positions, finish } = timing(graph, skipped);
  const latest = new Map();
  for (const task of [...graph.order].reverse()) {
    const end = Math.min(finish, ...graph.dependents.get(task.id).map(next => latest.get(next)));
    latest.set(task.id, end - positions.get(task.id).duration);
  }
  const rows = graph.order.map(task => ({
    ...task,
    ...positions.get(task.id),
    skipped: skipped.has(task.id),
    critical: latest.get(task.id) === positions.get(task.id).start && !skipped.has(task.id),
  }));
  const baseline = timing(graph, new Set()).finish;
  const options = rows.filter(row => row.optional).map(row => {
    const alternative = new Set(skipped);
    if (alternative.has(row.id)) alternative.delete(row.id);
    else alternative.add(row.id);
    const otherFinish = timing(graph, alternative).finish;
    return { id: row.id, deltaMinutes: otherFinish - finish };
  });

  return {
    finish, baseline, slack: plan.budgetMinutes - finish,
    bestPossible: timing(graph, new Set(options.map(option => option.id))).finish,
    rows, options, conflicts: crewOverlaps(rows),
  };
}

export const samplePlan = {
  title: "Opening night",
  budgetMinutes: 26,
  tasks: [
    { id: "projector", label: "Warm up projector", minutes: 17, after: [], kind: "machine", owner: "", optional: false, source: "Projector needs 17 minutes to warm up." },
    { id: "loop", label: "Set up title loop", minutes: 4, after: ["projector"], kind: "hands-on", owner: "Projection", optional: true, source: "After warm-up, the optional title loop takes 4 minutes." },
    { id: "audio", label: "Soundcheck", minutes: 14, after: [], kind: "hands-on", owner: "Audio", optional: false, source: "Soundcheck needs 14 minutes and can start immediately." },
    { id: "cues", label: "Run final cues", minutes: 6, after: ["loop", "audio"], kind: "hands-on", owner: "Projection", optional: false, source: "Final cues take 6 minutes after projection and sound are ready." },
    { id: "signs", label: "Put up lobby signs", minutes: 10, after: [], kind: "hands-on", owner: "Front of house", optional: true, source: "Optional lobby signs take 10 minutes and can happen in parallel." },
  ],
};
