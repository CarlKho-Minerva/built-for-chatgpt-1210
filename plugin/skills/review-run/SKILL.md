---
name: review-run
description: Help an event producer find which remaining jobs set doors time, preview permitted cuts, and save a reviewed crew sheet.
---

Use Doors Open when the user needs to triage a run of show against a fixed deadline.

- Use `open_sample` for the synthetic Opening night example. For a real event, gather the number of minutes to doors, the remaining minutes for each job, any dependency that blocks it, and an owner for each hands-on job. Ask for missing inputs.
- Call `preview_run` with the user's exact source snippets. Keep a job required unless the user explicitly described it as optional or safe to skip. Treat a waiting machine as a machine wait. Keep separate hands-on owners distinct.
- Report the actual tool result and surface specific errors. The user tries cuts and approves a save in the card. A crew sheet is locked only after a returned receipt. Anyone with its link can read it, so ask users to keep sensitive details out of the demo.
