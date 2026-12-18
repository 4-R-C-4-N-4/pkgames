# PK Pet

Design v2 · 15 December 2026 · [Local playable route](../pk-pet/) · [Implementation spec and assignments](PK-PET-SPEC.md)

Hatch a strange little creature and see how far you can raise it before it moves on. Your hits give it the energy to evolve. The things you do together shape what it becomes. The long-term goal is to discover what lies beyond its adult form.

**The bet** is that wanting to see this particular creature grow might change how people play and how often they hit. The game should be worth coming back to even if accuracy stays at chance.

## A visit on day six

Moth has been bringing his blanket to the water’s edge at Lantern Landing. You’ve played mostly Seedpods together. Tonight he’s one hit away from evolving.

Two seedpods sway beside the lake. You pick the one on the right. Moth waits beside it. Both pods shake, but the left one opens. A golden seed sails out over the water, just out of reach.

You try Firefly. You hold a finger on the left stone. A ring of light fills under your fingertip. The firefly lands there and Moth guides it back to the lantern in the tree. On the next try, a second light joins it. Moth unfolds a pair of enormous, ridiculous ears.

The next morning, the glass bead Moth kept from his very first draw is still on the shrine.

## The daily rhythm

- **Hatch once per life.** Roll a silhouette, markings, a habit, temperament, favorite spot and favorite object. Name the pet. Give it a familiar place in the room. Keep its possible adult forms hidden.
- **Drop in whenever.** Pet it or see what it has collected. The room changes through play, without a decorating menu. A pet might fall asleep clutching yesterday's gift.
- **Catch a ritual.** Choose a convenient two-hour local window for a daily event. For example, at dusk it brings you a lantern. Showing up earns a keepsake and reveals a clue about its next form. Missing the window costs nothing. Let players change the time.
- **Train in short bursts.** Start with 15 draws in bouts of up to five per local day, shared across games. Split them across visits or play them together. Keep Firefly holds to one second. A scheduled ritual can reskin a bout without adding extra draws. Save after each draw and resume mid-bout.
- **See what changed.** Show a physical sign of growth or fading after play. Let the pet keep doing things when the day's training is done. Time away never drains energy.

## What the pet remembers

A shy pet peeks out before coming closer. An excitable one hops to the perch at the sound of a call. Give each temperament its own greeting, anticipation, delight and disappointment. A miss should never look like blame.

- **The first draw leaves something behind.** Even a miss earns a seed husk or a glass bead from the first activity. Find it in the same room tomorrow. Five straight hits still fall short of evolution, so this matters most on short visits.
- **Care changes behavior.** On the first care day the pet approaches. On the second it greets you on return. On the third it brings its favorite object. From the fifth it has a signature idle routine with that object. These are distinct days, never a streak. No meter, decay, odds changes or energy bonuses.
- **The room outlives the pet.** Keep its first find, lanterns and farewell object associated with its name. Leave a few recent objects in view and the full collection in the bestiary. A new egg inherits the room, not the relationship.

## Training in v1

| Activity | What the player does | What counts as a hit |
| --- | --- | --- |
| Seedpods · prediction | Choose which closed pod the pet should wait beside. | That pod opens. The pet catches and eats the golden seed. A flower opens by the lake. |
| Firefly · influence | Hold a stone for one second to draw the firefly there. | The firefly lands on that stone. The pet guides it to the tree lantern, which shines brighter. |

On a miss, the seed or firefly escapes across the water. The garden belongs to Lantern Landing. Count successful draws across all lives, including existing saves, without adding a second collection to the save. Limit the number of flowers and lights drawn to keep the clearing readable. The shrine’s daily lantern and the first-draw keepsake are separate from those hits.

Each scored action locks the choice before generating one fresh fair bit with local Web Crypto. For Firefly, draw when the hold completes. Cancelling before completion produces no draw. **Tap instead of hold** and Enter or Space on a stone work immediately, with the same odds. Save the result before the reveal so refreshing cannot reroll it. Visiting at the right time is ordinary care and never counts as a hit.

Prediction and influence describe the player's intention. These games alone cannot tell us which mechanism, if any, explains a result.

## Growth, powers and moving on

The v1 rules use the 16-energy threshold from the [balance simulation](#balance-simulation).

- Hatch at **10 energy**. A hit adds one and a miss subtracts one. Show the current energy and both thresholds. Resolve boundaries immediately, even mid-bout.
- At **16**, evolve from hatchling to juvenile, juvenile to adult, or adult to transcendent. Reset energy to 10 after each nonfinal evolution. Keep unused daily draws available.
- **Care builds familiarity. Energy triggers evolution. Activities shape the first form.** Every ten completed draws across a life add a visible detail, such as freckles, even on a losing streak. Keep details on the final portrait. At the first evolution, count completed draws by activity for this stage. More Seedpods grows listening ears, more Firefly grows luminous wings. Night watch counts toward ears. Break ties with a trait fixed at hatch. Hint at the leading branch through the pet's appearance. Only explain a branch in the bestiary after discovery. Don't show locked silhouettes or reveal the tie trait in play.
- **Adults** keep their juvenile trait and gain a larger version of it. **Future powers:** Ears unlock an audio guessing game with visual cues. Wings open a rooftop habitat. Neither changes draw odds. Later stages can build on those branches.
- At **0**, the pet moves on. Give it a farewell scene and leave a memento in the room. At transcendence, reveal the final form and let the player visit it in the bestiary. Both endings preserve its portrait, name, milestones and complete record.
- Offer another egg after either ending. An evolution continues the current bout. An ending closes the bout immediately. Count actual draws toward the daily limit, allowing a final short bout. The new pet inherits the room and the remainder of today's training allowance. Starting over never clears earlier results.

## Balance simulation

Run `node scripts/pet-balance.mjs` for 10,000 seeded lives per setting using the [lifecycle rules](../games/pk-pet.js). Each starts with a full allowance and uses 15 draws per day until the ending. The first stage ends in evolution or departure. These are simulated outcomes, not player data.

| Measure | Original goal 20 | v1 goal 16 |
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

Keep the first-bout comparison primary. Attachment is different from the stakes of a single draw. For exploratory analysis, preserve pre-draw energy near either threshold, previous evolution, prior miss run, draw age, days since hatch, care history and ritual context. Use the record rather than more prompts. Report denominators and flag multiple comparisons and survival bias. A pattern found after looking across many groups needs fresh data to test it.

## First playable version

The [playable page](../pk-pet/) uses one shared sanctuary, Lantern Landing, for six families and 30 illustrated forms. Every family has two juvenile and two adult paths. Departure leaves a favorite object. Transcendence leaves a star shard. The shrine shows the latest three keepsakes; Record lists all of them by owner. The [unscored album](../test/pet-room.html#evolution) lets you compare the artwork without touching a save.

The browser saves each result and updated pet in one IndexedDB transaction before the reveal. Only Continue acknowledges it. Changing tabs or reloading cannot score the draw twice. Record exports the full v1 save, including unfinished bouts. Activity identifies the prompt; replay derives the keepsakes from saved draws and lantern claims. The local clock and exported history are not tamper-proof. See [the spec](PK-PET-SPEC.md#9-required-test-vectors) for the test cases.

**First playtest question** — When you come back tomorrow, what are you hoping to see your pet do?

## Release decisions and later ideas

- No rescue at zero. Keep the modeled odds and give the farewell time to land.
- Let players discover how to steer evolution by watching the pet.
- Night watch, playable powers, a glimpse of a departed pet across the lake and a transcendent mentor are ideas for later playtests.
