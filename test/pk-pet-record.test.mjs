import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures/pet.mjs';
import {apply, select} from '../games/pk-pet-session.js';
import {verify, summarize} from '../games/pk-pet-record.js';

const ALL_LABELS = ['empty', 'hatchling', 'pending', 'ears', 'wings', 'adult', 'departed',
  'transcendent', 'exhausted', 'firstFind', 'greeting', 'gift', 'routine', 'inherited'];

test('§9 E: every fixture replays clean through JSON round trip', () => {
  for (const label of ALL_LABELS) {
    const {save} = fixture(label);
    const roundTripped = JSON.parse(JSON.stringify(save));
    const result = verify(roundTripped);
    assert.deepEqual(result.errors, [], `fixture "${label}" should verify clean: ${result.errors.join('; ')}`);
    assert.equal(result.ok, true, `fixture "${label}" should be ok`);
  }
});

test('§9 E: a pending draw and an open empty bout still verify', () => {
  for (const label of ['pending', 'hatchling']) {
    const {save} = fixture(label);
    const result = verify(save);
    assert.equal(result.ok, true, result.errors.join('; '));
  }
});

test('§9 E: tampering with the target in a copy fails with a useful location, original survives', () => {
  const {save} = fixture('ears');
  const original = structuredClone(save);
  const copy = structuredClone(save);
  copy.bouts[0].draws[0].target = copy.bouts[0].draws[0].target === 0 ? 1 : 0;
  const bad = verify(copy);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some(e => e.includes('draws[0]')), bad.errors.join('; '));

  const good = verify(JSON.parse(JSON.stringify(original)));
  assert.equal(good.ok, true, good.errors.join('; '));
});

test('§9 E: tampering with a pet snapshot is caught', () => {
  const {save} = fixture('adult');
  const copy = structuredClone(save);
  copy.bouts[0].draws[0].after = {...copy.bouts[0].draws[0].after, energy: 999};
  const result = verify(copy);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => /after snapshot/.test(e)));
});

test('§9 E: tampering with the pending id is caught', () => {
  const {save} = fixture('pending');
  const copy = structuredClone(save);
  copy.pending = 'not-a-real-draw-id';
  const result = verify(copy);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => e.startsWith('save.pending')));
});

test('§9 E: tampering with a draw or care day is caught', () => {
  const {save} = fixture('ears');
  const copy = structuredClone(save);
  copy.bouts[0].day = '2099-01-01';
  const result = verify(copy);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => /draw day does not match/.test(e)));
});

test('§9 E: tampering with a rating to an illegal value is caught', () => {
  const {save} = fixture('ears');
  const copy = structuredClone(save);
  copy.bouts[0].rating = 6;
  const result = verify(copy);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => /first bout of the day needs rating/.test(e)));
});

test('§9 E: internally consistent edits (valid rating to another valid rating) are not flagged', () => {
  const {save} = fixture('ears');
  const copy = structuredClone(save);
  copy.bouts[0].rating = copy.bouts[0].rating === 5 ? 4 : 5;
  const result = verify(copy);
  assert.equal(result.ok, true, result.errors.join('; '));
});

test('§9 E: a draw recorded after an ending is rejected', () => {
  const {save} = fixture('departed');
  const copy = structuredClone(save);
  const lastDraw = copy.bouts.at(-1).draws.at(-1);
  const extra = {...lastDraw, id: 'extra-draw', rev: copy.rev + 1, choice: 0, target: 0, hit: true,
    before: lastDraw.after, after: lastDraw.after};
  copy.bouts.at(-1).draws.push(extra);
  copy.rev += 1;
  const result = verify(copy);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => /recorded after this life's ending/.test(e)));
});

test('§9 E: duplicate revisions and malformed shape are rejected with a location', () => {
  const {save} = fixture('ears');
  const copy = structuredClone(save);
  copy.bouts[0].draws[0].rev = copy.bouts[0].draws[0].rev;
  copy.visits[0] = {...copy.visits[0], rev: copy.bouts[0].draws[0].rev};
  const result = verify(copy);
  assert.equal(result.ok, false);
  assert.ok(result.errors.some(e => e.startsWith('revision')));

  assert.deepEqual(verify(null), {ok: false, errors: ['save: not an object']});
  assert.deepEqual(verify({version: 2}).ok, false);
});

test('§9 E: Friday visit, rollback to Thursday, depart, revisit Friday — later Friday counts once', () => {

  // Build directly with apply() to get a realistic, revision-ordered save.
  const fri = new Date(2026, 0, 2, 12).getTime();
  const thu = new Date(2026, 0, 1, 12).getTime();
  let ids = 0;
  const bits = [];
  const deps = {
    id: () => 'id-' + ++ids,
    appearance: () => ({look: {shape: 'round', hue: 'plum', habit: 'curl', temperament: 'shy', spot: 'sill', favorite: 'blanket'}, tieTrait: 'ears'}),
    bit: () => bits.shift()
  };
  let s = {version: 1, rev: 0, startHour: 18, visits: [], rituals: [], lives: [], bouts: [], pending: null};
  s = apply(s, {type: 'visit'}, fri, deps);
  s = apply(s, {type: 'hatch', name: 'Echo'}, fri, deps);
  // Roll back: a visit on an earlier day is a genuine local day change per calendar, allowed by apply.
  s = apply(s, {type: 'visit'}, thu, deps);
  // Deplete to departure with misses on the rolled-back day.
  s = apply(s, {type: 'begin', rating: 4}, thu, deps);
  for (let i = 0; i < 10; i++) {
    bits.push(1); // miss: choice 0 vs target 1
    const view = select(s, thu);
    if (!view.bout) s = apply(s, {type: 'begin', rating: null}, thu, deps);
    s = apply(s, {type: 'draw', boutId: s.bouts.at(-1).id, activity: 'seedpods', input: 'pick', choice: 0, ms: 1000}, thu, deps);
    s = apply(s, {type: 'ack', drawId: s.pending}, thu, deps);
  }
  assert.equal(s.lives.at(-1).pet.ending, 'departed');

  const sameDayVisit = apply(s, {type: 'visit'}, thu, deps);
  assert.equal(summarize(sameDayVisit).returned, 0, 'an earlier-or-same-day visit alone should not count as returning');

  const later = apply(s, {type: 'visit'}, fri, deps);
  assert.equal(summarize(later).departures, 1);
  assert.equal(summarize(later).returned, 1);

  const laterAgain = apply(later, {type: 'visit'}, fri, deps);
  assert.equal(summarize(laterAgain).returned, 1, 'later Friday counts once, not twice');

  for (const s2 of [sameDayVisit, later, laterAgain]) {
    const result = verify(s2);
    assert.equal(result.ok, true, result.errors.join('; '));
  }
});

