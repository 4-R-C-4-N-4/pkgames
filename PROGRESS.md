# Arcade release · main

Base 801a866 · 20 node tests passed. Implementation in separate local branches; no publication until integration checks.

- Temple (main): test framing and post-choice fruit draws, animate the route, verify score/export and replay the journey from records. Parent owns hub and docs.
- Alchemy (arc-lab): fixed-time sampling, block records, replay and interruptions.
- Cabinet (arc-loot): Missing Stone and Conviction/Shadow as separate linked Vault games, preserving the original timing pilot and Puppy Rescue.
- Boards (arc-boards): five rules modules, shared UI, public beacon and offline replay. Largest scope due to extra turns and passes.

Contract: static paths temple/, alchemy/, stone/, conviction/, nim/, connect4/, mancala/, hex/, reversi/. Relative links; original art; each game links ../. No uploads. Each branch starts with failing Node cases, then a mobile Playwright script for a full game plus export. Run npm test and scripts/*-smoke.cjs with a /pkgames/ base URL, review integration and repeat on Pages. See ROADMAP.md for play goals.
