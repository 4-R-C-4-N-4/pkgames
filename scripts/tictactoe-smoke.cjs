// Real drand round trips. This takes several minutes; do not mock the clock.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 try{
  const p=await browser.newPage({viewport:{width:375,height:780}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  const base=process.argv[2] || 'http://127.0.0.1:8827/pkgames/';
  await p.goto(base+'tictactoe/');
  await p.waitForSelector('.sq:enabled');
  for(let i=0;i<45;i++){
    await p.waitForSelector('.sq:enabled,#btn-lock:enabled:visible,#results:visible',{timeout:45000});
    if(await p.isVisible('#results'))break;
    if(await p.isVisible('.sq:enabled'))await p.locator('.sq:enabled').first().click();
    await p.click('#btn-lock');
  }
  await p.waitForSelector('#r-verify.ok');
  assert.equal(await p.innerText('#game-no'),'7');
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#btn-export')]);
  await p.setInputFiles('#log-file',await download.path());
  await p.waitForSelector('#file-verify.ok',{state:'attached'});
  assert.deepEqual(errors,[]);
  console.log(base,await p.innerText('#r-verify'),'· exported and rechecked');
 }finally{await browser.close()}
})();
