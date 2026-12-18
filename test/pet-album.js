import {advance,hatch} from '../games/pk-pet.js';
import {families,formFor} from '../pk-pet/creature.js';
import {portrait} from '../pk-pet/scene.js';

// A detail worth looking for, not a recipe. Each row follows one individual.
const lines = [
  ['Moth','ears','That first night, the crescent was the only part that didn’t hide.',
    'Even now, one ear turns toward your footsteps before the other.',
    'There’s a little moon on each wing. When they close, the room goes dark.'],
  ['Pip','wings','That green curl springs back no matter how often you smooth it.',
    'The tails swish one after another. The last one always rings the bell.',
    'Two hops and a pause. The second hop can take Pip above the clouds.'],
  ['Rue','ears','The first flower opened the morning Rue found the blanket.',
    'One whole spring fits between those antlers.',
    'In a headwind the petals fold over Rue’s eyes. You have to call the turns.'],
  ['Brine','wings','There’s a drop of water on that head. It never falls.',
    'Put your ear to a shell. Sometimes Brine answers.',
    'The silver spots grew into a map of the night sky.'],
  ['Cinder','wings','A warm spot on the rug tells you where Cinder sat last.',
    'The ear tufts perk up at the sound of a match being struck.',
    'On winter mornings, the sun comes up a few minutes after Cinder.'],
  ['Pebble','ears','Pebble fell asleep holding a stone and woke up holding a crystal.',
    'You can still pick out that first crystal, just behind the left ear.',
    'When the wings catch the light, little rainbows race across the floor.']
];

function grow(life,branch) {
  let pet = life.pet;
  while (pet.stage === life.pet.stage) pet = advance(pet,branch==='ears'?'seedpods':'firefly',true);
  return {...life,pet};
}

// Use the actual first moments and earned juveniles where available. Neither
// alternate futures nor adult forms replace the story's farewell.
function paths(stories) {
  return lines.map(([name,first,babyNote,earsNote,wingsNote])=>{
    const story = stories.find(pages=>pages[0].view.life.name===name);
    const family = families.find(f=>f.id===name.toLowerCase());
    const baby = story?.[0].view.life ?? (name==='Rue' ? stories[0].at(-1).view.life : {
      name,pet:hatch('ears'),look:{shape:family.shape,hue:family.hue,habit:'curl'}
    });
    const earned = story?.find(page=>page.cue==='evolve').view.life;
    const routes = [first,first==='ears'?'wings':'ears'].map(branch=>{
      const young = earned?.pet.trait===branch ? earned : grow(baby,branch);
      return [baby,young,grow(young,branch)];
    });
    return {name,family,routes,notes:{hatchling:babyNote,ears:earsNote,wings:wingsNote}};
  });
}

export function mountAlbum(stories) {
  const $ = id => document.getElementById(id);
  const album = paths(stories);
  const plate = $('plate');
  let alternate = false, position = 0, path = 0;

  function inspect() {
    const entry = album[Math.floor(position/3)];
    const life = entry.routes[path][position%3];
    const {pet} = life;
    const {family,title} = formFor(life.look,pet);
    plate.style.setProperty('--ink',family.ink);
    $('plate-line').textContent = `${life.name} · ${pet.stage}${pet.trait?' · '+pet.trait:''}`;
    const art = portrait(life);
    // The room needs a fixed floor; broad wings look better centred in the viewer.
    art.querySelectorAll('image').forEach(image=>image.setAttribute('preserveAspectRatio','xMidYMid meet'));
    $('plate-art').replaceChildren(art);
    $('plate-title').textContent = title;
    $('plate-note').textContent = entry.notes[pet.trait ?? 'hatchling'];
    $('branch').textContent = pet.trait ? 'See '+(pet.trait==='ears'?'wings':'ears') : 'Grow up';
  }
  function step(by) {
    const total = album.length*3;
    position = (position+total+by)%total;
    inspect();
  }
  $('earlier').onclick = ()=>step(-1);
  $('later').onclick = ()=>step(1);
  $('branch').onclick = ()=>{
    if (position%3===0) return step(1);
    path = 1-path;
    inspect();
  };
  $('dismiss').onclick = ()=>plate.close();
  plate.onkeydown = e=>{
    if (e.key==='ArrowRight') step(1);
    if (e.key==='ArrowLeft') step(-1);
  };

  function render() {
    $('alternate').setAttribute('aria-pressed',String(alternate));
    $('forms').replaceChildren();
    album.forEach(({name,family,routes},i)=>{
      const row = document.createElement('section');
      row.style.setProperty('--ink',family.ink);
      const title = document.createElement('h3');
      title.textContent = name;
      title.dataset.number = String(i+1).padStart(2,'0');
      row.append(title);
      routes[Number(alternate)].forEach((life,j)=>{
        const button = document.createElement('button');
        const art = portrait(life);
        button.setAttribute('aria-label',art.getAttribute('aria-label'));
        button.setAttribute('aria-haspopup','dialog');
        button.append(art,['Hatchling','Juvenile','Adult'][j]);
        button.onclick = ()=>{
          position = i*3+j;
          path = Number(alternate);
          inspect();
          plate.showModal();
        };
        row.append(button);
      });
      $('forms').append(row);
    });
  }
  $('alternate').onclick = ()=>{alternate = !alternate; render();};
  render();
}
