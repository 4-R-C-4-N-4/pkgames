// Training owns the temporary objects inside the room, not the save or the draw.
import {clearing} from './landing.js';

const HOLD_MS = 1000;
const FLIGHT_MS = 970;
const activities = ['seedpods','firefly'];

function el(tag, cls, text = '') {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
}

function switcher(selectors, active, change) {
  const tabs = el('div','pet-training__tabs');
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','Training activity');
  for (const activity of activities) {
    const button = el('button','pet-training__tab',activity === 'firefly' ? 'Firefly' : 'Seedpods');
    button.setAttribute('aria-pressed',String(activity === active));
    if (change) button.onclick = () => change(activity);
    else button.disabled = true;
    tabs.append(button);
  }
  selectors.replaceChildren(tabs);
  return tabs;
}

export function mountTraining(host, {room, selectors, name, bout, ritual, tap, onTap, onSubmit, onBack}) {
  let activity, field, startedAt, hold, tapTarget;
  let locked = false;
  const first = bout?.draws?.at(-1)?.activity ?? 'seedpods';
  const tabs = switcher(selectors, first, chooseActivity);
  const prompt = el('div','pet-training__prompt');
  prompt.id = 'landing-prompt';
  prompt.setAttribute('aria-live','polite');
  const story = el('p','landing-story');
  const hint = el('p','landing-hint');
  prompt.append(story,hint);
  const preference = el('label','landing-preference');
  const check = el('input','');
  check.type = 'checkbox';
  check.checked = !!tap;
  check.onchange = () => {
    cancelHold();
    onTap?.(check.checked);
    instruct();
  };
  preference.append(check,'Tap instead of hold');
  const back = el('button','pet-training__back-btn','Back');
  back.onclick = () => {
    if (locked) return;
    cancelHold();
    onBack();
  };
  const controls = el('div','landing-controls');
  controls.append(preference,back);
  host.replaceChildren(prompt,controls);
  if (ritual) host.append(el('p','pet-training__status','Your daily lantern is lit at the shrine.'));

  function instruct() {
    const fire = activity === 'firefly';
    preference.hidden = !fire;
    story.textContent = fire ? `Help ${name} light the lantern in the tree.`
      : `Which pod should ${name} wait beside?`;
    hint.textContent = !fire ? 'Pick the pod you think will open so your pet can catch the golden seed.' : check.checked
      ? 'Tap a stone to draw the firefly there.' : 'Hold a stone for one second to draw the firefly there.';
  }

  function submit(choice,input) {
    if (locked || hold || document.hidden || !field.isConnected) return;
    locked = true;
    const ms = Math.max(0,Math.round(performance.now()-startedAt));
    for (const button of [...tabs.children, ...field.querySelectorAll('button'), check, back]) button.disabled = true;
    onSubmit({activity,choice,input,ms});
  }

  function cancelHold() {
    tapTarget = null;
    if (!hold) return;
    const {button,id,timer} = hold;
    hold = null;
    clearTimeout(timer);
    button.classList.remove('holding');
    if (button.hasPointerCapture(id)) button.releasePointerCapture(id);
  }

  function finishHold() {
    if (!hold) return;
    if (document.hidden) return cancelHold();
    const remaining = hold.until-performance.now();
    if (remaining > 0) {
      hold.timer = setTimeout(finishHold,Math.ceil(remaining));
      return;
    }
    const {choice} = hold;
    cancelHold();
    submit(choice,'hold');
  }

  function bindStone(button,choice) {
    // Drop the browser's trailing click after a cancelled hold: only a press
    // begun in tap mode sets tapTarget. Keyboard activation needs no press.
    button.onclick = event => {
      const tapped = check.checked && tapTarget === button;
      tapTarget = null;
      if (event.detail === 0 || tapped) submit(choice,'tap');
    };
    button.oncontextmenu = event => event.preventDefault();
    button.onpointerdown = event => {
      if (locked || hold || !event.isPrimary || event.button !== 0) return;
      if (check.checked) { tapTarget = button; return; }
      try { button.setPointerCapture(event.pointerId); } catch { return; }
      hold = {id:event.pointerId, button, choice, until:performance.now()+HOLD_MS,
        timer:setTimeout(finishHold,HOLD_MS)};
      button.classList.add('holding');
      instruct();
    };
    button.onpointerup = event => {
      if (hold?.button !== button || event.pointerId !== hold.id) return;
      if (performance.now() >= hold.until) return finishHold();
      cancelHold();
      hint.textContent = 'No draw spent. Hold for a full second or turn on tap below.';
    };
    button.onpointercancel = button.onlostpointercapture = event => {
      if (hold?.button === button && event.pointerId === hold.id) cancelHold();
    };
  }

  function chooseActivity(next) {
    if (locked || activity === next) return;
    cancelHold();
    field?.remove();
    activity = next;
    activities.forEach((a,i) => tabs.children[i].setAttribute('aria-pressed',String(a===activity)));
    instruct();
    field = clearing(activity);
    field.querySelectorAll('button').forEach((button,choice) => {
      if (activity === 'firefly') bindStone(button,choice);
      else button.onclick = () => submit(choice,'pick');
    });
    room.append(field);
    startedAt = performance.now();
  }
  chooseActivity(first);
  const visibility = () => { if (document.hidden) cancelHold(); };
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('blur',cancelHold);
  return () => {
    locked = true;
    cancelHold();
    document.removeEventListener('visibilitychange',visibility);
    window.removeEventListener('blur',cancelHold);
    field.remove();
    tabs.remove();
    host.replaceChildren();
  };
}

// A detached host is harmless: app.js checks the saved draw again on return.
export async function reveal(host,draw,{room,selectors,name}) {
  switcher(selectors,draw.activity,null);
  const fire = draw.activity === 'firefly';
  const side = draw.target ? 'right' : 'left';
  const wrap = el('div','pet-training__reveal');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const field = clearing(draw.activity,draw,reduced);
  room.append(field);
  host.replaceChildren(wrap);
  if (!reduced) {
    wrap.append(el('p','landing-story',fire ? `${name} follows the little light…` : `${name} listens. Both pods tremble…`));
    await new Promise(resolve=>setTimeout(resolve,FLIGHT_MS));
    field.querySelector('.landing-flight')?.remove();
    field.classList.replace('revealing','settled');
  }
  const text = el('div','pet-training__reveal-text');
  const facts = el('p','landing-facts',`${draw.hit ? 'Hit' : 'Miss'} · You chose ${draw.choice ? 'right' : 'left'}. `);
  facts.append(fire ? `The firefly landed on the ${side} stone.` : `The ${side} pod opened.`);
  const story = el('p','landing-story');
  if (fire) story.textContent = draw.hit ? `${name} guides the firefly home. The lantern shines brighter.`
    : `${name} watches the firefly skim back across the lake.`;
  else story.textContent = draw.hit ? `${name} catches the golden seed and eats it. A flower opens by the lake.`
    : `${name} leaps, but the seed floats away across the lake.`;
  text.append(facts,story);
  wrap.replaceChildren(text);
}
