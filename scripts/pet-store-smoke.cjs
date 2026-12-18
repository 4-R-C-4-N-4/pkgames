const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8000/';

async function check(browser, useLocks) {
  const context = await browser.newContext();
  const pages = await Promise.all([context.newPage(), context.newPage()]);
  const [a,b] = pages;
  const errors = [];
  for (const page of pages) {
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(base);
    await page.evaluate(async locks => {
      if (!locks) Object.defineProperty(navigator, 'locks', {value:undefined});
      window.boutScans = 0;
      const originalGetAll = IDBObjectStore.prototype.getAll;
      IDBObjectStore.prototype.getAll = function(...args) {
        if (this.name === 'bouts') window.boutScans++;
        return originalGetAll.apply(this, args);
      };
      const {openStore} = await import('./pk-pet/store.js');
      window.now = new Date(2026,11,15,12).getTime();
      window.changes = [];
      window.store = await openStore({bit:() => 0, now:() => window.now});
      window.store.subscribe(rev => changes.push(rev));
      window.send = async action => store.dispatch((await store.read()).rev, action);
    }, useLocks);
  }
  assert.equal(await a.evaluate(() => !!navigator.locks),useLocks);
  const state = await a.evaluate(async () => {
    await send({type:'visit'});
    await send({type:'hatch', name:'Twilight'});
    for (let i = 0; i < 14; i++) {
      if (i%5 === 0) await send({type:'begin', rating:i ? null : 3});
      const boutId = (await store.read()).bouts.at(-1).id;
      const {pending} = await send({type:'draw', boutId, activity:'seedpods', input:'pick', choice:0, ms:10});
      await send({type:'ack', drawId:pending});
    }
    return store.read();
  });
  await b.waitForFunction(rev => changes.includes(rev),state.rev,{timeout:3000});
  const draw = {type:'draw', boutId:state.bouts.at(-1).id, activity:'firefly', input:'hold', choice:0, ms:1010};
  const abort = action => a.evaluate(async intent => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      const request = original.apply(this,args);
      request.onsuccess = () => this.transaction.abort();
      return request;
    };
    try { await send(intent); } catch (e) { return e.code; }
    finally { IDBObjectStore.prototype.put = original; }
  },action);
  assert.equal(await abort(draw),'STORAGE');
  assert.deepEqual(await b.evaluate(() => store.read()),state);
  const race = await Promise.all(pages.map(page => page.evaluate(async ({rev,draw}) => {
    try { await store.dispatch(rev,draw); return 'OK'; }
    catch (e) { return e.code; }
  },{rev:state.rev,draw})));
  assert.deepEqual(race.sort(),['OK','STALE']);
  const committed = await b.evaluate(() => store.read());
  assert.equal(committed.bouts.at(-1).close,'limit');
  assert.equal(committed.lives[0].pet.draws,15);
  assert.equal(committed.pending,committed.bouts.at(-1).draws.at(-1).id);
  const ack = {type:'ack', drawId:committed.pending};
  assert.equal(await abort(ack),'STORAGE');
  await a.reload();
  assert.deepEqual(await a.evaluate(async () => {
    const {openStore} = await import('./pk-pet/store.js');
    window.store = await openStore();
    return store.read();
  }),committed);
  await a.evaluate(({rev,ack}) => store.dispatch(rev,ack),{rev:committed.rev,ack});
  assert.equal((await b.evaluate(() => store.read())).pending,null);
  assert.equal(await b.evaluate(async () => {
    now += 86400000;
    await send({type:'visit'});
    const open = await send({type:'begin', rating:'skip'});
    now += 86400000;
    try {
      await send({type:'draw', boutId:open.bouts.at(-1).id, input:'hold', choice:0, ms:1200, activity:'firefly'});
    } catch (e) { return e.code; }
  }),'CLOSED');
  assert.equal((await b.evaluate(() => send({type:'visit'}))).bouts.at(-1).close,'midnight');

  // No full bout scan for a plain ack at the cached revision: only getAll
  // calls made while building the original long history should remain.
  const scansBeforeAck = await b.evaluate(() => window.boutScans);
  const beforeAck = await b.evaluate(() => store.read());
  const open2 = await b.evaluate(() => send({type:'begin', rating:'skip'}));
  const drawn = await b.evaluate(boutId => send({type:'draw', boutId, activity:'seedpods', input:'pick', choice:0, ms:5}), open2.bouts.at(-1).id);
  await b.evaluate(id => send({type:'ack', drawId:id}), drawn.pending);
  const scansAfterAck = await b.evaluate(() => window.boutScans);
  assert.equal(scansAfterAck, scansBeforeAck, 'ack/draw on a warm cache must not rescan every historical bout');
  const unchanged = await b.evaluate(async () => {
    const sample = await store.read();
    const first = sample.bouts[0].draws[0];
    const saved = first.target;
    Reflect.set(first, 'target', 1 - saved);
    return (await store.read()).bouts[0].draws[0].target === saved;
  });
  assert(unchanged, 'a caller cannot alter cached history');

  // Introduce an orphan bout row (unreferenced by the profile) and close the
  // store, forcing a cold reread on reopen rather than trusting any cache.
  const missingId = await b.evaluate(async () => {
    const orphanId = 'orphan-' + crypto.randomUUID();
    await new Promise(resolve => {
      const request = indexedDB.open('pkgames.pet.1');
      request.onsuccess = () => {
        const db = request.result;
        const tx = db.transaction('bouts','readwrite');
        tx.objectStore('bouts').add({id:orphanId, lifeId:'ghost', day:'2026-12-01', openedAt:0, rating:null, close:'full', draws:[]});
        tx.oncomplete = () => { db.close(); resolve(); };
      };
    });
    return orphanId;
  });
  assert.equal(await b.evaluate(() => store.read().then(()=>'accepted', e=>e.code)), 'CORRUPT', 'orphan on warm path');
  await b.evaluate(async () => {
    store.close();
    const {openStore} = await import('./pk-pet/store.js');
    window.store = await openStore();
  });
  assert.deepEqual(await b.evaluate(() => Promise.all([
    store.read().catch(e => e.code),
    store.dispatch(0, {type:'visit'}).catch(e => e.code)
  ])), ['CORRUPT','CORRUPT']);
  const raw = await b.evaluate(() => store.exportRaw());
  assert(raw.bouts.some(row => row.id === missingId && row.orphan === true), 'diagnostic download must surface the orphan row');
  assert(Array.isArray(raw.errors));
  // Corruption must never silently reset or overwrite the damaged profile.
  const reopened = await b.evaluate(async () => {
    const {openStore} = await import('./pk-pet/store.js');
    const s = await openStore();
    const r = await s.exportRaw();
    s.close();
    return r.profile.current;
  });
  assert.equal(reopened.rev, beforeAck.rev + 3, 'profile must be exactly as last legitimately written, not reset');
  assert.deepEqual(errors,[]);
  await context.close();
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    await check(browser,true);
    await check(browser,false);
    console.log('PK Pet store: Web Locks and IDB-only racing tabs, abort, reload, midnight, corruption OK');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
