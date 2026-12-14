import test from "node:test";
import assert from "node:assert/strict";
import { pick, start, cabinet, accuracyByCondition, SLOTS, CONDITIONS, TURNS, ARTIFACTS } from "../games/stone.js";

test("balanced conditions, choice precedes the location draw, and a miss earns no artifact", () => {
  const seq = [2, 1, 999]; // shuffle draw, mark draw, location draw
  const r = start((i => () => seq[i++] ?? 0)(0));
  assert.equal(r.order.length, TURNS);
  for (const c of CONDITIONS) assert.equal(r.order.filter((x) => x === c).length, TURNS / CONDITIONS.length);
  assert.ok(r.pending && CONDITIONS.includes(r.pending.condition));
  const words = [999]; // only the location draw happens inside pick here
  const t = pick(r, 0, 12, () => words.shift());
  assert.equal(r.turns[0].choice, 0);
  assert.equal(t.location, 999 % SLOTS);
  assert.equal(t.hit, 0 === 999 % SLOTS);
  if (!t.hit) assert.equal(t.artifact, null);
  assert.deepEqual(cabinet(r), ARTIFACTS.map(() => 0));
});

test("a hidden-condition mark is always null; coveted/ordinary are in range", () => {
  const r = start(() => 0); // first condition after shuffle with an all-zero source
  assert.equal(r.pending.condition, r.order[0]);
  if (r.pending.condition === "hidden") assert.equal(r.pending.marked, null);
  else assert.ok(r.pending.marked >= 0 && r.pending.marked < SLOTS);
});

test("a hit records an artifact and grows the cabinet; invalid turns throw", () => {
  const r = start(() => 0);
  const t = pick(r, 0, 5, () => 0); // location = 0, choice = 0 -> hit
  assert.equal(t.hit, true);
  assert.equal(t.artifact, ARTIFACTS[0]);
  assert.equal(cabinet(r)[0], 1);
  assert.throws(() => pick(r, 9, 0));
});

test("accuracyByCondition tallies turns and hits per condition and sums to the run", () => {
  const r = start(() => 0);
  for (let i = 0; i < TURNS; i++) pick(r, i % SLOTS, 1, () => i);
  const acc = accuracyByCondition(r);
  const totalTurns = CONDITIONS.reduce((a, c) => a + acc[c].turns, 0);
  const totalHits = CONDITIONS.reduce((a, c) => a + acc[c].hits, 0);
  assert.equal(totalTurns, TURNS);
  assert.equal(totalHits, r.turns.filter((t) => t.hit).length);
});

test("a run cannot be picked past its last turn", () => {
  const r = start(() => 0);
  for (let i = 0; i < TURNS; i++) pick(r, 0, 1, () => 1);
  assert.throws(() => pick(r, 0, 1, () => 1));
});
