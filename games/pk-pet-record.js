// Owner E — record, replay and bestiary summary. Pure, no storage, no DOM.
import {hatch, advance, dailyLimit} from './pk-pet.js';

const FIRST_BOUT_RATINGS = new Set([1, 2, 3, 4, 5, 'skip']);
const time = t => Number.isSafeInteger(t) && Number.isFinite(new Date(t).getTime());
const fields = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k));
const lookOptions = {
  shape:['round','tufted'], hue:['plum','mint','amber'], habit:['curl','hop'],
  temperament:['shy','curious','sleepy','excitable'], spot:['sill','rug'], favorite:['blanket','bell']
};
const eventKeys = ['rev','at','day','offsetMin'];
const drawKeys = ['id','rev','at','offsetMin','ms','activity','input','choice','target','hit','ritual','before','after'];

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    if (a.length !== b.length) return false;
    return a.every((v, i) => deepEqual(v, b[i]));
  }
  const aKeys = Object.keys(a).sort();
  const bKeys = Object.keys(b).sort();
  if (aKeys.length !== bKeys.length || aKeys.some((k, i) => k !== bKeys[i])) return false;
  return aKeys.every(k => deepEqual(a[k], b[k]));
}

// Local date from a stored timestamp and its stored offset, never the reviewing machine's zone.
function deriveDay(at, offsetMin) {
  if (!time(at) || !Number.isInteger(offsetMin) || Math.abs(offsetMin) > 14 * 60) return null;
  const d = new Date(at - offsetMin * 60000);
  const pad = n => String(n).padStart(2, '0');
  return [String(d.getUTCFullYear()).padStart(4, '0'), pad(d.getUTCMonth() + 1), pad(d.getUTCDate())].join('-');
}

function checkDay(where, event, errors) {
  if (typeof event?.day !== 'string') { errors.push(`${where}: missing day`); return; }
  const derived = deriveDay(event.at, event.offsetMin);
  if (derived !== event.day) errors.push(`${where}: invalid date or offset for ${event.day}`);
}

function checkRevOrder(where, revs, errors) {
  for (let i = 1; i < revs.length; i++) {
    if (revs[i] < revs[i - 1]) { errors.push(`${where}[${i}]: out of chronological revision order`); return; }
  }
}

/**
 * Structural, lifecycle, local-date and causal/snapshot validation of a Save.
 * Returns {ok, errors} with one location-prefixed message per problem found.
 * Never mutates or repairs the input; callers may still export an invalid snapshot.
 */
