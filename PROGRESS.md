# Twelve-game arcade

Separate Vault and Puppy Rescue pages, exports and histories. Conviction now previews payouts and labels the player’s result. Local checks: 79 Node tests plus hub, vault and loot browser checks passed.

## Previous release
 Eleven-game arcade · integration checks

The nine additions are integrated with Puppy Rescue, the Vault timing pilot and tic-tac-toe. The original 20-test baseline grew to 79 passing Node tests. All 11 menu destinations passed browser navigation at 320, 360, 375 and 390 CSS pixels after narrowing Mancala and wrapping the board header.

Local checks: full arcade flows, five Quick runs, signed first moves and offline log checks for the five new boards. Tic-tac-toe also passed a seven-board real-beacon run with log reimport. After the layout fixes, the hub, temple, vault, alchemy, loot, boards and beacon browser checks all passed together at `9e649a6`. Independent integration and treasure-game reviews found no blockers. For current public deployment status use the GitHub Pages build for the exact revision, not a local result.
