// pkgames core · a run: a fixed number of games, one PK turn at a time.
//
// A turn: you lock the move you want, it's sealed and tied to the round after
// next, the round's randomness picks one of the legal moves, the move is
// played, your intention is revealed, and the opponent replies by its rule.
//
// Log entries, in order, each with seq and an ISO time t:
//   run     { run, game, source, games }
//   seal    { turn, g, position, moves, hash, round, latest }   t = sealed time
//   beacon  { turn, round, randomness, signature, relay }
//   reveal  { turn, move, timestamp, nonce, index, played, hit, bits }
//   reply   { turn, g, move }                     the opponent's move
//   result  { g, result, position }               a game is over
//   end     { turns, hits, bits, games, wins }
//
// Everything after a seal follows from the log, so verifyLog replays the whole
// run: every seal, every draw, every opponent move and every result.

import { seal, checkSeal, SEAL_FORMAT } from "./commit.js";
import { drawIndex, DRAW_RULE } from "./draw.js";
import { randomHex } from "./hash.js";
import { summarize } from "./stats.js";

export const LOG_FORMAT = 1;
export const LEAD_ROUNDS = 2; // an intention is tied to the round after next

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round6 = (x) => Math.round(x * 1e6) / 1e6;

export function createRun({ game, source, games, now = () => Date.now() }) {
  if (!Number.isInteger(games) || games < 1) throw new Error("a run needs a number of games");
  const id = randomHex(4);
  const log = [];
  const turns = [];     // { n, g, position, moves, k, intent, round, beacon, index, played, hit, bits, reply }
  const finished = [];  // { g, result, position, odds }
  let g = 1;
  let position = game.start();
  let open = null;      // the sealed turn waiting for its round
  let lastRound = 0;

  function add(type, data, t) {
    const e = Object.freeze({ seq: log.length + 1, t: t || new Date(now()).toISOString(), type, ...data });
    log.push(e);
    return e;
  }

  const s = source.info;
  add("run", { run: id, game: game.id, source: { id: s.id, chainHash: s.chainHash, period: s.period }, games });

  // Let the opponent move until it's your turn or the game is over.
  function settle(n) {
    const replies = [];
    for (;;) {
      const r = game.result(position);
      if (r) {
        const o = game.odds(game.start());
        finished.push({ g, result: r, position, odds: o });
        add("result", { g, result: r, position });
        return { replies, result: r };
      }
      if (game.turn(position) !== "opponent") return { replies, result: null };
      const m = String(game.opponent(position));
      add("reply", { turn: n, g, move: m });
      replies.push(m);
      position = game.play(position, m);
    }
  }

  function nextGame() {
    if (!game.result(position)) throw new Error("this game isn't over");
    if (g >= games) throw new Error("the run is over");
    g++;
    position = game.start();
    return settle(turns.length).replies;
  }

  async function lock(move) {
    if (open) throw new Error("a turn is already sealed");
    if (complete()) throw new Error("the run is over");
    if (!game.isMove(position, move)) throw new Error("not a legal move here");
    let latest = null;
    try { latest = (await source.latest()).round; } catch (e) { latest = null; }
    // The round after next, by the beacon and by this device's clock,
    // whichever is later, as in precog.
    const clockRound = source.roundAt(now());
    let round = Math.max(latest !== null ? latest : 0, clockRound) + LEAD_ROUNDS;
    if (round <= lastRound) round = lastRound + 1;
    lastRound = round;
    const n = turns.length + 1;
    const moves = game.moves(position);
    const timestamp = new Date(now()).toISOString();
    const { hash, secret } = await seal({ game: game.id, position, move: String(move), round, timestamp });
    add("seal", { turn: n, g, position, moves: moves.length, hash, round, latest }, timestamp);
    open = { n, g, position, moves, secret, hash, round };
    return { n, hash, round, k: moves.length, publishAt: source.timeOf(round), clockAhead: latest !== null && clockRound > latest + 1 };
  }

  // Wait for the sealed turn's round and fetch it. Keeps trying until it
  // arrives; a round is published whether or not anyone is watching.
  async function fetchRound({ onWait, signal } = {}) {
    if (!open) throw new Error("no sealed turn");
    const due = source.timeOf(open.round) + 250;
    if (due > now()) await sleep(due - now());
    let tries = 0;
    for (;;) {
      if (signal && signal.aborted) throw new Error("stopped");
      try {
        return await source.get(open.round);
      } catch (e) {
        tries++;
        if (onWait) onWait({ tries, error: e, round: open.round });
        await sleep(Math.min(15000, 700 * 2 ** Math.min(tries, 5)));
      }
    }
  }

  async function resolve(beacon) {
    const o = open;
    if (!o) throw new Error("no sealed turn");
    if (beacon.round !== o.round) throw new Error("that beacon is for another round");
    add("beacon", { turn: o.n, round: beacon.round, randomness: beacon.randomness, signature: beacon.signature, relay: beacon.relay || null });
    const k = o.moves.length;
    const index = await drawIndex(beacon.randomness, k);
    const played = o.moves[index];
    const hit = played === o.secret.move;
    const bits = hit ? Math.log2(k) : 0;
    add("reveal", {
      turn: o.n, move: o.secret.move, timestamp: o.secret.timestamp, nonce: o.secret.nonce,
      index, played, hit, bits: round6(bits),
    });
    open = null;
    position = game.play(position, played);
    const after = settle(o.n);
    const t = {
      n: o.n, g: o.g, position: o.position, moves: o.moves, k, intent: o.secret.move,
      round: o.round, beacon, index, played, hit, bits, replies: after.replies, result: after.result,
    };
    turns.push(t);
    return t;
  }

  settle(0); // a game where the opponent moves first starts with its reply

  const complete = () => finished.length >= games;
  const summary = () => summarize(turns, finished);

  // ---------- quick local play ----------
  // An offline mode with no seal and no beacon: the move is picked by this
  // device's own RNG, synchronously, so a game is fully playable with no
  // network at all. Deliberately not written to `log`/exportData, so a
  // quick-play run never masquerades as a beacon-backed one when exported.
  function quickPlay(move) {
    if (complete()) throw new Error("the run is over");
    if (!game.isMove(position, move)) throw new Error("not a legal move here");
    const n = turns.length + 1;
    const moves = game.moves(position);
    const index = Math.floor(Math.random() * moves.length);
    const played = moves[index];
    const hit = played === String(move);
    const bits = hit ? Math.log2(moves.length) : 0;
    position = game.play(position, played);
    const replies = [];
    for (;;) {
      const r = game.result(position);
      if (r) { finished.push({ g, result: r, position, odds: game.odds(game.start()) }); break; }
      if (game.turn(position) !== "opponent") break;
      const m = String(game.opponent(position));
      replies.push(m);
      position = game.play(position, m);
    }
    const t = { n, g, position, moves, k: moves.length, intent: String(move), round: null, beacon: null, index, played, hit, bits: round6(bits), replies, result: game.result(position) ? finished[finished.length - 1].result : null };
    turns.push(t);
    return t;
  }

  function quickNextGame() {
    if (!game.result(position)) throw new Error("this game isn't over");
    if (g >= games) throw new Error("the run is over");
    g++;
    position = game.start();
    const replies = [];
    for (;;) {
      const r = game.result(position);
      if (r) { finished.push({ g, result: r, position, odds: game.odds(game.start()) }); break; }
      if (game.turn(position) !== "opponent") break;
      const m = String(game.opponent(position));
      replies.push(m);
      position = game.play(position, m);
    }
    return { replies };
  }

  function end() {
    const sum = summary();
    add("end", { turns: turns.length, hits: sum.hits.hits, bits: round6(sum.bits.total), games: finished.length, wins: sum.games.wins });
    return sum;
  }

  function exportData() {
    return {
      app: "pkgames", format: LOG_FORMAT, game: game.id, run: id,
      seal: { hash: "SHA-256", preimage: SEAL_FORMAT },
      draw: DRAW_RULE,
      source: source.info,
      entries: log.slice(),
    };
  }

  return {
    id, log, turns, finished, game, source, games,
    get g() { return g; },
    get position() { return position; },
    get sealed() { return open ? { n: open.n, round: open.round, hash: open.hash } : null; },
    complete, lock, fetchRound, resolve, nextGame, end, exportData, summary,
    quickPlay, quickNextGame,
  };
}

