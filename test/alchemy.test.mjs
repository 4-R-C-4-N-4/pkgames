import test from 'node:test';
import assert from 'node:assert/strict';
import {
  start, tick, interrupt, dueIndices, score, scoreByBlock, toExport, replay,
  BLOCKS, PERIOD, TOTAL,
} from '../games/alchemy.js';

function seq(words) {
  const q = [...words];
  return () => q.length ? q.shift() : 0;
}

test('start rejects an unknown intention block', () => {
  assert.throws(() => start('mercury'), RangeError);
  for (const b of BLOCKS) assert.doesNotThrow(() => start(b, () => 0));
});

test('dueIndices catches up every overdue sample on one wake, not one per tick', () => {
  const t0 = 1000;
  assert.deepEqual(dueIndices(900, t0, 100, 10, 0), []);
  assert.deepEqual(dueIndices(1000, t0, 100, 10, 0), [0]);
  assert.deepEqual(dueIndices(1450, t0, 100, 10, 0), [0, 1, 2, 3, 4]);
  assert.deepEqual(dueIndices(1450, t0, 100, 10, 3), [3, 4]);
  assert.deepEqual(dueIndices(50000, t0, 100, 10, 0), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(dueIndices(50000, t0, 10, 10, 10), []);
});

test('tick draws exactly the samples due against absolute deadlines', () => {
  const r = start('gold', seq([1, 0, 1]));
  const t0 = 5000;
  tick(r, t0, t0 - 1);
  assert.equal(r.samples.length, 0);
  tick(r, t0, t0 + r.period * 0.5);
  assert.equal(r.samples.length, 1);
  assert.deepEqual(r.samples[0], { i: 0, t: t0, bit: 1 });
  tick(r, t0, t0 + r.period * 0.5);
  assert.equal(r.samples.length, 1, 'no new deadline passed, no new draw');
});

test('a wall-clock jump mid-hold releases every overdue sample at once', () => {
  const r = start('lead', seq(Array.from({ length: TOTAL }, (_, i) => i % 2)));
  const t0 = 0;
  tick(r, t0, t0 + r.period * (TOTAL + 5)); // jump far past the end
  assert.equal(r.samples.length, TOTAL);
  assert.equal(r.complete, true);
  assert.equal(r.samples[r.samples.length - 1].i, TOTAL - 1);
});

test('tick is a no-op once a run is complete or interrupted', () => {
  const r = start('gold', seq(Array(TOTAL).fill(1)));
  tick(r, 0, PERIOD * TOTAL * 2);
  assert.equal(r.complete, true);
  const before = r.samples.length;
  tick(r, 0, PERIOD * TOTAL * 5, () => { throw new Error('must not draw after completion'); });
  assert.equal(r.samples.length, before);
});

test('an early release preserves already-drawn samples and marks interrupted', () => {
  const r = start('gold', seq([1, 0, 1, 1, 0]));
  const t0 = 0;
  tick(r, t0, PERIOD * 2.5); // draws samples 0,1,2 (deadlines 0,100,200 <= 250)
  assert.equal(r.samples.length, 3);
  interrupt(r, t0, PERIOD * 3 + 10);
  assert.equal(r.interrupted, true);
  assert.equal(r.complete, false);
  assert.equal(r.samples.length, 3, 'samples already drawn are preserved');
  assert.equal(r.heldMs, PERIOD * 3 + 10);
  // further ticks must not draw after interruption
  tick(r, t0, PERIOD * TOTAL * 10, () => { throw new Error('must not draw after interruption'); });
  assert.equal(r.samples.length, 3);
});

test('a release at or after the last scheduled deadline completes, not interrupts', () => {
  const r = start('lead', seq(Array(TOTAL).fill(0)));
  const t0 = 0;
  tick(r, t0, PERIOD * (TOTAL - 1)); // every deadline but the clock hasn't ticked past "now" check boundary
  interrupt(r, t0, PERIOD * (TOTAL - 1) + 1);
  assert.equal(r.complete, true);
  assert.equal(r.interrupted, false);
});

test('score counts gold toward 1-bits and lead toward 0-bits', () => {
  const gold = start('gold', seq([1, 0, 1, 1]));
  tick(gold, 0, PERIOD * 2.5);
  assert.deepEqual(score(gold), { hits: 2, total: 3 });

  const lead = start('lead', seq([1, 0, 0, 1]));
  tick(lead, 0, PERIOD * 2.5); // bits 1,0,0 -> 2 zeros
  assert.deepEqual(score(lead), { hits: 2, total: 3 });
});

test('observe is passive: no hits, just the raw split', () => {
  const r = start('observe', seq([1, 0, 1, 0, 0]));
  tick(r, 0, PERIOD * 3.5);
  assert.deepEqual(score(r), { ones: 2, zeros: 2, total: 4 });
});

test('scoreByBlock aggregates multiple runs grouped by their intention block', () => {
  const g1 = start('gold', seq([1, 1, 0]));
  tick(g1, 0, PERIOD * 1.5);
  const g2 = start('gold', seq([0, 0]));
  tick(g2, 0, PERIOD * 0.5);
  const l1 = start('lead', seq([0, 1]));
  tick(l1, 0, PERIOD * 0.5);
  const totals = scoreByBlock([g1, g2, l1]);
  assert.deepEqual(totals.gold, { hits: 2, total: 3 });
  assert.deepEqual(totals.lead, { hits: 1, total: 1 });
  assert.deepEqual(totals.observe, { ones: 0, zeros: 0, total: 0 });
});

test('export includes direction, time and raw samples', () => {
  const r = start('gold', seq([1, 0, 1]));
  tick(r, 1000, 1000 + PERIOD * 1.5);
  const out = toExport(r);
  assert.equal(out.direction, 'gold');
  assert.equal(out.time.period, PERIOD);
  assert.equal(out.time.complete, false);
  assert.deepEqual(out.samples, [1, 0]);
});

test('replay re-scores the recorded samples without drawing anything new', () => {
  const r = start('gold', seq([1, 0, 1, 1]));
  tick(r, 0, PERIOD * 2.5);
  const original = score(r);
  const replayed = replay(r);
  assert.deepEqual(replayed, original);
  // replay must not touch _random at all
  r._random = () => { throw new Error('replay must not draw'); };
  assert.deepEqual(replay(r), original);
});
