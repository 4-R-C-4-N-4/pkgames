// pkgames alchemy · a fixed-duration intention hold sampled from local
// Web Crypto. No network calls, no server verification.
//
// Each run schedules `total` samples at absolute deadlines t0 + i*period.
// A wake-up (animation frame or key poll) must catch up *every* overdue
// sample at once — never draw a single sample per tick — so throttled
// timers or a wall-clock jump still land on-time, deterministic draws.

export const BLOCKS = ['gold', 'lead', 'observe'];
export const PERIOD = 100; // ms between scheduled samples
export const TOTAL = 50;   // samples per run
export const DURATION = PERIOD * TOTAL; // 5000ms fixed hold

const word = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function start(block, random = word) {
  if (!BLOCKS.includes(block)) throw new RangeError('Invalid intention block');
  return {
    version: 'alchemy-1',
    id: crypto.randomUUID(),
    block,
    period: PERIOD,
    total: TOTAL,
    samples: [],
    interrupted: false,
    complete: false,
    heldMs: null,
    _random: random,
  };
}

// Indices whose scheduled deadline (t0 + i*period) has already passed by
// `now`, and that have not yet been drawn (>= drawnCount). Pure function so
// clock jumps and catch-up behaviour are directly testable.
export function dueIndices(now, t0, period, total, drawnCount) {
  if (total <= 0 || drawnCount >= total || now < t0) return [];
  const lastDue = Math.min(total - 1, Math.floor((now - t0) / period));
  if (lastDue < drawnCount) return [];
  const out = [];
  for (let i = drawnCount; i <= lastDue; i++) out.push(i);
  return out;
}

// Draw and record every sample due by `now`. Idempotent between deadlines.
export function tick(run, t0, now, random = run._random || word) {
  if (run.complete || run.interrupted) return run;
  const due = dueIndices(now, t0, run.period, run.total, run.samples.length);
  for (const i of due) {
    const bit = random() & 1;
    run.samples.push({ i, t: t0 + i * run.period, bit });
  }
  if (run.samples.length >= run.total) run.complete = true;
  return run;
}

// A keyup/touchend before the hold's nominal end preserves every sample
// already drawn; it only stops future draws. If the last deadline had
// already passed (clock jitter, throttled tab), treat the hold as complete
// rather than penalizing an on-time release as an interruption.
export function interrupt(run, t0, now) {
  if (run.complete || run.interrupted) return run;
  const lastDue = now < t0 ? -1 : Math.min(run.total - 1, Math.floor((now - t0) / run.period));
  if (lastDue >= run.total - 1) {
    run.complete = true;
  } else {
    run.interrupted = true;
    run.heldMs = Math.max(0, now - t0);
  }
  return run;
}

// Gold intends more 1-bits, lead intends more 0-bits, observe is passive
// (no direction, no hit/miss — just the raw split for comparison).
export function score(run) {
  const ones = run.samples.filter(s => s.bit === 1).length;
  const zeros = run.samples.length - ones;
  if (run.block === 'gold') return { hits: ones, total: run.samples.length };
  if (run.block === 'lead') return { hits: zeros, total: run.samples.length };
  return { ones, zeros, total: run.samples.length };
}

export function scoreByBlock(runs) {
  const out = {
    gold: { hits: 0, total: 0 },
    lead: { hits: 0, total: 0 },
    observe: { ones: 0, zeros: 0, total: 0 },
  };
  for (const run of runs) {
    const s = score(run);
    if (run.block === 'observe') {
      out.observe.ones += s.ones;
      out.observe.zeros += s.zeros;
      out.observe.total += s.total;
    } else {
      out[run.block].hits += s.hits;
      out[run.block].total += s.total;
    }
  }
  return out;
}

export function toExport(run) {
  return {
    version: run.version,
    id: run.id,
    direction: run.block,
    time: {
      period: run.period,
      plannedTotal: run.total,
      heldMs: run.heldMs ?? run.samples.length * run.period,
      interrupted: run.interrupted,
      complete: run.complete,
    },
    samples: run.samples.map(s => s.bit),
  };
}

// Replay re-scores a finished or interrupted run from its own recorded
// samples only. It must never call `random` or draw anything new — the
// whole point of a labeled replay is the exact same recorded draws.
export function replay(run) {
  return score(run);
}
