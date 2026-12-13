// pkgames · tic-tac-toe, in the browser.
// No build step and no storage. The one outside call is the drand beacon.

import { drandSource, createRun, verifyLog, hasCrypto, oneIn, fmtP } from "../core/index.js";
import { game, winLine, SQUARE_NAMES } from "../games/tictactoe.js";
import {
  $, wait, fmtRound, short, pad, C_TAG, C_DIM,
  setupModes, createRecord, showVerify, setupLogCheck, downloadLog,
} from "../ui/shared.js";

const RUN_GAMES = 7;
const body = document.body;
const source = drandSource();
const START_ODDS = game.odds(game.start());

let run = null;
let want = null;      // the square you push for, as text "0".."8"
let busy = false;
let between = false;  // a game is over and the next one hasn't started

// ---------- the board ----------
const MARK = {
  X: '<svg viewBox="0 0 100 100" fill="none" stroke-width="9" stroke-linecap="round" aria-hidden="true"><path class="x" d="M22 22L78 78M78 22L22 78"/></svg>',
  O: '<svg viewBox="0 0 100 100" fill="none" stroke-width="9" aria-hidden="true"><circle class="o" cx="50" cy="50" r="30"/></svg>',
};
const boardEl = $("board");
const squares = SQUARE_NAMES.map((name, i) => {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "sq";
  b.dataset.i = String(i);
  b.setAttribute("role", "gridcell");
  b.addEventListener("click", () => choose(String(i)));
  boardEl.appendChild(b);
  return b;
});

function drawBoard(pos, { fresh = [], hits = [] } = {}) {
  const line = winLine(pos, "X") || winLine(pos, "O") || [];
  const yourTurn = !busy && !between && run && !run.complete() && game.turn(pos) === "you";
  squares.forEach((b, i) => {
    const c = pos[i];
    b.innerHTML = c === "." ? "" : MARK[c];
    b.classList.toggle("new", fresh.includes(String(i)));
    b.classList.toggle("hit", hits.includes(String(i)));
    b.classList.toggle("win-line", line.includes(i));
    b.disabled = !yourTurn || c !== ".";
    const who = c === "X" ? "X" : c === "O" ? "O" : "empty";
    b.setAttribute("aria-label", `${SQUARE_NAMES[i]}, ${who}`);
    b.setAttribute("aria-pressed", String(want === String(i)));
  });
}

function showWant(sealed = false) {
  squares.forEach((b) => {
    const on = want === b.dataset.i;
    b.classList.toggle("want", on);
    b.classList.toggle("sealed", on && sealed);
    b.setAttribute("aria-pressed", String(on));
  });
}

function hitsInGame(g) {
  return run.turns.filter((t) => t.g === g && t.hit).map((t) => t.played);
}

// ---------- your push ----------
function choose(sq) {
  if (busy || between || !run || run.complete()) return;
  if (!game.isMove(run.position, sq)) return;
  want = want === sq ? null : sq;
  showWant();
  renderPush();
}

function renderPush() {
  const lock = $("btn-lock");
  if (between) {
    $("push-name").textContent = run.complete() ? "That was the last game." : `Game ${run.g} is over.`;
    $("push-odds").textContent = run.complete() ? "see how the run went" : `${RUN_GAMES - run.g} to go`;
    lock.textContent = run.complete() ? "See the run" : "Next game";
    lock.disabled = busy;
    return;
  }
  lock.textContent = "Lock it in";
  const k = game.moves(run.position).length;
  if (want === null) {
    $("push-name").textContent = "Tap the square you want.";
    $("push-odds").textContent = `${k} empty · the beacon picks your move`;
  } else {
    $("push-name").textContent = `Push for the ${SQUARE_NAMES[Number(want)]}`;
    $("push-odds").textContent = `1 in ${k} · ${Math.log2(k).toFixed(2)} bits if it lands there`;
  }
  lock.disabled = busy || want === null;
}

function setBusy(v) {
  busy = v;
  drawBoard(run.position, { hits: hitsInGame(run.g) });
  showWant(v && want !== null);
  renderPush();
}

// ---------- views and keys ----------
const setMode = setupModes();

document.addEventListener("keydown", (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, summary")) return;
  if (/^[1-9]$/.test(e.key)) { choose(String(Number(e.key) - 1)); return; }
  if (e.key === "Enter" && !$("btn-lock").disabled && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); onLock(); }
  if (e.key === "Escape" && !busy && !between) { want = null; showWant(); renderPush(); }
});

// ---------- the record ----------
const screen = $("screen");
const { line, typeInto } = createRecord(screen);

