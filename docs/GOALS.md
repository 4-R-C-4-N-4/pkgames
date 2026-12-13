# Goals

## The idea

- Each game is a small board game where your moves are made for you by a public randomness beacon. On your turn you choose the move you want and lock it in. The beacon then picks one of the legal moves, and that move is played whether it was yours or not.
- Over a run, the game counts how often the beacon picked the move you wanted, against what chance gives.
- The other side is played by a fixed, published rule, so it feels like a game and every bit of randomness comes from the beacon.
- One repo, one page per game, all sharing one core.

## A turn

1. The board shows your legal moves. They're always listed in a fixed order, so each has a number from 0 to k − 1 (for tic-tac-toe, the free squares left to right, top to bottom).
2. You pick the move you want and lock it in. It's sealed as a SHA-256 hash of `game|position|move|round|timestamp|nonce`, with a secret random nonce, and the hash goes in the log before anything is drawn.
3. The intention is tied to a beacon round that hasn't been published yet, the round after next, as in precog.
4. When that round comes out, the move is drawn from it with precog's unbiased rule: the round's randomness as a 256-bit number x, the move is x mod k if x is below the largest multiple of k that fits, otherwise x = SHA-256(x) and try again. Every legal move is exactly as likely.
5. The drawn move is played. Your intention and nonce are revealed and logged, so anyone can re-hash them, check the beacon's signature and redo the draw.
6. The other side replies by its rule, and the next turn starts.

## Scoring

- **Each move:** a hit if the beacon played the move you wanted. Chance is 1 in k, where k is how many legal moves there were, so it changes from turn to turn. A hit scores log2(k) bits of surprise: about 3.17 bits for the first move of tic-tac-toe (1 in 9), 1 bit when only two squares are left.
- **The run:** total bits and hits against what chance gives for the very turns played (mean and spread worked out exactly from each turn's k), with a z-score and an exact p-value for hits, as in precog.
- **Each game's result:** win, draw or loss, shown against its exact chance for that game and that opponent, worked out by playing out every possible game. That's a second, rougher measure, since a game only gives one result.
- Misses count as much as hits, and the page leaves the meaning of a score to the player.

## Tic-tac-toe, the first game

- At /pkgames/tictactoe/. You're X and move first. Your moves come from the beacon. The other side plays O.
- The opponent's rule is fixed and public. The suggested default: take a winning square if there is one, otherwise the first free square in the order centre, corners, edges.
- How a game goes by pure chance depends a lot on that rule. Worked out exactly over every possible game, with X's moves picked at random:

  | Opponent | X wins | Draw | O wins | Expected hits a game |
  | --- | --- | --- | --- | --- |
  | Takes a win, else fixed order (suggested) | 25.2% | 3.0% | 71.9% | 0.67 |
  | Fixed order only | 35.4% | 5.2% | 59.4% | 0.85 |
  | Takes a win and blocks yours | 1.3% | 13.4% | 85.3% | 0.68 |
  | Random, also from the beacon | 58.5% | 12.7% | 28.8% | 1.08 |

- With the suggested rule a win comes by luck about one game in four, so a win feels earned but isn't rare. Against the careful rule, luck almost never wins.
- A run is a fixed number of games, decided before it starts, so it can't be stopped early on a good streak. At about 3.5 of your moves a game, 7 games is roughly 25 moves, close to a zener or precog run.

## How later games plug in

Each game is one file in `games/` that supplies:

- its id and title (the id is its folder name and goes in every seal),
- the starting position and a short text form of a position (that's what gets sealed),
- the legal moves for a position, in a fixed order,
- the position after a move, and whose turn it is,
- the opponent's rule, which takes a position and returns a move with no randomness, or none for a game with only one player,
- the result of a finished game,
- and, where the game is small enough, its result odds worked out by playing out every game. A larger game skips that and keeps only the per-move score.

Each game also brings its own page and board drawing. The core doesn't change when a game is added.

Candidates, all with only a few moves a turn:

- **Connect Four:** at most 7 columns a turn.
- **Nim:** take 1 to 3 stones, so at most 3 choices a turn, the cleanest score against chance.
- **Mancala:** at most 6 pits a turn.
- **Small Hex or Reversi:** more moves a turn and harder, so hits are rarer and score more bits.

## The core

- **Beacon:** drand quicknet, as in precog: a round every 3 seconds, with each round's BLS signature checked against quicknet's public key, so a relay can't make one up.
- **From precog:** the beacon source, the unbiased draw, sealing, the stats and the BLS check can be copied from [precog](https://github.com/4-R-C-4-N-4/precog) as they are, with a note of the precog commit they came from. Precog's run assumes the same set of outcomes for every guess, so pkgames needs its own turn and run, where each turn has its own legal moves and position.
- **The log:** append-only and exportable, one line per seal, beacon round, reveal, opponent move and game end. A log checker replays the whole run from the log alone: every seal, every draw and every opponent move.

## Hosting

- A static site with no build step and no backend, published with GitHub Pages from this repo.
- /pkgames/ is a landing page that lists the games. Each game is at /pkgames/&lt;id&gt;/, such as /pkgames/tictactoe/, /pkgames/connect4/ and /pkgames/nim/. The shared code lives in /pkgames/core/ and /pkgames/ui/.
- Linked from the Psy section of the personal site.
- Works on a phone.
- The one outside call is reading the beacon.

## Not goals

- Accounts, a server, or storing anyone's data.
- A strong opponent to beat. The point is the push, not the strategy.
- The browser's own randomness choosing any move. It only makes nonces and run ids.
- Claims about what a score means. A sealed intention checked against a future beacon round is the same test as a precog guess, so the numbers can't tell pushing from foreseeing. The page shows them against chance and leaves the rest to the player.

## Open questions

- **What you push for:** each move (the suggestion, since every turn is its own test with exact odds), the game's result, or both, with the move score as the main one.
- **The opponent:** take-a-win (suggested), fixed order only, take-a-win-and-block, random from the beacon, or a choice of levels on the page.
- **Sealed or silent:** seal every intention so the run is scored (suggested), and perhaps also a free-play mode where you hold the move in mind, nothing is sealed and nothing is scored.
- **Randomness:** drand (suggested, since anyone can check it afterwards), or a physical or quantum random source, which is closer to classic PK experiments but has to be trusted, since nobody can check it afterwards.
- **Sharing code with precog:** copy the pieces in (suggested), load them live from /precog/ on the same site, which ties the two sites' updates together, or move them to a shared repo both use.
- **Run length:** how many games a run is, for tic-tac-toe and for each later game.
- **Who goes first:** always X, or swap sides each game.
