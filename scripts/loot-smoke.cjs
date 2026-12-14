const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try {
 const p=await browser.newPage({viewport:{width:375,height:780}});
 p.setDefaultTimeout(5000);
 const base=process.argv[2] || 'http://127.0.0.1:8893/';
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith(base) && !r.url().startsWith('http://127.0.0.1'))errors.push(r.url())});

 // --- Missing Stone -------------------------------------------------
 await p.goto(base+'stone/');
 await p.waitForSelector('.target button');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 // no location is ever revealed before the pre-run choice
 assert(await p.isHidden('.grid button[data-i="0"]') || await p.evaluate(()=>document.getElementById('play').hidden));
 await p.click('.target button[data-i="1"]'); // covet the Locket
 await p.waitForSelector('.grid button[data-i="0"]');
 await p.clock.install();
 const conds=new Set();
 for(let i=0;i<30;i++){
   const choice=i%4;
   const cond=(await p.innerText('#condition')).toLowerCase();
   conds.add(cond.includes('hidden')?'hidden':cond.includes('coveted')?'coveted':cond.includes('other')?'other':'none');
   if(i===0)await p.click('.grid button[data-i="0"]');
   else await p.keyboard.press(String(choice+1));
   assert(await p.isDisabled('.grid button[data-i="0"]'));
   const message=await p.innerText('#feedback');
   assert(message.includes(`Picked urn ${choice+1}`),message);
   await p.clock.fastForward(900);
 }
 assert.deepEqual([...conds].sort(),['coveted','hidden','other']);
 await p.waitForSelector('#result');
 const [stoneFile]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);
 const stoneData=JSON.parse(require('node:fs').readFileSync(await stoneFile.path()));
 assert.equal(stoneData[0].turns.length,30);
 assert.equal(stoneData[0].target,1);
 assert(stoneData[0].turns.every((t,i)=>t.choice===i%4 && t.hit===(t.choice===t.location) && typeof t.artifact==='string'));
 const condNames=['coveted','other','hidden'];
 for(const c of condNames) assert.equal(stoneData[0].turns.filter(t=>t.condition===c).length,10);
 // coveted turns always show the covetted prize; other turns never do
 assert(stoneData[0].turns.filter(t=>t.condition==='coveted').every(t=>t.prize===1));
 assert(stoneData[0].turns.filter(t=>t.condition==='other').every(t=>t.prize!==1));
 console.log('Missing Stone: pre-choice, 30 picks, mixed conditions, export OK');
 await p.click('#again');
 await p.waitForSelector('.target button');
 await p.keyboard.press('3'); // choose target by keyboard
 await p.waitForSelector('.grid button[data-i="0"]');
 await p.keyboard.press('2');
 await p.clock.fastForward(900);
 assert.match(await p.innerText('#progress'),/02/);

 // --- Conviction & Shadow --------------------------------------------
 await p.goto(base+'conviction/');
 await p.waitForSelector('#confidence button[data-c="1"]');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.click('[data-c="3"]');
 assert.match(await p.innerText('#riskBtn'),/\+6/);
 assert.match(await p.innerText('#bank'),/\+1/);
 await p.click('#riskBtn');
 assert(await p.isDisabled('#bank'));
 assert(await p.isDisabled('[data-c="1"]'));
 await p.keyboard.press('b');
 await p.clock.fastForward(1000);
 assert.match(await p.innerText('#progress'),/01/);
 await p.click('#back');
 assert.equal(await p.innerText('#score'),'0');
 let banked=0, risked=0;
 for(let turn=0;turn<15;turn++){
   const tokensLine = await p.innerText('#tokens');
   const allowed = Number(tokensLine.match(/max allowed this turn: (\d+)/i)[1]);
   assert(allowed>=1 && allowed<=4);
   const stake = turn===0 ? Math.min(4,allowed) : (turn%3===2 ? Math.min(2,allowed) : Math.min(1,allowed)); // high early stake, never deadlocks
   await p.keyboard.press(String(stake));
   assert.equal(await p.getAttribute(`#confidence button[data-c="${stake}"]`,'aria-pressed'),'true');
   if(turn%2===0){
     await p.keyboard.press('b');
     banked++;
   } else {
     await p.keyboard.press('r');
     assert(await p.evaluate(()=>document.querySelector('.grid').classList.contains('show')));
     const chest=turn%4;
     await p.keyboard.press(String(chest+1));
     risked++;
   }
   await p.clock.fastForward(1000);
 }
 await p.waitForSelector('#result');
 const h2=await p.innerText('h2');
 assert(h2.includes(`/${risked} risk hits`),h2);
 const shadowLine=await p.innerText('#shadowRun');
 assert(shadowLine.includes(`/${risked} risk hits`),shadowLine); // matching shadow conditioned on the same risk count
 assert.equal(await p.locator('.bar.mine').count(),1);
 const histBars=await p.locator('#histogram .bar').count();
 assert.equal(histBars,risked+1); // conditioned on actual risk count, not always 15
 const [convFile]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);
 const convData=JSON.parse(require('node:fs').readFileSync(await convFile.path()));
 assert.equal(Number(await p.textContent('#score')),convData[0].turns.reduce((s,t)=>s+t.reward,0));
 assert.equal(convData[0].turns.length,15);
 assert.equal(convData[0].turns.filter(t=>t.action==='bank').length,banked);
 assert.equal(convData[0].turns.filter(t=>t.action==='risk').length,risked);
 console.log('Conviction & Shadow: 15 turns, max-stake no-deadlock flow, matching shadow, export OK');
 await p.click('#again');

 // --- all-bank run: zero risk turns must not break the shadow/histogram ---
 for(let turn=0;turn<15;turn++){
   await p.keyboard.press('1');
   await p.keyboard.press('b');
   await p.clock.fastForward(1000);
 }
 await p.waitForSelector('#result');
 const zeroNote=await p.innerText('#shadowNote');
 assert(zeroNote.toLowerCase().includes('no risk turns'),zeroNote);
 assert.equal(await p.locator('#histogram .bar').count(),0);
 console.log('Conviction & Shadow: zero-risk run handled without a misleading chart');
 await p.click('#again');
 await p.keyboard.press('1');
 await p.keyboard.press('b');
 await p.clock.fastForward(1000);
 assert.match(await p.innerText('#progress'),/02/);

 // --- hub and vault links untouched ----------------------------------
 await p.goto(base);
 assert.equal(await p.locator('a[href="vault/"]').count(),1);
 await p.goto(base+'vault/');
 await p.waitForSelector('#left');
 console.log(await p.title());

 assert.deepEqual(errors,[]);
 console.log('loot-smoke OK',base);
 } finally {await browser.close()}
})();
