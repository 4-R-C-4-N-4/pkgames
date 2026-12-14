// pkgames games · Missing Stone.
//
// Before a run starts, the player names one coveted artifact. Each vault
// turn, the engine draws the *prize* waiting behind this turn's urns before
// any choice is made: weighted odds under a hidden condition, or forced to
// match (condition "coveted") or differ from (condition "other") the
// player's target so the reveal is meaningful. The reveal always names a
// prize, never a location: "coveted"/"other" turns show which artifact is
// in play; "hidden" turns show nothing. The real urn is drawn only *after*
// the player picks, independent of condition and target, so accuracy should
// land near 1/SLOTS in every condition regardless of what was revealed.
// A miss still logs the prize that was on offer, so nothing disappears
// silently. The cabinet persists across runs in localStorage; a full set of
// every artifact, ever won, marks lifetime completion.

export const ARTIFACTS = ["Shard", "Locket", "Idol", "Crown", "Relic", "Heartstone"];
export const SLOTS = 4;
export const CONDITIONS = ["coveted", "other", "hidden"];
export const TURNS = 30;

const word = () => crypto.getRandomValues(new Uint32Array(1))[0];
// Per-artifact weight (matches the original 50/25/15/7/2.5/0.5% odds).
const RAW_WEIGHTS = [500, 250, 150, 70, 25, 5];

// Weighted draw over artifacts, optionally excluding one index by zeroing
// its weight and renormalizing. Never rejection-samples, so it can't loop
// forever even when `exclude` is the only artifact a degenerate random
// source would otherwise produce.
function weightedPrize(random, exclude = -1) {
  const raw = RAW_WEIGHTS.map((w, i) => (i === exclude ? 0 : w));
  const sum = raw.reduce((a, b) => a + b, 0);
  let n;
  do { n = random(); } while (n >= 4294967000);
  const ticket = n % sum;
  let acc = 0;
  for (let i = 0; i < raw.length; i++) {
    acc += raw[i];
    if (ticket < acc) return i;
  }
  return raw.length - 1;
}

function makePrize(condition, target, random) {
  if (condition === "hidden") return { condition, prize: weightedPrize(random), reveal: null };
  if (condition === "coveted") return { condition, prize: target, reveal: ARTIFACTS[target] };
  // "other": a weighted prize guaranteed to differ from the target.
  const prize = weightedPrize(random, target);
  return { condition, prize, reveal: ARTIFACTS[prize] };
}

export function start(random = word, target) {
  if (!Number.isInteger(target) || target < 0 || target >= ARTIFACTS.length) {
    throw new RangeError("a coveted target artifact must be chosen before the run starts");
  }
  const order = [];
  for (const c of CONDITIONS) for (let i = 0; i < TURNS / CONDITIONS.length; i++) order.push(c);
  for (let i = order.length - 1; i > 0; i--) {
    const j = random() % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const run = { version: "stone-2", id: crypto.randomUUID(), started: Date.now(), target, order, turns: [] };
  run.pending = makePrize(order[0], target, random);
  return run;
}

export function pick(run, choice, ms, random = word) {
  if (run.turns.length >= run.order.length || !Number.isInteger(choice) || choice < 0 || choice >= SLOTS) {
    throw new RangeError("Invalid turn");
  }
  const { condition, prize, reveal } = run.pending;
  const t = { choice, ms, condition, prize, reveal, artifact: ARTIFACTS[prize] };
  run.turns.push(t);
  t.location = random() % SLOTS; // the urn's real contents, drawn only now
  t.hit = choice === t.location;
  run.pending = run.turns.length < run.order.length ? makePrize(run.order[run.turns.length], run.target, random) : null;
  return t;
}

export function cabinet(run) {
  return ARTIFACTS.map((_, i) => run.turns.filter((t) => t.hit && t.prize === i).length);
}

export function accuracyByCondition(run) {
  const out = {};
  for (const c of CONDITIONS) {
    const ts = run.turns.filter((t) => t.condition === c);
    out[c] = { turns: ts.length, hits: ts.filter((t) => t.hit).length };
  }
  return out;
}

// True once every artifact in the themed set has been won at least once,
// across the lifetime totals (sum of cabinet() over every saved record).
export function isSetComplete(totals) {
  return totals.length === ARTIFACTS.length && totals.every((v) => v > 0);
}
