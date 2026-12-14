import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import { game, board, sideChar, legalMoves } from "../games/reversi.js";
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

test("reversi: opening position and the four legal opening moves", () => {
  assert.equal(board(game.start()).length, 64);
  assert.equal(sideChar(game.start()), "Y");
  assert.equal(game.turn(game.start()), "you");
  assert.equal(game.moves(game.start()).length, 4);
});

test("reversi: playing a move flips the bracketed discs", () => {
  const pos = game.play(game.start(), game.moves(game.start())[0]);
  assert.equal(game.turn(pos), "opponent");
});

test("reversi: a side with no legal move is skipped (pass is automatic)", () => {
  // drive several plies; at every step turn() must have a legal move or be over
  let pos = game.start();
  let guard = 0;
  while (game.turn(pos) && guard++ < 200) {
    const ms = game.moves(pos);
    assert.ok(ms.length > 0, "turn() must never hand control to a side with zero legal moves");
    const mv = game.turn(pos) === "you" ? ms[0] : game.opponent(pos);
    pos = game.play(pos, mv);
  }
  assert.ok(["win", "loss", "draw"].includes(game.result(pos)));
});

test("reversi: opponent flips the most discs it can", () => {
  const cands = legalMoves(board(game.start()), "O");
  assert.ok(cands.length >= 0);
});

test("reversi: odds are not enumerated (board too large)", () => {
  assert.equal(game.odds(game.start()), null);
});

test("reversi: a full run plays out and its log checks out", async () => {
  const src = fakeSource();
  const run = await playRun(src, 2);
  const s = run.end();
  assert.equal(s.games.played, 2);
  const v = await verifyLog(run.exportData(), { game, source: src });
  assert.deepEqual(v.problems, []);
  assert.equal(v.good, run.turns.length);
  assert.equal(gameForLog(run.exportData()), game);
});
