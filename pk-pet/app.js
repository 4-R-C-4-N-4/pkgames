import {calendar, select} from '../games/pk-pet-session.js';
import {openStore} from './store.js';
import {renderScene, portrait} from './scene.js';
import {mountTraining, reveal} from './training.js';
import {renderRecord} from './record.js';
import {beforeReveal, garden, greeting, resultText} from './presentation.js';
import {clearing} from './landing.js';

const $ = id => document.getElementById(id);
const show = (id, visible) => { $(id).hidden = !visible; };
const text = (id, value) => { $(id).textContent = value; };
function announce(value, spokenOnly = false) {
  $('status').classList.toggle('spoken-only', spokenOnly);
  text('status', value);
}
const hour = n => `${String(n).padStart(2,'0')}:00`;
const hours = n => `${hour(n)}–${hour(n+2)}`;
let store, save, view, cleanup, unsubscribe, clock;
let mode = 'boot', writing = false, readId = 0, refreshDue = false;
const otherTab = 'Another tab changed your pet. Showing the latest save.';
// This is an input preference, not part of the scored or exported history.
const tapKey = 'pkgames.pet.firefly.tap';
let tap = false;
try { tap = localStorage.getItem(tapKey) === '1'; } catch { /* session only */ }
function setTap(enabled) {
  tap = enabled;
  try { localStorage.setItem(tapKey, tap ? '1' : '0'); } catch { /* session only */ }
}

function focus(node) {
  if (node?.isConnected && node.getClientRects().length) node.focus();
}

function cancelInput() {
  cleanup?.();
  cleanup = null;
  $('activities').replaceChildren();
  // Detach the reveal host too: its animation may finish after an external ack.
  $('training').replaceWith($('training').cloneNode(false));
}

function screen(next) {
  cancelInput();
  mode = next;
  announce('');
  show('home', next !== 'record' && next !== 'problem');
  show('saved-locally', next !== 'problem');
  for (const id of ['naming','room','rating','record','problem']) show(id, id === next);
  show('identity', next !== 'naming');
  show('round', next === 'training');
  show('training', next === 'training' || next === 'revealing');
  show('result', false);
  $('open-record').disabled = next === 'problem' || next === 'revealing' || next === 'record';
  if (next !== 'record') $('record').replaceChildren();
}

function drawScene(frame, cue) {
  const pending = frame.pendingDraw;
  const before = mode === 'revealing';
  const fresh = !before && pending?.hit ? pending.activity : null;
  renderScene($('scene'), {...frame, garden:garden(save.bouts, before ? pending.rev : undefined), fresh}, cue);
  const item = frame.memories.at(-1);
  text('finds', item ? `${frame.ownerNames[item.lifeId]} · ${item.kind}` : '');
  if (!frame.life) return;
  const {name,pet} = frame.life;
  text('pet-name', name);
  text('stage', pet.ending || pet.stage);
  text('energy', `Energy ${pet.energy} / ${pet.goal}`);
  text('remaining', `${frame.remaining} ${frame.remaining === 1 ? 'draw' : 'draws'} left today`);
  $('bar').firstElementChild.style.width = `${100 * pet.energy / pet.goal}%`;
}

function naming() {
  screen('naming');
  show('cancel-egg', !!view.life);
  drawScene({...view, life:null}, 'idle');
  if (view.life) focus($('name'));
  else announce('An egg is waiting. Name your pet and choose Hatch to begin.', true);
}

function schedule(open) {
  $('change').setAttribute('aria-expanded', String(open));
  show('schedule', open);
  $('start').value = save.startHour;
  if (open) focus($('start'));
}

function ritual() {
  const count = save.rituals.length;
  text('hours', hours(save.startHour) + (count ? ` · ${count} lantern${count === 1 ? '' : 's'}` : ''));
  show('claim', view.inWindow && !view.claimed);
  show('clue', view.claimed);
  const hints = {ears:'A rustle in the reeds catches their attention.', wings:'Two little lights hover above their back.'};
  text('clue', view.claimed ? `Lit today. ${hints[view.hint] ?? 'The lantern flame stands perfectly still.'}` : '');
}

function room(cue = 'arrive') {
  if (!view.life) return naming();
  screen('room');
  const {pet,name} = view.life;
  const sleep = !view.remaining && view.careDays && cue === 'arrive';
  drawScene(view, pet.ending || (sleep ? 'sleep' : cue));
  const touch = view.life.look.habit === 'hop' ? 'hops into your hand.' : 'curls up against your hand.';
  text('story', cue === 'care' && view.careDays < 3 ? `${name} ${touch}` : greeting(view));
  for (const id of ['care','train','ritual','rule']) show(id, !pet.ending);
  show('egg', !!pet.ending);
  $('train').disabled = !view.canTrain;
  text('train', view.bout ? 'Resume' : 'Train');
  schedule(false);
  ritual();
}

