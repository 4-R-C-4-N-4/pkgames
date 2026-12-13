// pkgames core · the draw.
//
// Turns a beacon's random bytes into one of n legal moves, with no bias.
// The rule is fixed and public, so anyone with the round's randomness gets
// the same outcome:
//
//   1. Read the randomness (32 bytes) as one unsigned big-endian integer x.
//   2. limit = floor(2^256 / n) * n, the largest multiple of n that fits.
//   3. If x < limit, the outcome index is x mod n.
//   4. Otherwise set x = SHA-256(x as 32 bytes) and go back to step 3.
//
// Step 4 throws away the few values above the last whole multiple of n, which
// is what makes every index exactly as likely as every other. For a few legal
// moves it happens for fewer than n values out of 2^256, so in practice step 3
// always answers.
// A plain "x mod n" with no step 4 would favour the low indexes very slightly.

import { sha256, fromHex, toHex } from "./hash.js";

const BITS = 256n;

// One attempt: the index for integer x out of `bits` bits, or null to reject.
// Exported so tests can check the rule exhaustively at small widths.
export function acceptIndex(x, n, bits = BITS) {
  const N = BigInt(n);
  const space = 1n << BigInt(bits);
  const limit = (space / N) * N;
  return x < limit ? Number(x % N) : null;
}

function toBigInt(bytes) {
  return BigInt("0x" + (toHex(bytes) || "0"));
}

function to32Bytes(x) {
  return fromHex(x.toString(16).padStart(64, "0"));
}

// randomness: 32 bytes (Uint8Array) or 64 hex characters. n: outcome count.
export async function drawIndex(randomness, n) {
  if (!Number.isInteger(n) || n < 1) throw new Error("n must be a positive whole number");
  let bytes = typeof randomness === "string" ? fromHex(randomness) : randomness;
  if (bytes.length !== 32) throw new Error("randomness must be 32 bytes");
  let x = toBigInt(bytes);
  for (;;) {
    const i = acceptIndex(x, n);
    if (i !== null) return i;
    bytes = await sha256(to32Bytes(x));
    x = toBigInt(bytes);
  }
}

export const DRAW_RULE =
  "index = x mod n for x = randomness as a 256-bit big-endian integer, " +
  "if x < floor(2^256/n)*n; otherwise x = sha256(x) and repeat";