test('§9 E: high 3/5, low 1/2, skip 1/1 — overall 5/8, delta +10pp, two partial bouts', () => {
  const draw = (hit) => ({id: 'd', rev: 1, at: 0, offsetMin: 0, ms: 0, activity: 'seedpods', input: 'pick',
    choice: 0, target: hit ? 0 : 1, hit, ritual: false, before: {}, after: {}});
  const save = {
    version: 1, rev: 1, startHour: 18, visits: [], rituals: [], lives: [], pending: null,
    bouts: [
      {id: 'b1', lifeId: 'l1', day: '2026-01-01', openedAt: 0, rating: 4, close: 'full', draws: [draw(true), draw(true), draw(true), draw(false), draw(false)]},
      {id: 'b2', lifeId: 'l1', day: '2026-01-02', openedAt: 0, rating: 1, close: null, draws: [draw(true), draw(false)]},
      {id: 'b3', lifeId: 'l1', day: '2026-01-03', openedAt: 0, rating: 'skip', close: null, draws: [draw(true)]}
    ]
  };
  const summary = summarize(save);
  assert.equal(summary.all.hits, 5);
  assert.equal(summary.all.draws, 8);
  assert.equal(summary.high.hits, 3);
  assert.equal(summary.high.draws, 5);
  assert.equal(summary.low.hits, 1);
  assert.equal(summary.low.draws, 2);
  assert.ok(Math.abs(summary.delta - 0.1) < 1e-9);
  assert.equal(summary.partialBouts, 2);

  const noLow = {...save, bouts: save.bouts.filter(b => b.id !== 'b2')};
  assert.equal(summarize(noLow).delta, null);
});

test('§9 E: summarize counts every committed draw once, pending included, byActivity split', () => {
  for (const label of ['ears', 'wings', 'pending']) {
    const {save} = fixture(label);
    const summary = summarize(save);
    const expectedDraws = save.bouts.reduce((s, b) => s + b.draws.length, 0);
    assert.equal(summary.all.draws, expectedDraws, label);
    assert.equal(summary.byActivity.seedpods.draws + summary.byActivity.firefly.draws, expectedDraws, label);
  }
});

test('§9 E: verify() reports ok:true with no errors for every care-days fixture', () => {
  for (const label of ['greeting', 'gift', 'routine']) {
    const {save} = fixture(label);
    assert.deepEqual(verify(save), {ok: true, errors: []});
  }
});

test('rejects wrong close priority, damaged schema and invalid pending histories without throwing', () => {
  const changes = [
    ['ears', s=>s.bouts[0].close='limit'], ['ears', s=>s.bouts[1].close='ending'],
    ['departed', s=>s.bouts.at(-1).close='full'], ['exhausted',s=>s.bouts[2].close='full'],
    ['firstFind',s=>s.bouts[0].close='midnight'], ['inherited',s=>s.lives.reverse()],
    ['ears', s=>s.lives[0].look.temperament='missing'], ['ears',s=>s.lives[0].name=''],
    ['ears',s=>s.lives[0].endedAt=0], ['departed',s=>s.lives[0].endedAt++],
    ['ears',s=>delete s.lives[0].care], ['ears',s=>delete s.visits[0].offsetMin],
    ['ears',s=>delete s.bouts[0].draws[0].at], ['ears',s=>s.bouts[0].draws[0]=null],
    ['pending',s=>s.bouts[0].draws=null], ['pending',s=>s.rev++],
    ['ears',s=>s.bouts[0].id=s.lives[0].id], ['adult',s=>s.boutIds=[]]
  ];
  for (const [label,change] of changes) {
    const {save}=fixture(label);
    change(save);
    const result=verify(save);
    assert(!result.ok && result.errors.length,`${label}: ${change}`);
  }
});

test('local dates derive from stored offset across zones; empty midnight bouts replay', () => {
  let {save,now}=fixture('hatchling');
  save=apply(save,{type:'begin',rating:'skip'},now,{id:()=> 'empty-bout'});
  assert(verify(save).ok);
  const next=apply(save,{type:'visit'},now+86400000,{});
  assert.equal(next.bouts[0].close,'midnight');
  assert(verify(next).ok);
  const v=next.visits.at(-1);
  v.at=Date.parse('2026-12-15T23:30Z');
  v.offsetMin=-120;
  assert(verify(next).ok);
});
