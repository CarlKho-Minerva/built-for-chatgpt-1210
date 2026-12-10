import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { PrismError } from "./simulation.mjs";

export const MESSAGE_LIMIT = 3;
const TTL = 90 * 60 * 1000;
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const BASE64 = /^[A-Za-z0-9_-]+$/;

export function createSeals({ now = Date.now, key = randomBytes(32) } = {}) {
  const signature = payload => createHmac("sha256", key).update(payload).digest();
  return {
    issue(kind, data) {
      const payload = Buffer.from(JSON.stringify({ kind, data, expiresAt: now() + TTL, nonce: randomUUID() })).toString("base64url");
      return `${payload}.${signature(payload).toString("base64url")}`;
    },
    verify(seal, kind) {
      const [payload, supplied, extra] = seal.split(".");
      const fail = () => new PrismError("This preview is unavailable. Start a fresh preview and review its assumptions.");
      if (extra !== undefined || !BASE64.test(payload) || !supplied || !BASE64.test(supplied)) throw fail();
      const signed = Buffer.from(supplied, "base64url");
      const expected = signature(payload);
      if (signed.length !== expected.length || signed.toString("base64url") !== supplied || !timingSafeEqual(signed, expected)) {
        throw fail();
      }
      const decoded = JSON.parse(Buffer.from(payload, "base64url"));
      if (decoded.kind !== kind || now() >= decoded.expiresAt) throw fail();
      return decoded.data;
    },
  };
}

export function openReceipts(filename) {
  const db = new DatabaseSync(filename, { timeout: 5000 });
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS futures (
      id TEXT PRIMARY KEY,
      claim TEXT UNIQUE NOT NULL,
      snapshot TEXT NOT NULL,
      exchanges TEXT DEFAULT '[]' NOT NULL
    );
  `);
  const byClaim = db.prepare("SELECT id, snapshot, exchanges FROM futures WHERE claim = ?");
  const byId = db.prepare("SELECT id, snapshot, exchanges FROM futures WHERE id = ?");
  const insert = db.prepare("INSERT INTO futures (id, claim, snapshot) VALUES (?, ?, ?) ON CONFLICT (claim) DO NOTHING");
  const update = db.prepare("UPDATE futures SET exchanges = ? WHERE id = ?");

  function detail(row) {
    const exchanges = JSON.parse(row.exchanges);
    return {
      id: row.id, ...JSON.parse(row.snapshot), remaining: MESSAGE_LIMIT - exchanges.length,
      replies: exchanges.map(({ question, reply }) => ({ question, reply })),
    };
  }

  return {
    open(seal, choice, resolve) {
      const claim = createHash("sha256").update(seal).update("\0").update(choice).digest("hex");
      const previous = byClaim.get(claim);
      // Possession of an accepted capability can recover the row even when its signing key is gone.
      if (previous) return detail(previous);
      insert.run(randomUUID(), claim, JSON.stringify(resolve()));
      return detail(byClaim.get(claim));
    },

    find(id) {
      const row = ID.test(id) && byId.get(id);
      return row ? detail(row) : null;
    },

    ask(id, key, question, compose) {
      if (!ID.test(id)) throw new PrismError("Open one simulated day before asking it a question.");
      db.exec("BEGIN IMMEDIATE");
      try {
        const row = byId.get(id);
        if (!row) throw new PrismError("This future is unavailable. Open a simulated day from the chart.");
        const exchanges = JSON.parse(row.exchanges);
        const sameKey = exchanges.find(exchange => exchange.keys.includes(key));
        if (sameKey && sameKey.question !== question) {
          throw new PrismError("That request key belongs to a different question. Use a new key for this question.");
        }
        const existing = sameKey || exchanges.find(exchange => exchange.question === question);
        let result;
        if (existing) {
          if (!sameKey) {
            if (existing.keys.length >= 32) throw new PrismError("Use the original request key to reread this reply.");
            existing.keys.push(key);
            update.run(JSON.stringify(exchanges), id);
          }
          result = { ...existing.reply, remaining: MESSAGE_LIMIT - exchanges.length, replay: true };
        } else {
          if (exchanges.length >= MESSAGE_LIMIT) {
            throw new PrismError("This future has used all three replies. You can reread its answers or open another simulated day.");
          }
          const reply = compose(detail(row));
          exchanges.push({ keys: [key], question, reply });
          update.run(JSON.stringify(exchanges), id);
          result = { ...reply, remaining: MESSAGE_LIMIT - exchanges.length, replay: false };
        }
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },

    close() { db.close(); },
  };
}
