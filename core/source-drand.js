// pkgames core · a randomness source backed by the drand beacon.
//
// Any source has the same shape, so another one (NIST's beacon, a local test
// source) can be swapped in without touching the rest of the core:
//
//   info                 what goes in the log so a checker knows the source
//   roundAt(ms)          the round that is current at a time
//   timeOf(round)        when a round is published, in ms
//   latest()             { round } of the newest published round
//   get(round)           { round, randomness, signature, relay }, already checked
//   verify(beacon)       true if a logged beacon is genuine (works offline)
//
// drand quicknet publishes a round every 3 seconds. Each round is a BLS
// signature by the drand network over the round number, and the randomness is
// the SHA-256 of that signature. The browser checks the signature against the
// network's public key, so a relay can't hand over a made-up value.

import { sha256Hex, fromHex } from "./hash.js";
import { verifyUnchainedG1 } from "../vendor/bls-verify.js";

export const QUICKNET = Object.freeze({
  network: "drand quicknet",
  scheme: "bls-unchained-g1-rfc9380",
  chainHash: "52db9ba70e0cc0f6eaf7803dd07447a1f5477735fd3f661792ba94600c84e971",
  publicKey:
    "83cf0f2896adee7eb8b5f01fcad3912212c437e0073e911fb90022d3e760183c8c4b450b6a0a6c3ac6a5776a2d1064510d1fec758c921cc22b0e17e63aaf4bcb5ed66304de9cf809bd274ca73bab4af5a6e9c76a4bc09e76eae8991ef5ece45a",
  genesis: 1692803367,
  period: 3,
});

export const RELAYS = Object.freeze([
  "https://api.drand.sh",
  "https://api2.drand.sh",
  "https://api3.drand.sh",
  "https://drand.cloudflare.com",
]);

export async function verifyQuicknetBeacon(beacon, chain = QUICKNET) {
  if (!beacon || !Number.isInteger(beacon.round) || beacon.round < 1) return false;
  try {
    fromHex(beacon.signature);
    if ((await sha256Hex(fromHex(beacon.signature))) !== String(beacon.randomness).toLowerCase()) return false;
  } catch (e) {
    return false;
  }
  return verifyUnchainedG1(chain.publicKey, beacon.round, beacon.signature);
}

export function drandSource({ chain = QUICKNET, relays = RELAYS, fetchFn, timeoutMs = 5000 } = {}) {
  const doFetch = fetchFn || ((...a) => globalThis.fetch(...a));
  let start = 0; // rotate which relay is tried first after a failure

  async function getJSON(path) {
    let lastErr;
    for (let k = 0; k < relays.length; k++) {
      const relay = relays[(start + k) % relays.length];
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
      try {
        const res = await doFetch(`${relay}/${chain.chainHash}/${path}`, ctrl ? { signal: ctrl.signal } : {});
        if (!res.ok) throw new Error(`${relay} answered ${res.status}`);
        const data = await res.json();
        start = (start + k) % relays.length;
        return { data, relay };
      } catch (e) {
        lastErr = e;
      } finally {
        if (timer) clearTimeout(timer);
      }
    }
    start = (start + 1) % relays.length;
    throw lastErr || new Error("no relay answered");
  }

  return {
    info: Object.freeze({ id: "drand-quicknet", ...chain }),
    roundAt: (ms) => Math.max(1, Math.floor((ms / 1000 - chain.genesis) / chain.period) + 1),
    timeOf: (round) => (chain.genesis + (round - 1) * chain.period) * 1000,
    async latest() {
      const { data } = await getJSON("public/latest");
      if (!Number.isInteger(data.round)) throw new Error("bad latest round");
      return { round: data.round };
    },
    async get(round) {
      const { data, relay } = await getJSON(`public/${round}`);
      const beacon = { round: data.round, randomness: data.randomness, signature: data.signature, relay };
      if (beacon.round !== round) throw new Error(`asked for round ${round}, got ${beacon.round}`);
      if (!(await verifyQuicknetBeacon(beacon, chain))) throw new Error(`round ${round} failed its signature check`);
      return beacon;
    },
    verify: (beacon) => verifyQuicknetBeacon(beacon, chain),
  };
}
