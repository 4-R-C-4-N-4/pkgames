const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try {
  const p=await browser.newPage({hasTouch:true,viewport:{width:360,height:740}});
  const base=process.argv[2] || 'http://127.0.0.1:8827/pkgames/';
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(!r.url().startsWith(base))errors.push(r.url())});
  p.setDefaultTimeout(7000);
  await p.clock.install();
  const page=await p.goto(base+'temple/');assert(page.ok());
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  const msg=[];
  for(let i=0;i<12;i++){
    if(i===0)await p.tap('#right');else await p.keyboard.press(i<6?'d':'a');
    assert(await p.isDisabled('#left'));
    await p.keyboard.press('a');
    await p.clock.fastForward(1000);
    msg.push(await p.innerText('#status'));
  }
  await p.waitForSelector('#results');
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#save')]);
  const run=JSON.parse(require('node:fs').readFileSync(await file.path()));
  assert.equal(run.turns.length,12);
  assert(['feed','predict','influence'].includes(run.frame));
  let total=0;
  run.turns.forEach((t,i)=>{
    assert.equal(t.choice,Number(i<6));assert.equal(t.hit,t.choice===t.target);
    assert(msg[i].includes(t.target?'Fruit: right':'Fruit: left'));
    if(t.hit)total+=(i+1)%4?1:3;
  });
  assert.equal(await p.innerText('#fruit'),String(total));
  assert.equal(await p.locator('#map li').count(),12);
  await p.click('#again');await p.tap('#left');await p.clock.fastForward(1100);
  await p.reload();assert.equal(await p.innerText('#room'),'02');
  assert.deepEqual(errors,[]);console.log('Temple: score, route, JSON, restart, interrupted run OK',base);
 }finally{await browser.close()}
})();
