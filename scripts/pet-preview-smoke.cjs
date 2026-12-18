// Owner C smoke test — mounts scene.js on an injected same-origin blank page
// via Playwright routing. Exercises §6 preview states against real pk-pet.js
// rules. No IDB, no controller, no network beyond the local server.
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SHOT_DIR = process.env.SHOTS
  ? (process.env.SHOT_DIR || (process.env.SHOTS === '1' ? path.join(require('node:os').tmpdir(),'pet-preview-shots') : process.env.SHOTS))
  : null;
if (SHOT_DIR) fs.mkdirSync(SHOT_DIR, {recursive: true});

const BLANK_PATH = '/pk-pet/__scene_test__';

const TEST_PAGE = `<!doctype html>
<html><head><meta charset="utf-8">
<link rel="stylesheet" href="./scene.css">
<style>body{background:#1c1826;margin:0;padding:1rem;font-family:sans-serif}
#scene{max-width:400px}</style>
</head><body>
<div id="scene"></div>
<script type="module">
  import {renderScene, portrait} from './scene.js';
  import {hatch, advance} from '../games/pk-pet.js';
  window.__pet = {renderScene, portrait, hatch, advance};
  window.__petReady = true;
</script>
</body></html>`;

function look(overrides = {}) {
  return {shape: 'round', hue: 'plum', habit: 'curl', temperament: 'curious',
    spot: 'sill', favorite: 'blanket', ...overrides};
}

