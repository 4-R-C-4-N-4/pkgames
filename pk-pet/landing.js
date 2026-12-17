// Local artwork for the playable layer, in the room's 360 × 240 coordinates.
// The only variable SVG inputs are geometry, palette and unique paint IDs.
let serial = 0;
function svg(viewBox, className, paint) {
  const el = document.createElementNS('http://www.w3.org/2000/svg','svg');
  el.setAttribute('viewBox',viewBox);
  el.setAttribute('class',className);
  el.setAttribute('aria-hidden','true');
  el.innerHTML = paint.replaceAll('paint-',`landing-${++serial}-`);
  return el;
}

const halo = `<radialGradient id="paint-halo"><stop stop-color="#fffdd6"/><stop offset=".24" stop-color="#ffdc78" stop-opacity=".82"/><stop offset="1" stop-color="#ffb440" stop-opacity="0"/></radialGradient>`;
const wing = `<path fill="#f2fff7" fill-opacity=".87" stroke="#a2fdeb" stroke-width=".8" d="M0 1Q-15 0-13-6Q-11-13 0 1Z"/><path fill="#b3fff0" d="M0 1Q-7-1-9 4Q-6 7 0 1Z"/>`;
const bug = `<g class="firefly">
  <circle r="27" fill="url(#paint-halo)"/>
  <g class="fly-wing">${wing}</g><g transform="scale(-1 1)"><g class="fly-wing">${wing}</g></g>
  <path stroke="#473249" fill="none" stroke-linecap="round" d="M0 0Q0-8-4-8M0 0Q0-8 4-8"/>
  <ellipse cy="3" rx="3.5" ry="5.2" fill="#fff993" stroke="#ffa24a"/>
  <circle cy="-2" r="3.1" fill="#473249"/><circle cx="-1" cy="-3" r="1" fill="#fff"/>
  <circle cy="4" r="2" fill="#fff"/>
</g>`;
const seed = `<g class="golden-seed"><circle r="24" fill="url(#paint-halo)"/>
  <path d="M0-9C-1-4-12 5 0 8C12 5 1-4 0-9" fill="#ffce44" stroke="#fff6b6" stroke-width="1.5"/>
  <ellipse cx="-2" cy="2" rx="1.2" ry="2.2" fill="white"/></g>`;

// The pod has two hinged halves. Opening them exposes the stamens beneath.
const shell = `<g class="pod-shell">
  <path d="M0 49C-19 50-23 29-9 17Q-3 12 0 5Q-4 24 0 49Z" fill="url(#paint-shell)" stroke="#723754" stroke-width="1.3"/>
  <path d="M-14 32Q-14 23-6 18M-11 39L-10 40" fill="none" stroke="#ffefbb" stroke-width="2" stroke-linecap="round"/>
  <path d="M-1 48Q-14 39-5 24Q-9 40-1 48" fill="#ffbd6e"/>
</g>`;
const leaf = `<path d="M0 59Q-5 37-30 39Q-22 60 0 59Z" fill="url(#paint-leaf)" stroke="#384452"/>
  <path d="M0 59Q-9 49-24 43" stroke="#b4d788" stroke-width="1.1" fill="none"/>`;
function pod() {
  return svg('0 0 72 72','landing-pod',`<defs>${halo}
    <linearGradient id="paint-shell" x2="0" y2="1"><stop stop-color="#fff3a4"/><stop offset=".48" stop-color="#ff9854"/><stop offset="1" stop-color="#b7375e"/></linearGradient>
    <linearGradient id="paint-leaf" x2="0" y2="1"><stop stop-color="#b5e28e"/><stop offset=".55" stop-color="#519b7f"/><stop offset="1" stop-color="#285469"/></linearGradient>
  </defs><g transform="translate(36 0)">
    <ellipse cy="60" rx="28" ry="5" fill="#371737" opacity=".36"/>
    <path d="M0 58L0 40" stroke="#446444" stroke-width="5"/>
    ${leaf}<g transform="scale(-1 1)">${leaf}</g>
    <g class="pod-bud">
      <g class="pod-bloom"><circle cy="38" r="31" fill="url(#paint-halo)"/>
        <path d="M0 49Q-30 11-8 32Q0 3 8 32Q30 11 0 49" fill="#fff3ad" stroke="#ffb969"/>
        <path d="M0 46L-7 33L0 37L7 33Z" fill="#f6893e"/>
        <circle cy="37" r="3" fill="#fff"/></g>
      ${shell}<g transform="scale(-1 1)">${shell}</g>
      <path d="M-15 42Q-4 45 0 39Q4 45 15 42Q0 61-15 42" fill="url(#paint-leaf)" stroke="#406259"/>
    </g>
  </g>`);
}

