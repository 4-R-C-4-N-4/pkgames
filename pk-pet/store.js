import {apply, emptySave} from '../games/pk-pet-session.js';

const dbName = 'pkgames.pet.1';
const error = code => Object.assign(new Error(code), {code});
const failure = e => e instanceof Error && typeof e.code === 'string' ? e : error('STORAGE');

function appearance() {
  const [flags, color] = crypto.getRandomValues(new Uint8Array(2));
  return {
    look: {
      shape: flags & 1 ? 'round' : 'tufted',
      hue: ['plum','mint','amber'][color % 3],
      habit: flags & 2 ? 'curl' : 'hop',
      temperament: ['shy','curious','sleepy','excitable'][color % 4],
      spot: flags & 8 ? 'sill' : 'rug',
      favorite: flags & 16 ? 'bell' : 'blanket'
    },
    tieTrait: flags & 4 ? 'ears' : 'wings'
  };
}

function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore('profile');
      request.result.createObjectStore('bouts', {keyPath: 'id'});
    };
    request.onerror = () => reject(error(request.error.name === 'VersionError' ? 'CORRUPT' : 'STORAGE'));
    request.onblocked = () => { blocked = true; reject(error('STORAGE')); };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) return db.close();
      if (!db.objectStoreNames.contains('profile') || !db.objectStoreNames.contains('bouts')) {
        db.close();
        return reject(error('CORRUPT'));
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

const isId = value => typeof value === 'string' && value.length > 0;
const isDay = value => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value);
const isPet = pet => pet && Number.isInteger(pet.energy) && Number.isInteger(pet.draws) &&
  Number.isInteger(pet.balance) && Number.isSafeInteger(pet.goal) &&
  ['hatchling', 'juvenile', 'adult'].includes(pet.stage) &&
  [null, 'ears', 'wings'].includes(pet.trait) && ['ears', 'wings'].includes(pet.tieTrait) &&
  [null,'transcendent','departed'].includes(pet.ending);
const isLook = look => look && typeof look === 'object' &&
  ['round','tufted'].includes(look.shape) && ['plum','mint','amber'].includes(look.hue) &&
  ['curl','hop'].includes(look.habit) && ['shy','curious','sleepy','excitable'].includes(look.temperament) &&
  ['sill','rug'].includes(look.spot) && ['blanket','bell'].includes(look.favorite);

// Event/Claim/Visit objects, not bare day strings: see Save §3. Every entry
// must carry its own committing revision, bounded 1..rev, and local day.
function isEvent(value, maxRev) {
  return value && typeof value === 'object' && Number.isSafeInteger(value.rev) &&
    value.rev >= 1 && value.rev <= maxRev && Number.isSafeInteger(value.at) && isDay(value.day) &&
    Number.isInteger(value.offsetMin);
}
const isEventList = (values, maxRev) => Array.isArray(values) && values.every(v => isEvent(v, maxRev));
const isClaimList = (values, maxRev, lifeIds) => Array.isArray(values) &&
  values.every(v => isEvent(v, maxRev) && isId(v.lifeId) && lifeIds.has(v.lifeId));

// Check record boundaries before the UI can act on a snapshot. The record
// module independently replays all outcomes and checks their meaning.
function unpack(profile, count, rows) {
  if (count === 0 && !rows.length) return emptySave();
  if (count !== 1 || profile?.version !== 1 || !Array.isArray(profile.boutIds))
    throw error('CORRUPT');
  const {boutIds, ...save} = profile;
  if (!Number.isSafeInteger(save.rev) || save.rev < 0 ||
      !Number.isInteger(save.startHour) || save.startHour < 0 || save.startHour > 22 ||
      !isEventList(save.visits, save.rev) || !Array.isArray(save.lives) ||
      boutIds.length !== rows.length || new Set(boutIds).size !== rows.length)
    throw error('CORRUPT');
  const lifeIds = new Set();
  for (const life of save.lives) {
    if (!isId(life?.id) || lifeIds.has(life.id)) throw error('CORRUPT');
    lifeIds.add(life.id);
  }
  if (!isClaimList(save.rituals, save.rev, lifeIds)) throw error('CORRUPT');
  for (const life of save.lives) {
    if (typeof life.name !== 'string' || !Number.isSafeInteger(life.bornAt) ||
        (life.endedAt !== null && !Number.isSafeInteger(life.endedAt)) ||
        !isPet(life.pet) || !isLook(life.look) || !['ears','wings'].includes(life.tieTrait) ||
        !isEventList(life.care, save.rev) || !Array.isArray(life.milestones) ||
        !life.milestones.every(m => isId(m?.drawId) &&
          ['detail','juvenile','adult','departed','transcendent'].includes(m.kind)))
      throw error('CORRUPT');
  }
  const byId = new Map(rows.map(row => [row?.id, row]));
  save.bouts = boutIds.map((id, i) => {
    const b = byId.get(id);
    if (!isId(id) || !b || !lifeIds.has(b.lifeId) || !isDay(b.day) ||
        !Number.isSafeInteger(b.openedAt) || ![null,1,2,3,4,5,'skip'].includes(b.rating) ||
        (b.close === null && i !== rows.length - 1) ||
        ![null, 'full', 'limit', 'midnight', 'ending'].includes(b.close) ||
        !Array.isArray(b.draws) || b.draws.length > 5 || !b.draws.every(d =>
          isId(d?.id) && Number.isSafeInteger(d.rev) && d.rev >= 1 && d.rev <= save.rev &&
          Number.isSafeInteger(d.at) && Number.isInteger(d.offsetMin) &&
          Number.isSafeInteger(d.ms) && d.ms >= 0 &&
          (d.activity === 'seedpods' ? d.input === 'pick' : d.activity === 'firefly' && ['hold','tap'].includes(d.input)) &&
          [0,1].includes(d.choice) && [0,1].includes(d.target) && typeof d.hit === 'boolean' &&
          typeof d.ritual === 'boolean' && isPet(d.before) && isPet(d.after)))
      throw error('CORRUPT');
    return b;
  });
  if (save.pending !== null && (!isId(save.pending) || save.pending !== save.bouts.at(-1)?.draws.at(-1)?.id))
    throw error('CORRUPT');
  return save;
}

