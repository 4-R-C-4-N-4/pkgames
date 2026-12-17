import {asset, buildCreatureSvg, formFor} from './creature.js';
import {gardenArt} from './landing.js';
// No storage access, no outcome choices, no control ownership. See docs/PK-PET-SPEC.md §6.

const SVG_NS = 'http://www.w3.org/2000/svg';
const CUES = ['idle', 'arrive', 'care', 'anticipate', 'sleep', 'lantern',
  'hit', 'miss', 'evolve', 'departed', 'transcendent'];


let uidSerial = 0;
function uid(prefix) {
  uidSerial += 1;
  return `petscene-${prefix}-${uidSerial}`;
}

function el(ns, tag, attrs = {}) {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

function svgEl(tag, attrs) { return el(SVG_NS, tag, attrs); }

function div(className, text) {
  const node = document.createElement('div');
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// --- Creature portrait ------------------------------------------------

/**
 * Build a fresh, accessible SVG portrait for a life. Reusable in the room
 * and in the record gallery. Never mutates `life`. No storage or timers.
 */
export function portrait(life) {
  return makePortrait(life, 'idle');
}

function makePortrait(life, cue) {
  const wrap = document.createElement('div');
  wrap.className = 'pet-portrait';
  if (!life) {
    wrap.appendChild(buildEggSvg(uid('egg')));
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', 'An unhatched egg');
    return wrap;
  }
  const {look, pet} = life;
  const form = formFor(look, pet, cue);
  wrap.appendChild(buildCreatureSvg(form,pet));
  wrap.classList.add(`pet-portrait--${pet.stage}`);
  if (pet.ending) wrap.classList.add(`pet-portrait--${pet.ending}`);
  wrap.setAttribute('role', 'img');
  wrap.setAttribute('aria-label', describePortrait(life,form.title));
  return wrap;
}

function describePortrait(life,title) {
  const {look, pet, name} = life;
  const stageWord = pet.trait ? `${pet.stage} with ${pet.trait}` : 'hatchling';
  const ending = pet.ending === 'departed' ? ', departed' :
    pet.ending === 'transcendent' ? ', transcendent' : '';
  return `${name}, ${stageWord}, ${title}, ${look.habit}${ending}`;
}

function buildEggSvg(idBase) {
  const svg = svgEl('svg', {viewBox: '0 0 160 160', width: '140', height: '140',
    class: 'pet-art pet-art--egg', 'aria-hidden': 'true'});
  const grad = svgEl('radialGradient', {id: idBase + '-g', cx: '35%', cy: '30%'});
  grad.append(
    svgEl('stop', {offset: '0%', 'stop-color': '#fff3d6'}),
    svgEl('stop', {offset: '100%', 'stop-color': '#e3c589'})
  );
  const defs = svgEl('defs', {});
  defs.appendChild(grad);
  svg.appendChild(defs);
  svg.appendChild(svgEl('ellipse', {cx: 80, cy: 92, rx: 46, ry: 58, fill: `url(#${idBase}-g)`, stroke: '#b5924c', 'stroke-width': 2}));
  svg.appendChild(svgEl('path', {d: 'M62 70 l10 14 l-8 10 l12 12', fill: 'none', stroke: '#b5924c', 'stroke-width': 3, 'stroke-linecap': 'round'}));
  return svg;
}



// --- Room furniture -----------------------------------------------------

// Coordinates are bottom-centred on the shelf or rug. Only known local art.
function keepsake(kind,cx,base,size) {
  const g = svgEl('g',{transform:`translate(${cx} ${base})`});
  if (!Object.hasOwn(KEEPSAKE_LABEL,kind)) return g;
  g.append(svgEl('ellipse',{cx:0,cy:-1,rx:size*.35,ry:size*.06,fill:'#231329',opacity:.48}),
    svgEl('image',{href:asset(kind),x:-size/2,y:-size,width:size,height:size,preserveAspectRatio:'xMidYMax meet'}));
  return g;
}

// Shrine: the pedestal ledge beside the lantern tree in the approved Lantern
// Landing art. Positions match the sealed proposal's keepsake layout.
const SHRINE_LEFT = [313.92, 329.76, 344.88];
const SHRINE_BASE = 134.28;

function buildRoomBackground(view) {
  const svg = svgEl('svg', {viewBox:'0 0 360 240',class:'pet-room__backdrop','aria-hidden':'true'});
  svg.append(svgEl('image',{href:asset('room'),width:360,height:240}));
  for (const [i,m] of (view.memories ?? []).slice(-3).entries()) {
    const cx = SHRINE_LEFT[i] ?? SHRINE_LEFT[SHRINE_LEFT.length-1];
    const item = keepsake(m.kind,cx,SHRINE_BASE,m.kind==='lantern'?21:17);
    item.dataset.memory = m.kind;
    svg.append(item);
  }
  return svg;
}

function buildKeepsakeRow(view) {
  const row = div('pet-room__keepsakes');
  row.setAttribute('role', 'list');
  row.setAttribute('aria-label', 'Recent memories');
  const memories = (view.memories ?? []).slice(-3);
  if (!memories.length) {
    row.appendChild(div('pet-room__keepsake pet-room__keepsake--empty', 'No memories yet'));
    return row;
  }
  for (const memory of memories) {
    const owner = view.ownerNames?.[memory.lifeId] ?? 'this pet';
    const item = div('pet-room__keepsake', `${KEEPSAKE_LABEL[memory.kind] ?? memory.kind} · ${owner}`);
    item.setAttribute('role', 'listitem');
    item.dataset.kind = memory.kind;
    row.appendChild(item);
  }
  return row;
}

const KEEPSAKE_LABEL = {
  husk: 'Seedpod husk', bead: 'Firefly bead', lantern: 'Lantern',
  blanket: 'Blanket', bell: 'Bell', star: 'Star shard'
};

function buildEgg() {
  const wrap = portrait(null);
  wrap.classList.add('pet-room__egg');
  return wrap;
}

function buildMemento(life) {
  const wrap = div('pet-room__memento');
  wrap.setAttribute('role', 'note');
  const favorite = KEEPSAKE_LABEL[life.look.favorite] ?? life.look.favorite;
  wrap.appendChild(div('pet-room__memento-label', `${life.name} left a ${favorite} behind.`));
  return wrap;
}

function learnedBehaviors(careDays, look) {
  const unlocked = [];
  if (careDays >= 1) unlocked.push('approach');
  if (careDays >= 2) unlocked.push('greeting');
  if (careDays >= 3) unlocked.push(`brings its ${KEEPSAKE_LABEL[look.favorite] ?? look.favorite}`);
  if (careDays >= 5) unlocked.push('signature idle routine');
  return unlocked;
}

function buildHud(view) {
  const hud = div('pet-room__hud');
  if (view.life) {
    const stageLabel = div('pet-room__stage', `${view.life.name} · ${view.life.pet.stage}`);
    hud.appendChild(stageLabel);
    if (view.detailCount > 0) {
      hud.appendChild(div('pet-room__milestone', `Milestones ×${view.detailCount}`));
    }
    const learned = learnedBehaviors(view.careDays ?? 0, view.life.look);
    if (learned.length) {
      hud.appendChild(div('pet-room__learned', 'Learned: ' + learned.join(', ')));
    }
  }
  hud.appendChild(buildKeepsakeRow(view));
  return hud;
}

// --- Public entry point ---------------------------------------------------

/**
 * Render the room synchronously, replacing the host's owned contents.
 * Never touches storage, chooses outcomes, or owns controls.
 */
export function renderScene(host, view, cue = 'idle') {
  const activeCue = CUES.includes(cue) ? cue : 'idle';
  host.innerHTML = '';
  const root = document.createElement('div');
  root.className = `pet-scene pet-scene--cue-${activeCue}`;
  root.dataset.cue = activeCue;
  if (view?.pendingDraw) root.classList.add('pet-scene--pending');

  const room = div('pet-room');
  const spot = view?.life?.look?.spot ?? 'rug';
  room.appendChild(buildRoomBackground(view));
  if (view.garden?.flowers || view.garden?.lights) {
    room.append(gardenArt(view.garden,view.fresh));
  }

  const stage = div('pet-room__stage-area');
  const life = view?.life ?? null;
  if (!life) {
    stage.appendChild(buildEgg());
  } else if (life.pet.ending === 'departed') {
    stage.appendChild(buildMemento(life));
    room.classList.add('pet-room--vacant');
  } else {
    const pet = makePortrait(life,activeCue);
    const drawing = pet.querySelector('svg');
    if (activeCue==='care' || activeCue==='hit') {
      drawing.insertAdjacentHTML('beforeend','<path class="pet-heart" fill="#ff928e" stroke="#ffe7c0" stroke-width="2" d="M28 52C-8 27 20 12 28 27C38 10 62 28 28 52"/>');
    }
    if (view.hint && !life.pet.trait && activeCue==='anticipate') {
      const points = view.hint==='ears' ? [[90,38],[151,41]] : [[46,104],[67,120]];
      for (const [x,y] of points) drawing.append(svgEl('path',{class:'pet-spark',transform:`translate(${x} ${y})`,d:'M0-9Q1-1 7 0Q1 1 0 9Q-1 1-7 0Q-1-1 0-9',fill:'#ffefab'}));
    }
    stage.dataset.temper = life.look.temperament;
    stage.dataset.spot = spot;
    if (view.careDays >= 2) stage.classList.add('pet-familiar');
    if (view.careDays >= 5) stage.classList.add('pet-routine');
    if (view.careDays >= 3 && activeCue!=='sleep') {
      const gift = keepsake(life.look.favorite,180,198,life.look.favorite==='bell'?41:74);
      gift.classList.add('pet-favorite');
      drawing.append(gift);
    }
    stage.appendChild(pet);
    const details = Math.floor(life.pet.draws/10);
    if (details) {
      const stars = div('pet-room__stars',details>5 ? `✦ × ${details}` : '✦'.repeat(details));
      stars.setAttribute('aria-hidden','true');
      room.append(stars);
    }
    if (life.pet.ending === 'transcendent') room.classList.add('pet-room--transcendent');
  }
  room.appendChild(stage);
  root.appendChild(room);
  root.appendChild(buildHud(view ?? {}));
  if (view.garden) {
    const {flowers,lights} = view.garden;
    root.querySelector('.pet-room__hud').append(div('',`Golden seeds caught: ${flowers}. Fireflies guided home: ${lights}.`));
  }
  host.appendChild(root);
  return root;
}
