import {start, tick, interrupt, score, scoreByBlock, toExport, replay, BLOCKS, PERIOD, TOTAL} from '../games/alchemy.js';
const $ = id => document.getElementById(id);
const prefix = 'pkgames.alchemy.1.';
const records = [];
function warn() { $('storage').textContent = 'Storage limited · export before leaving'; }
try {
  for (const key of Object.keys(localStorage).filter(k => k.startsWith(prefix))) {
    try {
      const r = JSON.parse(localStorage.getItem(key));
      if (r.version === 'alchemy-1' && Array.isArray(r.samples)) records.push(r);
    } catch { warn(); }
  }
} catch { warn(); }

let block = 'gold', run = null, raf = null, holding = false;

function label(b) { return {gold: 'Gold', lead: 'Lead', observe: 'Observe'}[b]; }

function selectBlock(b) {
  if (holding || run) return;
  block = b;
  for (const id of BLOCKS) $(id).setAttribute('aria-pressed', id === b);
}
for (const id of BLOCKS) $(id).onclick = () => selectBlock(id);

function save(r) {
  try { localStorage.setItem(prefix + r.id, JSON.stringify(r)); } catch { warn(); }
}

function spawn(bit) {
  const g = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  const x = 60 + Math.random() * 180, y = 150 + Math.random() * 60;
  g.setAttribute('cx', x); g.setAttribute('cy', y); g.setAttribute('r', 6);
  g.setAttribute('fill', bit ? '#ffd665' : '#9aa0b8');
  g.setAttribute('class', 'particle' + (bit ? '' : ' lead'));
  $('particles').appendChild(g);
  setTimeout(() => g.remove(), 1200);
}

function paint() {
  if (!run) return;
  const ones = run.samples.filter(s => s.bit === 1).length;
  const ratio = run.samples.length ? ones / run.samples.length : 0.5;
  $('brewTop').setAttribute('stop-color', `hsl(${40 + ratio * 220},70%,${38 + ratio * 20}%)`);
  $('progress').textContent = `Sample ${String(run.samples.length).padStart(2, '0')} / ${run.total}`;
  document.querySelector('#play progress').value = run.samples.length;
  $('tallyGold').textContent = `🜚 ${ones}`;
  $('tallyLead').textContent = `🜪 ${run.samples.length - ones}`;
}

function loop(t0) {
  if (!run || run.complete || run.interrupted) return;
  const before = run.samples.length;
  tick(run, t0, performance.now());
  for (let i = before; i < run.samples.length; i++) spawn(run.samples[i].bit);
  paint();
  if (run.complete) return finish();
  raf = requestAnimationFrame(() => loop(t0));
}

function startHold() {
  if (holding || (run && !run.complete && !run.interrupted)) return;
  holding = true;
  run = start(block);
  save(run);
  $('hold').classList.add('active');
  $('hold').textContent = 'Holding…';
  for (const id of BLOCKS) $(id).disabled = true;
  $('feedback').className = '';
  $('feedback').textContent = `Working in progress · intending ${label(block)} · keep holding for ${(PERIOD * TOTAL / 1000).toFixed(1)}s`;
  const t0 = performance.now();
  run._t0 = t0;
  raf = requestAnimationFrame(() => loop(t0));
}

function releaseHold() {
  if (!holding) return;
  holding = false;
  $('hold').classList.remove('active');
  if (run && !run.complete) {
    interrupt(run, run._t0, performance.now());
    save(run);
    if (run.complete) return finish();
    if (run.interrupted) {
      cancelAnimationFrame(raf);
      $('feedback').className = 'interrupted';
      $('feedback').textContent = `Interrupted at sample ${run.samples.length} / ${run.total} · every sample drawn so far is kept, not discarded.`;
      $('hold').textContent = 'Hold to begin the working';
      for (const id of BLOCKS) $(id).disabled = false;
      return finish(true);
    }
  }
}

