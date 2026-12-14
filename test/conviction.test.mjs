import test from "node:test";
import assert from "node:assert/strict";
import {
  start, bank, risk, remaining, spent, treasure, accuracyByConfidence,
  simulateShadowRun, simulateShadowRuns, histogram, exactHistogram,
  SLOTS, TURNS, TOKENS, MAX_CONFIDENCE, BANK_REWARD,
} from "../games/conviction.js";

test("confidence is spent before the outcome, win or lose", () => {
  const r = start();
  const t = risk(r, 3, 0, 10, () => 999); // location = 999 % SLOTS, likely a miss
  assert.equal(spent(r), 3);
  assert.equal(remaining(r), TOKENS - 3);
  assert.equal(t.confidence, 3); // stake is recorded regardless of hit
});

test("bank is a guaranteed reward with no draw", () => {
  const r = start();
  const t = bank(r, 2, 5);
  assert.equal(t.action, "bank");
  assert.equal(t.reward, BANK_REWARD);
  assert.equal(t.hit, null);
  assert.equal(treasure(r), BANK_REWARD);
});

test("risk pays confidence * 2 on a hit and nothing on a miss; choice precedes the draw", () => {
  const r = start();
  const hit = risk(r, 4, 0, 1, () => 0); // location 0 == choice 0
  assert.equal(hit.hit, true);
  assert.equal(hit.reward, 8);
  const r2 = start();
  const miss = risk(r2, 4, 0, 1, () => 1);
  assert.equal(miss.hit, false);
  assert.equal(miss.reward, 0);
});

test("cannot overspend the token pool or play past TURNS turns", () => {
  const r = start();
  assert.throws(() => bank(r, MAX_CONFIDENCE + 1, 0));
  const spender = start();
  assert.throws(() => risk(spender, TOKENS + 1, 0, 0, () => 0));
  const full = start();
  for (let i = 0; i < TURNS; i++) bank(full, 1, 0);
  assert.throws(() => bank(full, 1, 0));
});

test("accuracyByConfidence buckets only risk turns by their stake", () => {
  const r = start();
  bank(r, 1, 0);
  risk(r, 2, 0, 0, () => 0); // hit
  risk(r, 2, 1, 0, () => 0); // miss (choice 1, location 0)
  const acc = accuracyByConfidence(r);
  assert.equal(acc[2].turns, 2);
  assert.equal(acc[2].hits, 1);
  assert.equal(acc[1].turns, 0); // the bank turn isn't a risk turn
});

test("shadow runs: a histogram of simulated hits sums to n and matches the exact chance mass", () => {
  let i = 0;
  const seq = Array.from({ length: TURNS * 2 * 500 }, (_, k) => (k % 7) / 7);
  const random = () => seq[i++ % seq.length];
  const runs = simulateShadowRuns(500, random);
  assert.equal(runs.length, 500);
  assert.ok(runs.every((h) => h >= 0 && h <= TURNS));
  const h = histogram(runs);
  assert.equal(h.reduce((a, b) => a + b, 0), 500);
  const exact = exactHistogram(500);
  assert.equal(exact.length, TURNS + 1);
  assert.ok(Math.abs(exact.reduce((a, b) => a + b, 0) - 500) < 1e-6);
});

test("a single shadow run never exceeds TURNS hits", () => {
  const h = simulateShadowRun(() => 0); // choice always 0, location always 0: every turn hits
  assert.equal(h, TURNS);
});
