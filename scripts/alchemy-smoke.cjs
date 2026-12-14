const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROME_BIN});
  try {
    const base = process.argv[2] || 'http://127.0.0.1:8892/pkgames/';
    const errors = [];
    // --- Direct navigation to alchemy/ (no hub link assumed; works in prod). ---
    const p = await browser.newPage({viewport: {width: 375, height: 780}});
    p.setDefaultTimeout(5000);
    p.on('pageerror', e => errors.push(e.message));
    p.on('request', r => { if (!r.url().startsWith(base) && !r.url().startsWith('data:')) errors.push(r.url()); });
    await p.clock.install();
    await p.goto(base + 'alchemy/');
    await p.waitForSelector('#hold');
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow on mobile viewport');
    await p.screenshot({path: process.env.TMPDIR + '/alchemy.png'});

    // Pick Lead, hold via keyboard, fast-forward wall clock through the full 5s hold.
    await p.click('#lead');
    assert.equal(await p.getAttribute('#lead', 'aria-pressed'), 'true');
    await p.keyboard.down('Space');
    await p.clock.fastForward(5200); // jump well past the last scheduled deadline
    await p.waitForSelector('#result:not([hidden])');
    await p.keyboard.up('Space');
    const progress = await p.getAttribute('#play progress', 'value');
    assert.equal(progress, '50', 'clock jump must catch up every overdue sample, not one per tick');
    assert.match(await p.innerText('#result h2'), /complete/i);

    // Export the finished run and check its JSON shape.
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#export')]);
    const run = JSON.parse(require('node:fs').readFileSync(await file.path()));
    assert.equal(run.direction, 'lead');
    assert.equal(run.samples.length, 50);
    assert.equal(run.time.complete, true);
    assert(run.samples.every(b => b === 0 || b === 1));

    // Replay must reuse the exact samples (same count, no network/random calls) and relabel clearly.
    await p.click('#replay');
    await p.waitForSelector('#result h2');
    assert.match(await p.innerText('#result h2'), /Replaying|Replay/i);
    await p.waitForFunction(() => /Replay/i.test(document.querySelector('#result h2').textContent) && !/Replaying/i.test(document.querySelector('#result h2').textContent), null, {timeout: 6000});
    assert.match(await p.innerText('#result h2'), /^Replay/);

    // New working, interrupt early via touch-equivalent pointer hold, verify preservation.
    await p.click('#again');
    await p.click('#gold');
    await p.dispatchEvent('#hold', 'pointerdown', {pointerId: 1, isPrimary: true});
    await p.clock.fastForward(1200); // ~12 samples due, well short of the 50-sample end
    await p.dispatchEvent('#hold', 'pointerup', {pointerId: 1, isPrimary: true});
    await p.waitForSelector('#result:not([hidden])');
    assert.match(await p.innerText('#result h2'), /interrupted/i);
    const progress2 = Number(await p.getAttribute('#play progress', 'value'));
    assert(progress2 > 0 && progress2 < 50, `expected a partial, preserved sample count, got ${progress2}`);

    assert.deepEqual(errors, []);
    console.log('Alchemy direct nav, hold/catch-up, export, replay and interruption OK', base);

    // --- Reset clears session totals. ---
    await p.click('#reset');
    const leftoverKeys = await p.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('pkgames.alchemy.1.')).length);
    assert.equal(leftoverKeys, 0, 'reset must clear saved history');
    assert.match(await p.innerText('#totals'), /0 \/ 0/);
    console.log('Alchemy reset OK');
  } finally { await browser.close(); }
})();
