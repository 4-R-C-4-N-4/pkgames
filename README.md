# pkgames

Pushing the draw. [Roadmap and build order](ROADMAP.md) · [Play on GitHub Pages](https://4-r-c-4-n-4.github.io/pkgames/)

Choose before a random draw and compare your hits with chance. Two different protocols, one static site.

## [The Vault](https://4-r-c-4-n-4.github.io/pkgames/vault/)

Tap a chest or press A/D for 40 chambers. Arcade reveals gems immediately; the [timing pilot](docs/VAULT.md) randomly assigns immediate or end-of-run disclosure. Local Web Crypto, no beacon or public proof. History stays in this browser until cleared. Export all completed and interrupted runs as JSON between games. Side codes 0/1 = left/right; ms measures time since input was enabled (including idle time).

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

The browser's own randomness only makes the nonce and the run id. It never
picks a move.

## Scoring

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
# then open http://localhost:8000/tictactoe/
```

Hashing needs a secure context, so use `localhost` or https rather than a
plain http address on your network. The page needs to reach the drand relays
(api.drand.sh, api2.drand.sh, api3.drand.sh, drand.cloudflare.com).

Tests need Node 20 or later and nothing else:

```sh
npm test
```

## Layout

- `core/`: the shared PK core. The beacon source, the unbiased draw, hashing
  and the stats tails are copied from precog (see [NOTICE](NOTICE)). Sealing
  (`commit.js`), the game shape and its odds (`game.js`), the run, its log and
  the log check (`run.js`) and the scoring (`stats.js`) are pkgames' own.
- `games/tictactoe.js`: everything specific to tic-tac-toe: the board, the
  moves, O's rule and the results.
- `games/index.js`: every game by id, so a log is checked against its own game.
- `ui/shared.js`, `style.css`: page parts every game shares.
- `tictactoe/`: the tic-tac-toe page.
- `index.html`: the landing page that lists the games.
- `vendor/`: the BLS signature check. See `vendor/README.md`.

A further game adds its own file in `games/` (the shape is described at the
top of `core/game.js`), registers it in `games/index.js`, and brings its own
page at `/pkgames/<id>/`.

## License

[MIT](LICENSE). See [NOTICE](NOTICE) for what came from precog.
