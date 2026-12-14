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
 await p.waitForSelector('.grid button[data-i="0"]');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.clock.install();
 for(let i=0;i<30;i++){
   const choice=i%4;
   if(i===0)await p.click('.grid button[data-i="0"]');
   else await p.keyboard.press(String(choice+1));
   assert(await p.isDisabled('.grid button[data-i="0"]'));
   const message=await p.innerText('#feedback');
   assert(message.includes(`Picked urn ${choice+1}`),message);
   await p.clock.fastForward(900);
 }
 await p.waitForSelector('#result');
 const [stoneFile]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);
 const stoneData=JSON.parse(require('node:fs').readFileSync(await stoneFile.path()));
 assert.equal(stoneData[0].turns.length,30);
 assert(stoneData[0].turns.every((t,i)=>t.choice===i%4 && t.hit===(t.choice===t.location)));
 const conds=['coveted','ordinary','hidden'];
 for(const c of conds) assert.equal(stoneData[0].turns.filter(t=>t.condition===c).length,10);
 console.log('Missing Stone: 30 picks, mixed conditions, export OK');
 await p.click('#again');
 await p.keyboard.press('2');
 await p.clock.fastForward(900);
 assert.match(await p.innerText('#progress'),/02/);

 // --- Conviction & Shadow --------------------------------------------
 await p.goto(base+'conviction/');
 await p.waitForSelector('#confidence button[data-c="1"]');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 let banked=0, risked=0;
 for(let turn=0;turn<15;turn++){
   const stake = turn%3===2 ? 2 : 1; // 10 turns at 1 + 5 turns at 2 = exactly the 20-token pool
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
 const histBars=await p.locator('#histogram .bar').count();
 assert.equal(histBars,16); // TURNS + 1
 const [convFile]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);
 const convData=JSON.parse(require('node:fs').readFileSync(await convFile.path()));
 assert.equal(convData[0].turns.length,15);
 assert.equal(convData[0].turns.filter(t=>t.action==='bank').length,banked);
 assert.equal(convData[0].turns.filter(t=>t.action==='risk').length,risked);
 console.log('Conviction & Shadow: 15 turns, bank/risk, histogram, export OK');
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
