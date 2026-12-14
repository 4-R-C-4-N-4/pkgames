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
 await p.clock.install();
 async function history(){
   const [file]=await Promise.all([p.waitForEvent('download'),p.click('#export')]);
   return JSON.parse(require('node:fs').readFileSync(await file.path()));
 }
 await p.evaluate(()=>{
   for(const id of ['old','pup','unknown']){
     const scene={pup:'rescue-1',unknown:'other'}[id];
     localStorage.setItem('pkgames.vault.1.'+id,JSON.stringify({id,scene,version:'vault-1',mode:'arcade',timing:'immediate',turns:[{hit:true,gem:'Quartz'}]}));
   }
 });
 await p.getByRole('link',{name:/The Vault/}).click();
 await p.waitForURL(base+'vault/');
 assert.doesNotMatch(await p.innerText('body'),/pup|meal/i);
 assert.equal(await p.innerText('#collection strong:first-of-type >> nth=0'),'1');
 assert.deepEqual((await history()).map(r=>r.id),['old']);
 await p.click('#right');
 await p.goto(base);
 await p.getByRole('link',{name:/Puppy Rescue/}).click();
 await p.waitForURL(base+'rescue/');
 assert.match(await p.innerText('#mission'),/Biscuit/i);
 assert.deepEqual((await history()).map(r=>r.id),['pup']);
 assert(await p.isVisible('#rescue'));
 assert.equal(await p.getByRole('button',{name:/bowl/i}).count(),2);
 assert.equal(await p.locator('.lid').count(),2);
 for(let i=0;i<40;i++){
   if(i===0)await p.click('#left'); else await p.keyboard.press(i%2?'d':'a');
   assert(await p.isDisabled('#left'));
   assert.equal(await p.getAttribute('#rescue','data-pup'),String(Math.floor(i/10)));
   const winner=await p.locator('.win').getAttribute('id');
   assert.equal(await p.locator('.kibble:visible').count(),1);
   assert(await p.isVisible('.win .kibble'));
   const message=await p.innerText('#feedback');
   assert(message.includes(`Picked ${i%2?'Right':'Left'} · Food: ${winner==='right'?'Right':'Left'}`),message);
   await p.clock.fastForward(1200);
 }
 await p.waitForSelector('#result');
 const data=(await history()).filter(r=>r.version==='rescue-1');
 assert.equal(data.length,1);
 assert(data[0].turns.every(t=>!('gem' in t)));
 assert.equal(data[0].turns.length,40);
 assert(data[0].turns.every((t,i)=>t.choice===i%2 && t.hit===(t.choice===t.target)));
 const saved=[0,10,20,30].filter(i=>data[0].turns.slice(i,i+10).filter(t=>t.hit).length>=5).length;
 assert((await p.innerText('#report')).includes(`${saved} / 4`));
 await p.reload();
 assert.deepEqual((await history()).map(r=>r.id).sort(),['pup',data[0].id].sort());
 await p.goto(base+'vault/');await p.reload();
 const vault=await history();
 assert.equal(vault.length,2);assert(vault.every(r=>!r.scene && r.version==='vault-1'));
 await p.click('#pilot');
 assert(!await p.isVisible('#rescue'));
 await p.click('#right');
 await p.clock.fastForward(1200);
 assert.match(await p.innerText('#progress'),/02/);
 assert.deepEqual(errors,[]);
 console.log('Vault run, export, pilot and mobile layout OK',base);
 await p.goto(base+'tictactoe/');await p.waitForSelector('h1');console.log(await p.title());
 } finally {await browser.close()}
})();