function train() {
  if (!view.canTrain || writing) return;
  if (view.bout) return training();
  if (!view.needsRating) return begin(null);
  screen('rating');
  text('question', `How attached do you feel to ${view.life.name} today?`);
  focus($('scale').firstElementChild);
}

function begin(rating) {
  submit({type:'begin',rating}, training);
}

function trainingOptions() {
  return {room:$('scene').querySelector('.pet-room'), selectors:$('activities'), name:view.life.name};
}

function training() {
  if (!view.canTrain || !view.bout) return room();
  screen('training');
  drawScene(view, 'anticipate');
  const {bout, inWindow, claimed} = view;
  text('round', `Draw ${bout.draws.length+1} of ${Math.min(5,bout.draws.length+view.remaining)}`);
  const host = $('training');
  cleanup = mountTraining(host, {
    ...trainingOptions(), bout, ritual:inWindow && claimed, tap, onTap:setTap,
    onSubmit(input) {
      if (host.isConnected) submit({type:'draw',boutId:bout.id,...input}, showPending);
    },
    onBack() {
      if (!writing && host.isConnected) { room('idle'); focus($('train')); }
    }
  });
  focus($('activities').querySelector('[aria-pressed=true]'));
}

async function showPending(returnToRecord = false) {
  screen('revealing');
  const host = $('training');
  const frame = view, draw = frame.pendingDraw;
  drawScene(beforeReveal(frame), 'anticipate');
  try {
    await reveal(host, draw, trainingOptions());
  } catch {
    if (host.isConnected) problem('REVEAL');
    return;
  }
  if (!host.isConnected || save.pending !== draw.id) return;
  mode = 'result';
  const cue = draw.after.ending || (draw.before.stage !== draw.after.stage ? 'evolve' : draw.hit ? 'hit' : 'miss');
  drawScene(view, cue);
  trainingOptions().room.append(clearing(draw.activity, draw, true));
  text('effect', resultText(view));
  show('result', true);
  $('open-record').disabled = false;
  announce(`${host.innerText} ${resultText(view)}`, true);
  focus(returnToRecord ? $('open-record') : $('continue'));
}

function afterAck() {
  if (view.bout) return training();
  room();
  focus(view.life.pet.ending ? $('egg') : view.canTrain ? $('train') : $('care'));
}

function record() {
  if (writing) return;
  screen('record');
  renderRecord($('record'), save, {portrait, onClose() {
    if (mode !== 'record') return;
    if (save.pending) showPending(true);
    else { room('idle'); focus($('open-record')); }
  }});
  focus($('record').querySelector('button'));
}

function problem(code) {
  clearTimeout(clock);
  screen('problem');
  const messages = {
    CORRUPT:'This save is damaged or uses another format. It has not been reset. You can reread it or save a diagnostic copy if available.',
    REVEAL:'Your draw is saved. Try again to see the same result.'
  };
  text('reason', messages[code] ?? 'Could not open or save your pet. Check browser storage permissions and available space, then try again. Saved draws will be restored.');
  show('diagnostic', code === 'CORRUPT' && !!store);
  announce('Play paused. ' + $('reason').textContent, true);
  $('retry').disabled = false;
  focus($('retry'));
}

