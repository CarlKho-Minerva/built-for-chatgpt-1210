import { z } from "zod/v4";
import { PrismError } from "./simulation.mjs";

export const topics = ["fork", "goal", "close", "hour", "unsupported"];
export const questionSchema = z.object({
  futureId: z.string().uuid(),
  topic: z.enum(topics),
  hour: z.number().int().min(0).max(23).optional(),
  idempotencyKey: z.string().regex(/^[a-zA-Z0-9_-]{8,80}$/),
});

export function timeOf(hour) {
  if (hour === 24) return "midnight";
  return `${hour % 12 || 12} ${hour < 12 ? "a.m." : "p.m."}`;
}

function hourRange(hour) {
  return `${timeOf(hour)} to ${timeOf(hour + 1)}`;
}

export function questionKey({ topic, hour }) {
  if (topic === "unsupported") {
    throw new PrismError("That detail wasn't simulated. You can ask about the buyer who split the paths, the goal time, closing, or what happened in a specific opening hour.");
  }
  if (topic === "hour" && hour === undefined) throw new PrismError("Name one starting hour inside the market window.");
  return topic === "hour" ? `hour:${hour}` : topic;
}

export function composeReply(snapshot, { topic, hour }) {
  const { model, day } = snapshot;
  let statements;
  let evidence;
  if (topic === "fork") {
    const event = day.divergentBuyer;
    if (event) {
      const outcome = branch => event.servedBy === branch
        ? `I served buyer ${event.ordinal} during the hour starting at ${timeOf(event.hour)}`
        : `I had nothing left for buyer ${event.ordinal} during the hour starting at ${timeOf(event.hour)}`;
      statements = [outcome("A"), outcome("B")];
      evidence = [{ id: `buyer-${event.ordinal}`, ...event }];
    } else {
      statements = ["Every buyer got the same outcome in both branches that day.", "Every buyer got the same outcome in both branches that day."];
      evidence = [{ id: "shared-demand", count: day.totalBuyers, stocks: [day.a.start, day.b.start] }];
    }
  } else if (topic === "goal") {
    const index = model.goalHour - model.openHour;
    const outcome = branch => `By ${timeOf(model.goalHour)}, I had ${branch.remaining[index]} left and had turned away ${branch.missedByGoal} buyers.`;
    statements = [outcome(day.a), outcome(day.b)];
    evidence = [{ id: `goal-${model.goalHour}`, hour: model.goalHour, a: [day.a.remaining[index], day.a.missedByGoal], b: [day.b.remaining[index], day.b.missedByGoal] }];
  } else if (topic === "close") {
    const outcome = branch => `At closing, I'd served ${branch.sold} buyers. I had ${branch.left} left and had turned away ${branch.unserved}.`;
    statements = [outcome(day.a), outcome(day.b)];
    evidence = [{ id: "close-total", hour: model.closeHour, a: [day.a.sold, day.a.left, day.a.unserved], b: [day.b.sold, day.b.left, day.b.unserved] }];
  } else if (topic === "hour") {
    const index = hour - model.openHour;
    if (!Number.isInteger(index) || index < 0 || index >= day.buyers.length) {
      throw new PrismError("That hour is outside the simulated sales window. Choose an hour between opening and closing.");
    }
    const outcome = branch => `From ${hourRange(hour)}, I served ${branch.served[index]} and turned away ${branch.missed[index]} of the ${day.buyers[index]} buyers who arrived.`;
    statements = [outcome(day.a), outcome(day.b)];
    evidence = [{ id: `hour-${hour}`, hour, buyers: day.buyers[index], a: day.a.served[index], b: day.b.served[index] }];
  } else {
    throw new PrismError("That detail wasn't simulated.");
  }
  return {
    futureId: snapshot.id, topic, world: day.index, band: snapshot.band, target: day.target, rank: day.rank,
    a: statements[0], b: statements[1], evidence,
  };
}
