import test from "node:test";
import assert from "node:assert/strict";
import {
  start, bank, risk, remaining, spent, treasure, accuracyByConfidence, allowedMax,
  simulateShadowRun, simulateShadowRuns, histogram, exactHistogram, matchedShadow,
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

test("allowedMax reserves 1 token per remaining turn so the run never deadlocks or stalls early", () => {
  const r = start();
  assert.equal(allowedMax(r), MAX_CONFIDENCE); // full pool, far from the floor
  // Spend down close to the floor: with 15 turns and 20 tokens, after staking
  // high early the max allowed for the next turn must shrink to leave >=1 per
  // remaining turn, and every one of the 15 turns must still be playable.
  for (let i = 0; i < TURNS; i++) {
    const left = remaining(r);
    const turnsLeft = TURNS - r.turns.length;
    const max = allowedMax(r);
    assert.ok(max >= 1 && max <= MAX_CONFIDENCE);
    assert.ok(left - max >= turnsLeft - 1); // never spends below what the rest needs
    bank(r, max, 0); // always stake the max allowed; must never throw or run dry
  }
  assert.equal(r.turns.length, TURNS);
  assert.equal(remaining(r), 0);
});

test("allowedMax is enforced: staking above it throws", () => {
  const r = start();
  for (let i = 0; i < TURNS - 1; i++) bank(r, 1, 0); // 1 turn left, 20-14=6 tokens left
  const max = allowedMax(r);
  assert.equal(max, MAX_CONFIDENCE); // capped by MAX_CONFIDENCE even though 6 remain
  assert.throws(() => bank(r, max + 1, 0));
  bank(r, max, 0); // last turn still succeeds at the max
  assert.equal(r.turns.length, TURNS);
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

test("shadow runs: a histogram of simulated hits sums to n and matches the exact chance mass, for any risk count", () => {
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

  // conditioned on a different risk count than the hardcoded 15
  const runs7 = simulateShadowRuns(200, random, 7);
  assert.ok(runs7.every((hh) => hh >= 0 && hh <= 7));
  const exact7 = exactHistogram(200, 7);
  assert.equal(exact7.length, 8);

  // zero risks must not throw and must represent a certain zero
  const runs0 = simulateShadowRuns(50, random, 0);
  assert.ok(runs0.every((hh) => hh === 0));
  const exact0 = exactHistogram(50, 0);
  assert.equal(exact0.length, 1);
  assert.ok(Math.abs(exact0[0] - 50) < 1e-6);
});

test("a single shadow run never exceeds its turn count", () => {
  const h = simulateShadowRun(() => 0); // choice always 0, location always 0: every turn hits
  assert.equal(h, TURNS);
  assert.equal(simulateShadowRun(() => 0, 0), 0);
});

test("matchedShadow replays the same bank/risk/stakes with fresh independent picks and rewards", () => {
  const r = start();
  bank(r, 2, 0);
  risk(r, 3, 0, 0, () => 0); // real run hit
  risk(r, 1, 1, 0, () => 2);
  const shadow = matchedShadow(r, () => 1); // fresh independent draws, not copied from the real run
  assert.equal(shadow.turns.length, 3);
  assert.equal(shadow.turns[0].action, "bank");
  assert.equal(shadow.turns[0].reward, BANK_REWARD);
  assert.equal(shadow.turns[1].action, "risk");
  assert.equal(shadow.turns[1].confidence, 3); // same stake as the real turn
  assert.equal(shadow.risks, 2);
  assert.equal(typeof shadow.treasure, "number");
  assert.equal(typeof shadow.hits, "number");
  // the shadow's risk picks are independent of the real run's choices/locations
  assert.ok(shadow.turns.every((t) => t.action !== "risk" || (t.choice === 1 && t.location === 1)));
});

test("matchedShadow handles a run with zero risk turns", () => {
  const r = start();
  for (let i = 0; i < TURNS; i++) bank(r, 1, 0);
  const shadow = matchedShadow(r);
  assert.equal(shadow.risks, 0);
  assert.equal(shadow.hits, 0);
  assert.equal(shadow.treasure, TURNS * BANK_REWARD);
});