// Check a whole log offline: replay the run from its first position, and
// check every seal, beacon signature, draw, opponent move and result.
export async function verifyLog(data, { game, source }) {
  const problems = [];
  const turns = [];
  const finished = [];
  let checked = 0, good = 0;
  const done = () => ({ checked, good, problems, summary: summarize(turns, finished), turns, finished });
  if (!data || data.app !== "pkgames" || !Array.isArray(data.entries)) {
    problems.push("not a pkgames log");
    return done();
  }
  if (data.game !== game.id) problems.push(`log is for ${data.game}, not ${game.id}`);
  const head = data.entries.find((e) => e.type === "run");
  if (!head) { problems.push("log has no run entry"); return done(); }
  if (head.source && head.source.chainHash && head.source.chainHash !== source.info.chainHash) {
    problems.push("log uses a different beacon chain");
  }

  let g = 1;
  let position = game.start();
  let seal_ = null, beacon = null;
  let lastSeq = 0;
  let broken = false; // once the replay goes wrong, later turns can't be checked
  const stop = (msg) => { problems.push(msg); broken = true; };

  let between = false; // a game just ended; the next seal or reply starts the next one
  for (const e of data.entries) {
    if (broken) break;
    if (typeof e.seq !== "number" || e.seq <= lastSeq) { stop(`entry ${e.seq} is out of order`); break; }
    lastSeq = e.seq;
    if (between && (e.type === "seal" || e.type === "reply")) {
      g++;
      position = game.start();
      between = false;
    }
    if (e.type === "seal") {
      if (seal_) { stop(`turn ${e.turn}: sealed while another turn was open`); break; }
      if (e.g !== g) { stop(`turn ${e.turn}: game number ${e.g}, expected ${g}`); break; }
      if (e.position !== position) { stop(`turn ${e.turn}: position doesn't follow from the log`); break; }
      if (game.turn(position) !== "you") { stop(`turn ${e.turn}: sealed when it wasn't your turn`); break; }
      if (e.moves !== game.moves(position).length) { stop(`turn ${e.turn}: wrong number of legal moves`); break; }
      seal_ = e;
    } else if (e.type === "beacon") {
      if (!seal_ || e.turn !== seal_.turn) { stop(`turn ${e.turn}: beacon without its seal`); break; }
      beacon = e;
    } else if (e.type === "reveal") {
      checked++;
      const n = e.turn;
      const s = seal_, b = beacon;
      const fail = (msg) => problems.push(`turn ${n}: ${msg}`);
      if (!s || s.turn !== n) { stop(`turn ${n}: revealed without a seal`); break; }
      if (!b || b.turn !== n) { stop(`turn ${n}: revealed without a beacon`); break; }
      seal_ = null; beacon = null;
      const moves = game.moves(position);
      // The draw and the move played: needed to carry on replaying.
      const ok = b.round === s.round && (await source.verify(b));
      if (!ok) { stop(`turn ${n}: round ${b.round} fails the beacon's signature check`); break; }
      const index = await drawIndex(b.randomness, moves.length);
      const played = moves[index];
      if (index !== e.index || played !== e.played) { stop(`turn ${n}: move played doesn't follow from the beacon`); break; }
      let fine = true;
      if (e.timestamp !== s.t) { fail("reveal timestamp differs from the seal's"); fine = false; }
      else if (!(await checkSeal(s.hash, { game: data.game, position: s.position, move: e.move, round: s.round, timestamp: e.timestamp, nonce: e.nonce }))) { fail("does not match its seal"); fine = false; }
      else if (!(Date.parse(s.t) < source.timeOf(s.round))) { fail("sealed after its round was published"); fine = false; }
      else if (s.latest !== null && s.latest !== undefined && !(s.latest < s.round)) { fail("round had already been published when sealed"); fine = false; }
      else if (!moves.includes(e.move)) { fail("the intended move wasn't legal"); fine = false; }
      const hit = played === e.move;
      const bits = hit ? Math.log2(moves.length) : 0;
      if (fine && (hit !== e.hit || Math.abs(bits - e.bits) > 1e-5)) { fail("score doesn't match"); fine = false; }
      if (fine) {
        good++;
        turns.push({ n, k: moves.length, hit });
      }
      position = game.play(position, played);
    } else if (e.type === "reply") {
      if (game.turn(position) !== "opponent") { stop(`turn ${e.turn}: opponent moved out of turn`); break; }
      const m = String(game.opponent(position));
      if (m !== e.move) { stop(`turn ${e.turn}: opponent's move doesn't follow its rule`); break; }
      position = game.play(position, m);
    } else if (e.type === "result") {
      const r = game.result(position);
      if (e.g !== g || r !== e.result || e.position !== position) { stop(`game ${e.g}: result doesn't follow from the moves`); break; }
      finished.push({ g, result: r, position, odds: game.odds(game.start()) });
      between = true;
    }
  }
  if (!broken && seal_) problems.push(`turn ${seal_.turn} was sealed but never resolved`);
  return done();
}
