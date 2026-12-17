# pkgames

Pushing the draw. [Roadmap and build order](ROADMAP.md) · [Play on GitHub Pages](https://4-r-c-4-n-4.github.io/pkgames/)

Fourteen browser games. Arcade draws happen on-device except for scored drives in Take the Wheel, which use signed drand rounds. The boards also use drand, and five offer local Quick play. No accounts or automatic uploads.

- [PK Pet](pk-pet/) (local branch) — Hatch a companion, train together and see what the next egg inherits.
- [Monkey Temple](https://4-r-c-4-n-4.github.io/pkgames/temple/) — Guide Pip through twelve doors. Don’t miss the golden bananas.
- [Alchemy](https://4-r-c-4-n-4.github.io/pkgames/alchemy/) — Hold the crucible steady. Try for gold, then reverse the pull.
- [The Vault](https://4-r-c-4-n-4.github.io/pkgames/vault/) — Collect gems or try the timing pilot.
- [Puppy Rescue](https://4-r-c-4-n-4.github.io/pkgames/rescue/) — Fill four bowls, five meals each.
- [The Missing Stone](https://4-r-c-4-n-4.github.io/pkgames/stone/) — Name the jewel you want most and complete your cabinet.
- [Conviction](https://4-r-c-4-n-4.github.io/pkgames/conviction/) — Spend 1–4 tokens. Bank for +1 or pick one of four chests for twice your stake on a hit.
- [Nim](https://4-r-c-4-n-4.github.io/pkgames/nim/) — Take one, two or three. Plan for the final piece.
- [Four in a Row](https://4-r-c-4-n-4.github.io/pkgames/connect4/) — Drop a piece and link four before your opponent does.
- [Mancala](https://4-r-c-4-n-4.github.io/pkgames/mancala/) — Sow seeds and fill your store. Watch for extra turns.
- [Hex](https://4-r-c-4-n-4.github.io/pkgames/hex/) — Build a bridge between opposite edges.
- [Reversi](https://4-r-c-4-n-4.github.io/pkgames/reversi/) — Trap a line, flip the discs and claim the corners.
- [Tic-tac-toe](https://4-r-c-4-n-4.github.io/pkgames/tictactoe/) — Push for three in a row across seven beacon boards.
- [Take the Wheel](https://4-r-c-4-n-4.github.io/pkgames/wheel/) — A night drive, a deer in the headlights, and one sealed beacon number. Only 000 takes the wheel.

Puppy Rescue saves and exports its own history. Earlier arcade runs marked `scene: rescue-1` remain in place and are read by Rescue only; unmarked Vault arcade and pilot runs remain in The Vault. Unknown scenes are left untouched and excluded from both.

## PK Pet

Serve this checkout and open `/pk-pet/` from the same browser profile and address each time. Name your pet, choose **Hatch**, then **Train**. You can skip the daily rating.

- **Seedpods:** Pick the pod you think will open. If you’re right, your pet catches a golden seed and a flower opens by the lake.
- **Firefly:** Hold a stone for one second. If the firefly lands there, your pet guides it to the lantern in the tree. Release early to cancel, or use **Tap instead of hold**, Enter or Space. All inputs have the same 50/50 odds.

Flowers and lights stay for the next egg. You have 15 draws per local day across all pets. Petting and claiming the separate daily lantern for the shrine cost nothing. Time away never drains energy.

The game saves each draw in IndexedDB (`pkgames.pet.1`) before showing the result. Refreshing before **Continue** repeats the reveal, not the charge. **Record → Download JSON** saves a private copy including names, ratings, timestamps and unfinished bouts. Clearing site data removes your history; v1 has no import or sync. If the game cannot save, it pauses rather than playing without a record. A diagnostic download is for troubleshooting, not a playable save.

[Design and balance](docs/PK-PET.md) · [Browser spec](docs/PK-PET-SPEC.md) · Run `node scripts/pet-balance.mjs` to reproduce the simulations.

## [The Vault](https://4-r-c-4-n-4.github.io/pkgames/vault/)

Tap a chest or press A/D for 40 chambers. Arcade reveals gems immediately; the [timing pilot](docs/VAULT.md) randomly assigns immediate or end-of-run disclosure. Local Web Crypto, no beacon or public proof. History stays in this browser until cleared. Export all completed and interrupted runs as JSON between games. Side codes 0/1 = left/right; ms measures time since input was enabled (including idle time).

## [Take the Wheel](https://4-r-c-4-n-4.github.io/pkgames/wheel/)

One drive is one PK attempt on a public beacon round.

- Press **Drive**. The page picks the first drand quicknet round published at
  least 9.5 seconds later and seals your intention to swerve against it
  (`wheel|night-N|swerve|round|time|nonce`, the same seal as the boards).
- You drive at night for 7 to 10 seconds. A deer steps into your lane 2.5
  seconds before the sealed round exists. The car keeps its speed, and no
  words or numbers show from pressing Drive until the ending has played out;
  the number appears with the result afterwards.
- The round's randomness becomes a number from 000 to 143 by the boards'
  unbiased draw. **000** is a save (1 in 144): the wheel turns by itself.
  Anything else and the car spins out and flips. Lower is closer, and every drive says how often
  chance gives a number that low.
- Totals compare saves with chance and whether your numbers ran low (mean
  against 71.5). Export the log and anyone can recheck every drive offline.
  Practice drives use local Web Crypto and are never recorded.

## [Tic-tac-toe](https://4-r-c-4-n-4.github.io/pkgames/tictactoe/)

This board game uses the beacon protocol below, a sibling of [precog](https://github.com/4-R-C-4-N-4/precog).

- You're X and move first. On your turn, tap the square you want (or press 1 to
  9) and **lock it in** (or press Enter). Your push is sealed and tied to the
  drand round after next, a few seconds away.
- When that round is published, the beacon picks your move from the empty
  squares, and your X goes wherever it lands. A hit is when it lands on your
  square.
- O replies by a fixed rule: take a winning square if it has one, otherwise the
  first empty square in the order centre, corners, edges.
- A run is 7 games. At the end you get your hits and bits of surprise against
  chance, your wins against chance, every game's board with the hits marked,
  and a check of the whole log. **Record** shows the run as a transmission log
  as it happens. **Export log** saves it as JSON, and **Check an exported log**
  (under "How it works") verifies any saved run, offline.

## How a push is kept honest

1. When you lock in, the page asks the beacon for its latest round and ties
   your push to the round two after it (or two after the round your device's
   clock says is current, if that's later).
2. Your push is sealed as SHA-256 of `game|position|move|round|timestamp|nonce`,
   where the position is the board as nine characters, with a secret random
   nonce. The hash goes in the log.
3. When the round is published, the page checks its BLS signature against drand
   quicknet's public key, so a relay can't make one up. The round's randomness
   is the SHA-256 of that signature.
4. The empty squares are listed left to right, top to bottom. With k of them,
   read the randomness as one 256-bit big-endian number x. If x is below
   floor(2^256 / k) × k, the move is entry x mod k of that list. If not, x
   becomes SHA-256(x) and the rule runs again, so every empty square is exactly
   as likely.
5. Your square and nonce are revealed and logged. Anyone can re-hash them,
   check the signature, redo the draw and replay O's rule. The log check
   replays every game from the empty board.

In beacon mode the browser makes nonces and run IDs, not the moves. Quick play is unsealed and does not export a beacon log.

## Tic-tac-toe scoring

- **Each move** is a hit or a miss. With k empty squares, a hit is 1 in k and
  scores log2(k) bits of surprise: about 3.17 bits for the first move, 1 bit
  when two squares are left. The run compares your hits and bits with what
  chance gives for the very turns you played, exactly (mean and spread, an
  exact p-value for hits, and a z-score and normal p-value for bits).
- **Each game's result** is shown against its odds by chance, worked out by
  playing out every game against O's rule: 25.2% win, 3.0% draw, 71.9% loss.
  Wins over the run get an exact p-value too. That's a second, rougher measure.

## Run it locally

It's a static site with no build step and no dependencies.

```sh
python3 -m http.server 8000
# then open http://localhost:8000/
```

Hashing needs a secure context, so use `localhost` or https rather than a
plain http address on your network. Only beacon play needs to reach the drand relays
(api.drand.sh, api2.drand.sh, api3.drand.sh, drand.cloudflare.com).

Tests need Node 20 or later and nothing else:

```sh
npm test
```

Optional browser checks use Playwright with Chromium. Set PLAYWRIGHT_MODULE and CHROME_BIN if not installed in their usual locations. With the server above running:

```sh
for test in pet-store pet-preview pet-story pet-training pet-recovery pet hub temple vault alchemy loot boards; do
  node "scripts/$test-smoke.cjs" http://localhost:8000/ || exit 1
done
# Optional live beacon checks:
node scripts/beacon-smoke.cjs http://localhost:8000/
node scripts/tictactoe-smoke.cjs http://localhost:8000/
```

`pet` plays both endings with controlled draws in disposable browser contexts, verifies downloaded records and makes a separate Web Crypto draw. Set `SHOTS` to a directory outside the checkout for screenshots. `pet-recovery` checks failed writes, rollover and tab changes. `boards` plays five full Quick runs. `beacon` requires one real signed turn per new board and checks exported logs offline. `tictactoe` uses seven real beacon boards and takes several minutes. Statistical comparisons are exploratory: scores cannot establish that anyone influenced a draw.

## Layout

- `core/`: the shared PK core. The beacon source, the unbiased draw, hashing
  and the stats tails are copied from precog (see [NOTICE](NOTICE)). Sealing
  (`commit.js`), the game shape and its odds (`game.js`), the run, its log and
  the log check (`run.js`) and the scoring (`stats.js`) are pkgames' own.
- `games/tictactoe.js`: everything specific to tic-tac-toe: the board, the
  moves, O's rule and the results.
- `games/index.js`: beacon boards by id, so a log is checked against its own game.
- `games/pk-pet*.js`: lifecycle, session and replay rules. `pk-pet/` contains the playable page, local art and save adapter.
- `ui/shared.js`, `style.css`: page parts every game shares.
- `tictactoe/`: the tic-tac-toe page.
- `games/wheel.js`, `wheel/`: Take the Wheel's rules, log check and page.
- `index.html`: the landing page that lists the games.
- `vendor/`: the BLS signature check. See `vendor/README.md`.

A further beacon board adds its own file in `games/` (the shape is described at the
top of `core/game.js`), registers it in `games/index.js`, and brings its own
page at `/pkgames/<id>/`.

## License

[MIT](LICENSE). See [NOTICE](NOTICE) for what came from precog.
