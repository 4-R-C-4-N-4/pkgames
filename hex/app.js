// pkgames · hex, in the browser. No build step, no storage.
import { mountBoardApp } from "../ui/boardgame.js";
import { game, SIZE } from "../games/hex.js";
import { $ } from "../ui/shared.js";

const boardEl = $("board");
const cells = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cellbtn hexcell";
  const r = Math.floor(i / SIZE);
  b.style.gridColumn = `${2 * (i % SIZE) + r + 1} / span 2`;
  b.style.gridRow = String(r + 1);
  b.dataset.move = String(i);
  b.addEventListener("click", () => api.choose(String(i)));
  boardEl.appendChild(b);
  return b;
});

function drawBoard(pos, { hits, want, yourTurn, quick }) {
  cells.forEach((b, i) => {
    const c = pos[i];
    b.setAttribute("aria-label", `Row ${Math.floor(i / SIZE) + 1}, column ${i % SIZE + 1}: ${c === "." ? "empty" : c}`);
    b.textContent = c === "." ? "" : c;
    b.className = "cellbtn hexcell" + (c === "X" ? " X" : c === "O" ? " O" : "") + (hits.includes(String(i)) ? " hit" : "");
    const ok = game.isMove(pos, String(i));
    b.disabled = !yourTurn || !ok;
    b.classList.toggle("want", !quick && want === String(i));
    b.classList.toggle("sealed", !quick && want === String(i));
  });
}

const api = mountBoardApp({
  game,
  runGames: 3,
  logPrefix: "pkgames-hex",
  describeMove: (m) => { const i = Number(m); return `row ${Math.floor(i / SIZE) + 1}, col ${(i % SIZE) + 1}`; },
  movesLabel: (k) => `${k} empty cell${k === 1 ? "" : "s"}`,
  drawBoard,
});
