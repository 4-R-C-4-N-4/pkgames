const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const p=await browser.newPage({reducedMotion:'reduce'});
    const base=process.argv[2];
    await p.clock.install();
    async function open(id,draw){
      await p.goto(base+id+'/');
      await p.click('#btn-quick');
      await p.evaluate(n=>{Math.random=()=>n},draw);
      await p.locator('.cellbtn:enabled').first().click();
    }
    await open('hex',0.5);
    assert.equal(await p.locator('.hexcell.X').count(),1);
    assert.equal(await p.locator('.hexcell.O').count(),0,'show the actual player draw first');
    assert(await p.isDisabled('#btn-quick'));
    assert.equal(await p.locator('.cellbtn:enabled').count(),0);
    await p.clock.fastForward(900);
    assert.equal(await p.locator('.hexcell.O').count(),1);
    assert.match(await p.innerText('#status'),/Your turn/);
    await open('mancala',0);
    const pits=()=>p.locator('.pit.opp').allTextContents();
    const initial=await pits();
    await p.keyboard.press('1');
    await p.clock.fastForward(900);
    const first=await pits();
    assert.notDeepEqual(first,initial);
    assert(await p.isDisabled('#btn-quick'));
    await p.clock.fastForward(900);
    assert.notDeepEqual(await pits(),first);
    assert(await p.isEnabled('#btn-quick'));
    assert.equal(await p.evaluate(()=>window.pkgames.run.turns.length),1);
    await open('mancala',0.4);
    assert.match(await p.innerText('#status'),/again/i);
    assert(await p.isEnabled('#btn-quick'));
    console.log('Player first, locked replay, two separate replies and extra turn OK');
  }finally{await browser.close()}
})();
