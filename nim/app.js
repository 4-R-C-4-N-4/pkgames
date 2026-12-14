// pkgames · nim, in the browser. No build step, no storage.
import { mountBoardApp } from "../ui/boardgame.js";
import { game, stonesLeft } from "../games/nim.js";
import { $ } from "../ui/shared.js";

const boardEl = $("board");
const takeRow = document.createElement("div");
takeRow.className = "take-row";
boardEl.after(takeRow);
const buttons = [1, 2, 3].map((n) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cellbtn take";
  b.textContent = `take ${n}`;
  b.dataset.move = String(n);
  b.addEventListener("click", () => api.choose(String(n)));
  takeRow.appendChild(b);
  return b;
});

function drawBoard(pos, { want, yourTurn, quick }) {
  const n = stonesLeft(pos);
  boardEl.innerHTML = Array.from({ length: n }, () => '<span class="stone" aria-hidden="true"></span>').join("");
  boardEl.setAttribute("aria-label", `${n} stone${n === 1 ? "" : "s"} left`);
  const legal = game.isMove(pos, undefined) ? [] : [];
  buttons.forEach((b) => {
    const m = b.dataset.move;
    const ok = game.isMove(pos, m);
    b.disabled = !yourTurn || !ok;
    b.classList.toggle("want", !quick && want === m);
    b.classList.toggle("sealed", !quick && want === m);
    b.setAttribute("aria-pressed", String(want === m));
  });
}

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, summary")) return;
  if (/^[123]$/.test(e.key)) api.choose(e.key);
});

const api = mountBoardApp({
  game,
  runGames: 7,
  logPrefix: "pkgames-nim",
  describeMove: (m) => `taking ${m}`,
  movesLabel: (k) => `${k} option${k === 1 ? "" : "s"}`,
  drawBoard,
});
