// Run with: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";

import { acceptIndex, drawIndex } from "../core/draw.js";
import { seal, checkSeal } from "../core/commit.js";
import { tailAtLeast, normalTail, summarize } from "../core/stats.js";
import { verifyQuicknetBeacon, drandSource } from "../core/source-drand.js";

const sha = (b) => createHash("sha256").update(b).digest();

// A published quicknet round (test vector from drand-verify).
export const ROUND_123 = {
  round: 123,
  signature: "b75c69d0b72a5d906e854e808ba7e2accb1542ac355ae486d591aa9d43765482e26cd02df835d3546d23c4b13e0dfc92",
  randomness: "fb8f7bc29bf24db51871ec8c79f3a1e4bd0557bc0dfcee9ed1d924e69d1c60dc",
};

// ---------- the draw (as in precog) ----------

test("draw rule is exactly uniform: every index equally likely at small widths", () => {
  for (const bits of [4, 6, 8]) {
    for (let n = 1; n <= 1 << bits; n++) {
      const counts = new Array(n).fill(0);
      let rejected = 0;
      for (let x = 0n; x < 1n << BigInt(bits); x++) {
        const i = acceptIndex(x, n, bits);
        if (i === null) rejected++;
        else counts[i]++;
      }
      assert.ok(counts.every((c) => c === counts[0]), `bits ${bits}, n ${n}`);
      assert.equal(rejected, (1 << bits) % n);
    }
  }
});

test("draw matches the published rule for every board size", async () => {
  const x = BigInt("0x" + ROUND_123.randomness);
  for (let k = 1; k <= 9; k++) assert.equal(await drawIndex(ROUND_123.randomness, k), Number(x % BigInt(k)));
});

test("draw rehashes values above the last whole multiple of n", async () => {
  // 2^256 mod 9 = 7, so the top 7 values are rejected for 9 moves.
  const top = "ff".repeat(32);
  assert.equal(acceptIndex(BigInt("0x" + top), 9), null);
  const next = BigInt("0x" + sha(Buffer.from(top, "hex")).toString("hex"));
  assert.equal(await drawIndex(top, 9), Number(next % 9n));
  const last = (1n << 256n) - 8n;
  assert.equal(acceptIndex(last, 9), Number(last % 9n));
  assert.equal(acceptIndex(last + 1n, 9), null);
});

test("draw over many random values looks flat for 7 moves (chi-square)", async () => {
  const n = 7, trials = 7 * 2000;
  const counts = new Array(n).fill(0);
  for (let k = 0; k < trials; k++) counts[await drawIndex(randomBytes(32), n)]++;
  const e = trials / n;
  const chi = counts.reduce((a, c) => a + (c - e) ** 2 / e, 0);
  assert.ok(chi < 35, `chi-square ${chi.toFixed(1)} with 6 df`); // p ~ 5e-6
});

// ---------- the beacon (as in precog) ----------

test("a real quicknet round passes its signature check", async () => {
  assert.equal(await verifyQuicknetBeacon(ROUND_123), true);
});

test("a beacon with the wrong round, randomness or signature fails", async () => {
  assert.equal(await verifyQuicknetBeacon({ ...ROUND_123, round: 124 }), false);
  assert.equal(await verifyQuicknetBeacon({ ...ROUND_123, randomness: "00".repeat(32) }), false);
  const sig = ROUND_123.signature.slice(0, -2) + "93";
  assert.equal(await verifyQuicknetBeacon({ ...ROUND_123, signature: sig, randomness: sha(Buffer.from(sig, "hex")).toString("hex") }), false);
});

test("the source falls through to the next relay and refuses a forged round", async () => {
  const calls = [];
  const fetchFn = async (url) => {
    calls.push(url);
    if (url.startsWith("https://a")) return { ok: false, status: 500 };
    if (url.includes("/public/123")) return { ok: true, json: async () => ROUND_123 };
    if (url.includes("/public/124")) return { ok: true, json: async () => ({ ...ROUND_123, round: 124 }) };
    return { ok: true, json: async () => ({ round: 999 }) };
  };
  const src = drandSource({ relays: ["https://a.example", "https://b.example"], fetchFn });
  const b = await src.get(123);
  assert.equal(b.relay, "https://b.example");
  assert.equal(calls.length, 2);
  await assert.rejects(src.get(124), /signature/);
});

// ---------- sealing ----------

test("a seal checks out only with the exact position, move, round and nonce", async () => {
  const { hash, secret } = await seal({ game: "tictactoe", position: "X...O....", move: "8", round: 900 });
  assert.equal(await checkSeal(hash, secret), true);
  assert.equal(await checkSeal(hash, { ...secret, move: "7" }), false);
  assert.equal(await checkSeal(hash, { ...secret, position: "X....O..." }), false);
  assert.equal(await checkSeal(hash, { ...secret, round: 901 }), false);
  assert.equal(await checkSeal(hash, { ...secret, nonce: "00" }), false);
  await assert.rejects(seal({ game: "a|b", position: ".", move: "0", round: 1 }));
});

// ---------- scoring ----------

test("stats: exact Poisson-binomial tail and normal tail", () => {
  assert.equal(tailAtLeast([0.5, 0.5], 2), 0.25);
  assert.ok(Math.abs(tailAtLeast([1 / 9, 1 / 7, 1 / 5], 1) - (1 - (8 / 9) * (6 / 7) * (4 / 5))) < 1e-12);
  assert.ok(Math.abs(normalTail(1.96) - 0.025) < 1e-4);
});

test("a hit on k moves scores log2(k) bits; chance is worked out turn by turn", () => {
  const s = summarize([{ k: 9, hit: true }, { k: 7, hit: false }, { k: 2, hit: true }]);
  assert.equal(s.hits.hits, 2);
  assert.ok(Math.abs(s.hits.expected - (1 / 9 + 1 / 7 + 1 / 2)) < 1e-12);
  assert.ok(Math.abs(s.bits.total - (Math.log2(9) + 1)) < 1e-12);
  const mean = Math.log2(9) / 9 + Math.log2(7) / 7 + 0.5;
  assert.ok(Math.abs(s.bits.expected - mean) < 1e-12);
});
