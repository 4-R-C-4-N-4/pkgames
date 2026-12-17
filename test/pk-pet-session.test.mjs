import test from 'node:test';
import assert from 'node:assert/strict';
import {apply, calendar, select} from '../games/pk-pet-session.js';
import {fixture} from './fixtures/pet.mjs';

function session(label = 'hatchling', tieTrait = 'ears') {
  let {save, now} = fixture(label);
  let ids = 0, bits = 0;
  const deps = {
    id: () => 'test-' + ++ids,
    appearance: () => ({look:{shape:'round', hue:'amber', habit:'hop'}, tieTrait}),
    bit: () => { bits++; return 0; }
  };
  function send(action) {
    const before = structuredClone(save);
    const next = apply(save, action, now, deps);
    assert.deepEqual(save, before);
    if (save !== next) assert.equal(next.rev, save.rev + 1);
    save = next;
  }
  return {
    get save() { return save; },
    get bits() { return bits; },
    get view() { return select(save, now); },
    set time(value) { now = value; },
    send,
    hit(activity = 'seedpods') {
      if (!this.view.bout) send({type:'begin', rating:this.view.needsRating ? 'skip' : null});
      send({type:'draw', boutId:this.view.bout.id, activity,
        input:activity === 'seedpods' ? 'pick' : 'hold', choice:0, ms:1000});
      send({type:'ack', drawId:save.pending});
    }
  };
}

test('first evolution continues an open bout and keeps the winning side', () => {
  const {save} = fixture('ears');
  assert.equal(save.bouts[0].close, 'full');
  const b = save.bouts[1];
  assert.equal(b.close, null);
  assert.equal(b.draws.length, 1);
  assert.equal(b.draws[0].before.energy, 15);
  assert.equal(b.draws[0].after.energy, 10);
  assert.equal(b.draws[0].after.trait, 'ears');
  assert.equal(session('wings').view.hint, 'wings');
  for (const tie of ['ears','wings']) {
    const s = session('empty', tie);
    s.send({type:'hatch', name:'  Zora  '});
    assert.equal(s.view.life.name, 'Zora');
    for (let i = 0; i < 6; i++) s.hit(i < 3 ? 'seedpods' : 'firefly');
    assert.equal(s.view.hint, tie);
  }
});

test('departure preserves daily accounting and both earned milestones', () => {
  const s = session('departed');
  assert.deepEqual(s.view.life.milestones.map(m => m.kind), ['detail','departed']);
  assert.equal(s.view.remaining, 5);
  s.send({type:'hatch', name:'New'});
  assert.equal(s.view.needsRating, false);
  assert.throws(() => s.send({type:'begin', rating:4}), {code:'RATING'});
  for (let i=0; i<5; i++) s.hit();
  assert.equal(s.save.bouts.at(-1).close, 'limit');
  assert.equal(s.save.lives[0].pet.ending, 'departed');
  assert.throws(() => s.send({type:'begin', rating:null}), {code:'LIMIT'});
});

test('transcendent on draw 18 retains day one closure and cannot draw again', () => {
  const s = session('transcendent');
  assert.equal(s.save.bouts[2].draws[1].after.stage, 'adult');
  assert.equal(s.save.bouts[2].close, 'limit');
  assert.equal(s.view.remaining, 12);
  assert.equal(s.view.life.pet.ending, 'transcendent');
  assert.throws(() => s.send({type:'draw'}), {code:'NO_LIFE'});
});

test('ritual window, care and time away are unscored', () => {
  const s = session();
  const time = (day, hour) => new Date(2026,11,day,hour).getTime();
  s.time = time(15,20);
  assert.throws(() => s.send({type:'claim'}), {code:'WINDOW'});
  s.time = time(15,18);
  s.send({type:'claim'});
  s.send({type:'care'});
  const saved = s.save;
  s.send({type:'care'});
  s.send({type:'visit'});
  assert.equal(s.save, saved);
  s.send({type:'schedule', startHour:17});
  assert.throws(() => s.send({type:'claim'}), {code:'WINDOW'});
  s.hit();
  assert.equal(s.view.bout.draws[0].ritual,true);
  s.time = time(22,18);
  s.send({type:'visit'});
  assert.equal(s.view.life.pet.energy, 11);
  assert.equal(s.view.claimed, false);
  assert.equal(s.bits, 1);
  s.time = time(15,18);
  s.send({type:'visit'});
  assert.equal(s.view.remaining,14);
  assert.equal(s.view.claimed,true);
  assert.equal(s.view.needsRating,false);
  assert.equal(calendar(time(15,18)).day, '2026-12-15');
});

test('invalid actions consume no scored bits, including a stale hold at midnight', () => {
  const s = session('empty');
  for (const name of ['', 'a\nb','🐈'.repeat(25), 12])
    assert.throws(() => s.send({type:'hatch', name}), {code:'INVALID'});
  s.send({type:'hatch', name:'🐈'.repeat(24)});
  s.send({type:'begin', rating:1});
  const draw = {type:'draw', boutId:s.view.bout.id, activity:'firefly', input:'hold', choice:1, ms:1000};
  for (const change of [{choice:2},{input:'pick'},{ms:-1},{ms:NaN},{activity:'night-watch'}])
    assert.throws(() => s.send({...draw,...change}), {code:'INVALID'});
  s.time = new Date(2026,11,16).getTime();
  assert.throws(() => s.send(draw), {code:'CLOSED'});
  s.send({type:'visit'});
  assert.equal(s.save.bouts[0].close, 'midnight');
  assert.equal(s.bits,0);
});

