# PK Pet

Design draft · 15 December 2026 · proposed route `/pk-pet/` · [Implementation spec and assignments](PK-PET-SPEC.md)

Hatch a strange little creature and see how far you can raise it before it moves on. Your hits give it the energy to evolve. The things you do together shape what it becomes. The long-term goal is to discover what lies beyond its adult form.

**The bet** is that wanting to see this particular creature grow might change how people play and how often they hit. The game should be worth coming back to even if accuracy stays at chance.

## A visit on day six

Moth has been dragging a blanket to the window every evening. You’ve played mostly Seedpods together. Tonight two little bumps are moving under the fur on his back. He's one hit away from evolving.

You open the window. Moth climbs onto the sill. Two seedpods sway outside. You pick the one you think will open. It stays shut. Moth leans out a little farther.

You try a different game. You choose the left side of the sill and hold to call a firefly there. It lands on the left. A second joins it on your next try. Moth unfolds a pair of enormous, ridiculous ears, and for the first time you can hear what he's been listening to outside.

Tomorrow there's a new game at the window.

## The daily rhythm

- **Hatch once per life.** Roll a silhouette, markings and a small habit. Name the pet. Give it a familiar place in the room. Keep its possible adult forms hidden.
- **Drop in whenever.** Pet it, rearrange the room, or see what it's been collecting. Remember one interaction for the next visit. A pet might fall asleep clutching yesterday's gift.
- **Catch a ritual.** Choose a convenient two-hour local window for a daily event. For example, at dusk it brings you a lantern. Showing up earns a keepsake and reveals a clue about its next form. Missing the window costs nothing. Let players change the time.
- **Train in short bursts.** Start with 15 draws in bouts of up to five per local day, shared across games. Split them across visits or play them together. Keep Firefly holds to one second. A scheduled ritual can reskin a bout without adding extra draws. Save after each draw and resume mid-bout.
- **See what changed.** Show a physical sign of growth or fading after play. Let the pet keep doing things when the day's training is done. Time away never drains energy.

## Three ways to raise a pet

| Activity | What the player does | What counts as a hit |
| --- | --- | --- |
| Seedpods · prediction | Pick which of two pods will bloom. Then watch one open. | The chosen pod opens. |
| Firefly · influence | Pick a perch, then hold to call a light toward it. Offer a tap alternative. | The light lands on the chosen perch. |
| Night watch · timed check-in | During the ritual, predict which side of the sky the pet will look toward when the bell rings. | The pet turns to the predicted side. |

Each scored action locks the choice before generating one fresh fair bit with local Web Crypto. For Firefly, draw when the hold completes. Cancelling before completion produces no draw. Save the result before the reveal so refreshing cannot reroll it. Visiting at the right time is ordinary care and never counts as a hit.

Prediction and influence describe the player's intention. These games alone cannot tell us which mechanism, if any, explains a result.

## Growth, powers and moving on