async function diagnostic() {
  $('raw').disabled = true;
  try {
    const raw = await store.exportRaw();
    const blob = new Blob([JSON.stringify(raw)], {type:'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pk-pet-diagnostic.json';
    try { a.click(); } finally { setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
    if (raw.errors.length) announce('Some private data could not be read. The diagnostic lists those errors.');
  } catch { announce('Cannot read or serialize the diagnostic. Your save has not been reset.'); }
  finally { $('raw').disabled = false; }
}

function setClock() {
  clearTimeout(clock);
  const now = new Date(Date.now());
  // Wake at the next civil minute, including DST jumps and window edges.
  clock = setTimeout(() => refresh(), 60000 - now.getSeconds()*1000 - now.getMilliseconds() + 5);
}

function accept(snapshot) {
  save = snapshot;
  view = select(save, Date.now());
  setClock();
}

function finishWrite() {
  writing = false;
  $('play').inert = false;
  if (refreshDue) {
    refreshDue = false;
    queueMicrotask(() => refresh());
  }
}

// Never queue a player's action. Only a read may follow a concurrent write.
async function submit(action, done) {
  if (writing || mode === 'problem' || !save) return;
  if (action.type !== 'ack' && calendar(Date.now()).day !== view.day) {
    return refresh('A new day has started. Please choose again.');
  }
  writing = true;
  ++readId;
  $('play').inert = true;
  announce('');
  let next;
  try {
    next = await store.dispatch(save.rev, action);
  } catch (error) {
    finishWrite();
    if (error.code === 'STALE') return refresh(otherTab);
    if (['CLOSED','WINDOW','RATING','LIMIT'].includes(error.code)) return refresh('The time or allowance changed. Please choose again.');
    if (error.code === 'INVALID' && action.type === 'hatch') {
      announce('Choose a name of 1–24 characters without control characters.');
      return focus($('name'));
    }
    return problem(error.code);
  }
  finishWrite();
  accept(next);
  if (!next.pending && next.visits.at(-1)?.day !== view.day) return refresh();
  done();
}

// A newer focus event, external revision or local action invalidates an old
// read. Stale visits may be reconciled; a player's intent is never retried.
async function refresh(message = '') {
  if (mode === 'problem' || !store) return;
  if (writing) { refreshDue = true; return; }
  const token = ++readId;
  try {
    let snapshot = await store.read();
    if (token !== readId) return;
    const changed = save && snapshot.rev !== save.rev;
    const rollover = snapshot.visits.at(-1)?.day !== calendar(Date.now()).day;
    if (!message && !changed && save && (!rollover || snapshot.pending)) {
      const old = view;
      accept(snapshot);
      if (mode === 'room' && view.inWindow !== old.inWindow) ritual();
      return;
    }
    const keepRecord = mode === 'record';
    if (changed || rollover) cancelInput();
    if (!snapshot.pending && (!save || rollover)) {
      snapshot = await store.dispatch(snapshot.rev, {type:'visit'});
      if (token !== readId) return;
    }
    accept(snapshot);
    if (snapshot.pending) showPending();
    else if (keepRecord) record();
    else room();
    if (changed || message) announce(message || otherTab);
  } catch (error) {
    if (token !== readId) return;
    if (error.code === 'STALE') return refresh(otherTab);
    problem(error.code);
  }
}

async function boot() {
  $('retry').disabled = true;
  unsubscribe?.();
  store?.close();
  store = save = view = null;
  mode = 'boot';
  try {
    store = await openStore();
    unsubscribe = store.subscribe(rev => {
      if (!save || rev > save.rev) refresh(otherTab);
    });
    await refresh();
  } catch (error) { problem(error.code); }
  finally { $('retry').disabled = false; }
}

// A held Enter must not also press the next button we focus (e.g. Continue).
document.addEventListener('keydown', event => {
  if (event.repeat && event.key === 'Enter' && event.target instanceof HTMLButtonElement) {
    event.preventDefault();
  }
});
$('naming').onsubmit = event => {
  event.preventDefault();
  submit({type:'hatch',name:$('name').value}, () => {
    $('name').value = '';
    room();
    announce(`${view.life.name} has hatched.`);
    focus($('care'));
  });
};
$('care').onclick = () => submit({type:'care'}, () => {
  room('care');
  announce($('story').textContent, true);
  focus($('care'));
});
$('train').onclick = train;
$('back').onclick = () => { room('idle'); focus($('train')); };
$('skip').onclick = () => begin('skip');
for (let n = 1; n <= 5; n++) {
  const button = document.createElement('button');
  button.textContent = n;
  button.onclick = () => begin(n);
  $('scale').append(button);
}
$('continue').onclick = () => submit({type:'ack',drawId:save.pending}, afterAck);
$('egg').onclick = naming;
$('cancel-egg').onclick = () => { room(); focus($('egg')); };
$('open-record').onclick = record;
$('retry').onclick = boot;
$('raw').onclick = diagnostic;
$('change').onclick = () => schedule($('schedule').hidden);
for (let n = 0; n <= 22; n++) $('start').add(new Option(hours(n), n));
$('schedule').onsubmit = event => {
  event.preventDefault();
  submit({type:'schedule',startHour:Number($('start').value)}, () => {
    room('idle');
    announce(`Lantern time saved: ${hours(save.startHour)}.`);
    focus($('change'));
  });
};
$('claim').onclick = () => submit({type:'claim'}, () => {
  room('lantern');
  announce($('clue').textContent, true);
  focus($('change'));
});
window.addEventListener('pageshow', () => refresh());
window.addEventListener('focus', () => refresh());
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
boot();
