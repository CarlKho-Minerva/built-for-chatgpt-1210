# Other Tomorrow

**A market seller can compare two batch sizes in ChatGPT, then ask what happened on the same simulated day in both branches.**

> Talk to the me who baked 40 instead of 30.

Other Tomorrow uses the plan you’ve already been discussing. ChatGPT turns the two choices, demand estimates, sales hours, and traffic pattern into an editable preview. Review it and run 8,192 paired Monte Carlo days. Drag the batch slider to compare the choices against the same seeded stream of buyers. Pick a quiet, typical, or busy day and ask the versions of you inside that run what happened.

[Interactive synthetic demo](https://testing-apollo-freight-lucky.trycloudflare.com/) · [60-second ChatGPT recording](https://testing-apollo-freight-lucky.trycloudflare.com/demo.mp4)

## Try it in ChatGPT

1. Open [Plugins](https://chatgpt.com/plugins). Choose **+** and **Add custom MCP server**.
2. Enter **Other Tomorrow** and `https://testing-apollo-freight-lucky.trycloudflare.com/prism/mcp`. Select **No authentication**, acknowledge the dialog, and choose **Create as a plugin**, then **Connect**.
3. Choose **Try in chat**. Ask for the Saturday bakery example, or give your own non-sensitive plan and ask to compare the two choices.

The example opens an assumption preview before any trials run. The in-chat view shows the median and middle 80% of simulated inventory at each hour. Its dashed lines show both branches of one sampled day. Percentile labels rank that day by shared demand. Opening a day gives three replies about the simulated events. You can inspect the underlying hourly counts. Opening a day also adds its named attachment to the ChatGPT composer, where a follow-up question uses that exact world.

## Model and reliability

The server draws a day-level expected demand from the user’s quiet, typical and busy estimates using a bounded triangular distribution. Hourly counts are Poisson draws with the provided weights. A buyer wants one item and leaves if it’s sold out. Both branches receive identical buyers. The outputs are conditional on the entered assumptions and omit money, mid-day replenishment, and actual forecasts.

An incomplete or inconsistent input leaves the simulation pending with a specific error. The server issues a capability for an exact reviewed model. Opened worlds, questions, replies and keys are stored in SQLite. A three-reply limit is checked in the write transaction. A retry recovers the earlier message and current balance across restarts. An unsupported question uses zero replies. The messages are produced from the sampled trace by the server.

## Run locally

```sh
npm ci
npm run build
npm test
npm start
```

Node.js 24 or later. Open `http://127.0.0.1:48317/` for the browser demo. The remote endpoint uses HTTPS and a loopback-bound Model Context Protocol server. Runtime state stays in `.local/`. See [STATUS.md](STATUS.md) for the demo deployment.

The package is in `other-tomorrow/`. For a checkout deployed at a different address, edit the endpoint in both Model Context Protocol manifests and the matching site URLs before packaging.

```sh
cd other-tomorrow
zip -r ../other-tomorrow.zip .codex-plugin .mcp.json assets skills
```

Built at the December 10, 2026 Built for ChatGPT Hackathon. Codex on GPT-6.2 helped implement the server, simulation, interactive view and tests. Inspired by Ted Chiang’s short story *Anxiety Is the Dizziness of Freedom*. [Exhalation](https://www.penguinrandomhouse.com/books/538034/exhalation-by-ted-chiang/9781101972083/)