Playtest default after the [balance simulation](#balance-simulation).

- Hatch at **10 energy**. A hit adds one and a miss subtracts one. Show the current energy and both thresholds. Resolve boundaries immediately, even mid-bout.
- At **16**, evolve from hatchling to juvenile, juvenile to adult, or adult to transcendent. Reset energy to 10 after each nonfinal evolution. Keep unused daily draws available.
- **Care adds detail. Energy triggers evolution. Activities shape the first form.** Every ten completed draws across a life add a visible detail, such as freckles, even on a losing streak. Keep details on the final portrait. At the first evolution, count completed draws by activity for this stage. More Seedpods grows listening ears, more Firefly grows luminous wings. Night watch counts toward ears. Break ties with a trait fixed at hatch. Hint at the leading branch through the pet's appearance.
- **Powers change play.** Adults keep their juvenile trait and gain a larger version of it. Ears unlock an audio guessing game with visual cues. Wings open a rooftop habitat. Neither changes draw odds. Later stages can build on those branches.
- At **0**, the pet moves on. Give it a farewell scene and leave a memento in the room. At transcendence, reveal the final form and let the player visit it in the bestiary. Both endings preserve its portrait, name, milestones and complete record.
- Offer another egg after either ending. An evolution continues the current bout. An ending closes the bout immediately. Count actual draws toward the daily limit, allowing a final short bout. The new pet inherits the room and the remainder of today's training allowance. Starting over never clears earlier results.

## Balance simulation

Run `node scripts/pet-balance.mjs` for 10,000 seeded lives per setting using the [lifecycle rules](../games/pk-pet.js). Each starts with a full allowance and uses 15 draws per day until the ending. The first stage ends in evolution or departure. These are simulated outcomes, not player data.

| Measure | Original goal 20 | Proposed goal 16 |
| --- | ---: | ---: |
| Evolved at least once | 49.68% | 63.01% |
| Evolved on day one | 0.73% | 11.75% |
| Departed on day one | 0.84% | 0.80% |
| First stage end, median / 90th percentile day | 6 / 14 | 3 / 9 |
| Whole life, median / 90th percentile day | 10 / 24 | 7 / 16 |
| Reached transcendence | 13.01% | 24.90% |
| Median day among those reaching transcendence | 19 | 10 |

For independent fair draws with a goal of G, the exact stage success probability is 10/G and the expected stage length is 10 × (G − 10) draws. Three successes have probability (10/G)³. At 16 that gives 62.5%, 60 draws and 24.41% respectively. At 20 it gives 50%, 100 draws and 12.5%.

Start with 16 so more players see the form they helped shape. Check whether a median seven-day life feels long enough to bond. At five draws a day, a ten-draw cosmetic change takes two active days. At full play it takes at most one day's allowance. Neither requires a streak.

## What we want to learn

**Does accuracy change as a player gets attached?** Offer an optional 1–5 attachment rating before the first bout each local day, before activity selection. Log skips. For each player with both groups, compare hit rate in that bout after ratings of 4–5 minus hit rate after ratings of 1–2. Treat 3 and skips as unrated for this comparison. Count every completed draw in eligible bouts, including partial bouts. Never carry a rating to a new pet.

Show counts, activity mix, incomplete bouts and return visits after departures separately. Keep all draws in overall summaries. Use a local profile as a proxy for one player. Comparing lifetime scores by final form would select for earlier wins. Ratings also reflect prior outcomes, so this exploratory comparison cannot establish causation or distinguish PK from prediction.

## First playable version

The pure lifecycle and simulation exist. The following browser work remains.

1. Build one room, one hatchling, two juvenile forms and a bestiary entry. In the first playtest, pause at juvenile and keep visits available. Use a development-only way to preview evolution and farewell without generating scored history.
2. Add Seedpods and Firefly, one adjustable check-in ritual, daily limits, and a visible reaction to each outcome. Start with a special Firefly scene for the ritual. Save Night watch, playable powers and later stages for the next pass.
3. Keep lifecycle rules in `games/pk-pet.js` and the page in `pk-pet/`. Follow [Monkey Temple](../games/temple.js) for binary draws and [Missing Stone](../stone/app.js) for a collection across runs. Store versioned local records separately from other games. No account or automatic upload.
4. Export JSON with life ID, activity, prompt, choice, target, hit, timestamps, response time, stage, energy before and after, ritual status and any pre-play rating. Keep cosmetic randomness separate. Store one record per bout. Serialize allowance checks and saves across tabs with a Web Lock. Save the result and updated state together as pending before animation, then mark revealed. Resume pending reveals without another draw. Pause training on save failure. Record local date, wall time and elapsed time. A local clock cannot enforce a tamper-proof quota.
5. Test both thresholds, branch ties, interrupted holds, reload during reveal, multiple tabs, midnight rollover, missed days, new eggs and export replay. Play on a phone with reduced motion enabled.

**First playtest question** — When you come back tomorrow, what are you hoping to see your pet do?

## Decisions still open

- Should a nearly departed pet get one last rescue task? That would change the survival odds above.
- Should the player know exactly how to steer an evolution, or learn by watching the pet?
- Should a transcendent pet stay in the room as a mentor for the next egg?
