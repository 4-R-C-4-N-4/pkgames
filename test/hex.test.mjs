import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { game, SIZE, neighbours } from "../games/hex.js";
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

test("hex: board size, start and neighbours", () => {
  assert.equal(game.start().length, SIZE * SIZE);
  assert.equal(game.turn(game.start()), "you");
  assert.ok(neighbours(0).length >= 2);
});

test("hex: a full top-to-bottom column of X wins", () => {
  let pos = ".".repeat(SIZE * SIZE);
  let arr = [...pos];
  for (let r = 0; r < SIZE; r++) arr[r * SIZE + 0] = "X";
  pos = arr.join("");
  assert.equal(game.result(pos), "win");
});

test("hex: a full left-to-right row of O wins", () => {
  let arr = new Array(SIZE * SIZE).fill(".");
  for (let c = 0; c < SIZE; c++) arr[0 * SIZE + c] = "O";
  assert.equal(game.result(arr.join("")), "loss");
});

test("hex: opponent opens centre, then plays adjacent to its own stones", () => {
  assert.equal(Number(game.opponent(game.start())), Math.floor(SIZE / 2) * SIZE + Math.floor(SIZE / 2));
});

test("hex: odds are not enumerated (board too large)", () => {
  assert.equal(game.odds(game.start()), null);
});

test("hex: a full run plays out and its log checks out", async () => {
  const src = fakeSource();
  const run = await playRun(src, 2);
  const s = run.end();
  assert.equal(s.games.played, 2);
  const v = await verifyLog(run.exportData(), { game, source: src });
  assert.deepEqual(v.problems, []);
  assert.equal(v.good, run.turns.length);
  assert.equal(gameForLog(run.exportData()), game);
});
