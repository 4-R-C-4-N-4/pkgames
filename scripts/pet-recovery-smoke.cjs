// Real UI and storage in a disposable profile. Force errors at the IDB
// boundary, not in the renderer: no unsaved result can reach the player.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const {readFile} = require('node:fs/promises');
const base = process.argv[2] || 'http://127.0.0.1:8175/';
const url = base + 'pk-pet/';
const button = (p, name) => p.getByRole('button',{name,exact:true});
const click = (p,name) => button(p,name).click();
const read = p => p.evaluate(async () => {
  const {openStore} = await import('./store.js');
  const s = await openStore();
  try {return await s.read();} finally {s.close();}
});
async function failNextWrite(p) {
  await p.evaluate(() => {
    const old = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function(...args) {
      const request = old.apply(this,args);
      if (this.name === 'profile') {
        IDBObjectStore.prototype.put = old;
        request.onsuccess = () => this.transaction.abort();
      }
      return request;
    };
  });
}
async function fits(p) {
  for (const [width,height] of [[320,640],[360,740],[375,812],[390,844],[844,390],[1280,800]]) {
    await p.setViewportSize({width,height});
    const issues = await p.evaluate(() => {
      const visible = [...document.querySelectorAll('button,input,summary,select')].filter(n=>n.getClientRects().length);
      const bad = visible.filter(n=>{
        const r=n.getBoundingClientRect();
        return r.x < -1 || r.right > innerWidth+1 || r.height < 44 || r.width < 44;
      }).map(n=>n.id||n.textContent);
      if (document.documentElement.scrollWidth>innerWidth) bad.push('body');
      return bad;
    });
    assert.deepEqual(issues,[],`layout at ${width}: ${issues}`);
  }
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const context=await browser.newContext({timezoneId:'UTC',hasTouch:true});
    const errors=[];
    context.on('page', p=>p.on('pageerror', e=>errors.push(e.message)));
    context.on('request', r=>{if(!r.url().startsWith(base)) errors.push(r.url());});
    context.setDefaultTimeout(5000);
    const p=await context.newPage();
    const day = new Date('2026-12-15T18:12:00Z');
    await p.clock.setFixedTime(day);
    // Refuse access before boot, then restore the browser's own getter for Retry.
    const blocked=await context.newPage();
    await blocked.addInitScript(()=>{
      const original=Object.getOwnPropertyDescriptor(window,'indexedDB');
      window.restoreStorage=()=>{Object.defineProperty(window,'indexedDB',original);};
      Object.defineProperty(window,'indexedDB',{configurable:true,get(){throw new DOMException('Denied','SecurityError');}});
    });
    await blocked.goto(url);
    await blocked.locator('#retry:focus').waitFor();
    assert.equal(await blocked.locator('#home').isVisible(),false);
    assert.doesNotMatch(await blocked.innerText('footer'),/saved locally/i);
    await blocked.evaluate(()=>window.restoreStorage());
    await blocked.keyboard.press('Enter');
    await button(blocked,'Hatch').waitFor();
    assert.match(await blocked.innerText('footer'),/saved locally/i);
    await blocked.close();
    await p.goto(url);
    await button(p,'Hatch').waitFor();
    assert.match(await p.locator('#status').textContent(),/name.*hatch/i);
    await fits(p);
    await p.evaluate(()=>localStorage.setItem('pkgames.test.unrelated','untouched'));
    const name='🌙'.repeat(24);
    await p.locator('#name').fill(name);
    await p.locator('#name').press('Enter');
    await button(p,'Pet').waitFor();
    await fits(p);
    await button(p,'Light lantern').tap();
    await p.locator('#clue').waitFor();
    await click(p,'Change time');
    await p.selectOption('#start','17');
    await click(p,'Save time');
    await p.waitForFunction(()=>document.querySelector('#hours').textContent.startsWith('17:00'));
    assert.equal(await button(p,'Light lantern').count(),0);
    await click(p,'Train');
    await fits(p);
    await button(p,'Skip').press('Enter');
    await click(p,'Firefly');
    await fits(p);
    await click(p,'Seedpods');
    const original=await read(p);
    assert.equal(original.rituals.length,1);
    assert.equal(original.bouts.at(-1).draws.length,0);
    await failNextWrite(p);
    await click(p,'Left');
    await p.locator('#problem').waitFor();
    await fits(p);
    assert.doesNotMatch(await p.innerText('footer'),/saved locally/i);
    assert.equal(await p.locator('.pet-training__reveal').count(),0);
    assert.equal(await p.locator('#scene .shore-flower, #scene .is-actual').count(),0);
    assert.deepEqual(await read(p),original);
    await click(p,'Try again');
    await click(p,'Resume');
    await button(p,'Right').focus();
    await p.keyboard.down('Enter');
    await p.locator('.pet-training__reveal').waitFor();
    assert.equal(await p.locator('#scene .shore-flower').count(),0,'new growth waits for the reveal');
    assert.equal(await p.locator('#scene [data-memory=husk]').count(),0);
    assert.match(await p.locator('#energy').innerText(),/10/);
    await button(p,'Continue').waitFor();
    const saved=await read(p);
    assert(saved.pending);
    // The same physical key is still down when focus moves to Continue.
    await p.locator('#continue:focus').waitFor();
    await p.keyboard.down('Enter');
    await p.keyboard.up('Enter');
    await p.locator('#play:not([inert])').waitFor();
    assert.equal((await read(p)).pending,saved.pending,'auto-repeat must not acknowledge a result');
    assert(saved.bouts.at(-1).draws[0].ritual);
    assert.equal(await p.locator('#scene [data-memory=husk]').count(),1);
    await failNextWrite(p);
    await p.keyboard.press('Enter');
    await p.locator('#problem').waitFor();
    assert.deepEqual(await read(p),saved);
    await p.reload();
    await button(p,'Continue').waitFor();
    assert.deepEqual(await read(p),saved);
    const q=await context.newPage();
    await q.clock.setFixedTime(day);
    await q.goto(url);
    await click(q,'Continue');
    await button(p,'Resume').waitFor();
    assert.equal((await read(p)).pending,null);
    await click(p,'Record');
    await fits(p);
    await click(p,'Close record');
    assert.equal(await p.evaluate(()=>document.activeElement.id),'open-record');
    await q.bringToFront();
    await click(q,'Firefly');
    const hold=button(q,'Left');
    await hold.hover();
    await q.mouse.down();
    await q.locator('.pet-room .holding').waitFor();
    await q.clock.setFixedTime(new Date('2026-12-16T00:00:01Z'));
    await button(q,'Train').waitFor();
    await q.mouse.up();
    const after=await read(q);
    assert.equal(after.bouts.at(-1).close,'midnight');
    assert.deepEqual(after.bouts.at(-1).draws,saved.bouts.at(-1).draws);
    await q.close();
    // The virtual clock belongs to the whole browser context, not just q.
    await p.clock.setFixedTime(day);
    await p.bringToFront();
    await p.reload();
    await button(p,'Train').waitFor();
    assert.equal(await p.locator('#remaining').innerText(),'14 draws left today');
    assert.equal(await p.evaluate(()=>localStorage.getItem('pkgames.test.unrelated')),'untouched');
    await p.evaluate(()=>new Promise((resolve,reject)=>{
      const req=indexedDB.open('pkgames.pet.1');
      req.onsuccess=()=>{
        const db=req.result;
        const tx=db.transaction('bouts','readwrite');
        tx.objectStore('bouts').add({id:'orphan-proof'});
        tx.oncomplete=()=>{db.close();resolve()};
        tx.onabort=()=>reject(tx.error);
      };
    }));
    await p.reload();
    await p.locator('#diagnostic').waitFor();
    assert.equal(await button(p,'Train').count(),0);
    const dl=p.waitForEvent('download');
    await click(p,'Download diagnostic');
    const file=await dl;
    assert.equal(file.suggestedFilename(),'pk-pet-diagnostic.json');
    const data=JSON.parse(await readFile(await file.path(),'utf8'));
    assert(data.bouts.some(b=>b.id==='orphan-proof' && b.orphan));
    assert.equal(data.profile.current.lives[0].name,name);
    assert.deepEqual(errors,[]);
    console.log('PK Pet: blocked storage and retry, abort, failed ack, pending reload, other-tab ack, midnight hold, rollback, orphan download and layout OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
