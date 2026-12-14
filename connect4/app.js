// pkgames · four-in-row, in the browser. No build step, no storage.
import { mountBoardApp } from "../ui/boardgame.js";
import { game, winLine, COLS, ROWS } from "../games/connect4.js";
import { $ } from "../ui/shared.js";

const boardEl = $("board");
boardEl.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
boardEl.style.gridTemplateRows = `repeat(${ROWS}, 1fr)`;
const cells = Array.from({ length: COLS * ROWS }, (_, i) => {
  const d = document.createElement("div");
  d.className = "cell";
  boardEl.appendChild(d);
  return d;
});

const colRow = document.createElement("div");
colRow.className = "col-row";
colRow.style.gridTemplateColumns = `repeat(${COLS}, 1fr)`;
boardEl.before(colRow);
const colBtns = Array.from({ length: COLS }, (_, c) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cellbtn col";
  b.textContent = String(c + 1);
  b.dataset.col = String(c);
  b.addEventListener("click", () => api.choose(String(c)));
  colRow.appendChild(b);
  return b;
});

function drawBoard(pos, { hits, want, yourTurn, quick }) {
  const win = winLine(pos, "X") || winLine(pos, "O") || [];
  cells.forEach((d, i) => {
    const c = pos[i];
    d.className = "cell" + (c === "." ? "" : " " + c) + (win.includes(i) ? " win" : "") + (hits.includes(String(i)) ? " hit" : "");
  });
  colBtns.forEach((b) => {
    const c = b.dataset.col;
    const ok = game.isMove(pos, c);
    b.disabled = !yourTurn || !ok;
    b.classList.toggle("want", !quick && want === c);
    b.classList.toggle("sealed", !quick && want === c);
  });
}

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, summary")) return;
  if (/^[1-7]$/.test(e.key)) api.choose(String(Number(e.key) - 1));
});

const api = mountBoardApp({
  game,
  runGames: 7,
  logPrefix: "pkgames-connect4",
  describeMove: (m) => `column ${Number(m) + 1}`,
  movesLabel: (k) => `${k} open column${k === 1 ? "" : "s"}`,
  drawBoard,
});
