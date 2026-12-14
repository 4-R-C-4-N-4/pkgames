const {chromium}=require(process.env.PLAYWRIGHT_MODULE),assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});try{
 const p=await browser.newPage({reducedMotion:'reduce'});p.setDefaultTimeout(3000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 for(const id of ['hex','mancala','nim','connect4','reversi','tictactoe']){
  await p.goto(process.argv[2]+id+'/');
  if(id!=='tictactoe'){
   await p.click('#btn-quick');
   for(let i=0;i<(id==='hex'?6:2);i++){
     await p.locator('.cellbtn:enabled').first().click();
     await p.waitForSelector('#btn-quick:enabled',{timeout:10000});
   }
  }else await p.locator('.sq:enabled').first().click();
  for(const width of [320,375,390,1280]){
   await p.setViewportSize({width,height:800});
   if(process.env.SHOTS && [375,1280].includes(width))await p.screenshot({path:`${process.env.SHOTS}/${id}-${width}.png`});
   const fits=await p.evaluate(()=>{
    const area=document.querySelector('.board-area');
    return area.scrollWidth<=area.clientWidth+1 && [...area.querySelectorAll('button')].every(b=>{
      const r=b.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth+1;
    });
   });
   if(!fits)errors.push(`${id} clipped at ${width}`);
  }
  if(id==='hex' && !(await p.evaluate(()=>[...document.querySelectorAll('.hexcell.X,.hexcell.O')].every(c=>parseFloat(getComputedStyle(c).fontSize)>=14)))) errors.push('Hex symbols hidden');
  if(id==='mancala' && !(await p.evaluate(()=>document.querySelector('.store').offsetHeight>document.querySelector('.pit').offsetHeight)))errors.push('Stores do not span both rows');
  if(id==='reversi' && !(await p.locator('.legal:enabled').count()))errors.push('Legal moves missing');
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close()}})();
