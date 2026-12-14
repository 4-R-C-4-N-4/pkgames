// pkgames games · Conviction & Shadow.
//
// Each run has a limited pool of confidence tokens spent *before* a choice,
// win or lose. Each turn you either bank (a small guaranteed treasure, no
// draw) or risk a slot pick for a bigger payoff; the slot drawn after your
// choice is always uniform over SLOTS and independent of your stake.
// Confidence is a strategy knob; accuracy (hit rate on risk turns) is kept
// separate and is reported bucketed by the confidence staked.
//
// The shadow player runs the same mechanics with uniform random choices, so
// many simulated shadow runs can be histogrammed against the exact chance
// distribution from core/stats.js tailAtLeast.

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

function commit(run, confidence) {
  if (!Number.isInteger(confidence) || confidence < 1 || confidence > MAX_CONFIDENCE) {
    throw new RangeError("Invalid confidence");
  }
  if (run.turns.length >= TURNS) throw new RangeError("the run is over");
  if (confidence > remaining(run)) throw new RangeError("not enough confidence tokens");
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

// The shadow player: TURNS independent risk picks, uniform choice and a
// uniform post-choice draw, same as a player risking every turn.
export function simulateShadowRun(random = unit) {
  let hits = 0;
  for (let t = 0; t < TURNS; t++) {
    const choice = Math.floor(random() * SLOTS);
    const location = Math.floor(random() * SLOTS);
    if (choice === location) hits++;
  }
  return hits;
}

export function simulateShadowRuns(n, random = unit) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(simulateShadowRun(random));
  return out;
}

export function histogram(runs, turns = TURNS) {
  const h = new Array(turns + 1).fill(0);
  for (const v of runs) h[v]++;
  return h;
}

// Exact chance histogram (expected counts) over n simulated runs, for the
// same TURNS independent 1/SLOTS trials, from tailAtLeast.
export function exactHistogram(n, turns = TURNS) {
  const ps = new Array(turns).fill(1 / SLOTS);
  const dist = [];
  for (let k = 0; k <= turns; k++) dist.push(tailAtLeast(ps, k) - tailAtLeast(ps, k + 1));
  return dist.map((p) => p * n);
}
