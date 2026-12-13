// pkgames · tic-tac-toe.
//
// A position is nine characters, squares 0 to 8 left to right, top to bottom:
// "X" is you, "O" the opponent, "." empty. You're X and move first, so it's
// your turn whenever there are as many X as O.
//
// Your legal moves are the empty squares in that order, and the beacon's draw
// is an index into that list.
//
// The opponent's rule, fixed and public: take a winning square if there is
// one (the first in square order), otherwise the first empty square in the
// order centre, corners, edges.

import { defineGame } from "../core/game.js";

export const LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];
export const OPPONENT_ORDER = [4, 0, 2, 6, 8, 1, 3, 5, 7];
export const SQUARE_NAMES = [
  "top left", "top", "top right",
  "left", "centre", "right",
  "bottom left", "bottom", "bottom right",
];

const count = (pos, c) => [...pos].filter((x) => x === c).length;
export const winLine = (pos, c) => LINES.find((l) => l.every((i) => pos[i] === c)) || null;
const empties = (pos) => [...pos].flatMap((x, i) => (x === "." ? [i] : []));
const put = (pos, i, c) => pos.slice(0, i) + c + pos.slice(i + 1);

function result(pos) {
  if (winLine(pos, "X")) return "win";
  if (winLine(pos, "O")) return "loss";
  if (!pos.includes(".")) return "draw";
  return null;
}

function turn(pos) {
  if (result(pos)) return null;
  return count(pos, "X") === count(pos, "O") ? "you" : "opponent";
}

function play(pos, move) {
  const i = Number(move);
  if (!/^[0-8]$/.test(String(move)) || pos[i] !== ".") throw new Error(`square ${move} isn't free`);
  return put(pos, i, turn(pos) === "you" ? "X" : "O");
}

function opponent(pos) {
  const free = empties(pos);
  const win = free.find((i) => winLine(put(pos, i, "O"), "O"));
  if (win !== undefined) return String(win);
  return String(OPPONENT_ORDER.find((i) => pos[i] === "."));
}

export const game = defineGame({
  id: "tictactoe",
  title: "tic-tac-toe",
  start: () => ".........",
  turn,
  moves: (pos) => (turn(pos) ? empties(pos).map(String) : []),
  play,
  opponent,
  result,
  describe: (move) => SQUARE_NAMES[Number(move)],
  enumerable: true,
});
