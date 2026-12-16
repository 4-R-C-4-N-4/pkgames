import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

import * as W from "../games/wheel.js";
import { drandSource } from "../core/source-drand.js";

// A stand-in beacon on drand's 3-second schedule. Its signature check accepts
// only what it made itself.
function fakeSource(seedFn = () => randomBytes(32).toString("hex")) {
  const made = new Map();
  const real = drandSource({ fetchFn: () => { throw new Error("no network in tests"); } });
  return {
    info: { id: "test", chainHash: "test" },
    roundAt: real.roundAt,
    timeOf: real.timeOf,
    get: async (round) => {
      if (!made.has(round)) made.set(round, { round, randomness: seedFn(round), signature: "s" + round, relay: "test" });
      return made.get(round);
    },
    verify: async (b) => made.has(b.round) && made.get(b.round).randomness === b.randomness && made.get(b.round).signature === b.signature,
  };
}

async function drive(src, n, startMs) {
  const plan = W.planDrive(startMs, src);
  const { hash, secret } = await W.sealDrive({ n, round: plan.round, timestamp: new Date(startMs).toISOString() });
  const beacon = await src.get(plan.round);
  const o = await W.outcome(beacon.randomness);
  return W.logEntry({ n, sealHash: hash, secret, beacon, ...o, plan });
}

test("every drive lasts 7 to 10 seconds before the deer, and the deer leads its round by 2.5 s", () => {
  const src = drandSource({ fetchFn: () => { throw new Error("offline"); } });
  const t0 = Date.parse("2026-12-15T20:00:00.000Z");
  for (let ms = 0; ms < 6000; ms += 37) {
    const p = W.planDrive(t0 + ms, src);
    assert.ok(p.driveMs >= W.MIN_DRIVE_MS && p.driveMs < W.MIN_DRIVE_MS + 3000, `drive ${p.driveMs}`);
    assert.equal(p.revealAt - p.deerAt, W.DEER_LEAD_MS);
    assert.equal(src.timeOf(p.round), p.revealAt);
    assert.ok(src.roundAt(t0 + ms) <= p.round - W.LEAD_ROUNDS, "sealed at least two rounds ahead");
  }
});

test("the round must still be ahead of the network's latest", () => {
  const plan = { round: 100 };
  assert.equal(W.roundStillAhead(plan, 98), true);
  assert.equal(W.roundStillAhead(plan, 99), false);
  assert.equal(W.roundStillAhead(plan, undefined), false);
});

test("the number is the unbiased draw over 144; only 000 is a save", async () => {
  assert.deepEqual(await W.outcome("00".repeat(32)), { number: 0, saved: true });
  const o = await W.outcome("00".repeat(31) + "01");
  assert.deepEqual(o, { number: 1, saved: false });
  assert.equal(W.fmtNumber(7), "007");
  assert.equal(W.ODDS, 144);
  assert.equal(W.chanceAtMost(0), 1 / 144);
  assert.equal(W.chanceAtMost(71), 0.5);
  assert.equal(W.fmtNumber(143), "143");
});

test("the rarity line is right at both ends of the range", () => {
  assert.equal(W.rarityText(0), "A number this low or lower comes 1 time in 144.");
  assert.equal(W.rarityText(1), "A number this low or lower comes 1 time in 72.");
  assert.equal(W.rarityText(70), "A number this low or lower comes 1 time in 2.0.");
  assert.equal(W.rarityText(71), "72 of the 144 numbers are this low or lower.");
  assert.equal(W.rarityText(143), "144 of the 144 numbers are this low or lower.");
});

test("the device clock must agree with drand's at the start and when the deer steps out", () => {
  const src = drandSource({ fetchFn: () => { throw new Error("offline"); } });
  const now = Date.parse("2026-12-15T20:00:01.000Z");
  const cur = src.roundAt(now);
  assert.equal(W.clockAgrees(cur, now, src), true);
  assert.equal(W.clockAgrees(cur - 1, now, src), true);
  assert.equal(W.clockAgrees(cur + 1, now, src), false, "network ahead means this clock is behind");
  const plan = W.planDrive(now, src);
  assert.equal(W.roundOutBeforeDeer(plan, plan.round - 1), false);
  assert.equal(W.roundOutBeforeDeer(plan, plan.round), true);
  assert.equal(W.roundOutBeforeDeer(plan, null), false);
});