export function verify(save) {
  const errors = [];

  if (!save || typeof save !== 'object') return {ok: false, errors: ['save: not an object']};
  if (save.version !== 1) errors.push('save.version: expected 1');
  if (!fields(save, ['version','rev','startHour','visits','rituals','lives','bouts','pending'])) errors.push('save: invalid v1 fields');
  if (!Number.isSafeInteger(save.rev) || save.rev < 0) errors.push('save.rev: expected a non-negative integer');
  if (!Number.isInteger(save.startHour) || save.startHour < 0 || save.startHour > 22)
    errors.push('save.startHour: expected an integer 0..22');
  for (const key of ['visits', 'rituals', 'lives', 'bouts'])
    if (!Array.isArray(save[key])) errors.push(`save.${key}: expected an array`);
  if (save.pending !== null && typeof save.pending !== 'string') errors.push('save.pending: expected null or a draw id');
  if (errors.length) return {ok: false, errors};

  const maxRev = save.rev;
  const revOwner = new Map();
  const noteRev = (rev, where) => {
    if (revOwner.has(rev)) errors.push(`revision ${rev}: reused at ${revOwner.get(rev)}, ${where}`);
    revOwner.set(rev, where);
  };
  const ids = new Set();
  const noteId = (id, where) => {
    if (ids.has(id)) errors.push(`${where}: duplicate id "${id}"`);
    ids.add(id);
  };

  // --- visits ---
  const visitRevs = [];
  save.visits.forEach((v, i) => {
    const where = `visits[${i}]`;
    if (!v || !Number.isInteger(v.rev) || v.rev < 1 || v.rev > maxRev) errors.push(`${where}: bad rev`);
    else { noteRev(v.rev, where); visitRevs.push(v.rev); }
    if (!fields(v,eventKeys)) errors.push(`${where}: invalid visit fields`);
    checkDay(where, v, errors);
  });
  checkRevOrder('visits', visitRevs, errors);

  // --- lives (ids, trait, tail-of-list liveness) ---
  const lifeIds = new Set();
  save.lives.forEach((life, li) => {
    const where = `lives[${li}]`;
    if (!life || typeof life.id !== 'string' || !life.id) { errors.push(`${where}: missing id`); return; }
    noteId(life.id, where);
    lifeIds.add(life.id);
    if (!fields(life,['id','name','bornAt','endedAt','look','tieTrait','pet','care','milestones']) ||
        !Array.isArray(life.care) || !time(life.bornAt)) errors.push(`${where}: invalid life fields`);
    if (typeof life.name !== 'string' || !life.name || life.name !== life.name.trim() ||
        [...life.name].length > 24 || /\p{Cc}/u.test(life.name)) errors.push(`${where}: invalid name`);
    if (!fields(life.look, Object.keys(lookOptions)) ||
        !Object.entries(lookOptions).every(([k, choices]) => choices.includes(life.look[k]))) errors.push(`${where}: invalid look`);
    if (!['ears', 'wings'].includes(life.tieTrait)) errors.push(`${where}: bad tieTrait`);
    const isLast = li === save.lives.length - 1;
    if (!isLast) {
      if (!life.pet?.ending) errors.push(`${where}: earlier life has no ending`);
      if (life.endedAt == null) errors.push(`${where}: earlier life missing endedAt`);
    } else if (life.pet?.ending && life.endedAt == null) {
      errors.push(`${where}: ended life missing endedAt`);
    }
    const careRevs = [];
    const careDays = new Set();
    (Array.isArray(life.care) ? life.care : []).forEach((c, ci) => {
      const cwhere = `${where}.care[${ci}]`;
      if (!fields(c,eventKeys)) errors.push(`${cwhere}: invalid care fields`);
      if (!c || !Number.isInteger(c.rev) || c.rev < 1 || c.rev > maxRev) errors.push(`${cwhere}: bad rev`);
      else { noteRev(c.rev, cwhere); careRevs.push(c.rev); }
      checkDay(cwhere, c, errors);
      if (typeof c?.day === 'string') {
        if (careDays.has(c.day)) errors.push(`${cwhere}: duplicate care for day ${c.day}`);
        careDays.add(c.day);
      }
    });
    checkRevOrder(`${where}.care`, careRevs, errors);
  });

  // --- rituals (claims): valid owner, one per profile/day ---
  const claimRevs = [];
  const claimDays = new Set();
  save.rituals.forEach((c, i) => {
    const where = `rituals[${i}]`;
    if (!fields(c,[...eventKeys,'lifeId'])) errors.push(`${where}: invalid claim fields`);
    if (!c || !Number.isInteger(c.rev) || c.rev < 1 || c.rev > maxRev) errors.push(`${where}: bad rev`);
    else { noteRev(c.rev, where); claimRevs.push(c.rev); }
    if (!lifeIds.has(c?.lifeId)) errors.push(`${where}: unknown owner lifeId "${c?.lifeId}"`);
    checkDay(where, c, errors);
    if (typeof c?.day === 'string') {
      if (claimDays.has(c.day)) errors.push(`${where}: duplicate claim for day ${c.day}`);
      claimDays.add(c.day);
    }
  });
  checkRevOrder('rituals', claimRevs, errors);

  // --- bouts and draws: structure, ids, pairs, day limits, rating rules ---
  const boutsByLife = new Map();
  const dayTotals = new Map();
  const lifeOrder = new Map(save.lives.map((l,i) => [l?.id,i]));
  let lastLife = -1;
  const drawRevsFlat = [];

  save.bouts.forEach((bout, bi) => {
    const where = `bouts[${bi}]`;
    if (!bout || typeof bout.id !== 'string' || !bout.id) { errors.push(`${where}: missing id`); return; }
    noteId(bout.id,where);
    if (!fields(bout,['id','lifeId','day','openedAt','rating','close','draws']) || !time(bout.openedAt) ||
        typeof bout.day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(bout.day) ||
        !Number.isFinite(Date.parse(bout.day)) || new Date(bout.day).toISOString().slice(0,10) !== bout.day)
      errors.push(`${where}: invalid bout fields or date`);
    if (!lifeIds.has(bout.lifeId)) errors.push(`${where}: unknown lifeId`);
    else {
      if (lifeOrder.get(bout.lifeId) < lastLife) errors.push(`${where}: life out of order`);
      lastLife = lifeOrder.get(bout.lifeId);
    }
    const isLastBout = bi === save.bouts.length - 1;
    if (bout.close === null && !isLastBout) errors.push(`${where}: only the last bout may stay open`);
    if (!Array.isArray(bout.draws)) { errors.push(`${where}.draws: expected an array`); return; }
    if (!boutsByLife.has(bout.lifeId)) boutsByLife.set(bout.lifeId, []);
    boutsByLife.get(bout.lifeId).push(bout);
    const total = dayTotals.get(bout.day) ?? 0;
    if (dayTotals.has(bout.day)) {
      if (bout.rating !== null) errors.push(`${where}: later bout of the day must have a null rating`);
    } else if (!FIRST_BOUT_RATINGS.has(bout.rating)) errors.push(`${where}: first bout of the day needs rating 1-5 or "skip"`);
    const count = total + bout.draws.length;
    dayTotals.set(bout.day, count);
    if (total >= dailyLimit || count > dailyLimit || bout.draws.length > 5) errors.push(`${where}: draw limit exceeded`);
    const last = bout.draws.at(-1);
    const reason = last?.after?.ending ? 'ending' : count === dailyLimit ? 'limit' : bout.draws.length === 5 ? 'full' : null;
    if (reason || bout.close !== 'midnight') {
      if (reason !== bout.close) errors.push(`${where}: incorrect close, expected ${reason}`);
    } else if (!save.visits.some(v => v && v.rev > (last?.rev ?? 0) && v.day !== bout.day)) {
      errors.push(`${where}: midnight requires a visit on a different date`);
    }

    bout.draws.forEach((d, di) => {
      const dwhere = `${where}.draws[${di}]`;
      if (!d || typeof d.id !== 'string' || !d.id) { errors.push(`${dwhere}: missing id`); return; }
      noteId(d.id,dwhere);
      if (!fields(d,drawKeys)) errors.push(`${dwhere}: invalid draw fields`);
      if (!Number.isInteger(d.rev) || d.rev < 1 || d.rev > maxRev) errors.push(`${dwhere}: bad rev`);
      else { noteRev(d.rev, dwhere); drawRevsFlat.push(d.rev); }
      const validPair = d.activity === 'seedpods' && d.input === 'pick' ||
        d.activity === 'firefly' && (d.input === 'hold' || d.input === 'tap');
      if (!validPair) errors.push(`${dwhere}: invalid activity/input pair "${d.activity}/${d.input}"`);
      if (![0, 1].includes(d.choice)) errors.push(`${dwhere}: bad choice`);
      if (![0, 1].includes(d.target)) errors.push(`${dwhere}: bad target`);
      if (typeof d.hit !== 'boolean' || d.hit !== (d.choice === d.target)) errors.push(`${dwhere}: hit does not match choice/target`);
      if (typeof d.ritual !== 'boolean') errors.push(`${dwhere}: bad ritual flag`);
      if (!Number.isSafeInteger(d.ms) || d.ms < 0) errors.push(`${dwhere}: bad ms`);
      const derived = deriveDay(d.at, d.offsetMin);
      if (!derived || derived !== bout.day) errors.push(`${dwhere}: draw day does not match its bout's day`);
    });
  });
  checkRevOrder('bouts.draws', drawRevsFlat, errors);

  // --- pending linkage ---
  const lastBout = save.bouts.at(-1);
  if (save.pending !== null) {
    const lastDraw = Array.isArray(lastBout?.draws) && lastBout.draws.at(-1);
    if (!lastDraw || lastDraw.id !== save.pending || lastDraw.rev !== maxRev ||
        lastBout.lifeId !== save.lives.at(-1)?.id || lastBout.close === 'midnight')
      errors.push('save.pending: does not reference the most recently recorded draw');
  } else if (drawRevsFlat.at(-1) === maxRev) {
    errors.push('save.pending: latest draw has no acknowledgement');
  }

  // --- per-life causal/snapshot replay via hatch/advance ---
  let priorEnd = 0;
  save.lives.forEach((life, li) => {
    if (!life?.id || !lifeIds.has(life.id)) return;
    const where = `lives[${li}] "${life.id}"`;
    let pet;
    try { pet = hatch(life.tieTrait); } catch (e) { errors.push(`${where}: hatch failed (${e.message})`); return; }
    const bouts = boutsByLife.get(life.id) || [];
    let ending = null;
    const milestones = [];
    for (const bout of bouts) {
      if (ending) errors.push(`${where}: bout after ending`);
      for (const d of bout.draws) {
        if (!d || typeof d.id !== 'string') continue;
        const dwhere = `${where} draw "${d.id}"`;
        if (ending) { errors.push(`${dwhere}: recorded after this life's ending`); continue; }
        if (!deepEqual(d.before, pet)) errors.push(`${dwhere}: before snapshot does not match replay`);
        let after;
        try { after = advance(pet, d.activity, d.choice === d.target); }
        catch (e) { errors.push(`${dwhere}: advance failed (${e.message})`); continue; }
        if (!deepEqual(d.after, after)) errors.push(`${dwhere}: after snapshot does not match replay (possible tampering)`);
        if (after.draws % 10 === 0) milestones.push({drawId: d.id, kind: 'detail'});
        if (after.ending || after.stage !== pet.stage)
          milestones.push({drawId: d.id, kind: after.ending ?? after.stage});
        pet = after;
        if (after.ending) ending = d;
      }
    }
    if (life.endedAt !== (ending?.at ?? null)) errors.push(`${where}: incorrect endedAt`);
    const owned = save.rituals.filter(c => c?.lifeId === life.id);
    if (Array.isArray(life.care)) owned.push(...life.care);
    if (owned.some(c => !c || c.rev <= priorEnd || (ending && c.rev >= ending.rev)))
      errors.push(`${where}: care or claim outside this life`);
    if (ending) priorEnd = ending.rev;
    if (!deepEqual(life.pet, pet)) errors.push(`${where}: final pet snapshot does not match replay`);
    if (!deepEqual(life.milestones, milestones)) errors.push(`${where}: milestones do not match replay (order or content tampered)`);
  });

  return {ok: errors.length === 0, errors};
}

