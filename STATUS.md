# Other Tomorrow status

December 10, 2026, Pacific time. Other Tomorrow replaced the discarded scheduling prototype. OpenAI Platform accepted the final Other Tomorrow 0.1.2 ZIP as a draft. The compatible package lives in `other-tomorrow/`.

The public Model Context Protocol endpoint is `https://testing-apollo-freight-lucky.trycloudflare.com/prism/mcp`. The same origin serves an interactive, synthetic browser demo. It is reachable over the separately running Cloudflare quick tunnel.

MCP Inspector discovered the tools. The remote protocol verification exercised both resources, a seeded rerun, a valid opened trace, an unsupported question and an idempotent retry. Nine local tests cover the simulation, concurrent reply limits, recovery after restart, unsafe origins and video streaming. Plugin Eval scored the local package 100/100.

In real ChatGPT, earlier chat context became the assumption preview. The card ran 8,192 trials, changed the batch through a slider, and attached a selected day to the composer. The follow-up used that exact day’s trace. The reply budget stayed at two after retrying across an application restart. The 60-second captioned ChatGPT recording is at `demo.mp4` and `https://testing-apollo-freight-lucky.trycloudflare.com/demo.mp4`. Carl’s narration can be added when it arrives. The solo entry fields have been filled and read back in Cerebral Valley. The video upload and final submission are scheduled for the event’s requested window.

## Restart

Run `npm ci` and `npm run build` if dependencies or the widget bundle changed. Restart the application without restarting the tunnel.

```sh
tmux new-session -d -s hack1210-server -c /Users/carl/CODELocalProjects/built-for-chatgpt-1210 'export PUBLIC_ORIGIN=https://testing-apollo-freight-lucky.trycloudflare.com PORT=48317; exec /usr/bin/caffeinate -i /opt/homebrew/bin/node src/server.mjs >> /Users/carl/.local/state/lifeos/hackathon-1210/logs/tomorrow-server.log 2>&1'
```

The server binds loopback. The `hack1210-tunnel` session maps the public URL to port 48317. A tunnel restart assigns a new address and requires updating the plugin configuration and its draft. Accepted correspondence is stored in `.local/other-tomorrow.sqlite` and survives an application restart. Unsaved previews have to be reopened after a restart.
