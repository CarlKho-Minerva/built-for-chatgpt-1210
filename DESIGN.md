# Other Tomorrow

The onsite build began on December 10, 2026, at 11:22 a.m. Pacific, from an empty repository. Its starting commit is `94c4290eec098c4b2e2374294d9a6f0b2c0f2e5c`.

A baker already planning a pop-up in ChatGPT asks what happens if they make 40 instead of 30. Other Tomorrow turns the conversation into two runs of the same shop under the same demand. The baker reviews the assumptions, runs thousands of paired Saturdays, then opens a three-reply conversation with the version of them in one simulated Saturday.

## Model

Each simulated day draws a shared expected demand from a bounded triangular distribution. Its low, typical and high values come from the user's estimates. The tool shows exactly what those values mean. Independent Poisson counts around that day's weighted hourly means give within-day variation. Both choices see the same stream of buyers, each requesting one item. Inventory changes one way until close, with fixed starting stock and no restocks. All stochastic inputs use a numeric seed. The app labels the chart and outcome rates as conditional on the inputs.

The result shows the 10th, 50th and 90th percentiles of inventory remaining by hour for each branch. It also gives the share of days with unmet demand before the chosen time, the share with leftover inventory, and average quantities lost or left. A selected whole day comes from sorting actual simulations by demand. Its demand rank is shown, with the same day and buyer sequence in both branches. A traced buyer can be served in one branch and turned away in the other.

## Inside ChatGPT

ChatGPT copies the two options, demand estimates, time window, demand pattern and goal from the conversation. It asks for missing values and provides source notes. The MCP preview runs zero trials. The user can change quantities, demand, hours and the goal before running or rerunning. Running returns both fans and lets the user inspect a quiet, typical or busy day. Opening that future explicitly fixes the exact trace and gives three replies. The server composes each reply from recorded events. The same idempotency key or substantially identical structured question returns the same reply. Unsupported questions consume no slots. The card can place the opened future ID in the conversation so ChatGPT can call the same tool for a natural-language follow-up.

The app stores opened traces and spent replies in SQLite, with random IDs, atomic quota checks and recorded keys. It uses synthetic data in the public demo. It never books, sends a real message or changes how a shop runs. Saving or talking to a future changes only the plugin's own state.

## Demo and tradeoffs

Start with a plan already in chat. Ask about baking 40 instead of 30. Confirm the preview. Compare the two distributions and open one shared busy day. Ask about the first buyer the two paths handled differently. Change one quantity and watch the same seeded futures redraw. Retry a postcard after a server restart and get the same reply and budget.

The first Claude Code exchange led to a scheduling prototype. Carl redirected the project toward true simulation and then chose the alternate-future conversation. In the final grilling round, Claude favored a bakery because the same buyer provides a direct comparison. I took its recommendation to pair demand, make the full distribution visible above any story and write the replies on the server. I chose low, typical and high demand estimates with a bounded triangular distribution in place of assuming users can calibrate two quantiles of a lognormal distribution. The display names the resulting rank by total simulated demand. It uses no frequency claim about real Saturdays.

The cut list is extra scenario types, arbitrary formulas, file ingestion, live forecasts, money, autonomous updates and more than one sales window. The check-in and train models stay out of the build.
