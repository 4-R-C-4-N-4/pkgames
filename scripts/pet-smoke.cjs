// Whole lives through the playable route. Only the deterministic scenarios
// intercept store.js; both the real and scripted runs write real IndexedDB.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const base = process.argv[2] || 'http://127.0.0.1:8000/';
if (!base.endsWith('/')) throw new Error('base URL must end with /');
const url = base + 'pk-pet/';
const button = (p,name) => p.getByRole('button',{name,exact:true});
const click = (p,name) => button(p,name).click();
const text = (p,id) => p.locator('#'+id).textContent();
const memories = p => p.locator('#scene [data-memory]').evaluateAll(nodes=>nodes.map(n=>n.dataset.memory));
const day = d => new Date(`2026-12-${d}T10:00:00Z`);
const read = p => p.evaluate(async () => {
  const {openStore} = await import('./store.js');
  const s = await openStore();
  try {return await s.read();} finally {s.close();}
});

// Keep production UUIDs across reloads. An unexpected draw has no bit and
// fails validation instead of silently scoring a second scripted success.
const wrapper = `
import {openStore as realOpenStore} from './store.js?original';
window.testBits = [];
export function openStore() {
  return realOpenStore({
    appearance: () => ({
      look: {shape:'round',hue:'plum',habit:'curl',temperament:'curious',spot:'rug',favorite:'blanket'},
      tieTrait:'ears'
    }),
    bit: () => window.testBits.shift()
  });
}`;

async function play(browser,scenario,{real=false,width=390}={}) {
  const ctx = await browser.newContext({viewport:{width,height:844},timezoneId:'UTC',
    reducedMotion:real?'no-preference':'reduce',hasTouch:true});
  const p = await ctx.newPage();
  const errors = [];
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('console',m=>{if (m.type()==='error') errors.push(m.text());});
  p.on('request',r=>{if (!r.url().startsWith(base)) errors.push(r.url());});
  p.on('websocket',s=>errors.push(s.url()));
  if (!real) {
    await p.route(url+'store.js',route=>route.fulfill({body:wrapper,contentType:'text/javascript'}));
    await p.clock.setFixedTime(day(15));
  }
  try {
    await p.goto(url);
    await button(p,'Hatch').waitFor();
    await scenario(p);
    assert.deepEqual(errors,[]);
    console.log(scenario.name,'OK');
  } catch (error) {
    console.error(scenario.name,errors,await p.locator('body').innerText());
    throw error;
  } finally {await ctx.close();}
}

async function capture(p,label) {
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),label+' overflow');
  if (!process.env.SHOTS) return;
  await fs.mkdir(process.env.SHOTS,{recursive:true});
  await p.locator('svg image').evaluateAll(ns=>Promise.all(ns.map(n=>n.decode())));
  await p.screenshot({path:path.join(process.env.SHOTS,label+'.png'),fullPage:true,animations:'disabled'});
}

async function hatch(p,name) {
  await p.getByLabel('Name your pet').fill(name);
  await click(p,'Hatch');
  await button(p,'Pet').waitFor();
  assert.equal(await text(p,'pet-name'),name);
  assert.equal(await text(p,'energy'),'Energy 10 / 16');
}

async function choose(p,bit,{rating='Skip',fire=false,side=0,hold=false}={}) {
  if (await p.locator('#room').isVisible()) {
    await p.locator('#train').click();
    if (await p.locator('#rating').isVisible()) await click(p,String(rating));
  }
  await click(p,fire?'Firefly':'Seedpods');
  await p.evaluate(n=>window.testBits.push(n),bit);
  const target = button(p,side?'Right':'Left');
  assert.equal(await p.locator('#scene .pet-room button').count(),2,'choose directly in the clearing');
  if (hold) {
    await target.hover();
    await p.mouse.down();
    await button(p,'Continue').waitFor();
    await p.mouse.up();
  } else if (fire) {
    const tap = p.getByRole('checkbox',{name:'Tap instead of hold'});
    if (!await tap.isChecked()) await tap.check();
    await target.tap();
  } else await target.click();
  await button(p,'Continue').waitFor();
  const words = await p.locator('.pet-training__reveal-text').innerText();
  assert(words.startsWith(bit===side?'Hit':'Miss'));
  assert(words.includes(`You chose ${side?'right':'left'}.`));
  assert(words.includes(`The ${fire?'firefly landed on the ':''}${bit?'right':'left'}`));
  assert.equal(await p.locator('#scene .landing-target.is-chosen').getAttribute('data-side'), String(side));
  assert.equal(await p.locator('#scene .landing-target.is-actual').getAttribute('data-side'), String(bit));
  assert.equal(await p.locator('#scene button').count(),0,'no input during a result');
  assert.match(words, fire ? (side===bit ? /lantern/ : /lake/) : (side===bit ? /golden seed/ : /seed.*away/));
  assert.equal(await p.evaluate(()=>window.testBits.length),0);
}