// freeze only new subtrees: prior, validated bouts are already immutable.
function immutable(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) immutable(child);
  }
  return value;
}

export async function openStore({
  now = Date.now,
  id = () => crypto.randomUUID(),
  appearance: makeLook = appearance,
  bit = () => crypto.getRandomValues(new Uint8Array(1))[0] & 1
} = {}) {
  const db = await connect().catch(e => { throw failure(e); });
  const listeners = new Set();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(dbName) : null;
  if (channel) channel.onmessage = e => {
    if (cache && cache.rev < e.data) cache = null;
    listeners.forEach(fn => fn(e.data));
  };

  // Retain the last validated snapshot by revision. Reuse its historical,
  // never-rewritten bouts on a warm read instead of scanning every row.
  let cache = null, closed = false;

  function transaction(intent) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction(['profile','bouts'], intent ? 'readwrite' : 'readonly');
      const profile = tx.objectStore('profile');
      const boutsStore = tx.objectStore('bouts');
      let result, issue, changed = false;
      tx.oncomplete = () => {
        cache = immutable(result);
        resolve(cache);
        if (changed && channel && !closed) channel.postMessage(result.rev);
      };
      tx.onabort = () => reject(issue ?? error('STORAGE'));

      const finish = save => {
        try {
          result = save;
          if (!intent) return;
          if (save.rev !== intent.expectedRev) throw error('STALE');
          result = apply(save, intent.action, now(), {id, appearance: makeLook, bit});
          if (result === save) return;
          const {bouts: records, ...meta} = result;
          profile.put({...meta, boutIds: records.map(b => b.id)}, 'current');
          if (records.length > save.bouts.length) boutsStore.add(records.at(-1));
          else if (records.at(-1) !== save.bouts.at(-1)) boutsStore.put(records.at(-1));
          changed = true;

        } catch (e) {
          issue = failure(e);
          tx.abort();
        }
      };

      // IDB executes requests in order. Do all reads and writes in the same
      // transaction even without Web Locks, with no asynchronous gap.
      const current = profile.get('current');
      const count = profile.count();
      const keys = boutsStore.getAllKeys();
      keys.onsuccess = () => {
        const meta = current.result;
        const ids = Array.isArray(meta?.boutIds) ? meta.boutIds : [];
        const checked = rows => {
          try { finish(unpack(meta, count.result, rows)); }
          catch (e) { issue = failure(e); tx.abort(); }
        };
        const actual = new Set(keys.result);
        const warm = cache && meta && meta.rev === cache.rev && ids.length === cache.bouts.length &&
          ids.length === actual.size && cache.bouts.every((b,i) => b.id === ids[i] && actual.has(b.id));
        if (warm && ids.length === 0) return checked([]);
        if (warm) {
          const history = cache.bouts.slice(0,-1);
          const last = boutsStore.get(ids.at(-1));
          last.onsuccess = () => checked([...history,last.result]);
        } else {
          const all = boutsStore.getAll();
          all.onsuccess = () => checked(all.result);
        }
      };
    }).catch(e => { cache = null; throw failure(e); });
  }

  return {
    read: () => transaction(null),
    async dispatch(expectedRev, action) {
      const write = () => transaction({expectedRev, action});
      try {
        return await (navigator.locks ? navigator.locks.request(dbName + '.write', write) : write());
      } catch (e) {
        cache = null;
        throw failure(e);
      }
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close() {
      closed = true;
      db.close();
      listeners.clear();
      channel?.close();
    },
    // Separate local diagnostic: readable raw rows, never a valid Save, and
    // never uploaded. Available even when structural validation fails.
    async exportRaw() {
      const errors = [];
      const dump = store => new Promise(resolve => {
        const tx = db.transaction(store, 'readonly');
        const req = tx.objectStore(store).getAll();
        const keysReq = tx.objectStore(store).getAllKeys();
        let rows, keys;
        req.onsuccess = () => { rows = req.result; if (keys !== undefined) resolve({rows, keys}); };
        req.onerror = () => { errors.push(`${store}: ${req.error?.message ?? 'read error'}`); resolve({rows: [], keys: []}); };
        keysReq.onsuccess = () => { keys = keysReq.result; if (rows !== undefined) resolve({rows, keys}); };
        keysReq.onerror = () => { errors.push(`${store}: ${keysReq.error?.message ?? 'key read error'}`); resolve({rows: rows ?? [], keys: []}); };
      });
      const [profileDump, boutsDump] = await Promise.all([dump('profile'), dump('bouts')]);
      const profile = Object.fromEntries(profileDump.keys.map((k, i) => [k, profileDump.rows[i]]));
      const boutIds = new Set(Array.isArray(profile.current?.boutIds) ? profile.current.boutIds : []);
      const bouts = boutsDump.rows.map(row => ({
        ...row,
        orphan: !row || typeof row.id !== 'string' || !boutIds.has(row.id)
      }));
      for (const expected of boutIds) {
        if (!bouts.some(b => b.id === expected))
          errors.push(`missing bout referenced by profile: ${expected}`);
      }
      return {profile, bouts, errors};
    }
  };
}
