// Exercise real drand, a partial export and its offline verifier on each board.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
 const base=process.argv[2] || 'http://127.0.0.1:8827/pkgames/';
 try{
  await Promise.all(['nim','connect4','mancala','hex','reversi'].map(async id=>{
   const p=await browser.newPage({viewport:{width:375,height:780}});
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(base+id+'/');
   await p.locator('.cellbtn:enabled').first().click();
   await p.click('#btn-lock');
   const blocked=await p.isDisabled('#btn-quick');
   await p.waitForSelector('#verdict:not(:empty)',{timeout:35000});
   await p.click('details summary');
   const [file]=await Promise.all([p.waitForEvent('download'),p.click('#btn-export-now')]);
   const path=await file.path();
   const data=JSON.parse(require('node:fs').readFileSync(path));
   assert.equal(data.game,id);
   await p.context().setOffline(true);
   await p.setInputFiles('#log-file',path);
   await p.waitForSelector('#file-verify.ok');
   console.log(id,await p.innerText('#file-verify'));
   await p.click('#btn-quick');
   assert.deepEqual(errors,[]);
   return {id,blocked,noExport:!await p.isVisible('#btn-export-now')||await p.isDisabled('#btn-export-now')};
  })).then(rows=>{
   for(const r of rows){
    assert(r.blocked,`${r.id}: mode switch available while waiting for a signed turn`);
    assert(r.noExport,`${r.id}: quick play offers an empty beacon export`);
   }
  });
 }finally{await browser.close()}
})();