function drawTotals() {
  const totals = scoreByBlock(records);
  $('totals').replaceChildren(
    el(`<div>🜚 Gold<br>${totals.gold.hits} / ${totals.gold.total}</div>`),
    el(`<div>🜪 Lead<br>${totals.lead.hits} / ${totals.lead.total}</div>`),
    el(`<div>👁 Observe<br>${totals.observe.ones}:${totals.observe.zeros} of ${totals.observe.total}</div>`),
  );
}
function el(html) { const d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }

function describe(r, replayed) {
  const s = score(r);
  const title = replayed ? 'Replay · same recorded samples' : r.interrupted ? 'Working interrupted' : 'Working complete';
  $('result').querySelector('h2').textContent = title;
  if (r.block === 'observe') {
    $('report').textContent = `${s.ones} light : ${s.zeros} dark, of ${s.total} samples. Observe scores no hits — intention was not applied.`;
  } else {
    $('report').textContent = `${s.hits} / ${s.total} intended toward ${label(r.block)} (${s.total ? (100 * s.hits / s.total).toFixed(1) : '0.0'}%). Chance alone gives 50%.`;
  }
  $('stats').textContent = r.interrupted ? `Held ${(r.heldMs / 1000).toFixed(2)}s of ${(PERIOD * TOTAL / 1000).toFixed(1)}s before release.` : 'Full working held to completion.';
}

function finish(fromInterrupt) {
  $('play').hidden = true;
  $('result').hidden = false;
  describe(run, false);
  drawTotals();
  $('export').disabled = false;
  $('replay').disabled = false;
  if (!fromInterrupt) $('again').focus();
}

$('hold').addEventListener('pointerdown', e => { e.preventDefault(); startHold(); });
$('hold').addEventListener('pointerup', releaseHold);
$('hold').addEventListener('pointerleave', releaseHold);
$('hold').addEventListener('pointercancel', releaseHold);
$('hold').addEventListener('touchstart', e => { e.preventDefault(); startHold(); }, {passive: false});
$('hold').addEventListener('touchend', e => { e.preventDefault(); releaseHold(); }, {passive: false});
window.addEventListener('keydown', e => {
  if (e.code !== 'Space' || e.repeat) return;
  e.preventDefault();
  startHold();
});
window.addEventListener('keyup', e => {
  if (e.code !== 'Space') return;
  e.preventDefault();
  releaseHold();
});

$('replay').onclick = () => {
  if (!run || !run.samples.length) return;
  $('replay').disabled = true;
  const particles = $('particles');
  particles.replaceChildren();
  const samples = run.samples;
  let i = 0;
  $('progress').textContent = `Replaying 00 / ${samples.length}`;
  $('result').querySelector('h2').textContent = 'Replaying · same recorded samples, no new draws';
  const step = () => {
    if (i >= samples.length) {
      describe(run, true);
      $('replay').disabled = false;
      return;
    }
    spawn(samples[i].bit);
    $('progress').textContent = `Replaying ${String(i + 1).padStart(2, '0')} / ${samples.length}`;
    i++;
    setTimeout(step, 40);
  };
  const confirm = replay(run);
  console.assert(JSON.stringify(confirm) === JSON.stringify(score(run)), 'replay must match recorded score');
  step();
};

$('again').onclick = () => {
  run = null; holding = false;
  $('play').hidden = false; $('result').hidden = true;
  for (const id of BLOCKS) $(id).disabled = false;
  $('particles').replaceChildren();
  $('progress').textContent = `Sample 00 / ${TOTAL}`;
  document.querySelector('#play progress').value = 0;
  $('hold').textContent = 'Hold to begin the working';
  $('feedback').className = '';
  $('feedback').textContent = `Press and hold Space, or touch and hold the crucible, for the full ${(PERIOD * TOTAL / 1000).toFixed(1)}s.`;
};

$('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(run ? toExport(run) : {})], {type: 'application/json'}));
  a.download = 'alchemy-run.json'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

$('reset').onclick = () => {
  for (const key of Object.keys(localStorage).filter(k => k.startsWith(prefix))) {
    try { localStorage.removeItem(key); } catch { warn(); }
  }
  records.length = 0;
  drawTotals();
  $('again').onclick();
};

drawTotals();
$('export').disabled = !run;
$('play').inert = false;
