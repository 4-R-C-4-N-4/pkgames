const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try {
 const p=await browser.newPage({viewport:{width:375,height:780}});
 p.setDefaultTimeout(4000);
 const base=process.argv[2] || 'http://127.0.0.1:8827/pkgames/';
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith(base))errors.push(r.url())});
 await p.goto(base);
 assert.equal(await p.locator('a[href="vault/"]').count(),1);
 await p.click('a[href="vault/"]');
 await p.waitForLoadState('load');
 await p.waitForSelector('#left');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.screenshot({path:process.env.TMPDIR+'/vault.png'});
 await p.clock.install();
 assert(await p.isVisible('#rescue'));
 for(let i=0;i<40;i++){
   if(i===0)await p.click('#left'); else await p.keyboard.press(i%2?'d':'a');
   assert(await p.isDisabled('#left'));
   assert.equal(await p.getAttribute('#rescue','data-pup'),String(Math.floor(i/10)));
   const winner=await p.locator('.win').getAttribute('id');
   const message=await p.innerText('#feedback');
   assert(message.includes(`Picked ${i%2?'Right':'Left'} · Draw ${winner==='right'?'Right':'Left'}`),message);
   await p.clock.fastForward(1200);
 }
 await p.waitForSelector('#result');
 const [file]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);
 const data=JSON.parse(require('node:fs').readFileSync(await file.path()));
 assert.equal(data[0].turns.length,40);
 assert(data[0].turns.every((t,i)=>t.choice===i%2 && t.hit===(t.choice===t.target)));
 const saved=[0,10,20,30].filter(i=>data[0].turns.slice(i,i+10).filter(t=>t.hit).length>=5).length;
 assert((await p.innerText('#report')).includes(`${saved} / 4`));
 await p.click('#again');await p.click('#pilot');
 assert(!await p.isVisible('#rescue'));
 await p.click('#right');
 await p.clock.fastForward(1200);
 assert.match(await p.innerText('#progress'),/02/);
 assert.deepEqual(errors,[]);
 console.log('Vault run, export, pilot and mobile layout OK',base);
 await p.goto(base+'tictactoe/');await p.waitForSelector('h1');console.log(await p.title());
 } finally {await browser.close()}
})();
