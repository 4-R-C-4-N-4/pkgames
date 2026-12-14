// pkgames · hex.
//
// Our own hex-grid connection game, size x size (7x7). You (X) connect your
// top edge to your bottom edge; the opponent (O) connects left to right.
// There are no draws: once the board fills, exactly one side has connected.
//
// A position is size*size characters, row 0 first, column 0 first within a
// row: "X" you, "O" opponent, "." empty. You move first, so it's your turn
// whenever there are as many X as O.
//
// Your legal moves are the empty cells, in row-major order, as text indexes
// "0".."48", and the beacon's draw is an index into that list.
//
// The opponent's rule, fixed and public: the empty cell adjacent to the
// most existing O stones (ties broken by lowest index); with none placed
// yet, the centre cell.

import { defineGame } from "../core/game.js";

export const SIZE = 7;
const N = SIZE * SIZE;

const rc = (i) => [Math.floor(i / SIZE), i % SIZE];
const at = (r, c) => r * SIZE + c;
const inBounds = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;

// axial neighbours for a "flat" hex grid laid out as offset rows
const NEIGHBOURS = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
export function neighbours(i) {
  const [r, c] = rc(i);
  return NEIGHBOURS.map(([dr, dc]) => [r + dr, c + dc]).filter(([r2, c2]) => inBounds(r2, c2)).map(([r2, c2]) => at(r2, c2));
}

function connects(pos, mark) {
  // X: top row to bottom row; O: left column to right column
  const seen = new Array(N).fill(false);
  const stack = [];
  if (mark === "X") {
    for (let c = 0; c < SIZE; c++) if (pos[at(0, c)] === "X") stack.push(at(0, c));
  } else {
    for (let r = 0; r < SIZE; r++) if (pos[at(r, 0)] === "O") stack.push(at(r, 0));
  }
  stack.forEach((i) => (seen[i] = true));
  while (stack.length) {
    const i = stack.pop();
    const [r] = rc(i);
    if (mark === "X" && r === SIZE - 1) return true;
    const [, c] = rc(i);
    if (mark === "O" && c === SIZE - 1) return true;
    for (const j of neighbours(i)) {
      if (!seen[j] && pos[j] === mark) { seen[j] = true; stack.push(j); }
    }
  }
  return false;
}

function result(pos) {
  if (connects(pos, "X")) return "win";
  if (connects(pos, "O")) return "loss";
  if (!pos.includes(".")) return "draw"; // shouldn't happen in real hex, kept for safety
  return null;
}

const count = (pos, c) => [...pos].filter((x) => x === c).length;
function turn(pos) {
  if (result(pos)) return null;
  return count(pos, "X") === count(pos, "O") ? "you" : "opponent";
}

const empties = (pos) => [...pos].flatMap((x, i) => (x === "." ? [i] : []));
function moves(pos) { return turn(pos) ? empties(pos).map(String) : []; }

function play(pos, move) {
  const i = Number(move);
  if (!moves(pos).includes(String(i))) throw new Error(`cell ${move} isn't free`);
  const mark = turn(pos) === "you" ? "X" : "O";
  return pos.slice(0, i) + mark + pos.slice(i + 1);
}

function opponent(pos) {
  const free = empties(pos);
  if (count(pos, "O") === 0) {
    const centre = at(Math.floor(SIZE / 2), Math.floor(SIZE / 2));
    if (free.includes(centre)) return String(centre);
  }
  let best = null, bestScore = -1;
  for (const i of free) {
    const score = neighbours(i).filter((j) => pos[j] === "O").length;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return String(best);
}

export const game = defineGame({
  id: "hex",
  title: "hex",
  start: () => ".".repeat(N),
  turn,
  moves,
  play,
  opponent,
  result,
  describe: (move) => { const [r, c] = rc(Number(move)); return `row ${r + 1}, col ${c + 1}`; },
  enumerable: false,
});
