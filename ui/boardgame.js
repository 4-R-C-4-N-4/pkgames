// pkgames · generic board-game engine shared by nim, connect4, mancala, hex
// and reversi. Each game's own app.js supplies only board-specific bits
// (cell layout, marks, move<->cell mapping); this file wires up the drand
// run life cycle, the Record, log export/check, keyboard, and a quick local
// play mode that never touches the network — the same protocol shape as
// tictactoe/app.js, factored out so five games don't repeat it five times.
//
// config:
//   game, source, runGames
//   cells(pos) -> array the renderer needs (board-specific; opaque here)
//   drawBoard(pos, { fresh, hits, yourTurn }) -> void   (renders the board)
//   describeMove(move) -> text
//   movesLabel(k) -> text for "k legal moves" (defaults to "k options")
//   onLocalMove(move) is called for quick play; quick play never seals or
//     calls the beacon — it plays instantly with a locally-seeded RNG.
import { drandSource, createRun, verifyLog, hasCrypto, oneIn, fmtP } from "../core/index.js";
import {
  $, fmtRound, short, pad, C_TAG, C_DIM,
  setupModes, createRecord, showVerify, setupLogCheck, downloadLog,
} from "./shared.js";

export function mountBoardApp(cfg) {
  const { game, runGames = 7, logPrefix, drawBoard, describeMove, movesLabel } = cfg;
  const source = drandSource();
  const body = document.body;
  const START_ODDS = game.odds(game.start());

  let run = null;
  let want = null;
  let busy = false;
  let between = false;
  let quick = false; // local quick-play mode: no beacon, no seal, instant

  function hitsInGame(g) {
    return run.turns.filter((t) => t.g === g && t.hit).map((t) => t.played);
  }

  function state() {
    return { busy, between, run, want, quick };
  }

  function render() {
    const yourTurn = !busy && !between && run && !run.complete() && game.turn(run.position) === "you";
    drawBoard(run.position, { hits: hitsInGame(run.g), want, yourTurn, quick });
    renderPush();
  }

  function renderPush() {
    const lock = $("btn-lock");
    if (quick) {
      lock.hidden = true;
      $("push-name").textContent = game.turn(run.position) === "you"
        ? "Your turn. Tap the move you want."
        : "Quick play: the opponent is moving…";
      $("push-odds").textContent = "offline · no beacon, no seal";
      return;
    }
    lock.hidden = false;
    if (between) {
      $("push-name").textContent = run.complete() ? "That was the last game." : `Game ${run.g} is over.`;
      $("push-odds").textContent = run.complete() ? "see how the run went" : `${runGames - run.g} to go`;
      lock.textContent = run.complete() ? "See the run" : "Next game";
      lock.disabled = busy;
      return;
    }
    lock.textContent = "Lock it in";
    const k = game.moves(run.position).length;
    if (want === null) {
      $("push-name").textContent = "Tap the move you want.";
      $("push-odds").textContent = `${movesLabel ? movesLabel(k) : `${k} options`} · the beacon picks your move`;
    } else {
      $("push-name").textContent = `Push for ${describeMove(want)}`;
      $("push-odds").textContent = `1 in ${k} · ${Math.log2(k).toFixed(2)} bits if it lands there`;
    }
    lock.disabled = busy || want === null;
  }

  function choose(move) {
    if (busy || between || !run || run.complete()) return;
    if (quick) { quickPlay(move); return; }
    if (!game.isMove(run.position, move)) return;
    want = want === move ? null : move;
    render();
  }

  function setBusy(v) {
    busy = v;
    // A seal belongs to this run until the signed draw and replies settle.
    if ($("btn-quick")) $("btn-quick").disabled = v;
    render();
  }

  // The engine has already settled the turn. Replay the recorded moves on
  // a display-only position, without drawing again or modifying the log.
  // Reading time is independent of animation / reduced-motion preferences.
  const beat = () => new Promise(resolve => setTimeout(resolve, 800));
  async function showMoves(t, before) {
    let pos = game.play(before, t.played);
    const show = () => drawBoard(pos, { hits: hitsInGame(t.g), want: null, yourTurn: false, quick });
    const player = `You: ${describeMove(t.played)}`;
    $("verdict").textContent = `${player} · ${t.hit ? `hit ✓ · ${t.bits.toFixed(2)} bits` : `wanted ${describeMove(t.intent)}`}`;
    $("push-name").textContent = "Your move";
    $("push-odds").textContent = "";
    $("status").textContent = t.replies.length ? "Rival to move…" : t.result ? "" : "You go again.";
    show();
    for (const [i, m] of t.replies.entries()) {
      await beat();
      pos = game.play(pos, m);
      const reply = cfg.describeReply ? cfg.describeReply(m) : describeMove(m);
      line("dim", `     opponent → ${reply}`);
      show();
      $("push-name").textContent = "Rival’s move";
      const next = i + 1 < t.replies.length ? "Rival goes again…" : t.result ? "" : "Your turn.";
      $("status").textContent = `Rival: ${reply}. ${next}`;
    }
  }

  async function quickPlay(move) {
    if (busy || between || !run || run.complete()) return;
    if (!game.isMove(run.position, move)) return;
    setBusy(true);
    const before = run.position;
    const t = run.quickPlay(move);
    want = null;
    updateTally();
    await showMoves(t, before);
    if (t.result) {
      $("status").textContent += " " + { win: "You win.", draw: "A draw.", loss: "Rival wins." }[t.result];
      await beat();
      if (run.complete()) { setBusy(false); return finish(); }
      run.quickNextGame();
      $("verdict").textContent = "";
      $("status").textContent = `Game ${run.g}. Your turn.`;
      updateTally();
    }
    setBusy(false);
  }

  const setMode = setupModes();

  document.addEventListener("keydown", (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.target.closest("input, summary")) return;
    if (e.key === "Enter" && !$("btn-lock").disabled && !quick && document.activeElement?.tagName !== "BUTTON") { e.preventDefault(); onLock(); }
    if (e.key === "Escape" && !busy && !between && !quick) { want = null; render(); }
  });

  const screen = $("screen");
  const { line, typeInto } = createRecord(screen);

  function updateTally() {
    const s = run.summary();
    $("game-no").textContent = Math.min(run.g, runGames);
    $("hits").textContent = s.hits.hits;
    $("bits").textContent = s.bits.total.toFixed(1);
    $("expected").textContent = s.bits.expected.toFixed(1);
  }

  function startRun() {
    run = createRun({ game, source, games: runGames });
    want = null;
    between = false;
    quick = $("btn-quick") ? $("btn-quick").getAttribute("aria-pressed") === "true" : false;
    if ($("btn-export-now")) $("btn-export-now").disabled = quick;
    body.classList.remove("done");
    $("results").hidden = true;
    $("run-length").textContent = runGames;
    screen.textContent = "";
    if (quick) {
      line("head", `⟡ quick play · ${game.title} · ${runGames} games · offline, no beacon`);
    } else {
      line("head", `⟡ run ${run.id} · ${game.title} · ${runGames} games · beacon ${source.info.network}`);
      line("dim", `  chain ${short(source.info.chainHash)} · a round every ${source.info.period}s`);
    }
    line("dim", `  game 1`);
    $("verdict").textContent = "";
    $("status").textContent = quick ? "Your turn. Tap the move you want." : "Tap the move you want; the beacon decides it.";
    $("seal-line").textContent = "";
    console.log(`%c⟡ pkgames%c  new run ${run.id}`, C_TAG, C_DIM);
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
    $("status").textContent = `Game ${run.g}. Tap the move you want.`;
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
    const { n, hash, round, k, publishAt, clockAhead } = sealed;
    console.log(`%c⟡ pkgames%c  turn ${pad(n)} sealed → round ${fmtRound(round)}\n%c${hash}`, C_TAG, C_DIM, "color:#e9e6df;font-family:monospace");
    const row = line("seal current", `<span class="seq">${pad(n)}</span><span class="what">sealed </span><span class="hash"></span><span class="dim"> · ${k} options → round ${fmtRound(round)}</span>`);
    $("seal-line").textContent = `sealed ${short(hash)} → round ${fmtRound(round)}`;
    typeInto(row.querySelector(".hash"), hash);

    let waitingNote = "";
    if (clockAhead) line("dim", `  this device's clock is ahead of the beacon, so the wait is a little longer`);
    const tick = setInterval(() => {
      const s = (publishAt - Date.now()) / 1000;
      $("status").textContent = waitingNote ||
        (s > 0 ? `Holding ${describeMove(intent)}. Round ${fmtRound(round)} picks your move in ${s.toFixed(1)}s.` : `Fetching round ${fmtRound(round)}…`);
    }, 100);
    let beacon;
    try {
      beacon = await run.fetchRound({
        onWait: ({ tries }) => { if (tries >= 2) waitingNote = `The beacon isn't answering yet. Still trying for round ${fmtRound(round)}.`; },
      });
    } finally {
      clearInterval(tick);
    }
    const t = await run.resolve(beacon);
    row.classList.remove("current");
    await reveal(t);
  }

  async function reveal(t) {
    line("beacon", `<span class="seq">${pad(t.n)}</span><span class="what">round ${fmtRound(t.round)} </span><span class="dim">${short(t.beacon.randomness)} · signature ✓</span>`);
    line("out" + (t.hit ? " hit" : ""), `⟶ ${describeMove(t.played)} · you pushed ${describeMove(t.intent)} · ${t.hit ? `hit, ${t.bits.toFixed(2)} bits` : `miss (1 in ${t.k})`}`);
    console.log(`%c⟡ pkgames%c  turn ${pad(t.n)} · round ${fmtRound(t.round)} → index ${t.index} of ${t.k} → ${t.played} · ${t.hit ? "hit" : "miss"}`, C_TAG, C_DIM);
    want = null;
    $("seal-line").textContent = `round ${fmtRound(t.round)} · ${short(t.beacon.randomness)} · signature ✓`;
    updateTally();
    await showMoves(t, t.position);
    if (t.result) {
      const word = { win: "You win.", draw: "A draw.", loss: "The opponent wins." }[t.result];
      const p = START_ODDS ? START_ODDS[t.result] : null;
      $("status").textContent = p !== null ? `${word} By chance alone, ${(p * 100).toFixed(1)}% of games end this way.` : word;
      line("out" + (t.result === "win" ? " hit" : ""), `⟶ game ${t.g}: ${t.result}${p !== null ? ` · by chance ${(p * 100).toFixed(1)}%` : ""}`);
      between = true;
      setBusy(false);
      return;
    }
    setBusy(false);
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
      `<tr><td>games won</td><td>${s.games.played}</td><td>${s.games.wins}</td><td>${s.games.expectedWins !== null ? s.games.expectedWins.toFixed(1) : "–"}</td><td>${s.games.p !== null ? fmtP(s.games.p) : "–"}</td></tr>`;
    $("r-strip").innerHTML = run.finished.map((f, i) =>
      `<li class="${f.result}"><span class="mini-txt">${i + 1}</span><span>${f.result}</span></li>`).join("");
    line("head", `⟡ run ${run.id} done · ${s.hits.hits} hits in ${s.turns} moves · ${s.bits.total.toFixed(2)} bits against ${s.bits.expected.toFixed(2)} by chance · ${s.games.wins} of ${s.games.played} games won`);
    console.log(`%c⟡ pkgames%c  run ${run.id} done · ${s.bits.total.toFixed(2)} bits`, C_TAG, C_DIM);
    if (!quick) showVerify($("r-verify"), { ...(await verifyLog(run.exportData(), { game, source })), game });
    else { $("r-verify").textContent = "Quick play isn't sealed by a beacon, so there's nothing to check."; $("r-verify").className = "verify"; }
    $("btn-export").hidden = quick;
  }

  const exportLog = () => downloadLog(run, logPrefix || `pkgames-${game.id}`);

  $("btn-lock").addEventListener("click", onLock);
  $("btn-new").addEventListener("click", startRun);
  $("btn-export").addEventListener("click", exportLog);
  if ($("btn-export-now")) $("btn-export-now").addEventListener("click", exportLog);
  if ($("log-file")) setupLogCheck($("log-file"), $("file-verify"), source);

  if ($("btn-quick")) {
    $("btn-quick").addEventListener("click", () => {
      const on = $("btn-quick").getAttribute("aria-pressed") !== "true";
      $("btn-quick").setAttribute("aria-pressed", String(on));
      startRun();
    });
  }

  window.pkgames = { game, source, verifyLog, get run() { return run; } };

  if (!hasCrypto()) {
    $("status").textContent = "This browser can't seal a push here. Open the page over https or from localhost.";
    $("btn-lock").disabled = true;
  } else {
    setMode("table");
    startRun();
  }

  return { choose, state, render, get run() { return run; } };
}
