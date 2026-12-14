// pkgames games · Missing Stone.
//
// Four slots hold one coveted artifact; the rest are ordinary. Before each
// choice a slot may be marked "coveted" or "ordinary" (or nothing, hidden).
// The mark is drawn independently of the real location, and the real
// location is drawn only *after* you choose, so the mark can never leak
// where the artifact actually is. Comparing accuracy by condition is the
// point: all three should land at chance (1/4) if marks carry no signal.

export const ARTIFACTS = ["Shard", "Locket", "Idol", "Crown", "Relic", "Heartstone"];
export const SLOTS = 4;
export const CONDITIONS = ["coveted", "ordinary", "hidden"];
export const TURNS = 30;

const word = () => crypto.getRandomValues(new Uint32Array(1))[0];

function makeMark(condition, random) {
  return { condition, marked: condition === "hidden" ? null : random() % SLOTS };
}

export function start(random = word) {
  const order = [];
  for (const c of CONDITIONS) for (let i = 0; i < TURNS / CONDITIONS.length; i++) order.push(c);
  for (let i = order.length - 1; i > 0; i--) {
    const j = random() % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const run = { version: "stone-1", id: crypto.randomUUID(), started: Date.now(), order, turns: [] };
  run.pending = makeMark(order[0], random);
  return run;
}

export function pick(run, choice, ms, random = word) {
  if (run.turns.length >= run.order.length || !Number.isInteger(choice) || choice < 0 || choice >= SLOTS) {
    throw new RangeError("Invalid turn");
  }
  const { condition, marked } = run.pending;
  const t = { choice, ms, condition, marked };
  run.turns.push(t);
  t.location = random() % SLOTS;
  t.hit = choice === t.location;
  if (t.hit) {
    let n;
    do { n = random(); } while (n >= 4294967000);
    t.ticket = n % 1000;
    t.artifact = ARTIFACTS[[500, 750, 900, 970, 995, 1000].findIndex((end) => t.ticket < end)];
  } else {
    t.artifact = null;
  }
  run.pending = run.turns.length < run.order.length ? makeMark(run.order[run.turns.length], random) : null;
  return t;
}

export function cabinet(run) {
  return ARTIFACTS.map((name) => run.turns.filter((t) => t.hit && t.artifact === name).length);
}

export function accuracyByCondition(run) {
  const out = {};
  for (const c of CONDITIONS) {
    const ts = run.turns.filter((t) => t.condition === c);
    out[c] = { turns: ts.length, hits: ts.filter((t) => t.hit).length };
  }
  return out;
}
