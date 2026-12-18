// A family comes from the saved look, never from a pet's name or its tie-breaker.
// Both branches are painted for every family. Only resolve a branch after evolution.
export const families = [
  {id:'moth', hue:'plum', shape:'round', ink:'#e4c8ff',
    baby:'Crescent puff', ears:['Moon hare','Moon guardian'], wings:['Silk glider','Eclipse moth']},
  {id:'pip', hue:'plum', shape:'tufted', ink:'#8ceada',
    baby:'Breeze kit', ears:['Twin-tail','Aurora fox'], wings:['Flutterkit','Sky serpent']},
  {id:'rue', hue:'mint', shape:'round', ink:'#c2e999',
    baby:'Sprout fawn', ears:['Leaf listener','Orchard stag'], wings:['Petal foal','Magnolia kirin']},
  {id:'brine', hue:'mint', shape:'tufted', ink:'#9edfff',
    baby:'Droplet pup', ears:['Pearl otter','Conch king'], wings:['Tide skipper','Tide leviathan']},
  {id:'cinder', hue:'amber', shape:'tufted', ink:'#ffac83',
    baby:'Ember chick', ears:['Torch runner','Hearth griffin'], wings:['Spark kestrel','Dawn firebird']},
  {id:'pebble', hue:'amber', shape:'round', ink:'#ffda8b',
    baby:'Quartz cub', ears:['Geode bear','Mountain colossus'], wings:['Prism cub','Glacier bear']}
];

export function formFor(look,pet,cue='idle') {
  const family = families.find(f=>f.hue===look.hue && f.shape===look.shape);
  const {id} = family;
  if (pet.stage==='hatchling') {
    const pose = (id==='moth' || id==='pip') && {
      hit:'care', care:'care', sleep:'sleep', anticipate:'watch', miss:'watch'
    }[cue];
    return {family, title:family.baby, file:pose ? `${id}-${pose}` : id};
  }
  const branch = pet.trait==='ears' ? 'ears' : 'wings';
  const adult = pet.stage==='adult';
  return {family, title:family[branch][Number(adult)], file:`${id}-${branch}-${adult?'adult':'juvenile'}`};
}

export function asset(file) {
  return new URL(`./art/${file}.webp`,import.meta.url).href;
}

// Hand-traced hinges, in source pixels. The overlap under the stationary coat
// keeps the joint covered throughout its stroke. All layers reuse one texture.
const joints = {
  moth: {size:[368,284], part:'tail',
    coat:'M170 0L158 41Q139 53 122 112Q93 165 96 232L88 284H368V0Z',
    layers:[[110,177,3,'M0 0H170L135 118L100 229H0Z']]},
  pip: {size:[408,354], part:'tail',
    coat:'M148 0L143 161Q136 191 94 224L66 354H408V0Z',
    layers:[[111,202,-8,'M0 0H145L141 152L154 203L102 237H0Z']]},
  'moth-ears-juvenile': {size:[511,419], part:'ear',
    coat:'M0 419V255H59L80 206L110 193L130 175L177 148L214 136L247 124L284 121L265 72L309 49L329 83L342 105L410 126L437 192L511 198V419Z',
    layers:[[284,112,4,'M0 0H265L298 116L247 124L214 136L177 148L130 175L110 193L80 206L59 255H0Z'],
      [340,92,-5,'M310 0L316 74L343 108L388 112L438 190H511V0Z']]},
  'pip-wings-juvenile': {size:[450,463], part:'wing',
    coat:'M0 463V350H23L45 316L85 305L130 304L151 298L198 261L246 244L219 156L189 49L282 42L326 75L331 107L357 62L393 113L430 186L450 226V463Z',
    layers:[[225,216,5,'M0 0H176L224 153L252 240L204 268L151 298L130 304L85 305L45 316L23 350H0Z'],
      [363,132,-4,'M320 0L322 105L387 138L426 178L450 175V0Z']]}
};

function articulate(image,rig) {
  const [width,height] = rig.size;
  const scale = Math.min(192/width,190/height);
  const floor = Number(image.getAttribute('y'))+190;
  const layer = document.createElementNS(image.namespaceURI,'g');
  layer.setAttribute('transform',`translate(${100-width*scale/2} ${floor-height*scale}) scale(${scale})`);
  image.replaceWith(layer);
  for (const [key,value] of Object.entries({x:0,y:0,width,height})) image.setAttribute(key,value);
  for (const [x,y,angle,outline] of rig.layers) {
    const joint = image.cloneNode();
    joint.setAttribute('class',`pet-joint pet-joint--${rig.part}`);
    joint.style.clipPath = `path('${outline}')`;
    joint.style.transformOrigin = `${x}px ${y}px`;
    joint.style.setProperty('--swing',`${angle}deg`);
    layer.append(joint);
  }
  image.style.clipPath = `path('${rig.coat}')`;
  layer.append(image);
}

// Body, shadow, held object and cue are independent layers. Feet stay on y=192.
export function buildCreatureSvg(form,pet) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 200 200');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('class','pet-art');
  svg.dataset.build = form.family.id;
  const flying = pet.trait==='wings';
  if (pet.trait) svg.dataset.branch = pet.trait;
  svg.innerHTML = `
    <ellipse class="pet-art__shadow" cx="100" cy="191" rx="${flying?48:64}" ry="8" fill="#240e2d" opacity=".42"/>
    ${pet.ending==='transcendent'?'<circle class="pet-art__halo" cx="100" cy="100" r="88" fill="none" stroke="#fff1ae" stroke-width="3"/>':''}
    <g class="pet-art__body-group">
      <g class="pet-pose"><image class="pet-art__body" x="4" y="${flying?0:3}" width="192" height="190" preserveAspectRatio="xMidYMax meet"/></g>
    </g>`;
  const image = svg.querySelector('image');
  image.setAttribute('href',asset(form.file));
  if (joints[form.file]) articulate(image,joints[form.file]);
  return svg;
}
