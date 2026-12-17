import {advance, dailyLimit, hatch} from './pk-pet.js';

export function emptySave() {
  return {version: 1, rev: 0, startHour: 18, visits: [], rituals: [], lives: [], bouts: [], pending: null};
}

export function calendar(now) {
  const d = new Date(now);
  const pad = n => String(n).padStart(2, '0');
  const day = [String(d.getFullYear()).padStart(4, '0'), pad(d.getMonth()+1), pad(d.getDate())].join('-');
  return {day, hour: d.getHours(), offsetMin: d.getTimezoneOffset()};
}

function stamp(rev, now) {
  const {day, offsetMin} = calendar(now);
  return {rev, at: now, day, offsetMin};
}

function deriveMemories(save) {
  const items = [];
  for (const life of save.lives) {
    const draws = save.bouts.filter(b => b.lifeId === life.id).flatMap(b => b.draws);
    const first = draws[0];
    if (first) items.push({rev: first.rev, lifeId: life.id, kind: first.activity === 'seedpods' ? 'husk' : 'bead'});
    for (const claim of save.rituals.filter(c => c.lifeId === life.id))
      items.push({rev: claim.rev, lifeId: life.id, kind: 'lantern'});
    if (life.pet.ending) {
      const ending = draws.find(d => d.after.ending);
      if (ending)
        items.push({rev: ending.rev, lifeId: life.id, kind: life.pet.ending === 'transcendent' ? 'star' : life.look.favorite});
    }
  }
  return items.sort((a, b) => a.rev - b.rev);
}

export function select(save, now) {
  const {day, hour} = calendar(now);
  const life = save.lives.at(-1) ?? null;
  const pet = life?.pet;
  const last = save.bouts.at(-1);
  const today = save.bouts.filter(b => b.day === day);
  const remaining = dailyLimit - today.reduce((sum, b) => sum + b.draws.length, 0);
  return {
    life, day, remaining,
    bout: last?.day === day && !last.close ? last : null,
    pendingDraw: save.pending ? last.draws.at(-1) : null,
    inWindow: hour >= save.startHour && hour < save.startHour + 2,
    claimed: save.rituals.some(c => c.day === day),
    needsRating: !today.length,
    canTrain: !!pet && !pet.ending && remaining > 0 && !save.pending,
    detailCount: Math.floor((pet?.draws ?? 0) / 10),
    hint: pet?.trait ?? (!pet?.balance ? null : pet.balance > 0 ? 'ears' : 'wings'),
    careDays: life?.care.length ?? 0,
    memories: deriveMemories(save),
    ownerNames: Object.fromEntries(save.lives.map(l => [l.id, l.name]))
  };
}

function fail(code) {
  throw Object.assign(new Error(code), {code});
}

const replaceLast = (list, value) => [...list.slice(0, -1), value];

export function apply(save, action, now, deps) {
  if (save.pending && action?.type !== 'ack') fail('PENDING');
  const {life, day, bout, inWindow, claimed, remaining, needsRating} = select(save, now);
  const live = life && !life.pet.ending;
  const next = {...save, rev: save.rev + 1};
  const last = save.bouts.at(-1);

  switch (action?.type) {
    case 'ack':
      if (!save.pending || action.drawId !== save.pending) fail('PENDING');
      return {...next, pending: null};
    case 'visit': {
      const rollover = last && !last.close && last.day !== day;
      const seen = save.visits.at(-1)?.day === day;
      if (seen && !rollover) return save;
      if (!seen) next.visits = [...save.visits, stamp(next.rev, now)];
      if (rollover) next.bouts = replaceLast(save.bouts, {...last, close: 'midnight'});
      return next;
    }
    case 'hatch': {
      if (live) fail('ACTIVE_LIFE');
      if (typeof action.name !== 'string' || /\p{Cc}/u.test(action.name)) fail('INVALID');
      const name = action.name.trim();
      if (!name || [...name].length > 24) fail('INVALID');
      const {look, tieTrait} = deps.appearance();
      const born = {id: deps.id(), name, bornAt: now, endedAt: null, look, tieTrait,
        pet: hatch(tieTrait), care: [], milestones: []};
      return {...next, lives: [...save.lives, born]};
    }
    case 'care': {
      if (!live) fail('NO_LIFE');
      if (life.care.some(c => c.day === day)) return save;
      const care = [...life.care, stamp(next.rev, now)];
      return {...next, lives: replaceLast(save.lives, {...life, care})};
    }
    case 'schedule': {
      const {startHour} = action;
      if (!Number.isInteger(startHour) || startHour < 0 || startHour > 22) fail('INVALID');
      return startHour === save.startHour ? save : {...next, startHour};
    }
    case 'claim':
      if (!live) fail('NO_LIFE');
      if (claimed || !inWindow) fail('WINDOW');
      return {...next, rituals: [...save.rituals, {...stamp(next.rev, now), lifeId: life.id}]};
    case 'begin': {
      if (!live) fail('NO_LIFE');
      if (!remaining) fail('LIMIT');
      if (last && !last.close) fail('CLOSED');
      const {rating} = action;
      if (needsRating ? ![1,2,3,4,5,'skip'].includes(rating) : rating !== null) fail('RATING');
      const open = {id: deps.id(), lifeId: life.id, day, openedAt: now, rating, close: null, draws: []};
      return {...next, bouts: [...save.bouts, open]};
    }
    case 'draw': {
      if (!live) fail('NO_LIFE');
      if (!remaining) fail('LIMIT');
      if (!bout || bout.id !== action.boutId) fail('CLOSED');
      const {activity, input, choice, ms} = action;
      const valid = activity === 'seedpods' && input === 'pick' ||
        activity === 'firefly' && (input === 'hold' || input === 'tap');
      if (!valid || ![0,1].includes(choice) || !Number.isSafeInteger(ms) || ms < 0) fail('INVALID');

      const id = deps.id();
      const target = deps.bit();
      if (![0,1].includes(target)) fail('INVALID');
      const hit = choice === target;
      const before = life.pet;
      const after = advance(before, activity, hit);
      const draw = {id, rev: next.rev, at: now, offsetMin: calendar(now).offsetMin, ms, activity, input, choice,
        target, hit, ritual: inWindow && claimed, before, after};
      const draws = [...bout.draws, draw];
      const close = after.ending ? 'ending' : remaining === 1 ? 'limit' : draws.length === 5 ? 'full' : null;
      const milestones = [...life.milestones];
      if (after.draws % 10 === 0) milestones.push({drawId: id, kind: 'detail'});
      if (after.ending || after.stage !== before.stage)
        milestones.push({drawId: id, kind: after.ending ?? after.stage});
      const updated = {...life, pet: after, milestones, endedAt: after.ending ? now : null};
      return {...next, pending: id, lives: replaceLast(save.lives, updated),
        bouts: replaceLast(save.bouts, {...bout, draws, close})};
    }
    default: fail('INVALID');
  }
}
