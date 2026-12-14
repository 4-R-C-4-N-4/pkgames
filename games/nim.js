// pkgames · nim.
//
// A single row of stones. On your turn you take 1, 2 or 3 stones; whoever
// takes the last stone wins. You move first.
//
// A position is "<stones><side>": the stones left as decimal digits, then
// "Y" (you to move) or "O" (opponent to move) — e.g. "21Y". No extra turns
// or passes are possible in nim (a side with any stones left always has a
// move), so the side letter simply alternates every play.
//
// Your legal moves are "1", "2", "3" (however many stones are left to take,
// in that order), and the beacon's draw is an index into that list.
//
// The opponent's rule, fixed and public: take enough to leave a multiple of
// 4 stones if it can, otherwise take 1.

import { defineGame } from "../core/game.js";

export const START_STONES = 21;

const stonesOf = (pos) => Number(pos.slice(0, -1));
const sideOf = (pos) => pos.slice(-1);
const make = (stones, side) => `${stones}${side}`;

function turn(pos) {
  if (result(pos)) return null;
  return sideOf(pos) === "Y" ? "you" : "opponent";
}

function moves(pos) {
  if (!turn(pos)) return [];
  const n = stonesOf(pos);
  const max = Math.min(3, n);
  return Array.from({ length: max }, (_, i) => String(i + 1));
}

function play(pos, move) {
  const take = Number(move);
  const n = stonesOf(pos);
  if (!moves(pos).includes(String(move))) throw new Error(`can't take ${move} here`);
  const side = sideOf(pos);
  return make(n - take, side === "Y" ? "O" : "Y");
}

function result(pos) {
  const n = stonesOf(pos);
  if (n > 0) return null;
  // the side to move when 0 are left lost (the other side took the last stone)
  return sideOf(pos) === "Y" ? "loss" : "win";
}

function opponent(pos) {
  const n = stonesOf(pos);
  const mod = n % 4;
  const take = mod === 0 ? 1 : mod; // can't force a multiple of 4; take 1
  return String(Math.min(take, 3, n));
}

export const game = defineGame({
  id: "nim",
  title: "nim",
  start: () => make(START_STONES, "Y"),
  turn,
  moves,
  play,
  opponent,
  result,
  describe: (move) => `take ${move}`,
  enumerable: true,
});

export const stonesLeft = stonesOf;
