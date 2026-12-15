const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
const games='temple alchemy vault rescue stone conviction nim connect4 mancala hex reversi wheel tictactoe'.split(' ');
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
  for(const id of games){
    await p.click(`main a[href="${id}/"]`);
    await p.waitForURL(base+id+'/');
    for(const width of [320,360,375,390]){
      await p.setViewportSize({width,height:775});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${id} overflow at ${width}`);
    }
    assert(await p.locator('button').count(),id+' no controls');
    console.log(id,await p.title());
    await p.goto(base);
  }
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})();
