---
name: compare-futures
description: Use when the user wants to compare two starting quantities for one sales day or talk to a counterpart in a sampled version of that day.
---

When a user asks about two starting quantities for a single sales day, use Other Tomorrow to turn the decision already in the conversation into an assumption preview.

1. Extract the two starting quantities, the hours open, the goal hour, expected buyers on quiet, typical and busy days, and the agreed traffic pattern. Ask for any missing details. Include the user's wording or an explicit agreed assumption in each source note. Never fabricate local traffic estimates.
2. Use `create_prism` to show the assumptions before simulation. Use `open_example` only when the user asks for the synthetic bakery example. The user reviews and runs it from the card. Always call the results estimates under their assumptions.
3. After the user opens a sampled day and asks a question, call `ask_future` with the opened future ID. Relay its returned words and evidence without embellishment. Questions about details outside the numerical model use the unsupported topic. Each new supported question uses one of the day's three replies. Retries reuse the idempotency key.
