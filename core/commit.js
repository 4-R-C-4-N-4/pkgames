// pkgames core · sealing an intention before the beacon picks the move.
//
// The move you want is sealed as SHA-256 of
//   game|position|move|round|timestamp|nonce
// The position is the board as text, so the seal says which turn it was for.
// The round is the future beacon round that will pick the move, so the seal
// binds the intention to that round. The nonce is secret until the reveal, so
// nobody can work out the intention from the hash by trying every legal move.

import { sha256Hex, randomHex } from "./hash.js";

export const SEAL_FORMAT = "game|position|move|round|timestamp|nonce";

export function preimage({ game, position, move, round, timestamp, nonce }) {
  for (const [k, v] of Object.entries({ game, position, move, timestamp, nonce })) {
    if (typeof v !== "string" || v.includes("|")) throw new Error(`${k} must be text without "|"`);
  }
  if (!Number.isInteger(round)) throw new Error("round must be a whole number");
  return `${game}|${position}|${move}|${round}|${timestamp}|${nonce}`;
}

export async function seal({ game, position, move, round, timestamp = new Date().toISOString(), nonce = randomHex(16) }) {
  const secret = { game, position, move, round, timestamp, nonce };
  return { hash: await sha256Hex(preimage(secret)), secret };
}

export async function checkSeal(hash, secret) {
  try {
    return (await sha256Hex(preimage(secret))) === hash;
  } catch (e) {
    return false;
  }
}
