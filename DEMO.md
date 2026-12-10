# Other Tomorrow finalist demo

## Before walking on

Use ChatGPT on the account where Other Tomorrow is connected. Set one tab to the preloaded bakery preview. Set a second tab to the browser demo and keep the recorded video downloaded for an offline fallback.

## The three minutes

**0:00–0:35 · Give the audience the choice.** “I’m working through a pop-up bakery in ChatGPT. I can bake 30 loaves or 40. I’ve already told it when the bakery opens and how busy Saturdays get. Now I want to talk to the person who made the other choice.”

Use this setup prompt once if the thread is empty.

> Fictional plan. Saturday bakery pop-up, with 30 or 40 loaves. Open 9 a.m. to 2 p.m., aim to avoid missing a sale before noon. Expected buyers on quiet, typical and busy days are 26, 42 and 62. Hourly traffic weights are 1, 2, 4, 3 and 1. One loaf per buyer, no restock. Hold this plan for my next question.

Type the prompt that uses the earlier context.

> Talk to the me who baked 40 instead of 30.

**0:35–1:15 · Show the simulation.** Point to the source assumptions, then choose **Simulate both futures**. Read the two percentages for missing a sale before noon. Show the average leftovers too. “Each curve comes from 8,192 Saturdays. Both branches get the same shoppers on each Saturday, so we can isolate the effect of baking more.”

**1:15–2:00 · Meet one Saturday.** Choose **Busy · P90**, then **Open a three-reply conversation** and **Who got the next loaf?** Hold on the two responses. “Buyer 31 walks into both bakeries. One has sold out and the other still has bread. The dashed lines show that exact Saturday, and P90 tells you it was a busy one.” Expand the hourly evidence if the judges want to check it. Repeat the question and show the remaining reply count. Point to the named day attached to the ChatGPT composer. For a free-text follow-up, type “What did we have left at closing in the future I just opened?”

**2:00–3:00 · Edit the choice.** Move the Branch B slider to a different quantity. Show both original and updated missed-sale/leftover outcomes as applicable. “The plugin reuses the same seed when it redraws. The questions use the numerical trace, and the three-reply limit is enforced by SQLite. Codex on GPT-6.2 helped build and test the project onsite.” Finish by returning to the paired trace or the risk/leftovers cards.

## Fallback

The browser demo at `https://testing-apollo-freight-lucky.trycloudflare.com/` runs the same server engine without ChatGPT. It starts from the label-marked synthetic case. If the event Wi‑Fi fails, play the downloaded one-minute recording and say it is a capture of the working ChatGPT flow.
