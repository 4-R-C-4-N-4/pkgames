// pkgames games · Conviction & Shadow.
//
// Each run has a limited pool of confidence tokens spent *before* a choice,
// win or lose. Each turn you either bank (a small guaranteed treasure, no
// draw) or risk a slot pick for a bigger payoff; the slot drawn after your
// choice is always uniform over SLOTS and independent of your stake.
// Confidence is a strategy knob; accuracy (hit rate on risk turns) is kept
// separate and is reported bucketed by the confidence staked.
//
// allowedMax() reserves at least 1 token for every remaining turn so a high
// early stake can never deadlock the run or force it to stop before TURNS
// turns are played; it still lets the final turn use whatever is left, up
// to MAX_CONFIDENCE.
//
// matchedShadow() replays the same sequence of bank/risk actions and stakes
// as a real run, but with fresh independent picks and draws, so a player's
// run can be compared against one honest counterfactual, not just the pool
// of pure-random shadow runs. The exact/simulated comparison below is
// conditioned on however many risk turns actually happened (never hardcoded
// to TURNS) and degrades gracefully to a certain zero when there were none.

export const SLOTS = 4;
export const TURNS = 15;
export const TOKENS = 20;
export const MAX_CONFIDENCE = 4;
export const BANK_REWARD = 1;

import { tailAtLeast } from "../core/stats.js";

const word = () => crypto.getRandomValues(new Uint32Array(1))[0];
const unit = () => word() / 4294967296;

export function start() {
  return { version: "conviction-1", id: crypto.randomUUID(), started: Date.now(), turns: [] };
}

export function spent(run) {
  return run.turns.reduce((a, t) => a + t.confidence, 0);
}

export function remaining(run) {
  return TOKENS - spent(run);
}

// The highest confidence that can be staked on the *next* turn without
// leaving fewer than 1 token per turn still to be played.
export function allowedMax(run) {
  const turnsLeft = TURNS - run.turns.length;
  if (turnsLeft <= 0) return 0;
  const reserve = turnsLeft - 1; // tokens the remaining turns after this one will need
  return Math.max(1, Math.min(MAX_CONFIDENCE, remaining(run) - reserve));
}

function commit(run, confidence) {
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > MAX_CONFIDENCE) {
    throw new RangeError("Invalid confidence");
  }
  if (run.turns.length >= TURNS) throw new RangeError("the run is over");
  if (confidence > allowedMax(run)) throw new RangeError("not enough confidence tokens reserved for remaining turns");
}

export function bank(run, confidence, ms) {
  commit(run, confidence);
  const t = { confidence, ms, action: "bank", choice: null, location: null, hit: null, reward: BANK_REWARD };
  run.turns.push(t);
  return t;
}

export function risk(run, confidence, choice, ms, random = word) {
  commit(run, confidence);
  if (!Number.isInteger(choice) || choice < 0 || choice >= SLOTS) throw new RangeError("Invalid choice");
  const t = { confidence, ms, action: "risk", choice };
  t.location = random() % SLOTS;
  t.hit = choice === t.location;
  t.reward = t.hit ? confidence * 2 : 0;
  run.turns.push(t);
  return t;
}

export function treasure(run) {
  return run.turns.reduce((a, t) => a + t.reward, 0);
}

export function accuracyByConfidence(run) {
  const out = {};
  for (let c = 1; c <= MAX_CONFIDENCE; c++) {
    const ts = run.turns.filter((t) => t.action === "risk" && t.confidence === c);
    out[c] = { turns: ts.length, hits: ts.filter((t) => t.hit).length };
  }
  return out;
}

// The shadow player: `turns` independent risk picks, uniform choice and a
// uniform post-choice draw, same as a player risking every turn.
export function simulateShadowRun(random = unit, turns = TURNS) {
  let hits = 0;
  for (let t = 0; t < turns; t++) {
    const choice = Math.floor(random() * SLOTS);
    const location = Math.floor(random() * SLOTS);
    if (choice === location) hits++;
  }
  return hits;
}

export function simulateShadowRuns(n, random = unit, turns = TURNS) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(simulateShadowRun(random, turns));
  return out;
}

export function histogram(runs, turns = TURNS) {
  const h = new Array(turns + 1).fill(0);
  for (const v of runs) h[v]++;
  return h;
}

// Exact chance histogram (expected counts) over n simulated runs, for the
// same `turns` independent 1/SLOTS trials, from tailAtLeast. turns=0 is a
// certain zero (no risk turns played), handled without special-casing.
export function exactHistogram(n, turns = TURNS) {
  const ps = new Array(turns).fill(1 / SLOTS);
  const dist = [];
  for (let k = 0; k <= turns; k++) dist.push(tailAtLeast(ps, k) - tailAtLeast(ps, k + 1));
  return dist.map((p) => p * n);
}

// One matching shadow run: replays the real run's own bank/risk/stakes
// sequence, but every risk turn gets a fresh independent choice and
// location draw (never copied from the real run), and bank turns keep the
// guaranteed reward. Lets a player compare their actual haul against "the
// same plan, different luck" rather than only a pool of random shadows.
export function matchedShadow(run, random = word) {
  const turns = run.turns.map((real) => {
    if (real.action === "bank") return { action: "bank", confidence: real.confidence, reward: BANK_REWARD, hit: null };
    const choice = random() % SLOTS;
    const location = random() % SLOTS;
    const hit = choice === location;
    return { action: "risk", confidence: real.confidence, choice, location, hit, reward: hit ? real.confidence * 2 : 0 };
  });
  const risks = turns.filter((t) => t.action === "risk");
  return {
    turns,
    risks: risks.length,
    hits: risks.filter((t) => t.hit).length,
    treasure: turns.reduce((a, t) => a + t.reward, 0),
  };
}