async function ack(p) {
  await click(p,'Continue');
  // Wait for ack's IDB transaction. The next prompt may be in the room
  // or the same bout; do not classify it while the result is still visible.
  await p.locator('#result').waitFor({state:'hidden'});
  await p.locator('#room:visible, .pet-training__tabs:visible').waitFor();
}

async function exportRecord(p,label) {
  const original = await read(p);
  await button(p,'Record').press('Enter');
  const close = button(p,'Close record');
  await close.waitFor();
  assert(await close.evaluate(el=>document.activeElement===el));
  assert.equal(await p.locator('#record .record__warning').count(),0);
  assert.deepEqual(await p.locator('.record__body h3').allTextContents(),original.lives.map(l=>l.name).reverse());
  assert.equal(await p.locator('.record__portrait .pet-portrait').count(),original.lives.length);
  assert.match(await text(p,'record'),/50%/);
  assert.doesNotMatch(await text(p,'record'),/undefined|NaN|unknown date/);
  await capture(p,label);
  const [download] = await Promise.all([p.waitForEvent('download'),click(p,'Download JSON')]);
  assert.equal(download.suggestedFilename(),`pk-pet-v1-${original.rev}.json`);
  const data = JSON.parse(await fs.readFile(await download.path(),'utf8'));
  assert.deepEqual(data,original);
  assert(!('boutIds' in data));
  const {verify} = await import('../games/pk-pet-record.js');
  assert.deepEqual(verify(data),{ok:true,errors:[]});
  await close.press('Enter');
  if (data.pending) await button(p,'Continue').waitFor();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'open-record');
  assert.deepEqual(await read(p),original);
  return data;
}

async function departedAndInherited(p) {
  await hatch(p,'Nova');
  for (const d of [15,16,18,20,22,16]) {
    await p.clock.setFixedTime(day(d));
    await p.reload();
    await click(p,'Pet');
    await p.locator('#scene [data-cue=care]').waitFor();
  }
  assert.equal((await read(p)).lives[0].care.length,5);
  assert.match(await text(p,'scene'),/signature idle routine/);
  await click(p,'Change time');
  await p.selectOption('#start','9');
  await click(p,'Save time');
  await click(p,'Light lantern');
  await p.locator('#clue').waitFor();
  assert.deepEqual(await memories(p),['lantern']);
  await choose(p,1,{rating:3});
  const pending = await read(p);
  const first = pending.bouts[0].draws[0];
  assert.equal(pending.pending,first.id);
  assert(first.ritual && !first.hit);
  assert.equal(first.after.energy,9);
  await p.reload();
  await button(p,'Continue').waitFor();
  assert.deepEqual(await read(p),pending);
  assert.equal(await text(p,'energy'),'Energy 9 / 16');
  assert.deepEqual(await memories(p),['lantern','husk']);
  await exportRecord(p,'pending');
  await ack(p);
  await p.reload();
  await button(p,'Resume').waitFor();
  const resumed = await read(p);
  assert.equal(resumed.pending,null);
  assert.deepEqual(resumed.bouts,pending.bouts);
  assert.deepEqual(resumed.lives,pending.lives);
  for (let i=1;i<10;i++) {await choose(p,1); await ack(p);}
  await button(p,'New egg').waitFor();
  await p.reload();
  await button(p,'New egg').waitFor();
  assert.match(await text(p,'story'),/moved on/);
  assert.equal(await text(p,'remaining'),'5 draws left today');
  assert.equal(await p.locator('#scene .pet-portrait').count(),0);
  assert.deepEqual(await memories(p),['lantern','husk','blanket']);
  await capture(p,'departed');
  const ended = await read(p);
  assert.deepEqual(ended.bouts.map(b=>b.close),['full','ending']);
  assert.deepEqual(ended.lives[0].milestones.map(m=>m.kind),['detail','departed']);
  await click(p,'New egg');
  await click(p,'Cancel');
  assert.deepEqual(await read(p),ended);
  await click(p,'New egg');
  await hatch(p,'Ember');
  await p.reload();
  await button(p,'Pet').waitFor();
  assert.equal(await button(p,'Light lantern').count(),0);
  assert.equal(await text(p,'remaining'),'5 draws left today');
  assert.deepEqual(await memories(p),['lantern','husk','blanket']);
  assert.deepEqual(await p.locator('#scene [data-kind]').allTextContents(),['Lantern · Nova','Seedpod husk · Nova','Blanket · Nova']);
  await capture(p,'inherited');
  await click(p,'Train');
  await button(p,'Seedpods').waitFor(); // same date: no second rating
  await click(p,'Back');
  const inherited = await exportRecord(p,'bestiary');
  assert.deepEqual(inherited.lives[0],ended.lives[0]);
  assert.notEqual(inherited.lives[0].id,inherited.lives[1].id);
  assert.deepEqual(inherited.lives[1].care,[]);
  assert.equal(inherited.rituals.length,1);
  assert.deepEqual(inherited.bouts.map(b=>b.rating),[3,null,null]);
  assert.deepEqual(inherited.bouts.at(-1).draws,[]);
}

