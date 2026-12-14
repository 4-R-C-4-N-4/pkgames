import test from "node:test";
import assert from "node:assert/strict";
import { pick, start, cabinet, accuracyByCondition, isSetComplete, SLOTS, CONDITIONS, TURNS, ARTIFACTS } from "../games/stone.js";

test("a pre-run target choice is required and validated", () => {
  assert.throws(() => start(() => 0, -1));
  assert.throws(() => start(() => 0, ARTIFACTS.length));
  assert.throws(() => start(() => 0));
  const r = start(() => 0, 2);
  assert.equal(r.target, 2);
});

test("balanced conditions, choice precedes the location draw, and a miss still logs the prize", () => {
  const seq = [2, 1, 999]; // shuffle draw, mark draw, location draw
  const r = start((i => () => seq[i++] ?? 0)(0), 0);
  assert.equal(r.order.length, TURNS);
  for (const c of CONDITIONS) assert.equal(r.order.filter((x) => x === c).length, TURNS / CONDITIONS.length);
  assert.ok(r.pending && CONDITIONS.includes(r.pending.condition));
  assert.equal(typeof r.pending.prize, "number"); // the prize is drawn before the choice
  assert.equal(r.pending.location, undefined); // but no location exists yet
  const t = pick(r, 0, 12, () => 999);
  assert.equal(r.turns[0].choice, 0);
  assert.equal(t.location, 999 % SLOTS);
  assert.equal(t.hit, 0 === 999 % SLOTS);
  assert.equal(typeof t.artifact, "string"); // prize is logged even on a miss
  if (!t.hit) assert.deepEqual(cabinet(r), ARTIFACTS.map(() => 0));
});

test("a coveted condition always shows the target prize; other always shows a different one; hidden shows nothing", () => {
  const r = start(() => 0, 1); // target = ARTIFACTS[1]
  for (let i = 0; i < TURNS; i++) {
    const { condition, prize, reveal } = r.pending;
    if (condition === "coveted") { assert.equal(prize, 1); assert.equal(reveal, ARTIFACTS[1]); }
    else if (condition === "other") { assert.notEqual(prize, 1); assert.equal(reveal, ARTIFACTS[prize]); }
    else { assert.equal(reveal, null); }
    pick(r, 0, 1, () => i * 7 + 3);
  }
});

test("a hit awards the pre-drawn prize and grows the cabinet; invalid turns throw", () => {
  const r = start(() => 0, 0);
  const t = pick(r, 0, 5, () => 0); // location = 0, choice = 0 -> hit
  assert.equal(t.hit, true);
  assert.equal(t.artifact, ARTIFACTS[t.prize]);
  assert.equal(cabinet(r)[t.prize], 1);
  assert.throws(() => pick(r, 9, 0));
});

test("accuracyByCondition tallies turns and hits per condition and sums to the run", () => {
  const r = start(() => 0, 0);
  for (let i = 0; i < TURNS; i++) pick(r, i % SLOTS, 1, () => i);
  const acc = accuracyByCondition(r);
  const totalTurns = CONDITIONS.reduce((a, c) => a + acc[c].turns, 0);
  const totalHits = CONDITIONS.reduce((a, c) => a + acc[c].hits, 0);
  assert.equal(totalTurns, TURNS);
  assert.equal(totalHits, r.turns.filter((t) => t.hit).length);
});

test("a run cannot be picked past its last turn", () => {
  const r = start(() => 0, 0);
  for (let i = 0; i < TURNS; i++) pick(r, 0, 1, () => 1);
  assert.throws(() => pick(r, 0, 1, () => 1));
});

test("isSetComplete is true only once every artifact has been won at least once, lifetime", () => {
  const totals = ARTIFACTS.map(() => 0);
  assert.equal(isSetComplete(totals), false);
  const full = ARTIFACTS.map(() => 1);
  assert.equal(isSetComplete(full), true);
  const missingOne = ARTIFACTS.map(() => 1);
  missingOne[0] = 0;
  assert.equal(isSetComplete(missingOne), false);
});
