import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { PlanError, schedule } from "./schedule.mjs";

const TTL = 30 * 60 * 1000;
const ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;

export function openReceipts(filename, { now = Date.now, key = randomBytes(32) } = {}) {
  const db = new DatabaseSync(filename, { timeout: 5000 });
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS receipts (
      token_digest TEXT PRIMARY KEY,
      id TEXT UNIQUE NOT NULL,
      snapshot TEXT NOT NULL,
      saved_at INTEGER NOT NULL
    );
  `);
  const byDigest = db.prepare("SELECT id, snapshot, saved_at FROM receipts WHERE token_digest = ?");
  const byId = db.prepare("SELECT id, snapshot, saved_at FROM receipts WHERE id = ?");
  const insert = db.prepare(`
    INSERT INTO receipts (token_digest, id, snapshot, saved_at)
    VALUES (?, ?, ?, ?) ON CONFLICT (token_digest) DO NOTHING
  `);
  const signature = payload => createHmac("sha256", key).update(payload).digest();
  function unpack(row) {
    return { id: row.id, savedAt: row.saved_at, ...JSON.parse(row.snapshot) };
  }

  return {
    preview(plan, skipped = [], referenceTime = now()) {
      const result = schedule(plan, skipped);
      const preview = { plan, skipped, result, referenceTime };
      const payload = Buffer.from(JSON.stringify({
        plan, skipped, referenceTime, expiresAt: now() + TTL, nonce: randomUUID(),
      })).toString("base64url");
      return { preview, token: `${payload}.${signature(payload).toString("base64url")}` };
    },

    lock(token) {
      const digest = createHash("sha256").update(token).digest("hex");
      // An accepted token is a capability for its own receipt, even after the signing key rotates.
      const existing = byDigest.get(digest);
      if (existing) return { receipt: unpack(existing), replay: true };
      const [payload, supplied, extra] = token.split(".");
      const signed = supplied && Buffer.from(supplied, "base64url");
      const expected = signature(payload);
      if (extra !== undefined || !signed || signed.length !== expected.length || !timingSafeEqual(signed, expected)) {
        throw new PlanError("This preview is unavailable. Refresh the preview and check the plan before locking.");
      }
      const { plan, skipped, referenceTime, expiresAt } = JSON.parse(Buffer.from(payload, "base64url"));
      if (now() >= expiresAt) throw new PlanError("This preview expired. Refresh it and check the plan before locking.");
      const result = schedule(plan, skipped);
      if (result.conflicts.length) {
        throw new PlanError("Resolve the overlapping crew jobs in the preview before locking.");
      }
      const snapshot = { plan, skipped, referenceTime, result };
      const { changes } = insert.run(digest, randomUUID(), JSON.stringify(snapshot), now());
      return { receipt: unpack(byDigest.get(digest)), replay: changes === 0 };
    },

    find(id) {
      const row = ID.test(id) && byId.get(id);
      return row ? unpack(row) : null;
    },

    close() { db.close(); },
  };
}
