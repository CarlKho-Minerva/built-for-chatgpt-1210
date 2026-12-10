# Other Tomorrow status

December 10, 2026, Pacific time. Other Tomorrow replaced the discarded scheduling prototype. OpenAI Platform accepted the final Other Tomorrow 0.1.2 ZIP as a draft. The compatible package lives in `other-tomorrow/`.

The public Model Context Protocol endpoint is `https://testing-apollo-freight-lucky.trycloudflare.com/prism/mcp`. The same origin serves an interactive, synthetic browser demo. It is reachable over the separately running Cloudflare quick tunnel.

MCP Inspector discovered the tools. The remote protocol verification exercised both resources, a seeded rerun, a valid opened trace, an unsupported question and an idempotent retry. Ten local tests cover domain verification, the simulation, concurrent reply limits, recovery after restart, unsafe origins and video streaming. Plugin Eval scored the local package 100/100.

In real ChatGPT, earlier chat context became the assumption preview. The card ran 8,192 trials, changed the batch through a slider, and attached a selected day to the composer. The follow-up used that exact day’s trace. The reply budget stayed at two after retrying across an application restart. The 60-second captioned ChatGPT recording is at `demo.mp4` and `https://testing-apollo-freight-lucky.trycloudflare.com/demo.mp4`. Carl’s narration can be added when it arrives. The [Cerebral Valley entry](https://cerebralvalley.ai/e/openai-built-for-chatgpt-sf-hackathon/hackathon/36339330-4f7a-4610-8a50-2a9706804502/edit) was submitted as a solo entry. A fresh read verified the 60-second video, plugin draft confirmation, and five project thread IDs. The [GitHub repository](https://github.com/CarlKho-Minerva/built-for-chatgpt-1210) went public at 3:40 PM Pacific. Cerebral Valley’s stored entry returned the public source link, live demo link and video at 3:45 PM Pacific.

## Restart

Run `npm ci` and `npm run build` if dependencies or the widget bundle changed. Restart the application without restarting the tunnel.

```sh
tmux -L carlthreads new-session -d -s hack1210-server -c /Users/carl/CODELocalProjects/built-for-chatgpt-1210 'export PUBLIC_ORIGIN=https://testing-apollo-freight-lucky.trycloudflare.com PORT=48317; exec /usr/bin/caffeinate -i /opt/homebrew/bin/node src/server.mjs >> /Users/carl/.local/state/lifeos/hackathon-1210/logs/tomorrow-server.log 2>&1'
```

The server binds loopback. A deployment with `OPENAI_APPS_CHALLENGE` configured serves the OpenAI Platform domain proof at `/.well-known/openai-apps-challenge`. The live response returned HTTP 200 and matched the configured proof. OpenAI Platform verified the domain and discovered all eight tools. The latest scan retained one naming advisory for the existing `create_prism` action. Its visible title is “Preview an inventory comparison.” The `hack1210-tunnel` session maps the public URL to port 48317. A tunnel restart assigns a new address and requires updating the plugin configuration and its draft. Accepted correspondence is stored in `.local/other-tomorrow.sqlite` and survives an application restart. Unsaved previews have to be reopened after a restart.
