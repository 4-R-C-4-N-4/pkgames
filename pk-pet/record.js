// Owner E — read-only record and bestiary view. Rerender on changed revision.
import {verify, summarize} from '../games/pk-pet-record.js';
import {select} from '../games/pk-pet-session.js';

const pad = n => String(n).padStart(2, '0');

function formatDate(ms) {
  if (typeof ms !== 'number') return 'unknown date';
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function pct(n) {
  return `${Math.round(n * 1000) / 10}%`;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function rate(g) {
  return g.draws ? `${g.hits}/${g.draws} (${pct(g.hits / g.draws)})` : `0/0`;
}

function milestoneLabel(kind) {
  return {detail: 'Detail revealed', juvenile: 'Became juvenile', adult: 'Became adult',
    departed: 'Departed', transcendent: 'Transcended'}[kind] ?? kind;
}

function renderSummary(summary) {
  const section = el('section', 'record__summary');
  section.appendChild(el('h3', null, 'Hit rate across all choices'));
  const note = el('p', 'record__note');
  note.textContent = 'Each draw has a 50% chance of matching your choice. Only the first bout of each day counts toward the rating comparison, even if you stopped early. Ratings of 3 and skips stay in the totals.';
  section.appendChild(note);

  const list = el('dl', 'record__stats');
  const addStat = (label, value) => {
    list.appendChild(el('dt', null, label));
    list.appendChild(el('dd', null, value));
  };
  addStat('All draws', rate(summary.all));
  addStat('Seedpods', rate(summary.byActivity.seedpods));
  addStat('Firefly', rate(summary.byActivity.firefly));
  addStat('High-attachment first bouts (4–5)', rate(summary.high));
  addStat('Low-attachment first bouts (1–2)', rate(summary.low));
  addStat('Difference, high minus low', summary.delta == null
    ? 'Need both rating groups' : `${summary.delta >= 0 ? '+' : ''}${Math.round(summary.delta*1000)/10} percentage points`);
  addStat('Partial bouts (fewer than 5 draws, open or empty included)', String(summary.partialBouts));
  section.appendChild(list);
  section.appendChild(el('p','record__note','Earlier draws can affect your ratings. These results can’t show cause and effect or distinguish prediction from influence. Local replay checks the math, not the randomness or timing of your choice.'));
  section.appendChild(el('h3',null,'After a farewell'));
  section.appendChild(el('p','record__note',`You came back on a later date after ${summary.returned} of ${summary.departures} departures. One visit can count for several departures. Pets that grow further already had more successes, so comparing final forms would bias the results.`));
  return section;
}

const memoryNames = {husk:'Seedpod husk',bead:'Firefly bead',lantern:'Lantern',bell:'Bell',blanket:'Blanket',star:'Star shard'};

function renderLife(save, life, portrait, memories) {
  const card = el('article', 'record__life');
  const figure = el('div', 'record__portrait');
  figure.appendChild(portrait(life));
  card.appendChild(figure);

  const body = el('div', 'record__body');
  const heading = el('h3');
  heading.textContent = life.name || 'Unnamed';
  body.appendChild(heading);

  const meta = el('p', 'record__meta');
  const stage = life.pet?.stage ?? 'hatchling';
  const trait = life.pet?.trait;
  const ending = life.pet?.ending ? `, ${life.pet.ending}` : '';
  meta.textContent = `${stage}${ending}` + (trait ? ` · ${trait}` : '');
  body.appendChild(meta);
  if (trait) body.appendChild(el('p','record__meta',trait==='ears' ? 'Listening ears grow through Seedpods.' : 'Luminous wings grow through Firefly.'));

  const dates = el('p', 'record__meta');
  dates.textContent = `Born ${formatDate(life.bornAt)}` + (life.endedAt != null ? ` · Ended ${formatDate(life.endedAt)}` : '');
  body.appendChild(dates);

  const bouts = (save.bouts ?? []).filter(b => b.lifeId === life.id);
  const hits = bouts.reduce((s, b) => s + b.draws.filter(d => d.hit).length, 0);
  const draws = bouts.reduce((s, b) => s + b.draws.length, 0);
  const stats = el('p', 'record__meta');
  stats.textContent = `${draws ? `${hits}/${draws} hits` : 'No draws yet'} across ${bouts.length} bout${bouts.length === 1 ? '' : 's'}` +
    ` (${bouts.filter(b => b.draws.length === 0).length} empty)`;
  body.appendChild(stats);

  const datesByRev = new Map(save.rituals.map(c=>[c.rev,c.day]));
  const datesById = new Map();
  for (const bout of bouts) for (const draw of bout.draws) {
    datesById.set(draw.id,bout.day);
    datesByRev.set(draw.rev,bout.day);
  }
  const milestones = life.milestones;
  if (milestones.length) {
    const ul = el('ul', 'record__milestones');
    for (const m of milestones) {
      const li = el('li', null, `${milestoneLabel(m.kind)} · ${datesById.get(m.drawId) ?? 'unknown date'}`);
      ul.appendChild(li);
    }
    body.appendChild(ul);
  }

  if (memories.length) {
    const ul = el('ul', 'record__memories');
    for (const mem of memories) ul.appendChild(el('li', null, `${memoryNames[mem.kind]} · ${datesByRev.get(mem.rev)}`));
    body.appendChild(ul);
  }

  card.appendChild(body);
  return card;
}

function downloadSave(save) {
  const json = JSON.stringify(save);
  const blob = new Blob([json], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pk-pet-v1-${save.rev}.json`;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/**
 * Render the read-only Record and bestiary panel into host.
 * portrait(life) comes from C's scene module; onClose() hands focus back.
 */
export function renderRecord(host, save, {portrait, onClose} = {}) {
  host.textContent = '';
  const root = el('div', 'record');


  const header = el('div', 'record__header');
  header.appendChild(el('h2', null, 'Record'));
  const closeBtn = el('button', 'record__close', 'Close record');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', () => onClose?.());
  header.appendChild(closeBtn);
  root.appendChild(header);

  const result = verify(save);
  if (!result.ok) {
    const warning = el('div', 'record__warning');
    warning.setAttribute('role', 'alert');
    warning.appendChild(el('p', null, 'This save has discrepancies. The record below may be incomplete or inconsistent, ' +
      'but you can still export it for diagnosis.'));
    const ul = el('ul');
    for (const message of result.errors) ul.appendChild(el('li', null, message));
    warning.appendChild(ul);
    root.appendChild(warning);
  }

  if (save.pending) root.appendChild(el('p','record__note','The latest result is saved and included here. Close the record and press Continue to move on.'));

  const lives = el('section', 'record__lives');
  lives.appendChild(el('h3', null, 'Bestiary'));
  if (!save.lives?.length) lives.appendChild(el('p', 'record__note', 'No pet has hatched yet.'));
  const {memories} = select(save,Date.now());
  for (const life of [...save.lives].reverse()) lives.appendChild(renderLife(save, life, portrait, memories.filter(m=>m.lifeId===life.id)));
  root.appendChild(lives);
  root.appendChild(renderSummary(summarize(save)));

  const actions = el('div', 'record__actions');
  actions.appendChild(el('p','record__note','Private download: includes names, ratings, visit and care times, and all draws. Nothing is uploaded.'));
  const downloadBtn = el('button', 'record__download', 'Download JSON');
  downloadBtn.type = 'button';
  downloadBtn.addEventListener('click', () => {
    try {downloadSave(save);} catch {actions.querySelector('p').textContent = 'Could not prepare the private file. Your save is unchanged.';}
  });
  actions.appendChild(downloadBtn);
  root.appendChild(actions);

  host.appendChild(root);
}