async function transcendent(p) {
  await hatch(p,'Pip');
  for (let i=1;i<=18;i++) {
    if (i===16) {
      await p.clock.setFixedTime(day(16));
      await p.reload();
      await button(p,'Train').waitFor();
      assert.equal(await text(p,'remaining'),'15 draws left today');
    }
    await choose(p,0,{rating:i===16?2:4});
    if (i===6 || i===12) {
      const stage = i===6?'juvenile':'adult';
      assert.equal(await text(p,'stage'),stage);
      assert((await text(p,'effect')).includes(`16 reached · ${stage} · 10 energy`));
      assert.match(await p.locator('#scene .pet-portrait').getAttribute('aria-label'),/with ears/);
      await capture(p,stage);
    }
    await ack(p);
    if (i===15) {
      assert.equal(await text(p,'remaining'),'0 draws left today');
      assert(await button(p,'Train').isDisabled());
      assert.equal((await read(p)).bouts.at(-1).close,'limit');
      await click(p,'Pet');
      await p.locator('[data-cue=care]').waitFor();
      await p.reload();
      await p.locator('#scene [data-cue=sleep]').waitFor();
    }
  }
  await p.reload();
  await button(p,'New egg').waitFor();
  assert.equal(await text(p,'stage'),'transcendent');
  assert.match(await text(p,'story'),/light over the lake/);
  assert.equal(await button(p,'Train').count(),0);
  assert.deepEqual(await memories(p),['husk','star']);
  assert((await p.locator('#scene .shore-flower').count()) >= 6);
  await capture(p,'transcendent');
  const save = await exportRecord(p,'final-record');
  assert.equal(save.lives[0].pet.draws,18);
  assert.deepEqual(save.bouts.map(b=>b.rating),[4,null,null,2]);
  assert.deepEqual(save.bouts.map(b=>b.close),['full','full','limit','ending']);
  await click(p,'New egg');
  await hatch(p,'Quill');
  assert((await p.locator('#scene .shore-flower').count()) >= 6,'flowers survive a new egg');
  assert.deepEqual(await memories(p),['husk','star']);
}

async function fireflyWings(p) {
  await hatch(p,'Marrow');
  for (let i=0;i<6;i++) {
    await choose(p,i%2,{fire:true,side:i%2,hold:i===0});
    assert.equal(await p.locator('#scene .lantern-spark').count(),i+1);
    if (i===1) {
      const saved = await read(p);
      await p.reload();
      await button(p,'Continue').waitFor();
      assert.deepEqual(await read(p),saved);
      assert.equal(await p.locator('#scene .lantern-spark').count(),2);
    }
    await ack(p);
    if (i===1) assert(await p.getByRole('checkbox',{name:'Tap instead of hold'}).isChecked());
  }
  assert.match(await p.locator('#scene .pet-portrait').getAttribute('aria-label'),/juvenile with wings/);
  assert.deepEqual(await memories(p),['bead']);
  const s = await read(p);
  assert.equal(s.bouts[0].draws[0].input,'hold');
  assert(s.bouts[0].draws[0].ms>=1000);
  assert.equal(s.bouts[0].draws[1].input,'tap');
  await capture(p,'wings');
  await choose(p,1,{fire:true,side:0});
  assert.equal(await p.locator('#scene .lantern-spark').count(),6,'miss does not light the lantern');
}

async function realCrypto(p) {
  assert.equal(await p.evaluate(()=>typeof window.testBits),'undefined');
  await capture(p,'egg');
  await hatch(p,'Clover');
  await click(p,'Train');
  await button(p,'Skip').press('Enter');
  await button(p,'Right').waitFor();
  assert.equal(await p.locator('.pet-room .landing-pod').count(),2);
  await capture(p,'forage');
  await button(p,'Right').tap();
  await button(p,'Continue').waitFor();
  const save = await read(p);
  const draw = save.bouts[0].draws[0];
  assert.equal(draw.hit,draw.target===1);
  assert.equal(save.pending,draw.id);
  assert.match(draw.id,/^[a-f0-9-]{36}$/);
  assert.equal(await text(p,'energy'),`Energy ${draw.hit?11:9} / 16`);
  await capture(p,'first-draw');
  await ack(p);
  await click(p,'Back');
  await p.reload();
  await button(p,'Resume').waitFor();
  assert.deepEqual((await read(p)).bouts,save.bouts);
  await exportRecord(p,'real-record');
}

(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    await play(browser,departedAndInherited,{width:320});
    await play(browser,transcendent);
    await play(browser,fireflyWings,{width:375});
    await play(browser,realCrypto,{real:true});
    console.log('PK Pet: both endings, care, inheritance, pending reload, real Web Crypto and JSON replay OK',url);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
