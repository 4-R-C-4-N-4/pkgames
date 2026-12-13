import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { game, SQUARE_NAMES } from "../games/tictactoe.js";
import { createRun, verifyLog } from "../core/run.js";
import { gameForLog } from "../games/index.js";

// A stand-in beacon with made-up rounds, and a clock that only moves when
// told to. Its signature check accepts anything it made itself.
function fakeSource(seedFn = () => randomBytes(32).toString("hex")) {
  const made = new Map();
  let clock = 1_000_000;
  return {
    info: { id: "test", chainHash: "test", period: 1 },
    roundAt: (ms) => Math.floor(ms / 1000),
    timeOf: (r) => r * 1000,
    latest: async () => ({ round: Math.floor(clock / 1000) }),
    get: async (round) => {
      if (!made.has(round)) made.set(round, { round, randomness: seedFn(round), signature: "s" + round });
      return made.get(round);
    },
    verify: async (b) => made.has(b.round) && made.get(b.round).randomness === b.randomness,
    now: () => clock,
    tick: (ms) => { clock += ms; },
  };
}

async function playRun(src, games, pickFn = (moves) => moves[0]) {
  const run = createRun({ game, source: src, games, now: src.now });
  while (!run.complete()) {
    if (game.result(run.position)) run.nextGame();
    const moves = game.moves(run.position);
    const { round } = await run.lock(pickFn(moves));
    src.tick(3000);
    await run.resolve(await src.get(round));
  }
  return run;
}

test("the opponent takes a win, otherwise centre, corners, edges", () => {
  assert.equal(game.opponent("X........"), "4");
  assert.equal(game.opponent("XX..O...."), "2");      // no win yet, centre taken, first corner free
  assert.equal(game.opponent("XX.OO.X.."), "5");      // completes the middle row
  assert.equal(game.opponent("X.X.O...."), "6");      // doesn't block: takes the next corner
});

test("positions, turns, moves and results", () => {
  assert.equal(game.turn("........."), "you");
  assert.equal(game.turn("X........"), "opponent");
  assert.deepEqual(game.moves("X...O...."), ["1", "2", "3", "5", "6", "7", "8"]);
  assert.equal(game.play("X...O....", "8"), "X...O...X");
  assert.equal(game.result("XXXOO...."), "win");
  assert.equal(game.result("XX.OOOX.."), "loss");
  assert.equal(game.result("XOXXOOOXX"), "draw");
  assert.equal(game.turn("XXXOO...."), null);
  assert.throws(() => game.play("X........", "0"));
  assert.equal(SQUARE_NAMES[4], "centre");
});

test("odds by chance from the start match the goals: 25.2% win, 3.0% draw, 71.9% loss", () => {
  const o = game.odds(game.start());
  assert.ok(Math.abs(o.win - 0.2519) < 1e-4);
  assert.ok(Math.abs(o.draw - 0.0296) < 1e-4);
  assert.ok(Math.abs(o.win + o.draw + o.loss - 1) < 1e-12);
  assert.deepEqual(game.odds("XXXOO...."), { win: 1, draw: 0, loss: 0 });
});

test("a full run plays out, scores against chance and its log checks out", async () => {
  const src = fakeSource();
  const run = await playRun(src, 7);
  const s = run.end();
  assert.equal(s.games.played, 7);
  assert.equal(s.turns, run.turns.length);
  assert.ok(s.turns >= 7 * 2);
  for (const t of run.turns) {
    assert.equal(t.k, t.moves.length);
    assert.equal(t.hit, t.played === t.intent);
    assert.equal(t.bits, t.hit ? Math.log2(t.k) : 0);
  }
  assert.ok(Math.abs(s.games.expectedWins - 7 * game.odds(game.start()).win) < 1e-9);
  const v = await verifyLog(run.exportData(), { game, source: src });
  assert.deepEqual(v.problems, []);
  assert.equal(v.good, run.turns.length);
  assert.equal(v.finished.length, 7);
  assert.equal(v.summary.hits.hits, s.hits.hits);
  assert.equal(gameForLog(run.exportData()), game);
});

test("the move played is the beacon's pick, not the intention", async () => {
  // randomness 0 always picks the first legal move
  const src = fakeSource(() => "00".repeat(32));
  const run = await playRun(src, 1, (moves) => moves[moves.length - 1]);
  assert.ok(run.turns.every((t) => t.played === t.moves[0]));
  assert.ok(run.turns.every((t) => !t.hit || t.k === 1));
});

test("the log check catches a changed intention, opponent move, result or beacon", async () => {
  const src = fakeSource();
  const run = await playRun(src, 2);
  run.end();
  const data = run.exportData();
  const edit = (pred, change) => ({
    ...data,
    entries: data.entries.map((e) => (pred(e) ? { ...e, ...change(e) } : e)),
  });
  const firstReveal = data.entries.find((e) => e.type === "reveal");
  const otherMove = game.moves(game.start()).find((m) => m !== firstReveal.move);

  let v = await verifyLog(edit((e) => e === firstReveal, () => ({ move: otherMove })), { game, source: src });
  assert.match(v.problems.join(), /does not match its seal/);

  const reply = data.entries.find((e) => e.type === "reply");
  v = await verifyLog(edit((e) => e === reply, (e) => ({ move: String((Number(e.move) + 1) % 9) })), { game, source: src });
  assert.ok(v.problems.length > 0);

  const res = data.entries.find((e) => e.type === "result");
  v = await verifyLog(edit((e) => e === res, () => ({ result: res.result === "win" ? "loss" : "win" })), { game, source: src });
  assert.match(v.problems.join(), /result/);

  const b = data.entries.find((e) => e.type === "beacon");
  v = await verifyLog(edit((e) => e === b, () => ({ randomness: "11".repeat(32) })), { game, source: src });
  assert.match(v.problems.join(), /signature/);

  const s1 = data.entries.find((e) => e.type === "seal");
  v = await verifyLog(edit((e) => e === s1, () => ({ t: new Date(src.timeOf(s1.round) + 1).toISOString() })), { game, source: src });
  assert.ok(v.problems.length > 0);
});

test("only legal moves can be locked, one turn at a time", async () => {
  const src = fakeSource();
  const run = createRun({ game, source: src, games: 1, now: src.now });
  await assert.rejects(run.lock("9"));
  await run.lock("4");
  await assert.rejects(run.lock("0"), /already sealed/);
});
