const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8146/';
(async () => {
  const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || undefined});
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => {if (!r.ok() && r.status()!==304) errors.push(r.url());});
    page.on('request', req => assert.equal(new URL(req.url()).origin, new URL(base).origin));
    assert.equal((await page.goto(base+'test/pet-room.html')).status(),200);
    page.setDefaultTimeout(3000);
    const room = page.locator('#scene');
    await room.locator('svg').first().waitFor();
    await page.locator('summary').click();
    const roster = ['Moth','Pip','Rue','Brine','Cinder','Pebble'];
    const forms = page.locator('#forms');
    await forms.locator('h3').first().waitFor();
    const paths = async () => forms.locator('image.pet-art__body').evaluateAll(async nodes => {
      const urls = nodes.map(n => n.href.baseVal);
      await Promise.all(urls.map(async src=>{
        const image = new Image(); image.src = src; await image.decode();
        if (image.naturalWidth < 150) throw Error(src);
      }));
      return urls;
    });
    assert.deepEqual(await forms.locator('h3').allTextContents(),roster);
    const originals = await paths();
    assert.equal(new Set(originals).size,18);
    for(const name of roster) {
      for(const stage of ['hatchling','juvenile','adult']) {
        assert.equal(await forms.getByRole('button',{name:new RegExp(`${name}.*${stage}`,'i')}).count(),1);
      }
    }
    await page.setViewportSize({width:1280,height:1040});
    if(process.env.SHOTS) await page.locator('#forms').screenshot({path:`${process.env.SHOTS}/forms.png`,animations:'disabled'});
    await page.locator('#alternate').click();
    const other = await paths();
    assert.equal(new Set([...originals,...other]).size,30);
    originals.forEach((url,i)=>assert.equal(other[i]===url,i%3===0));
    await page.mouse.move(0,0);
    if(process.env.SHOTS) await forms.screenshot({path:`${process.env.SHOTS}/alternate.png`,animations:'disabled'});
    await page.locator('#alternate').click();
    await page.setViewportSize({width:320,height:640});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const open = forms.getByRole('button',{name:/Brine.*juvenile/i});
    await open.press('Enter');
    const detail = page.getByRole('dialog');
    await detail.waitFor();
    assert.equal(await detail.locator('image.pet-art__body').getAttribute('href'),originals[10]);
    await page.keyboard.press('ArrowRight');
    assert.equal(await detail.locator('image.pet-art__body').getAttribute('href'),originals[11]);
    await page.keyboard.press('Escape');
    assert.ok(await open.evaluate(n=>document.activeElement===n));
    await page.locator('summary').click();
    const pose = () => room.locator('image.pet-art__body').getAttribute('href');
    const initial = await pose();
    await page.getByRole('button',{name:'Pip',exact:true}).click();
    assert.notEqual(await pose(),initial);
    await page.getByRole('button',{name:'Moth',exact:true}).click();
    for (const width of [320,390,1280]) {
      await page.setViewportSize({width,height:800});
      await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'});
      for(const pet of ['Moth','Pip']) {
        await page.getByRole('button',{name:pet,exact:true}).click();
        const count = await page.locator('option').count();
        assert.ok(count>=10);
        for(let i=0;i<count;i++) {
          assert.equal(await page.locator('select').inputValue(),String(i));
          assert.ok(await room.locator('svg').count());
          const present = i !== 12 && i !== 13;
          if (present) {
            const petIndex = i===14 ? 2 : roster.indexOf(pet);
            assert.equal(await room.locator('.pet-art').getAttribute('data-build'),roster[petIndex].toLowerCase());
            if ([0,11,14].includes(i)) assert.equal(await pose(),originals[petIndex*3+Number(i===11)]);
            if(i===9) assert.match(await pose(),/sleep/);
            if(width===320) assert.equal(await room.evaluate(n=>n.getAnimations({subtree:true}).length),0);
            if(width===390 && (i===0 || i===11)) {
              const part = i===0?'tail':pet==='Pip'?'wing':'ear';
              const joints = room.locator('.pet-joint--'+part);
              assert.equal(await joints.count(),i===0?1:2);
              assert.ok(await joints.first().evaluate(n=>n.getAnimations().length>0));
            }
            if(i===14) {
              assert.ok((await room.locator('.pet-room__keepsakes').innerText()).includes(pet));
              assert.equal(await room.locator('.pet-familiar').count(),0);
            }
          }
          assert.equal(await room.locator('.pet-art__body').count(),Number(present));
          assert.equal(await room.locator('svg [data-memory]').count(),i<3?0:i<5?1:i<12?2:3);
          assert.equal(await room.locator('.pet-favorite').count(),Number(i>=7 && i<12 && i!==9));
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if(process.env.SHOTS && width===390) {
            await room.locator('image').evaluateAll(nodes=>Promise.all(nodes.map(node=>node.decode())));
            await page.screenshot({path:`${process.env.SHOTS}/${pet}-${i}.png`,fullPage:true, animations:'disabled'});
          }
          await page.locator('#next').click();
        }
      }
    }
    await page.locator('#next').press('Enter');
    await page.locator('#prev').click();
    assert.equal(await page.locator('select').inputValue(),'0');
    await page.goto(base+'test/pet-room.html#evolution');
    await page.locator('details[open] .pet-portrait').first().waitFor();
    assert.deepEqual(await paths(),originals);
    assert.deepEqual(await page.evaluate(async()=>[localStorage.length,sessionStorage.length,(await indexedDB.databases()).length]),[0,0,0]);
    assert.deepEqual(errors,[]);
    console.log('Six lines, both branches, 30 forms, both stories, layout, keyboard and storage isolation OK');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