function group() { return {hits: 0, draws: 0}; }
function addDraw(g, hit) { g.draws++; if (hit) g.hits++; }

/**
 * Descriptive hit-rate summary. Never derives causal conclusions or ability labels.
 * Returns {all, high, low, byActivity, delta, partialBouts, departures, returned}.
 */
export function summarize(save) {
  const all = group();
  const high = group();
  const low = group();
  const byActivity = {seedpods: group(), firefly: group()};
  let partialBouts = 0;

  for (const bout of save.bouts ?? []) {
    const draws = bout.draws ?? [];
    if (draws.length < 5) partialBouts++;
    let target = null;
    if (bout.rating === 4 || bout.rating === 5) target = high;
    else if (bout.rating === 1 || bout.rating === 2) target = low;
    for (const d of draws) {
      addDraw(all, d.hit);
      if (byActivity[d.activity]) addDraw(byActivity[d.activity], d.hit);
      if (target) addDraw(target, d.hit);
    }
  }

  const delta = (high.draws > 0 && low.draws > 0) ? (high.hits / high.draws) - (low.hits / low.draws) : null;

  let departures = 0;
  let returned = 0;
  for (const life of save.lives ?? []) {
    if (life.pet?.ending !== 'departed') continue;
    departures++;
    const lifeBouts = (save.bouts ?? []).filter(b => b.lifeId === life.id);
    let endingBout = null, endingDraw = null;
    for (const b of lifeBouts) {
      const d = b.draws.find(d => d.after?.ending);
      if (d) { endingBout = b; endingDraw = d; break; }
    }
    if (!endingDraw) continue;
    const qualifies = (save.visits ?? []).some(v => v.rev > endingDraw.rev && v.day > endingBout.day);
    if (qualifies) returned++;
  }

  return {all, high, low, byActivity, delta, partialBouts, departures, returned};
}
