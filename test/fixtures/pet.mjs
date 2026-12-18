import {apply, emptySave, select} from '../../games/pk-pet-session.js';

const look = (wings) => wings
  ? {shape: 'tufted', hue: 'mint', habit: 'hop', temperament: 'curious', spot: 'rug', favorite: 'bell'}
  : {shape: 'round', hue: 'plum', habit: 'curl', temperament: 'shy', spot: 'sill', favorite: 'blanket'};

function session(wings = false) {
  let now = new Date(2026, 11, 15, 12).getTime();
  let save = emptySave();
  let serial = 0;
  let bits = [];
  const deps = {
    id: () => 'fixture-' + ++serial,
    appearance: () => ({look: look(wings), tieTrait: 'ears'}),
    bit: () => bits.shift()
  };
  const send = action => { save = apply(save, action, now, deps); };
  return {
    send,
    get now() { return now; },
    set now(value) { now = value; },
    get save() { return save; },
    get bits() { return bits; },
    set bits(value) { bits = value; }
  };
}

const counts = new Map(Object.entries({
  empty: 0, hatchling: 0, pending: 1, ears: 6, wings: 6,
  adult: 12, departed: 10, transcendent: 18, exhausted: 15, firstFind: 1
}));

function counted(label) {
  const wings = label === 'wings';
  const s = session(wings);
  s.bits = Array(counts.get(label)).fill(label === 'departed' ? 1 : 0);
  s.send({type: 'visit'});
  if (label !== 'empty') s.send({type: 'hatch', name: 'Moth'});
  while (s.bits.length) {
    if (!select(s.save, s.now).remaining) {
      s.now = new Date(2026, 11, 16, 12).getTime();
      s.send({type: 'visit'});
    }
    const view = select(s.save, s.now);
    if (!view.bout) s.send({type: 'begin', rating: view.needsRating ? 4 : null});
    s.send({type: 'draw', boutId: s.save.bouts.at(-1).id, activity: wings ? 'firefly' : 'seedpods',
      input: wings ? 'tap' : 'pick', choice: 0, ms: 1500});
    if (label !== 'pending') s.send({type: 'ack', drawId: s.save.pending});
  }
  return s;
}

function cared(days) {
  const s = session();
  s.send({type: 'visit'});
  s.send({type: 'hatch', name: 'Moth'});
  for (let i = 0; i < days; i++) {
    if (i > 0) { s.now = new Date(2026, 11, 15 + i, 12).getTime(); s.send({type: 'visit'}); }
    s.send({type: 'care'});
  }
  return s;
}

function inherited() {
  const s = counted('departed');
  s.now = new Date(2026, 11, 16, 12).getTime();
  s.send({type: 'visit'});
  s.send({type: 'hatch', name: 'Echo'});
  s.bits = [0];
  s.send({type: 'begin', rating: 4});
  s.send({type: 'draw', boutId: s.save.bouts.at(-1).id, activity: 'seedpods', input: 'pick', choice: 0, ms: 1200});
  s.send({type: 'ack', drawId: s.save.pending});
  return s;
}

export function fixture(label) {
  if (counts.has(label)) {
    const s = counted(label);
    return {save: s.save, now: s.now};
  }
  switch (label) {
    case 'greeting': { const s = cared(2); return {save: s.save, now: s.now}; }
    case 'gift': { const s = cared(3); return {save: s.save, now: s.now}; }
    case 'routine': { const s = cared(5); return {save: s.save, now: s.now}; }
    case 'inherited': { const s = inherited(); return {save: s.save, now: s.now}; }
    default: throw new Error('Unknown fixture: ' + label);
  }
}
