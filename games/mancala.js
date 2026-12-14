// pkgames · mancala.
//
// Our own sowing board, 6 pits a side plus a store each (the classic Kalah
// rules, not a reproduction of any branded board). Pits 0..5 are yours,
// pit 6 is your store; pits 7..12 are the opponent's, pit 13 its store.
//
// A position is 14 comma-separated seed counts followed by ",Y" or ",O" for
// who moves next, e.g. "4,4,4,4,4,4,0,4,4,4,4,4,4,0,Y".
//
// Sowing: pick one of your non-empty pits, and drop one seed in each pit
// going counter-clockwise, skipping the opponent's store. If your last seed
// lands in your own store, you move again — the position keeps the same
// side to move. If it lands in an empty pit of yours, you capture that
// seed and everything in the pit directly opposite, into your store.
//
// Your legal moves are your non-empty pits, left to right, as text "0".."5"
// (home-relative), and the beacon's draw is an index into that list.
//
// The opponent's rule, fixed and public: play the pit that lands its last
// seed in its own store if one exists, else the leftmost non-empty pit.
// The game ends when a side's pits are all empty; the seeds left on the
// other side are swept into that side's store.

import { defineGame } from "../core/game.js";

const YOUR_PITS = [0, 1, 2, 3, 4, 5];
const YOUR_STORE = 6;
const OPP_PITS = [7, 8, 9, 10, 11, 12];
const OPP_STORE = 13;

function parse(pos) {
  const parts = pos.split(",");
  return { pits: parts.slice(0, 14).map(Number), side: parts[14] };
}
const stringify = (pits, side) => `${pits.join(",")},${side}`;

function sidePits(side) { return side === "Y" ? YOUR_PITS : OPP_PITS; }
function sideStore(side) { return side === "Y" ? YOUR_STORE : OPP_STORE; }
function oppositeOf(i) {
  // pit i on one row faces 12 - i on the other (0<->12, 1<->11, ... 5<->7)
  return 12 - i;
}

function sown(pits, side, homeIdx) {
  const home = sidePits(side);
  const store = sideStore(side);
  const oppStore = sideStore(side === "Y" ? "O" : "Y");
  pits = pits.slice();
  let seeds = pits[home[homeIdx]];
  pits[home[homeIdx]] = 0;
  let i = home[homeIdx];
  let last = i;
  while (seeds > 0) {
    i = (i + 1) % 14;
    if (i === oppStore) continue; // skip the other store
    pits[i]++;
    seeds--;
    last = i;
  }
  let again = last === store;
  // capture: landed in an empty pit on your own side that had 1 seed (just placed)
  if (!again && home.includes(last) && pits[last] === 1) {
    const opp = oppositeOf(last);
    if (pits[opp] > 0) {
      pits[store] += pits[opp] + 1;
      pits[last] = 0;
      pits[opp] = 0;
    }
  }
  return { pits, again };
}

function sweepIfOver(pits) {
  pits = pits.slice();
  const yoursEmpty = YOUR_PITS.every((i) => pits[i] === 0);
  const oppEmpty = OPP_PITS.every((i) => pits[i] === 0);
  if (yoursEmpty) {
    for (const i of OPP_PITS) { pits[OPP_STORE] += pits[i]; pits[i] = 0; }
  } else if (oppEmpty) {
    for (const i of YOUR_PITS) { pits[YOUR_STORE] += pits[i]; pits[i] = 0; }
  }
  return pits;
}

function isOver(pits) {
  return YOUR_PITS.every((i) => pits[i] === 0) || OPP_PITS.every((i) => pits[i] === 0);
}

function result(pos) {
  const { pits } = parse(pos);
  if (!isOver(pits)) return null;
  const swept = sweepIfOver(pits);
  if (swept[YOUR_STORE] > swept[OPP_STORE]) return "win";
  if (swept[YOUR_STORE] < swept[OPP_STORE]) return "loss";
  return "draw";
}

function turn(pos) {
  if (result(pos)) return null;
  return parse(pos).side === "Y" ? "you" : "opponent";
}

function moves(pos) {
  if (!turn(pos)) return [];
  const { pits, side } = parse(pos);
  const home = sidePits(side);
  return home.flatMap((p, homeIdx) => (pits[p] > 0 ? [String(homeIdx)] : []));
}

function play(pos, move) {
  const { pits, side } = parse(pos);
  const homeIdx = Number(move);
  if (!moves(pos).includes(String(homeIdx))) throw new Error(`pit ${move} isn't playable`);
  const { pits: after, again } = sown(pits, side, homeIdx);
  const nextSide = again ? side : (side === "Y" ? "O" : "Y");
  const finalPits = isOver(after) ? sweepIfOver(after) : after;
  return stringify(finalPits, nextSide);
}

function opponent(pos) {
  const { pits } = parse(pos);
  const home = OPP_PITS;
  // a move that lands its last seed in its own store (extra turn), leftmost first
  for (let homeIdx = 0; homeIdx < 6; homeIdx++) {
    if (pits[home[homeIdx]] === 0) continue;
    const { again } = sown(pits, "O", homeIdx);
    if (again) return String(homeIdx);
  }
  const first = home.findIndex((p, i) => pits[home[i]] > 0);
  return String(first);
}

export const game = defineGame({
  id: "mancala",
  title: "mancala",
  start: () => stringify([4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], "Y"),
  turn,
  moves,
  play,
  opponent,
  result,
  describe: (move) => `pit ${Number(move) + 1}`,
  enumerable: false,
});

export const parsePosition = parse;
export { YOUR_PITS, YOUR_STORE, OPP_PITS, OPP_STORE };
