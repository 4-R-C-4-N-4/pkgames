// pkgames · reversi.
//
// Our own 8x8 flipping-disc game (the classic Othello rules, not a
// reproduction of any branded set). You are X, the opponent O.
//
// A position is 64 board characters (row 0 first, column 0 first within a
// row: "X", "O" or ".") followed by one character for who moves next, "Y"
// or "O" — e.g. 64 dots plus the opening four discs, then "Y".
//
// If the side to move has no legal move, play() skips straight to whoever
// does, so the stored side-to-move is always a side that can actually act;
// the game ends only when neither side can move (the board needn't be full).
//
// Your legal moves are the empty cells that flank an opponent run ending on
// one of your discs, in row-major order, as text indexes "0".."63", and the
// beacon's draw is an index into that list.
//
// The opponent's rule, fixed and public: the legal move that flips the most
// discs (ties broken by lowest index).

import { defineGame } from "../core/game.js";

const SIZE = 8;
const N = SIZE * SIZE;
const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

const rc = (i) => [Math.floor(i / SIZE), i % SIZE];
const at = (r, c) => r * SIZE + c;
const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

function board(pos) { return pos.slice(0, N); }
function sideChar(pos) { return pos.slice(N); }

function flipsFor(b, i, mark) {
  const opp = mark === "X" ? "O" : "X";
  if (b[i] !== ".") return [];
  const [r, c] = rc(i);
  const all = [];
  for (const [dr, dc] of DIRS) {
    let rr = r + dr, cc = c + dc;
    const line = [];
    while (inBounds(rr, cc) && b[at(rr, cc)] === opp) { line.push(at(rr, cc)); rr += dr; cc += dc; }
    if (line.length && inBounds(rr, cc) && b[at(rr, cc)] === mark) all.push(...line);
  }
  return all;
}

function legalMoves(b, mark) {
  const out = [];
  for (let i = 0; i < N; i++) if (b[i] === "." && flipsFor(b, i, mark).length) out.push(i);
  return out;
}

function markOf(side) { return side === "Y" ? "X" : "O"; }
function otherSide(side) { return side === "Y" ? "O" : "Y"; }

// Resolve whose actual turn it is from a raw board: skip a side with no move.
function settleSide(b, side) {
  if (legalMoves(b, markOf(side)).length) return side;
  const other = otherSide(side);
  if (legalMoves(b, markOf(other)).length) return other;
  return null; // neither side can move: game over
}

function make(b, side) {
  const settled = settleSide(b, side);
  return b + (settled || side); // side char kept even when over, unused
}

function turn(pos) {
  if (result(pos)) return null;
  return sideChar(pos) === "Y" ? "you" : "opponent";
}

function moves(pos) {
  if (!turn(pos)) return [];
  const mark = markOf(sideChar(pos));
  return legalMoves(board(pos), mark).map(String);
}

function play(pos, move) {
  const i = Number(move);
  const side = sideChar(pos);
  const mark = markOf(side);
  const b = board(pos);
  const flips = flipsFor(b, i, mark);
  if (b[i] !== "." || flips.length === 0) throw new Error(`cell ${move} isn't legal here`);
  let arr = [...b];
  arr[i] = mark;
  for (const f of flips) arr[f] = mark;
  return make(arr.join(""), otherSide(side));
}

function count(b, c) { return [...b].filter((x) => x === c).length; }

function result(pos) {
  const side = sideChar(pos);
  const b = board(pos);
  if (settleSide(b, side) !== null) return null;
  const x = count(b, "X"), o = count(b, "O");
  if (x > o) return "win";
  if (x < o) return "loss";
  return "draw";
}

function opponent(pos) {
  const b = board(pos);
  const cands = legalMoves(b, "O");
  let best = null, bestFlips = -1;
  for (const i of cands) {
    const n = flipsFor(b, i, "O").length;
    if (n > bestFlips) { bestFlips = n; best = i; }
  }
  return String(best);
}

const START_BOARD = (() => {
  const a = new Array(N).fill(".");
  a[at(3, 3)] = "O"; a[at(3, 4)] = "X"; a[at(4, 3)] = "X"; a[at(4, 4)] = "O";
  return a.join("");
})();

export const game = defineGame({
  id: "reversi",
  title: "reversi",
  start: () => make(START_BOARD, "Y"),
  turn,
  moves,
  play,
  opponent,
  result,
  describe: (move) => { const [r, c] = rc(Number(move)); return `row ${r + 1}, col ${c + 1}`; },
  enumerable: false,
});

export const SIZE_ = SIZE;
export { board, sideChar, legalMoves, markOf };
