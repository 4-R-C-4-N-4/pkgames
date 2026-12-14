// pkgames · reversi, in the browser. No build step, no storage.
import { mountBoardApp } from "../ui/boardgame.js";
import { game, board, sideChar, markOf } from "../games/reversi.js";
import { $ } from "../ui/shared.js";

const SIZE = 8;
const boardEl = $("board");
const cells = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cellbtn revcell";
  b.dataset.move = String(i);
  b.addEventListener("click", () => api.choose(String(i)));
  boardEl.appendChild(b);
  return b;
});

function drawBoard(pos, { hits, want, yourTurn, quick }) {
  const b = board(pos);
  cells.forEach((el, i) => {
    const c = b[i];
    el.innerHTML = c === "." ? "" : `<span class="disc ${c}"></span>`;
    el.className = "cellbtn revcell" + (hits.includes(String(i)) ? " hit" : "");
    const ok = game.isMove(pos, String(i));
    el.setAttribute("aria-label", `Row ${Math.floor(i / SIZE) + 1}, column ${i % SIZE + 1}: ${c === "." ? "empty" : c === "X" ? "dark" : "light"}`);
    el.disabled = !yourTurn || !ok;
    el.classList.toggle("legal", ok && yourTurn);
    el.classList.toggle("want", !quick && want === String(i));
    el.classList.toggle("sealed", !quick && want === String(i));
  });
}

const api = mountBoardApp({
  game,
  runGames: 3,
  logPrefix: "pkgames-reversi",
  describeMove: (m) => { const i = Number(m); return `row ${Math.floor(i / SIZE) + 1}, col ${(i % SIZE) + 1}`; },
  movesLabel: (k) => `${k} legal move${k === 1 ? "" : "s"}`,
  drawBoard,
});