function stone() {
  return svg('0 0 72 72','landing-stone',`<defs>${halo}
    <linearGradient id="paint-rock" x2=".2" y2="1"><stop stop-color="#a57f9b"/><stop offset="1" stop-color="#3a304b"/></linearGradient>
    <linearGradient id="paint-surface" x2=".6" y2="1"><stop stop-color="#fff5cc"/><stop offset=".44" stop-color="#efc69f"/><stop offset="1" stop-color="#b88587"/></linearGradient>
  </defs>
  <ellipse cx="36" cy="60" rx="33" ry="6" fill="#361831" opacity=".42"/>
  <path d="M6 56L9 42L58 39L66 52L61 59Q29 66 6 56Z" fill="url(#paint-rock)" stroke="#423252" stroke-width="1.4"/>
  <path d="M8 46L16 36L42 32L58 36L63 44L54 49L23 51Z" fill="url(#paint-surface)" stroke="#ffdeb9"/>
  <path d="M15 54L23 56L38 55L32 58L19 58ZM49 50L57 49L51 58Z" fill="#c799a5" opacity=".64"/>
  <g class="stone-star"><ellipse cx="36" cy="41" rx="17" ry="6.1" stroke="#775264" fill="#67496b"/>
    <path d="M19 41Q34 40 36 35Q38 40 53 41Q38 42 36 47Q34 42 19 41" fill="#fff4ba"/>
  </g>
  <circle class="stone-charge" cx="36" cy="34" r="35" fill="url(#paint-halo)"/>
  <circle class="stone-ring" cx="36" cy="34" r="31" stroke="#fff8c6" stroke-width="3" fill="none" pathLength="100" transform="rotate(-90 36 34)"/>
  <g class="stone-landing" transform="translate(36 33)">
    <circle r="25" fill="url(#paint-halo)"/>
    <path d="M0 -12Q1 -1 9 0Q1 1 0 10Q-1 1 -9 0Q-1 -1 0 -12" fill="#ffffe8"/>
    <circle cx="-10" cy="-6" r="2" fill="#fff9bc"/><circle cx="9" cy="-10" r="1.5" fill="#fff9bc"/>
  </g>`);
}

export function clearing(activity, draw = null, settled = false) {
  const fire = activity === 'firefly';
  const layer = document.createElement('div');
  layer.className = `landing-field ${fire ? 'calling' : 'foraging'}`;
  if (draw) {
    layer.classList.add(settled ? 'settled' : 'revealing',draw.hit ? 'caught' : 'escaped');
    layer.setAttribute('aria-hidden','true');
  } else {
    layer.setAttribute('role','group');
    layer.setAttribute('aria-label',fire ? 'Firefly landing stones' : 'Seedpods by the lake');
  }
  for (const n of [0,1]) {
    const target = document.createElement(draw ? 'div' : 'button');
    target.className = 'landing-target';
    target.dataset.side = n;
    const label = document.createElement('span');
    label.textContent = n ? 'Right' : 'Left';
    if (!draw) {
      target.type = 'button';
      target.setAttribute('aria-describedby','landing-prompt');
    } else {
      if (draw.choice === n) {
        target.classList.add('is-chosen');
        label.textContent = 'Your pick';
      }
      if (draw.target === n) target.classList.add('is-actual');
    }
    target.append(fire ? stone() : pod(),label);
    layer.append(target);
  }
  if ((fire || draw) && !settled) {
    const flight = svg('0 0 360 240','landing-flight',`<defs>${halo}</defs><g class="traveller">${fire ? bug : seed}</g>`);
    if (draw) {
      const x = draw.target ? 306 : 54;
      flight.style.setProperty('--from',`translate(${x}px, ${fire ? 159 : 157}px)`);
      flight.style.setProperty('--arc',`translate(${(x+180)/2}px, ${fire ? 83 : 114}px)`);
      flight.style.setProperty('--away',`translate(${draw.target ? 268 : 92}px, 114px)`);
      flight.style.setProperty('--catch',`translate(${draw.target ? 218 : 142}px, 149px)`);
    }
    layer.append(flight);
  }
  return layer;
}

