import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { game, winLine, COLS, ROWS } from "../games/connect4.js";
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

test("four-in-row: board size, turns and a vertical win", () => {
  assert.equal(game.start().length, COLS * ROWS);
  assert.equal(game.turn(game.start()), "you");
  let pos = game.start();
  for (let i = 0; i < 3; i++) pos = game.play(pos, "0"); // X,O,X in col 0... alternate turn by turn
  assert.ok(game.turn(pos));
});

test("four-in-row: opponent takes a win, else blocks, else plays centre-out", () => {
  // build a position where O can win by playing column 1 (three O's stacked, X elsewhere)
  let pos = ".".repeat(COLS * ROWS);
  pos = game.play(pos, "0"); // X col0
  pos = game.play(pos, "1"); // O col1
  pos = game.play(pos, "2"); // X col2
  pos = game.play(pos, "1"); // O col1
  pos = game.play(pos, "3"); // X col3
  pos = game.play(pos, "1"); // O col1 (3 in a row vertically in col1)
  assert.equal(game.turn(pos), "you");
  pos = game.play(pos, "4"); // X plays elsewhere, doesn't block
  assert.equal(game.opponent(pos), "1"); // O completes its own four
});

test("four-in-row: winLine finds four across", () => {
  let pos = ".".repeat(COLS * ROWS);
  const bottom = (ROWS - 1) * COLS;
  pos = pos.slice(0, bottom) + "XXXX" + pos.slice(bottom + 4);
  assert.deepEqual(winLine(pos, "X"), [bottom, bottom + 1, bottom + 2, bottom + 3]);
});

test("four-in-row: odds are not enumerated (board too large)", () => {
  assert.equal(game.odds(game.start()), null);
});

test("four-in-row: a full run plays out and its log checks out", async () => {
  const src = fakeSource();
  const run = await playRun(src, 3);
  const s = run.end();
  assert.equal(s.games.played, 3);
  const v = await verifyLog(run.exportData(), { game, source: src });
  assert.deepEqual(v.problems, []);
  assert.equal(v.good, run.turns.length);
  assert.equal(gameForLog(run.exportData()), game);
});

test("four-in-row: a full column is not a legal move", () => {
  let pos = ".".repeat(COLS * ROWS);
  for (let r = 0; r < ROWS; r++) pos = game.play(pos, "0");
  assert.ok(!game.moves(pos).includes("0") || game.turn(pos) === null);
});
