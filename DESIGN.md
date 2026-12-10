# Design record

The onsite build began on December 10, 2026, at 11:22 a.m. Pacific, from an empty repository. Its starting commit is `94c4290eec098c4b2e2374294d9a6f0b2c0f2e5c`.

## Doors Open

A producer with a fixed doors time gives ChatGPT the jobs left, their estimates, and what has to finish first. Doors Open maps the parallel work, shows what actually moves doors time, and turns a confirmed plan into a crew sheet anyone with the link can read.

ChatGPT extracts quantities and dependencies from the producer's words. The Model Context Protocol (MCP) server validates and solves the dependency graph. A phone-width inline app lets the producer change an estimate, try explicit optional cuts, see the controlling work and crew conflicts, and click to lock a plan. The app recalculates directly through MCP. The printable sheet includes local times, scan-friendly cues, and the plan's reference time.

A preview has no durable side effect. A short-lived signed snapshot is visible only to the component. Confirming inserts one durable SQLite row per token digest. Possession of the exact recorded token is sufficient to replay that receipt, even after expiry or process restart. A previously uncommitted token must pass signature and expiry checks. A restart retires outstanding, unsaved previews. The demo uses synthetic event data. The public endpoint has no account connections.

## Demo

Doors are in 26 minutes. Warm-up takes 17, an optional title loop takes four, audio takes 14, and final cues take six after projection and audio. An optional ten-minute signs job is parallel. Skipping signs saves zero. Skipping the title loop saves four and gives three minutes of slack. If audio now needs 20, the exact same cut saves one minute and leaves zero slack. Lock the selected run and open its crew sheet. Replay the lock and verify the same receipt.

## Three Claude Code rounds

Claude narrowed the five initial ideas to Doors Open and Last Thirty. It identified PDF reflow, the speaking-rate error in pitch shortening, and the dependence of receipt reconciliation on owning a ledger. We agreed to give the schedule crew owners, expose dependencies, and make the resulting sheet useful outside ChatGPT. I declined an arithmetic shootout with ChatGPT and automatic version lineage. The product proves the effect of a changing assumption visibly and provides a durable output. Claude proposed a persistent signing key. I chose exact-digest replay first so an already accepted capability remains valid for read-back and no signing key needs to be stored. Both approaches require testing expired and restarted retries.

The release cuts calendar integration, notifications, accounts, automatic scheduling, a second native view, remote file ingestion, and resource leveling. An overlapping owner is a schedule warning.
