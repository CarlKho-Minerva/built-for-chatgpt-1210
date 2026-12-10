# Other Tomorrow hackathon entry

## Team name

Other Tomorrow

## Team members

Carl Vincent Kho. Solo. The submission form already lists the account holder.

## Project description

Other Tomorrow helps market bakers decide how much to bake before knowing shopper demand, weighing the risk of missing sales against the cost in unsold loaves.

In the fictional bakery demo, baking 40 instead of 30 loaves brings the simulated chance of missing a sale before noon down from 33% to 4%, with average leftovers rising from 0.3 to 2.4 loaves. Pick a busy Saturday and ask either version of yourself about it. Buyer 31 arrives in both branches. The 40-loaf batch still has bread.

Interactive demo
https://testing-apollo-freight-lucky.trycloudflare.com/

## Plugin and tool features

ChatGPT makes an editable preview of the plan you've discussed. Once you've reviewed it, the plugin runs 8,192 paired simulations with the same buyers. Moving the in-chat batch slider reruns the model with the same seed. Opening a day attaches its exact trace to the ChatGPT composer so follow-up questions use what happened that day.

Model Context Protocol tools check assumptions before running. SQLite returns the original answer to duplicate questions without using another reply, even after a restart. Unsupported questions cost no replies. Codex on GPT-6.2 helped implement and test the simulation, ChatGPT tools, and interactive view onsite.

## Video upload

Cerebral Valley saved the captioned 60-second demo. The submitted video and this repository’s `demo.mp4` use the same recording and captions.

## Platform plugin draft

The entry confirms the ZIP upload. OpenAI Platform accepted Other Tomorrow 0.1.2 as a draft in the Personal organization.

## Codex and ChatGPT thread IDs

- Codex `01a26167-b38b-7960-b892-3ea6da146f1d`
- ChatGPT context and correspondence test `6b1b06b7-cb08-83e8-8b4b-e9348f6b24b8`
- ChatGPT demo recording `6b1b08e3-c978-83e8-a864-6ce7f82ab64b`
- ChatGPT native context verification `6b1b0ca0-29e4-83e8-afe9-6137790a8cb2`
- Additional Codex thread recorded on the saved entry `01a2623a-8186-7d93-91d7-454e9265c082`
- Codex submission and verification `01a2623a-8186-7d93-91d7-454e9265c082`

## Specialty categories

Best Use of MCP Spec and Best Plugin Extension. The native composer attachment labels the specific sampled future and lets a follow-up question use it directly.

## New capabilities

A user-approved way to keep a selected tool result available to a future conversation would help users compare outcomes over time.

## Blockers or frustrations

Show the latest tool scan and source for each finding so builders can diagnose discovery failures directly from the draft.

## Other feedback

A separate read-back for what the judging form received would make quick submissions easier to verify.
