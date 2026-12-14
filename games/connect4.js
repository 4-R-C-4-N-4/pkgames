// pkgames · four-in-row.
//
// A dropped-piece board game, 7 columns by 6 rows (our own layout, not a
// reproduction of any branded board or packaging): whoever gets four of
// their pieces in a row — across, up-down, or diagonal — first wins.
//
// A position is 42 characters, row 0 (the top) first, column 0 (the left)
// first within a row: "X" is you, "O" the opponent, "." empty. You're X and
// drop first, so it's your turn whenever there are as many X as O.
//
// Your legal moves are the columns that aren't full, left to right, as
// text "0".."6", and the beacon's draw is an index into that list.
//
// The opponent's rule, fixed and public: drop in a column that completes
// four of its own, else a column that blocks four of yours, else the
// column closest to the centre (3, 2, 4, 1, 5, 0, 6).

import { defineGame } from "../core/game.js";

export const COLS = 7;
export const ROWS = 6;
export const OPPONENT_ORDER = [3, 2, 4, 1, 5, 0, 6];

const idx = (r, c) => r * COLS + c;
const count = (pos, c) => [...pos].filter((x) => x === c).length;

// the row a piece dropped in column c would land on, or -1 if the column is full
function landingRow(pos, c) {
  for (let r = ROWS - 1; r >= 0; r--) if (pos[idx(r, c)] === ".") return r;
  return -1;
}

function openCols(pos) {
  const out = [];
  for (let c = 0; c < COLS; c++) if (landingRow(pos, c) >= 0) out.push(c);
  return out;
}

function drop(pos, c, mark) {
  const r = landingRow(pos, c);
  if (r < 0) throw new Error(`column ${c} is full`);
  const i = idx(r, c);
  return pos.slice(0, i) + mark + pos.slice(i + 1);
}

const DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

export function winLine(pos, mark) {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      if (pos[idx(r, c)] !== mark) continue;
      for (const [dr, dc] of DIRS) {
        const line = [idx(r, c)];
        for (let k = 1; k < 4; k++) {
          const rr = r + dr * k, cc = c + dc * k;
          if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS || pos[idx(rr, cc)] !== mark) break;
          line.push(idx(rr, cc));
        }
        if (line.length === 4) return line;
      }
    }
  }
  return null;
}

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

function moves(pos) {
  return turn(pos) ? openCols(pos).map(String) : [];
}

function play(pos, move) {
  const c = Number(move);
  if (!moves(pos).includes(String(c))) throw new Error(`column ${move} isn't open`);
  return drop(pos, c, turn(pos) === "you" ? "X" : "O");
}

function opponent(pos) {
  const open = openCols(pos);
  const win = open.find((c) => winLine(drop(pos, c, "O"), "O"));
  if (win !== undefined) return String(win);
  const block = open.find((c) => winLine(drop(pos, c, "X"), "X"));
  if (block !== undefined) return String(block);
  return String(OPPONENT_ORDER.find((c) => open.includes(c)));
}

export const game = defineGame({
  id: "connect4",
  title: "four-in-row",
  start: () => ".".repeat(ROWS * COLS),
  turn,
  moves,
  play,
  opponent,
  result,
  describe: (move) => `column ${Number(move) + 1}`,
  enumerable: false,
});
