const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const games='temple pk-pet alchemy vault rescue stone conviction wheel nim connect4 mancala hex reversi tictactoe'.split(' ');
const widths=[320,360,375,390,721,1280];
const templeRun=p=>p.evaluate(()=>localStorage.getItem('pkgames.temple.1'));
async function playPet(p,base){
  const other=await templeRun(p);
  assert.equal(JSON.parse(other).turns.length,1);
  await p.getByLabel('Name your pet').fill('Luna');
  await p.keyboard.press('Enter');
  await p.click('#train');
  await p.click('#skip');
  await p.getByRole('button',{name:'Left',exact:true}).click();
  await p.waitForSelector('#continue');
  const energy=await p.innerText('#energy');
  await p.reload();
  await p.waitForSelector('#continue');
  assert.equal(await p.innerText('#pet-name'),'Luna');
  assert.equal(await p.innerText('#energy'),energy);
  assert.equal(await p.innerText('#remaining'),'14 draws left today');
  await p.click('#continue');
  await p.waitForSelector('.pet-training__tabs');
  await p.click('a[href="../"]');
  await p.waitForURL(base);
  assert.equal(await templeRun(p),other);
  await p.click('main a[href="temple/"]');
  await p.waitForFunction(()=>document.getElementById('room').textContent==='02');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try {
  const p=await browser.newPage({viewport:{width:375,height:775}});
  const base=process.argv[2] || 'http://127.0.0.1:8827/pkgames/';
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('response',r=>{if(r.url().startsWith(base)&&r.status()>=400)errors.push(r.url())});
  await p.goto(base);
  assert.equal(await p.locator('main a').count(),games.length);
  assert.equal(await p.innerText('header'),'pkgames');
  for (const id of ['pk-pet','wheel'])
    assert.equal(await p.locator(`main section:first-of-type a[href="${id}/"]`).count(),1,`${id} in Arcade`);
  for (const key of ['name="description"','property="og:description"'])
    assert.match(await p.locator(`meta[${key}]`).getAttribute('content'),/fourteen games/i);
  for (const width of widths){
    await p.setViewportSize({width,height:775});
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
      [...document.querySelectorAll('main a')].every(a=>a.scrollWidth<=a.clientWidth)),`hub overflow at ${width}`);
    assert(await p.evaluate(()=>{
      const arcade=document.querySelector('main section');
      return Math.abs(arcade.lastElementChild.getBoundingClientRect().right-arcade.getBoundingClientRect().right)<1;
    }),`incomplete Arcade row at ${width}`);
  }
  for(const id of games){
    if(id==='pk-pet') await p.getByRole('link',{name:/PK Pet/}).click();
    else await p.click(`main a[href="${id}/"]`);
    await p.waitForURL(base+id+'/');
    for(const width of widths){
      await p.setViewportSize({width,height:775});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${id} overflow at ${width}`);
    }
    assert(await p.locator('button').count(),id+' no controls');
    console.log(id,await p.title());
    if(id==='temple') await p.click('#right');
    if(id==='pk-pet') await playPet(p,base);
    await p.goto(base);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})();