function updateTally() {
  const s = run.summary();
  $("game-no").textContent = Math.min(run.g, RUN_GAMES);
  $("hits").textContent = s.hits.hits;
  $("bits").textContent = s.bits.total.toFixed(1);
  $("expected").textContent = s.bits.expected.toFixed(1);
}

// ---------- a run ----------
function startRun() {
  run = createRun({ game, source, games: RUN_GAMES });
  want = null;
  between = false;
  body.classList.remove("done");
  $("results").hidden = true;
  $("run-length").textContent = RUN_GAMES;
  screen.textContent = "";
  line("head", `⟡ run ${run.id} · ${game.title} · ${RUN_GAMES} games · beacon ${source.info.network}`);
  line("dim", `  chain ${short(source.info.chainHash)} · a round every ${source.info.period}s · O takes a win, else centre, corners, edges`);
  line("dim", `  game 1`);
  $("verdict").textContent = "";
  $("status").textContent = "You're X. Tap the square you want; the beacon decides where your X goes.";
  $("seal-line").textContent = "";
  console.log(`%c⟡ pkgames%c  new run ${run.id}. Your first move isn't anywhere yet.`, C_TAG, C_DIM);
  updateTally();
  setBusy(false);
}

function onLock() {
  if (between) return run.complete() ? finish() : nextGame();
  return lock();
}

function nextGame() {
  run.nextGame();
  between = false;
  want = null;
  line("dim", `  game ${run.g}`);
  $("verdict").textContent = "";
  $("status").textContent = `Game ${run.g}. Tap the square you want.`;
  $("seal-line").textContent = "";
  updateTally();
  setBusy(false);
}

async function lock() {
  if (busy || want === null || !run) return;
  const intent = want;
  setBusy(true);
  $("status").textContent = "Sealing your push…";
  let sealed;
  try {
    sealed = await run.lock(intent);
  } catch (e) {
    $("status").textContent = "Couldn't seal that. Try again.";
    setBusy(false);
    return;
  }
  showWant(true);
  const { n, hash, round, k, publishAt, clockAhead } = sealed;
  console.log(`%c⟡ pkgames%c  turn ${pad(n)} sealed → round ${fmtRound(round)}\n%c${hash}`, C_TAG, C_DIM, "color:#e9e6df;font-family:monospace");
  const row = line("seal current", `<span class="seq">${pad(n)}</span><span class="what">sealed </span><span class="hash"></span><span class="dim"> · ${k} squares → round ${fmtRound(round)}</span>`);
  $("seal-line").textContent = `sealed ${short(hash)} → round ${fmtRound(round)}`;
  typeInto(row.querySelector(".hash"), hash);

  let waitingNote = "";
  if (clockAhead) line("dim", `  this device's clock is ahead of the beacon, so the wait is a little longer`);
  const tick = setInterval(() => {
    const s = (publishAt - Date.now()) / 1000;
    $("status").textContent = waitingNote ||
      (s > 0 ? `Hold the ${SQUARE_NAMES[Number(intent)]}. Round ${fmtRound(round)} picks your move in ${s.toFixed(1)}s.` : `Fetching round ${fmtRound(round)}…`);
  }, 100);
  let beacon;
  try {
    beacon = await run.fetchRound({
      onWait: ({ tries }) => {
        if (tries >= 2) waitingNote = `The beacon isn't answering yet. Your push stays locked to round ${fmtRound(round)}; still trying.`;
      },
    });
  } finally {
    clearInterval(tick);
  }
  const t = await run.resolve(beacon);
  row.classList.remove("current");
  await reveal(t);
}

