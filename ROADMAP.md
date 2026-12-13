# pkgames roadmap

[Play](https://4-r-c-4-n-4.github.io/pkgames/) · [Vault protocol](docs/VAULT.md) · [Board game design](docs/GOALS.md)

Build order, not a calendar. Estimates are focused development sessions for a playable first version, including tests and a live Pages run. Nothing is scheduled automatically.

## Live

- [The Vault](https://4-r-c-4-n-4.github.io/pkgames/vault/) — 40 chambers, collectible gems and a randomized immediate versus delayed reveal pilot. Local Web Crypto draws after the pick.
- [Tic-tac-toe](https://4-r-c-4-n-4.github.io/pkgames/tictactoe/) — seven boards, sealed moves, public drand draws and replayable logs.

## 1. Monkey Temple — next build · 1–2 sessions

Give the monkey a reason to take the next step. Pick a doorway, watch the monkey cross, bring bananas home. A miss still advances the expedition. End with a map of the route and the fruit earned, not a leaderboard.

- First playable: `temple/` and `games/temple.js`. One short expedition, original character art, touch and keyboard controls. Start with the two-way post-choice draw and exact chance comparison used in Vault, not the board opponent engine.
- Then compare three prompts: feed the monkey, predict the door, or try to influence it. Assign one per run. Keep odds, art, pacing and rewards identical between prompts. Record framing and all choices, including misses.
- Ready when a fresh player can finish on mobile, see which doorway won each turn, and reproduce the banana total from the export.

## 2. Alchemy — following build · 2–3 sessions

Hold to turn lead into gold. Instead of guessing a location, aim for a specified direction during a fixed interval. Animate the crucible from the logged samples; never count animation frames as draws.

- `alchemy/` and `games/alchemy.js`: start with gold, lead and passive observation blocks. Add a clearly identified replay comparison. Score by block, preserve interrupted holds and keep replays out of fresh samples.
- Ready when keyboard and touch agree, a slow frame rate cannot change the sample count, and exported blocks replay exactly.

## 3. The Vault: the missing stone · 1–2 sessions

Build a cabinet of artifact sets. Let players mark the gem they want most. Compare a visible coveted prize with an ordinary or hidden one using balanced pilot conditions, without changing arcade rarity or the original timing pilot. Keep the location draw after the choice.

## 4. Conviction and the shadow player · 1–2 sessions

Spend a limited confidence token before a draw, or bank treasure instead of risking it in arcade. Score strategy separately from accuracy. Run an independent random player through the same rules and show the distribution of simulated runs alongside the exact chance calculation.

## Later, unordered

Nim, Connect Four, Mancala and small Hex or Reversi belong to the public-beacon branch. Start with Nim for its small set of legal moves. No accounts, real-money loot, automatic uploads or claims that streaks demonstrate PK.

## Release check for every game

Run `npm test`. Play a complete run on the published project URL, check both sides and repeated inputs against the log, test interruptions and local export, and verify mobile layout. Keep the exploratory game separate from any future preregistered study.