test("practice numbers reject the top of the 32-bit range", () => {
  const limit = Math.floor(2 ** 32 / 144) * 144;
  const vals = [2 ** 32 - 1, limit, limit - 1];
  assert.equal(W.localNumber(() => vals.shift()), (limit - 1) % 144);
  for (let i = 0; i < 200; i++) {
    const n = W.localNumber();
    assert.ok(Number.isInteger(n) && n >= 0 && n < 144);
  }
});

test("a log of drives checks out offline, and tampering is caught", async () => {
  const src = fakeSource();
  const t0 = Date.parse("2026-12-15T20:00:00.000Z");
  const encounters = [];
  for (let n = 1; n <= 5; n++) encounters.push(await drive(src, n, t0 + n * 20000));
  const log = W.exportLog({ id: "t", source: src, encounters });
  const v = await W.verifyLog(JSON.parse(JSON.stringify(log)), { source: src });
  assert.deepEqual(v.problems, []);
  assert.equal(v.good, 5);

  const forged = JSON.parse(JSON.stringify(log));
  forged.encounters[0].number = 0; forged.encounters[0].saved = true;
  if (log.encounters[0].number === 0) forged.encounters[0].number = 5;
  const v2 = await W.verifyLog(forged, { source: src });
  assert.equal(v2.good, 4);
  assert.match(v2.problems[0], /doesn't follow/);

  const late = JSON.parse(JSON.stringify(log));
  const e = late.encounters[1];
  e.reveal.timestamp = new Date(src.timeOf(e.round) - 1000).toISOString();
  const resealed = await W.sealDrive({ n: e.n, round: e.round, timestamp: e.reveal.timestamp, nonce: e.reveal.nonce });
  e.seal = resealed.hash;
  const v3 = await W.verifyLog(late, { source: src });
  assert.match(v3.problems.join(";"), /too late/);

  const swapped = JSON.parse(JSON.stringify(log));
  swapped.encounters[2].beacon = log.encounters[3].beacon;
  const v4 = await W.verifyLog(swapped, { source: src });
  assert.match(v4.problems.join(";"), /not for this drive's round/);

  const moved = JSON.parse(JSON.stringify(log));
  const m = moved.encounters[4];
  m.reveal.position = "night-99";
  m.seal = (await W.sealDrive({ n: 99, round: m.round, timestamp: m.reveal.timestamp, nonce: m.reveal.nonce })).hash;
  assert.match((await W.verifyLog(moved, { source: src })).problems.join(";"), /not for this drive/);

  const odds = JSON.parse(JSON.stringify(log));
  odds.rule.odds = 1000;
  assert.match((await W.verifyLog(odds, { source: src })).problems.join(";"), /1 in 1000, not 1 in 144/);

  const other = await W.verifyLog({ game: "nim" }, { source: src });
  assert.equal(other.checked, 0);
});

test("summary compares saves and how low the numbers ran with chance", () => {
  const s0 = W.summarize([]);
  assert.equal(s0.drives, 0);
  const s = W.summarize([{ number: 0, saved: true }, { number: 143, saved: false }]);
  assert.equal(s.saves.count, 1);
  assert.ok(Math.abs(s.saves.expected - 2 / 144) < 1e-12);
  assert.ok(Math.abs(s.saves.p - (1 - (143 / 144) ** 2)) < 1e-12);
  assert.equal(s.low.mean, 71.5);
  assert.ok(Math.abs(s.low.z) < 1e-12);
  assert.equal(s.lowest, 0);
  const lowRun = W.summarize(Array.from({ length: 10 }, () => ({ number: 15, saved: false })));
  assert.ok(lowRun.low.z > 3 && lowRun.low.p < 0.01);
});