async function reveal(t) {
  const landed = SQUARE_NAMES[Number(t.played)];
  const pushed = SQUARE_NAMES[Number(t.intent)];
  line("beacon", `<span class="seq">${pad(t.n)}</span><span class="what">round ${fmtRound(t.round)} </span><span class="dim">${short(t.beacon.randomness)} · signature ✓</span>`);
  line("out" + (t.hit ? " hit" : ""), `⟶ X ${landed} · you pushed ${pushed} · ${t.hit ? `hit, ${t.bits.toFixed(2)} bits` : `miss (1 in ${t.k})`}`);
  console.log(`%c⟡ pkgames%c  turn ${pad(t.n)} · round ${fmtRound(t.round)} → index ${t.index} of ${t.k} → ${landed} · ${t.hit ? "hit" : "miss"}`, C_TAG, C_DIM);

  // your X lands
  const afterX = t.position.slice(0, Number(t.played)) + "X" + t.position.slice(Number(t.played) + 1);
  want = null;
  showWant();
  drawBoard(afterX, { fresh: [t.played], hits: hitsInGame(t.g) });
  squares[Number(t.played)].classList.add("landed");
  $("verdict").textContent = t.hit ? `hit ✓ · ${t.bits.toFixed(2)} bits` : `miss · landed ${landed}`;
  $("status").textContent = t.hit ? `The ${landed}. Right where you pushed.` : `The ${landed}. You pushed for the ${pushed}.`;
  $("seal-line").textContent = `round ${fmtRound(t.round)} · ${short(t.beacon.randomness)} · signature ✓`;
  updateTally();

  // O replies
  let pos = afterX;
  for (const m of t.replies) {
    await wait(750);
    pos = pos.slice(0, Number(m)) + "O" + pos.slice(Number(m) + 1);
    line("dim", `     O ${SQUARE_NAMES[Number(m)]}`);
    drawBoard(pos, { fresh: [m], hits: hitsInGame(t.g) });
  }
  squares.forEach((b) => b.classList.remove("landed"));

  if (t.result) {
    const word = { win: "You win.", draw: "A draw.", loss: "O wins." }[t.result];
    const p = START_ODDS[t.result];
    $("status").textContent = `${word} By chance alone, ${(p * 100).toFixed(1)}% of games end this way.`;
    line("out" + (t.result === "win" ? " hit" : ""), `⟶ game ${t.g}: ${t.result} · by chance ${(p * 100).toFixed(1)}%`);
    between = true;
    setBusy(false);
    return;
  }
  setBusy(false);
}

function miniBoard(f) {
  const hits = hitsInGame(f.g);
  return [...f.position].map((c, i) =>
    `<span class="${c === "X" && hits.includes(String(i)) ? "H" : c}">${c === "." ? "" : c}</span>`).join("");
}

async function finish() {
  between = false;
  busy = true;
  const s = run.end();
  body.classList.add("done");
  $("results").hidden = false;
  $("r-bits").textContent = s.bits.total.toFixed(1);
  $("r-expected").textContent = s.bits.expected.toFixed(1);
  $("r-z").textContent = (s.bits.z >= 0 ? "+" : "") + s.bits.z.toFixed(2);
  $("r-p").textContent = `${s.bits.total.toFixed(1)} bits or more: p ≈ ${fmtP(s.bits.p)}, ${oneIn(s.bits.p)}.`;
  $("r-rows").innerHTML =
    `<tr><td>moves</td><td>${s.turns}</td><td>${s.hits.hits}</td><td>${s.hits.expected.toFixed(1)}</td><td>${fmtP(s.hits.p)}</td></tr>` +
    `<tr><td>games won</td><td>${s.games.played}</td><td>${s.games.wins}</td><td>${s.games.expectedWins.toFixed(1)}</td><td>${fmtP(s.games.p)}</td></tr>`;
  const strip = $("r-strip");
  strip.textContent = "";
  for (const f of run.finished) {
    const li = document.createElement("li");
    li.className = f.result;
    li.innerHTML = `<div class="mini" aria-hidden="true">${miniBoard(f)}</div><span>${f.result}</span>`;
    li.setAttribute("aria-label", `game ${f.g}: ${f.result}`);
    strip.appendChild(li);
  }
  line("head", `⟡ run ${run.id} done · ${s.hits.hits} hits in ${s.turns} moves · ${s.bits.total.toFixed(2)} bits against ${s.bits.expected.toFixed(2)} by chance · z ${s.bits.z.toFixed(2)} · ${s.games.wins} of ${s.games.played} games won`);
  console.log(`%c⟡ pkgames%c  run ${run.id} done · ${s.bits.total.toFixed(2)} bits · z ${s.bits.z.toFixed(2)} · p ${fmtP(s.bits.p)}`, C_TAG, C_DIM);
  showVerify($("r-verify"), { ...(await verifyLog(run.exportData(), { game, source })), game });
}

const exportLog = () => downloadLog(run, "pkgames-tictactoe");

$("btn-lock").addEventListener("click", onLock);
$("btn-new").addEventListener("click", startRun);
$("btn-export").addEventListener("click", exportLog);
$("btn-export-now").addEventListener("click", exportLog);
setupLogCheck($("log-file"), $("file-verify"), source);

// for the curious, in the console
window.pkgames = { game, source, verifyLog, get run() { return run; } };

if (!hasCrypto()) {
  $("status").textContent = "This browser can't seal a push here. Open the page over https or from localhost.";
  $("btn-lock").disabled = true;
} else {
  setMode("table");
  startRun();
}