// Fixed clusters along the two banks and at the foot of the tree. As more
// seeds are found, fill in the gaps, keeping the clearing and shrine clear.
const shore = [[23,174,1.35],[337,179,1.25],[87,232,1.28],[273,232,1.18],[13,185,.88],[346,190,.85],
  [37,173,.92],[323,177,.82],[95,238,.9],[285,235,.88],[12,166,.76],[341,200,1.18],
  [63,232,.84],[303,229,.86],[24,183,.74],[321,184,.78],[106,238,.7],[261,238,.68]];
const sparks = [[65,47],[35,77],[71,66],[27,49],[58,88],[88,53],[22,65],[54,34],
  [77,81],[44,98],[85,33],[16,84],[99,71],[61,108],[103,42],[11,32],[31,100],[95,96]];

export function gardenArt({flowers,lights},fresh) {
  const blooms = shore.slice(0,flowers).map(([x,y,s],i) => {
    const colour = ['#ffeab5','#ffbc9e','#fff5d9'][i%3];
    const petals = [0,72,144,216,288].map(a => `<ellipse cy="-3.5" rx="2.7" ry="4.2" transform="rotate(${a})"/>`).join('');
    return `<g transform="translate(${x} ${y}) scale(${s})"><g class="shore-flower">
      <path d="M0 0Q-8-1-10-9Q-2-8 0-3Q1-9 9-9Q7-2 0 0" fill="#709063" stroke="#394c51"/>
      <path d="M0-1L0-12" stroke="#789751" stroke-width="1.5"/>
      <g transform="translate(0 -12) rotate(${i*29})" fill="${colour}" stroke="#b95c64" stroke-width=".55">${petals}
        <circle r="2.6" fill="#ed9c35"/><circle r="1.4" fill="#fff39f"/></g>
    </g></g>`;
  });
  const glow = lights ? `<g class="tree-light" transform="translate(43.5 57.5)">
    <circle r="${28+Math.min(lights,12)*2.5}" fill="url(#paint-halo)" opacity=".64"/>
    <circle r="7.5" fill="#fff9bc" opacity=".76"/><circle r="4" fill="#ffffea"/></g>` : '';
  const flies = sparks.slice(0,lights).map(([x,y],i) => `<g transform="translate(${x} ${y})"><g class="lantern-spark" style="animation-delay:-${i*.7}s">
    <circle r="9" fill="url(#paint-halo)"/><circle r="1.6" fill="#fffbc1"/>
    <path d="M0-1Q-5-2-3-3Q-2-4 0-1Q3-5 4-3Q5-2 0-1" fill="#fffde3"/></g></g>`);
  const art = svg('0 0 360 240','landing-garden',`<defs>${halo}</defs>${blooms.join('')}${glow}${flies.join('')}`);
  if (fresh === 'firefly') art.querySelector('.tree-light')?.classList.add('lit-now');
  if (fresh === 'seedpods') Array.from(art.querySelectorAll('.shore-flower')).at(-1)?.classList.add('sprouting');
  return art;
}
