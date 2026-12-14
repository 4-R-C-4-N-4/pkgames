// pkgames · mancala, in the browser. No build step, no storage.
import { mountBoardApp } from "../ui/boardgame.js";
import { game, parsePosition } from "../games/mancala.js";
import { $ } from "../ui/shared.js";

const boardEl = $("board");
// layout: opponent store | opponent pits 12..7 (right to left) | your store
// row2: your pits 0..5, your store on the right, opponent store on the left
const oppStoreEl = make("store opp");
const yourStoreEl = make("store you");
const oppPits = Array.from({ length: 6 }, () => make("pit opp"));
const yourPits = Array.from({ length: 6 }, (_, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "cellbtn pit you";
  b.dataset.move = String(i);
  b.addEventListener("click", () => api.choose(String(i)));
  return b;
});
function make(cls) { const d = document.createElement("div"); d.className = cls; return d; }

const top = document.createElement("div"); top.className = "row upper";
oppPits.slice().reverse().forEach((p) => top.appendChild(p));
const bottom = document.createElement("div"); bottom.className = "row bottom";
yourPits.forEach((p) => bottom.appendChild(p));
const mid = document.createElement("div"); mid.className = "mid";
mid.appendChild(oppStoreEl); mid.appendChild(bottom); mid.appendChild(yourStoreEl);
boardEl.appendChild(top);
boardEl.appendChild(mid);

function drawBoard(pos, { want, yourTurn, quick }) {
  const { pits } = parsePosition(pos);
  oppPits.forEach((p, i) => { p.textContent = pits[7 + i]; });
  oppStoreEl.textContent = pits[13];
  yourStoreEl.textContent = pits[6];
  yourPits.forEach((b, i) => {
    b.textContent = pits[i];
    b.setAttribute("aria-label", `Pit ${i + 1}: ${pits[i]} seeds`);
    const ok = game.isMove(pos, String(i));
    b.disabled = !yourTurn || !ok;
    b.classList.toggle("want", !quick && want === String(i));
    b.classList.toggle("sealed", !quick && want === String(i));
  });
}

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, summary")) return;
  if (/^[1-6]$/.test(e.key)) api.choose(String(Number(e.key) - 1));
});

const api = mountBoardApp({
  game,
  runGames: 5,
  logPrefix: "pkgames-mancala",
  describeMove: (m) => `bottom pit ${Number(m) + 1}`,
  describeReply: (m) => `top pit ${6 - Number(m)} from the left`,
  movesLabel: (k) => `${k} playable pit${k === 1 ? "" : "s"}`,
  drawBoard,
});