function life(overrides = {}) {
  return {
    id: 'life-1', name: 'Moth', bornAt: 0, endedAt: null,
    look: look(overrides.look), tieTrait: 'ears', pet: null,
    care: [], milestones: [], ...overrides
  };
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN});
  try {
    const page = await browser.newPage({viewport: {width: 360, height: 740}});
    const base = process.argv[2] || 'http://127.0.0.1:8137/';
    const errors = [];
    const offOrigin = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) offOrigin.push(r.url()); });
    page.setDefaultTimeout(7000);

    await page.route('**' + BLANK_PATH, route => route.fulfill({
      body: TEST_PAGE, contentType: 'text/html'
    }));

    const resp = await page.goto(base + 'pk-pet/__scene_test__');
    assert(resp.ok(), 'blank test page should load');
    await page.waitForFunction(() => window.__petReady === true);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'no horizontal overflow at 360px');

    // Build states through real hatch/advance rules in-page.
    const states = await page.evaluate(() => {
      const {hatch, advance} = window.__pet;
      const out = {};
      out.hatchling = hatch('ears');
      let p = hatch('ears');
      for (let i = 0; i < 6; i++) p = advance(p, 'seedpods', true); // -> juvenile, ears
      out.ears = p;
      let w = hatch('wings');
      for (let i = 0; i < 6; i++) w = advance(w, 'firefly', true); // -> juvenile, wings
      out.wings = w;
      let a = out.ears;
      for (let i = 0; i < 6; i++) a = advance(a, 'seedpods', true); // -> adult
      out.adult = a;
      let t = out.adult;
      for (let i = 0; i < 6; i++) t = advance(t, 'seedpods', true); // -> transcendent
      out.transcendent = t;
      let d = hatch('ears');
      for (let i = 0; i < 10; i++) d = advance(d, 'seedpods', false); // -> departed
      out.departed = d;
      return out;
    });
    assert.equal(states.ears.stage, 'juvenile');
    assert.equal(states.ears.trait, 'ears');
    assert.equal(states.wings.trait, 'wings');
    assert.equal(states.adult.stage, 'adult');
    assert.equal(states.transcendent.ending, 'transcendent');
    assert.equal(states.departed.ending, 'departed');

    const room = await page.request.get(base+'pk-pet/art/room.webp');
    assert.equal(require('node:crypto').createHash('sha256').update(await room.body()).digest('hex'),
      'b69efd300c30d8689f07f126977a43b1c066bdf8f3350cc3dad98797997fdc5a');
    await page.emulateMedia({reducedMotion:'reduce'});
    const placements = await page.evaluate(async () => {
      const {families} = await import('./creature.js');
      const {renderScene,hatch,advance} = window.__pet;
      const host = document.getElementById('scene');
      const seen = new Set(), errors = [];
      for (const f of families) for (const spot of ['sill','rug']) for (const trait of ['ears','wings']) {
        let pet = hatch(trait);
        for (let n=0; n<=12; n++) {
          if (n) pet = advance(pet,trait==='wings'?'firefly':'seedpods',true);
          if (n%6 || (!n && trait==='wings')) continue;
          const look = {hue:f.hue,shape:f.shape,spot,temperament:'shy',habit:'hop',favorite:'blanket'};
          const memories = ['lantern','husk','bead'].map(kind=>({kind,lifeId:'a'}));
          renderScene(host, {life:{id:'a',name:'A',pet,look},careDays:5,memories});
          await Promise.all([...host.querySelectorAll('image')].map(i=>i.decode()));
          const room = host.querySelector('.pet-room').getBoundingClientRect();
          const art = host.querySelector('.pet-portrait').getBoundingClientRect();
          const name = spot+host.querySelector('.pet-art__body').href.baseVal;
          seen.add(name);
          if (art.top < room.top || art.left < room.left || art.right > room.right || art.bottom > room.bottom) errors.push(name+' clipped');
          for (const node of host.querySelectorAll('[data-memory] image')) {
            const m = node.getBoundingClientRect();
            if (m.left < art.right && m.right > art.left && m.top < art.bottom && m.bottom > art.top) errors.push(name+' obscures shrine');
          }
        }
      }
      return {seen:seen.size,errors};
    });
    assert.equal(placements.seen,60);
    assert.deepEqual(placements.errors,[]);
    await page.emulateMedia({reducedMotion:'no-preference'});

    const cues = ['idle', 'arrive', 'care', 'anticipate', 'sleep', 'lantern', 'hit', 'miss', 'evolve', 'departed', 'transcendent'];
    const temperaments = ['shy', 'curious', 'sleepy', 'excitable'];
    const habits = ['curl', 'hop'];
    const hues = ['plum', 'mint', 'amber'];

    const shotIndex = {};
    async function renderAndCheck(label, view, cue, shot) {
      const serialized = await page.evaluate(([v, c]) => {
        const host = document.getElementById('scene');
        window.__pet.renderScene(host, v, c);
        const svgEls = [...host.querySelectorAll('svg *[id]')].map(n => n.id);
        const dup = svgEls.length !== new Set(svgEls).size;
        return {
          html: host.innerHTML.length,
          dupIds: dup,
          hasSvg: !!host.querySelector('svg'),
          ariaLabel: host.querySelector('.pet-portrait')?.getAttribute('aria-label') ?? null,
          cueClass: host.querySelector('.pet-scene')?.className ?? ''
        };
      }, [view, cue]);
      assert(serialized.hasSvg, `${label}: expected svg content`);
      assert(!serialized.dupIds, `${label}: duplicate SVG element ids`);
      assert(serialized.cueClass.includes('cue-' + cue), `${label}: cue class applied`);
      if (SHOT_DIR && shot) {
        const file = path.join(SHOT_DIR, `${label}.png`);
        await page.locator('#scene image').evaluateAll(nodes=>Promise.all(nodes.map(node=>node.decode())));
        await page.locator('#scene').screenshot({path: file,animations:'disabled'});
        shotIndex[label] = file;
      }
      return serialized;
    }

    // Empty room contains an egg.
    await renderAndCheck('empty-room', {life: null, memories: []}, 'idle', true);
    const eggCheck = await page.evaluate(() => !!document.querySelector('.pet-room__egg'));
    assert(eggCheck, 'empty save renders an egg');

    // Behavior preview sweep: hatch -> arrival -> touch -> anticipation ->
    // delight/disappointment -> first find -> branch -> sleep -> farewell -> vacant -> new egg.
    let labelCount = 0;
    for (const temperament of temperaments) {
      for (const habit of habits) {
        for (const hue of hues) {
          for (const cue of cues) {
            labelCount += 1;
            const stageKey = cue === 'departed' ? 'departed' : cue === 'transcendent' ? 'transcendent'
              : (labelCount % 2 === 0 ? 'ears' : 'wings');
            const l = life({
              look: look({temperament, habit, hue}),
              pet: states[stageKey],
              care: [1, 2, 3]
            });
            const view = {
              life: l, memories: [
                {rev: 1, lifeId: l.id, kind: 'husk'},
                {rev: 2, lifeId: l.id, kind: 'lantern'},
                {rev: 3, lifeId: l.id, kind: 'bead'}
              ],
              ownerNames: {[l.id]: l.name},
              careDays: 5, detailCount: 1
            };
            const wantShot = SHOT_DIR && temperament === 'curious' && habit === 'curl' && hue === 'plum';
            await renderAndCheck(`${temperament}-${habit}-${hue}-${cue}`, view, cue, wantShot);
          }
        }
      }
    }

    // Long name does not clip; distinct look is still readable.
    const longName = 'A'.repeat(24);
    await renderAndCheck('long-name', {
      life: life({name: longName, pet: states.ears, look: look()}),
      memories: [], ownerNames: {}, careDays: 0
    }, 'idle');
    const noClip = await page.evaluate(() =>
      document.documentElement.scrollWidth <= innerWidth);
    assert(noClip, 'long name must not cause horizontal clipping');

    // Multiple portraits side by side must not collide on SVG ids.
    const multiOk = await page.evaluate(() => {
      const host = document.getElementById('scene');
      host.innerHTML = '';
      const lifeA = {id: 'a', name: 'Ash', look: {shape: 'round', hue: 'plum', habit: 'curl', temperament: 'curious', spot: 'sill', favorite: 'bell'}, tieTrait: 'ears', pet: window.__pet.hatch('wings')};
      const lifeB = {id: 'b', name: 'Birch', look: {shape: 'tufted', hue: 'mint', habit: 'hop', temperament: 'excitable', spot: 'rug', favorite: 'blanket'}, tieTrait: 'wings', pet: window.__pet.hatch('ears')};
      host.appendChild(window.__pet.portrait(null));
      host.appendChild(window.__pet.portrait(lifeA));
      host.appendChild(window.__pet.portrait(lifeB));
      const ids = [...host.querySelectorAll('[id]')].map(n => n.id);
      return ids.length === new Set(ids).size;
    });
    assert(multiOk, 'multiple mounted portraits must not share SVG ids');

    // Vacant room keeps memento and favorite keepsake label.
    const departedLife = life({pet: states.departed, look: look({favorite: 'bell'})});
    const departedCheck = await renderAndCheck('departed-memento', {
      life: departedLife, memories: [{rev: 1, lifeId: departedLife.id, kind: 'bell'}],
      ownerNames: {}, careDays: 2
    }, 'departed');
    const mementoText = await page.evaluate(() =>
      document.querySelector('.pet-room__memento-label')?.textContent ?? '');
    assert(mementoText.includes('Moth'), 'memento names the departed pet');

    // No locked silhouettes or tie spoilers before a branch is reached:
    // hatchling render must not reveal pet.trait anywhere in markup.
    const hatchlingMarkup = await page.evaluate(() => {
      const host = document.getElementById('scene');
      window.__pet.renderScene(host, {life: life({pet: window.__pet.hatch('ears')}), memories: []}, 'idle');
      return host.innerHTML;
      function life(o) { return {id: 'h', name: 'New', look: {shape: 'round', hue: 'amber', habit: 'curl', temperament: 'shy', spot: 'sill', favorite: 'bell'}, tieTrait: 'ears', ...o}; }
    });
    assert(!hatchlingMarkup.includes('pet-art__ear') && !hatchlingMarkup.includes('pet-art__wing'),
      'hatchling must not show branch-specific ears/wings');

    // Reduced motion: static equivalent for every cue, no animation left running.
    await page.emulateMedia({reducedMotion: 'reduce'});
    for (const cue of ['arrive', 'care', 'hit', 'miss', 'evolve', 'transcendent']) {
      await page.evaluate(([c]) => {
        window.__pet.renderScene(document.getElementById('scene'),
          {life: life(), memories: []}, c);
        function life() { return {id: 'r', name: 'Reduced', look: {shape: 'round', hue: 'mint', habit: 'curl', temperament: 'sleepy', spot: 'rug', favorite: 'bell'}, tieTrait: 'ears', pet: window.__pet.hatch('ears')}; }
      }, [cue]);
      const anim = await page.evaluate(() => {
        return document.querySelector('#scene').getAnimations({subtree:true}).length;
      });
      assert.equal(anim, 0, `reduced motion must disable animation for cue "${cue}"`);
    }
    await page.emulateMedia({reducedMotion: 'no-preference'});

    assert.deepEqual(offOrigin, [], 'no requests outside local site');
    assert.deepEqual(errors, [], 'no page errors');
    console.log(`PK Pet scene preview: ${labelCount} temperament/habit/hue/cue combinations, ` +
      `empty room, memento, long name, multi-portrait and reduced-motion checks OK`, base,
      SHOT_DIR ? `shots in ${SHOT_DIR}` : '(set SHOTS=1 for screenshots)');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