test('events are stamped with the committing revision and local time', () => {
  const s = session('hatchling');
  const visit = s.save.visits[0];
  assert.equal(visit.rev, 1);
  assert.equal(visit.day, s.view.day);
  assert.equal(typeof visit.offsetMin, 'number');
  s.send({type: 'care'});
  const care = s.view.life.care.at(-1);
  assert.equal(care.rev, s.save.rev);
  assert.equal(care.day, s.view.day);
  const time = new Date(2026, 11, 15, 18).getTime();
  s.time = time;
  s.send({type: 'claim'});
  const claim = s.save.rituals.at(-1);
  assert.equal(claim.rev, s.save.rev);
  assert.equal(claim.lifeId, s.view.life.id);
  s.hit();
  const draw = s.save.bouts.at(-1).draws.at(-1);
  assert.equal(draw.rev, s.save.rev - 1);
});

test('visits mark date transitions once, care and claims stay unique', () => {
  const s = session('hatchling');
  assert.equal(s.save.visits.length, 1);
  s.send({type: 'visit'});
  assert.equal(s.save.visits.length, 1);
  s.send({type: 'care'});
  assert.equal(s.view.life.care.length, 1);
  s.send({type: 'care'});
  assert.equal(s.view.life.care.length, 1);
  s.time = new Date(2026, 11, 15, 18).getTime();
  s.send({type: 'claim'});
  assert.equal(s.save.rituals.length, 1);
  assert.throws(() => s.send({type: 'claim'}), {code: 'WINDOW'});
  s.time = new Date(2026, 11, 16, 12).getTime();
  s.send({type: 'visit'});
  assert.equal(s.save.visits.length, 2);
  s.send({type: 'care'});
  assert.equal(s.view.life.care.length, 2);
  s.time = new Date(2026,11,15,12).getTime();
  s.send({type:'visit'});
  assert.equal(s.save.visits.length, 3);
  s.send({type:'care'});
  assert.equal(s.view.life.care.length, 2);
});

test('memories accumulate across lives in revision order with owner names', () => {
  const {save, now} = fixture('firstFind');
  let view = select(save, now);
  assert.equal(view.memories.length, 1);
  assert.equal(view.memories[0].kind, 'husk');
  assert.equal(view.memories[0].lifeId, save.lives[0].id);
  assert.deepEqual(view.ownerNames, {[save.lives[0].id]: 'Moth'});

  const wingsFixture = fixture('wings');
  const wingsMem = select(wingsFixture.save, wingsFixture.now).memories;
  assert.ok(wingsMem.some(m => m.kind === 'bead'));

  const departedFixture = fixture('departed');
  const departedView = select(departedFixture.save, departedFixture.now);
  const kinds = departedView.memories.map(m => m.kind);
  assert.ok(kinds.includes('husk'));
  assert.equal(kinds.at(-1), departedView.life.look.favorite);

  const transcendentFixture = fixture('transcendent');
  const transView = select(transcendentFixture.save, transcendentFixture.now);
  assert.equal(transView.memories.at(-1).kind, 'star');

  const greetingFixture = fixture('greeting');
  const greetingView = select(greetingFixture.save, greetingFixture.now);
  assert.equal(greetingView.careDays, 2);

  const giftFixture = fixture('gift');
  assert.equal(select(giftFixture.save, giftFixture.now).careDays, 3);

  const routineFixture = fixture('routine');
  assert.equal(select(routineFixture.save, routineFixture.now).careDays, 5);

  const inheritedFixture = fixture('inherited');
  const inheritedView = select(inheritedFixture.save, inheritedFixture.now);
  assert.equal(inheritedFixture.save.lives.length, 2);
  assert.deepEqual(Object.keys(inheritedView.ownerNames).sort(),
    inheritedFixture.save.lives.map(l => l.id).sort());
  const lifeIds = new Set(inheritedView.memories.map(m => m.lifeId));
  assert.equal(lifeIds.size, 2);
  assert.equal(inheritedView.life.care.length, 0);
});

test('a visit across the date boundary closes a stale open bout as midnight', () => {
  const s = session('hatchling');
  s.send({type: 'begin', rating: 'skip'});
  assert.equal(s.save.bouts.at(-1).close, null);
  s.time = new Date(2026, 11, 16, 12).getTime();
  assert.equal(s.save.visits.length, 1);
  s.send({type: 'visit'});
  assert.equal(s.save.visits.length, 2);
  assert.equal(s.save.bouts.at(-1).close, 'midnight');
  assert.equal(s.view.bout, null);
});

test('pending reveal blocks all other actions and counts toward budget once', () => {
  const s = session('pending');
  assert.equal(s.view.remaining,14);
  assert.equal(s.view.canTrain,false);
  for (const action of [{type:'ack', drawId:'bad'}, {type:'visit'}, {type:'draw'}, {type:'care'}])
    assert.throws(() => s.send(action), {code:'PENDING'});
  s.send({type:'ack', drawId:s.view.pendingDraw.id});
  assert.equal(s.view.life.pet.energy,11);
  assert.equal(s.view.remaining,14);
  assert.equal(s.bits,0);
});
