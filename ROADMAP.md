# pkgames · release map

[Play the collection](https://4-r-c-4-n-4.github.io/pkgames/) · [Vault protocol](docs/VAULT.md) · [Board design](docs/GOALS.md)

## Arcade

- **[PK Pet](pk-pet/)** (local branch) — Raise a companion at Lantern Landing. Seedpods and Firefly shape its growth. The next egg inherits the shrine, and the bestiary keeps each life. [Design and pacing](docs/PK-PET.md) · [Acceptance tests](docs/PK-PET-SPEC.md)
- **Monkey Temple** — 12 doors with a gold gate every fourth turn. Feed, predict and influence frames share the same scoring and timing. Export the route before starting over.
- **Alchemy: The Crucible** — five-second holds (50 samples) for gold, lead or observation. Interrupted holds retain their samples. Replay does not count as a fresh block.
- **The Vault** — Collect gems in 40 chambers, with an optional immediate/delayed timing pilot.
- **Puppy Rescue** — Feed four pups. Keep rescue history and exports separate, including earlier runs tagged `rescue-1`.
- **Missing Stone** — choose a coveted artifact. Play 30 picks across equal coveted, other and hidden conditions. Complete the six-piece cabinet over multiple runs.
- **Conviction & Shadow** — 15 decisions, 20 tokens. Preview both payouts before spending tokens. Show the running score and compare risk accuracy separately from loot. A matched shadow mirrors the strategy; simulations and exact expected counts use the number of risks taken.

## Boards

Tic-tac-toe, Nim, Four in a Row, Mancala, Hex and Reversi support signed beacon play. All except tic-tac-toe also have instant local Quick play. Only tic-tac-toe and Nim enumerate game-result odds. The larger games report move-level comparisons.

## Beacon moments

- **Take the Wheel** — a 7 to 10 second night drive, then a deer steps into the lane 2.5 s before a sealed drand round. The round's number from 000 to 143 decides it: 000 swerves (1 in 144); anything else spins the car out and flips it. Totals compare saves and how low the numbers ran with chance.

## Release gates

See [README](README.md) for local and public smoke checks. No account, money or uploaded run records. These are games, not a preregistered study.
