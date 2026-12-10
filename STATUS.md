# Other Tomorrow status

December 10, 2026, Pacific time. Other Tomorrow replaced the discarded scheduling prototype. The Platform accepted the Other Tomorrow 0.1.0 ZIP as a draft. The compatible package lives in `other-tomorrow/`.

The public Model Context Protocol endpoint is `https://testing-apollo-freight-lucky.trycloudflare.com/prism/mcp`. The same origin serves an interactive, synthetic browser demo. It is reachable over the separately running Cloudflare quick tunnel.

MCP Inspector discovered the tools and loaded their preview. Seven local tests cover seeded repeatability, paired demand, limits, invalid inputs and repeated/concurrent messages. Static Plugin Eval returned 100/100 with no warnings. A real ChatGPT conversation created a preview using an earlier turn's bakery plan. The remaining in-chat simulations, correspondence, extension checks and recording are in progress.

## Restart

Run `npm ci` and `npm run build` if dependencies or the widget bundle changed. Restart the application without restarting the tunnel.

```sh
tmux new-session -d -s hack1210-server -c /Users/carl/CODELocalProjects/built-for-chatgpt-1210 'export PUBLIC_ORIGIN=https://testing-apollo-freight-lucky.trycloudflare.com PORT=48317; exec /usr/bin/caffeinate -i /opt/homebrew/bin/node src/server.mjs >> /Users/carl/.local/state/lifeos/hackathon-1210/logs/tomorrow-server.log 2>&1'
```

The server binds loopback. The `hack1210-tunnel` session maps the public URL to port 48317. A tunnel restart assigns a new address and requires updating the plugin configuration and its draft. Accepted correspondence is stored in `.local/other-tomorrow.sqlite` and survives an application restart. Unsaved previews have to be reopened after a restart.
