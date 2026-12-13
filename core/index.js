// pkgames core · everything a game page needs, in one import.
// The beacon source, the draw, hashing and the stats tails come from precog
// (https://github.com/4-R-C-4-N-4/precog, commit 8ca137e). The seal, the
// game shape, the run and the scoring are pkgames' own.

export { defineGame } from "./game.js";
export { drawIndex, acceptIndex, DRAW_RULE } from "./draw.js";
export { seal, checkSeal, preimage, SEAL_FORMAT } from "./commit.js";
export { drandSource, verifyQuicknetBeacon, QUICKNET, RELAYS } from "./source-drand.js";
export { createRun, verifyLog, LEAD_ROUNDS, LOG_FORMAT } from "./run.js";
export { summarize, tailAtLeast, normalTail, oneIn, fmtP } from "./stats.js";
export { sha256Hex, toHex, fromHex, hasCrypto } from "./hash.js";
