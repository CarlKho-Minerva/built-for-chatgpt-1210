# Other Tomorrow hackathon entry

## Team name

Other Tomorrow

## Team members

Carl Vincent Kho. Solo. The submission form already lists the account holder.

## Project description

A market seller can compare two batch sizes in ChatGPT, then ask what happened on the same simulated day in both branches.

Tell ChatGPT the plans you’re weighing, then ask to talk to the version of you who chose the other one. Other Tomorrow uses the earlier conversation to show an editable model before running 8,192 paired simulated days. Both decisions see the same buyers on every draw. You can see the chances of missing a sale and going home with leftovers, change a batch size, or talk to a version of you in an explicitly labeled quiet, typical, or busy run. The two replies about buyer 31 come from the same recorded trace.

Live demo: https://testing-apollo-freight-lucky.trycloudflare.com/
Public source at submission: https://github.com/CarlKho-Minerva/built-for-chatgpt-1210

## Plugin and tool features

The Model Context Protocol (MCP) server turns the chat’s assumptions into a preview, then runs seeded Monte Carlo trials after review. The interactive view shows each branch’s distribution and the selected whole-day trace. The batch control reruns the model using the same seed. Opening a day attaches its named trace to the ChatGPT composer for a question in the same conversation, and gives a three-reply budget. An atomic SQLite transaction uses the idempotency key to recover a prior reply on retry, including after an application restart. Every reply names its evidence and uses only simulated events.

Codex on GPT-6.2 helped implement the server, numerical model, interactive view and tests at the hackathon.

## Video upload

Upload `demo.mp4` from this repository. The field accepts an MP4 file up to 200 MB.

## Platform plugin draft

Check the confirmation. OpenAI Platform accepted Other Tomorrow as a draft in the Personal organization.

## Codex and ChatGPT thread IDs

- Codex `01a26167-b38b-7960-b892-3ea6da146f1d`
- ChatGPT context and correspondence test `6b1b06b7-cb08-83e8-8b4b-e9348f6b24b8`
- ChatGPT demo recording `6b1b08e3-c978-83e8-a864-6ce7f82ab64b`
- ChatGPT native context verification `6b1b0ca0-29e4-83e8-afe9-6137790a8cb2`

## Specialty categories

Best Use of MCP Spec and Best Plugin Extension. The native composer attachment labels the specific sampled future and lets a follow-up question use it directly.

## New capabilities

A user-approved way to keep a selected tool result available to a future conversation would help users compare outcomes over time.

## Blockers or frustrations

Show the latest tool scan and source for each finding so builders can diagnose discovery failures directly from the draft.

## Other feedback

A separate read-back for what the judging form received would make quick submissions easier to verify.
