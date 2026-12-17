// Isolate the in-room inputs and reveals from IDB, randomness and the controller.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const base = process.argv[2] || 'http://127.0.0.1:8175/';
const html = `<!doctype html><meta charset="utf-8">
<link rel="stylesheet" href="./pet.css"><link rel="stylesheet" href="./scene.css">
<link rel="stylesheet" href="./training.css"><div id="activities"></div>
<div id="scene"><div class="pet-room"></div></div><div id="training"></div>
<script type="module">
  import {mountTraining,reveal} from './training.js';
  const room=document.querySelector('.pet-room');
  const options={room, selectors:document.querySelector('#activities'),name:'Moth',ritual:true,
    onSubmit:action=>log.push(action),onBack:()=>log.push('back')};
  window.mount=()=>{
    window.stopPlay?.();
    room.replaceChildren();
    window.log=[];
    window.stopPlay=mountTraining(document.querySelector('#training'),options);
  };
  window.showDraw=async draw=>{
    window.stopPlay(); room.replaceChildren();
    await reveal(document.querySelector('#training'),draw,options);
  };
  mount();
</script>`;

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_BIN});
  try {
    const p=await browser.newPage({hasTouch:true,viewport:{width:320,height:710}});
    p.setDefaultTimeout(3500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if (!r.url().startsWith(base)) errors.push(r.url());});
    const url=base+'pk-pet/__training_test__';
    await p.route(url,r=>r.fulfill({body:html,contentType:'text/html'}));
    await p.goto(url);
    await p.waitForFunction(()=>typeof mount==='function');
    const log=()=>p.evaluate(()=>window.log);
    const btn=name=>p.getByRole('button',{name,exact:true});
    const left=btn('Left'),right=btn('Right');
    const tap=p.getByRole('checkbox',{name:'Tap instead of hold'});
    const fire=async()=>{await p.evaluate(()=>mount());await btn('Firefly').click();};
    const down=async target=>{await target.hover();await p.mouse.down();};
    async function checkSizes() {
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth &&
        [...document.querySelectorAll('button,input')].every(el=>{
          const r=el.getBoundingClientRect();
          return !r.width || (r.width>=44 && r.height>=44 && r.left>=0 && r.right<=innerWidth);
        })));
    }
    assert.equal(await p.locator('.pet-room button').count(),2);
    assert.equal(await p.locator('.landing-pod').count(),2);
    assert.match(await p.innerText('#landing-prompt'),/Moth.*catch the golden seed/is);
    await checkSizes();
    await left.tap();
    await right.evaluate(el=>el.click());
    const [pick]=await log();
    assert.deepEqual(await log(),[{activity:'seedpods',choice:0,input:'pick',ms:pick.ms}]);
    assert(Number.isSafeInteger(pick.ms) && pick.ms>=0);
    await fire();
    await checkSizes();
    assert.match(await p.innerText('#training'),/lantern/i);
    assert.equal(await p.locator('.landing-stone').count(),2);
    assert.equal(await p.locator('.landing-flight .firefly').count(),1);
    assert.equal(await p.getByRole('button',{name:/call/i}).count(),0);
    await p.keyboard.press('Tab');
    assert(await left.evaluate(n=>n===document.activeElement));
    await p.keyboard.press('Enter');
    assert.equal((await log())[0].input,'tap');
    await fire();
    await tap.check();
    await right.tap();
    assert.equal((await log())[0].input,'tap');
    assert.equal((await log())[0].choice,1);
    await fire();
    await left.tap();
    assert.deepEqual(await log(),[],'short touch must not become a tap');
    assert.match(await p.innerText('#training'),/no draw/i);
    await down(right);
    assert.equal(await p.locator('.holding[data-side="1"]').count(),1);
    await p.waitForTimeout(1100);
    await p.mouse.up();
    await p.mouse.click(50,180);
    const [held]=await log();
    assert(held.ms>=1000);
    assert.deepEqual(await log(),[{activity:'firefly',input:'hold',choice:1,ms:held.ms}]);

    // The player should discover the result in the clearing, not read it
    // while the pods are closed or the firefly is still leaving the lake.
    for (const activity of ['seedpods','firefly']) {
      const before=await p.evaluate(activity=>{
        window.revealed=showDraw({activity,hit:true,choice:1,target:1});
        return document.querySelector('#training').innerText;
      },activity);
      assert.doesNotMatch(before,/Hit|Miss|opened|landed|flower|brighter/);
      await p.evaluate(()=>window.revealed);
      assert.match(await p.innerText('#training'),activity==='seedpods'?/eats|munches|gobbles/:/lantern/);
    }

    // Sample the real SVG motions. A missing inherited CSS variable can
    // otherwise send the seed to the origin even when the text says “hit”.
    const paths=await p.evaluate(async()=>{
      const {clearing}=await import('./landing.js');
      const paths=[];
      const stage=document.createElement('div');
      stage.className='pet-room__stage-area';
      const room=document.querySelector('.pet-room');
      room.replaceChildren(stage);
      for (const activity of ['seedpods','firefly']) for (const target of [0,1]) for (const hit of [true,false]) {
        const field=clearing(activity,{choice:hit?target:1-target,target,hit});
        room.append(field);
        const mover=field.querySelector('.traveller');
        const flight=mover.getAnimations()[0];
        flight.pause();
        function position(at) {
          flight.currentTime=at*flight.effect.getTiming().duration;
          const m=new DOMMatrix(getComputedStyle(mover).transform);
          return [m.e,m.f];
        }
        const run=stage.getAnimations()[0];
        run.pause();
        function petX(at) {
          run.currentTime=at*run.effect.getTiming().duration;
          return new DOMMatrix(getComputedStyle(stage).transform).e;
        }
        paths.push({activity,target,hit,start:position(.45),end:position(1),
          approach:petX(.45),finish:petX(1)});
        field.remove();
        stage.getAnimations(); // Flush removal before replaying the same animation.
      }
      stage.remove();
      return paths;
    });
    for (const {activity,target,hit,start,end,approach,finish} of paths) {
      const choseRight=hit?target:1-target;
      assert(choseRight?approach>0:approach<0,'pet moves to the chosen side');
      assert.deepEqual(start,[target?306:54,activity==='seedpods'?157:159]);
      if (!hit) assert(end[1]<150 && end[0]>60 && end[0]<300,'drifts over the lake');
      else if (activity==='seedpods') assert.deepEqual(end,[target?218:142,149],'pet catches the seed');
      else {
        assert.deepEqual(end,[43.5,57.5],'firefly reaches the painted lantern');
        assert(finish<0,'pet follows the firefly toward the lantern');
      }
    }

    for (const activity of ['seedpods','firefly']) for (const hit of [false,true]) {
      await p.emulateMedia({reducedMotion:hit?'reduce':'no-preference'});
      const start=Date.now();
      await p.evaluate(d=>showDraw(d),{activity,hit,choice:0,target:hit?0:1});
      assert(Date.now()-start < (hit?300:1300));
      assert.match(await p.innerText('#training'),hit?/Hit.*left.*left/s:/Miss.*left.*right/s);
      assert.equal(await p.locator('.is-actual').getAttribute('data-side'),hit?'0':'1');
      const selector=activity==='seedpods'?'.pod-bloom':'.stone-landing';
      assert.equal(await p.locator('.is-actual '+selector).evaluate(n=>getComputedStyle(n).opacity),'1');
      assert.equal(await p.locator('.landing-target:not(.is-actual) '+selector).evaluate(n=>getComputedStyle(n).opacity),'0');
    }
    await p.clock.install({time:new Date(2026,11,15,12)});
    await p.clock.pauseAt(new Date(2026,11,15,12,1));
    const tick=ms=>p.clock.runFor(ms);
    const startHold=async()=>{
      await p.evaluate(()=>{mount();document.querySelectorAll('#activities button')[1].click();});
      const pos=await left.boundingBox();
      await p.mouse.move(pos.x+pos.width/2,pos.y+pos.height/2);
      await p.mouse.down();
    };
    await startHold();
    await tick(999);
    await p.mouse.up();
    await tick(10);
    assert.deepEqual(await log(),[]);
    await p.mouse.down();
    await tick(1000);
    await p.mouse.up();
    assert.equal((await log())[0].ms,2009,'includes the cancelled hold');
    await startHold();
    await tick(100);
    await p.mouse.up();
    await right.evaluate(n=>n.click());
    assert.equal((await log())[0].ms,100,'switching sides does not reset elapsed time');
    await p.evaluate(()=>mount());
    await tick(900);
    await p.evaluate(()=>{document.querySelectorAll('#activities button')[1].click();document.querySelector('.landing-target').click();});
    assert.equal((await log())[0].ms,0,'changing activity does reset elapsed time');
    for (const event of ['pointercancel','lostpointercapture','blur','hidden','switch','preference','back','unmount']) {
      await startHold();
      await tick(110);
      await p.evaluate(event=>{
        const held=document.querySelector('.holding');
        if (!held) throw Error('No hold started');
        switch(event) {
          case 'blur': window.dispatchEvent(new Event('blur')); break;
          case 'hidden':
            Object.defineProperty(document,'hidden',{value:true,configurable:true});
            document.dispatchEvent(new Event('visibilitychange'));
            delete document.hidden;
            break;
          case 'switch': document.querySelector('#activities button').click(); break;
          case 'preference': document.querySelector('input').click(); break;
          case 'back': document.querySelector('.pet-training__back-btn').click(); break;
          case 'unmount': stopPlay(); stopPlay(); break;
          default: held.dispatchEvent(new PointerEvent(event,{pointerId:1,bubbles:true}));
        }
      },event);
      await tick(1100);
      await p.mouse.up();
      assert.deepEqual(await log(),event==='back'?['back']:[],event);
      assert.equal(await p.locator('.holding').count(),0);
    }
    assert.equal(await p.locator('#training *,#activities *,.pet-room *').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PK Pet: in-room targets, keyboard, touch, timed holds, cancellations, elapsed time, both outcomes and reduced motion OK',base);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
