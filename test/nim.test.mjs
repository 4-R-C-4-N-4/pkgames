import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { game, START_STONES } from "../games/nim.js";
import { createRun, verifyLog } from "../core/run.js";
import { gameForLog } from "../games/index.js";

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

test("nim: taking the last stone wins; opponent leaves a multiple of 4", () => {
  assert.equal(game.turn(game.start()), "you");
  assert.deepEqual(game.moves(game.start()), ["1", "2", "3"]);
  assert.equal(game.opponent(`${20}Y`.replace("Y", "O")), "0".length && game.opponent("20O"));
  assert.equal(game.opponent("20O"), "1"); // 20 mod 4 == 0, forced to take 1
  assert.equal(game.opponent("19O"), "3"); // 19 mod 4 == 3, leaves 16
  assert.equal(game.result("0O"), "win");  // you took the last stone
  assert.equal(game.result("0Y"), "loss");
  assert.equal(game.play("3Y", "3"), "0O");
});

test("nim: odds by chance are computable (small, enumerable game)", () => {
  const o = game.odds(game.start());
  assert.ok(Math.abs(o.win + o.draw + o.loss - 1) < 1e-9);
  assert.equal(o.draw, 0); // nim never draws
});

test("nim: a full run plays out and its log checks out", async () => {
  const src = fakeSource();
  const run = await playRun(src, 5);
  const s = run.end();
  assert.equal(s.games.played, 5);
  const v = await verifyLog(run.exportData(), { game, source: src });
  assert.deepEqual(v.problems, []);
  assert.equal(v.good, run.turns.length);
  assert.equal(gameForLog(run.exportData()), game);
});

test("nim: only legal takes (bounded by stones left) are accepted", () => {
  assert.deepEqual(game.moves("2Y"), ["1", "2"]);
  assert.throws(() => game.play("2Y", "3"));
});
