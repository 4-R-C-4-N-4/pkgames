import {emptySave, select, apply} from '../../games/pk-pet-session.js';

// Two parallel histories, entirely in memory. Back and compare never reroll.
export function story(name) {
  const pip = name === 'Pip';
  const pages = [];
  let save = emptySave(), now, serial = 0, target;
  const deps = {
    id: () => `story-${++serial}`, bit: () => target,
    appearance: () => ({tieTrait:'ears', look:save.lives.length ?
      {shape:'round', hue:'mint', temperament:'curious', spot:'rug', habit:'curl', favorite:'bell'} :
      {shape:pip?'tufted':'round', hue:'plum',
      temperament:pip?'excitable':'shy', spot:'rug', habit:pip?'hop':'curl', favorite:pip?'bell':'blanket'}})
  };
  const send = (type, fields={}) => { save = apply(save,{type,...fields},now,deps); };
  function visit(day) {
    now = new Date(2026,11,day,day===16?9:18,15).getTime();
    send('visit');
  }
  function draw(hit) {
    target = hit ? 0 : 1;
    const v = select(save,now);
    if(!v.bout) send('begin',{rating:v.needsRating?'skip':null});
    send('draw',{boutId:save.bouts.at(-1).id,activity:pip?'firefly':'seedpods',input:pip?'tap':'pick',choice:0,ms:1500});
    send('ack',{drawId:save.pending});
  }
  function page(title,cue,text,action) {
    pages.push({title,cue,text,action,view:select(save,now)});
  }
  visit(1);
  send('hatch',{name});
  page('First evening','arrive',pip?'Pip is out of the egg and halfway across the clearing before the shell stops rocking.':'A small sound comes from the grass. Moth is watching you. When you look back, Moth goes very still.',`Pet ${name}`);
  send('care');
  page('First touch','care',pip?'Pip bumps your hand hard enough to surprise you both. Then backs up for another go.':'You hold out one finger. After a long minute, a little nose meets it.',pip?'Call a firefly':'Pick a seedpod');
  page('At the shore','anticipate',pip?'A spark flickers over the lake. For once, Pip is perfectly still.':'Two pods sway in the wind. Moth leans forward a fraction.',pip?'See where it lands':'Watch the pods');
  draw(false);
  page('First find','miss',pip?'The firefly lands on the other side. Pip brings back a glass bead, still warm from the stone.':'The other pod opens. Moth picks up the empty husk and carries it home.','Try again');
  draw(true);
  page('A little luck','hit',pip?'This time the light comes straight to you. Pip nearly knocks the bead off the shrine.':'Your pod opens. Moth squeaks, then looks around to see who made that noise.','Light the lantern');
  send('claim');
  page('Dusk','lantern',`${name} brings a lantern to the shore. The breeze smells of warm wax.`,'Come back tomorrow');
  visit(2); send('care');
  page('Second evening','arrive',pip?'You barely reach the clearing before Pip comes bouncing over.':'Yesterday you had to wait. Tonight Moth comes to meet you.','Visit on day three');
  visit(3); send('care');
  page('Third evening','care',pip?'Pip drops a bell into your hand. There’s a very particular way you’re supposed to ring it.':'Moth drags a blanket across the grass, then nudges one corner your way.','Stay for a while');
  visit(4); send('care'); visit(5); send('care');
  page('A familiar ritual','idle',pip?'Two hops, a pause, a little chime. You know when to clap now.':'Every evening, the same careful turn. Moth tucks the very last corner under one paw.','Let them sleep');
  page('Goodnight','sleep',pip?'You slip the bell away. A small paw reaches out for it, eyes still shut.':'Only the tip of a nose shows. The blanket rises and falls.','Return to the lake');
  visit(6);
  for(let i=0;i<5;i++) draw(true);
  page('Something stirs','anticipate',pip?'Two patches of light ripple under the fur on Pip’s back.':'Moth turns toward a sound too soft for you to hear.','Take one more turn');
  draw(true);
  page('A new shape','evolve',pip?'Wings! Pip tries a first, very short flight. The landing sounds like a bell.':'Two enormous ears unfold. Now you know how Moth always heard you coming.','Some evenings later');
  visit(15);
  for(let i=0;i<10;i++) draw(false);
  page('Farewell','departed',pip?'Pip has moved on. As you leave the clearing, the bell rings once.':'Moth has moved on. You start to fold the blanket, then leave it just as it is.','Come back to the clearing');
  visit(16);
  page('The following morning','idle',pip?'You catch yourself waiting for the second hop.':'For the first time in days, the only sound is water lapping against the stones.','Hatch a new egg');
  send('hatch',{name:'Rue'});
  page('A new arrival','arrive',pip?'Rue noses the bell. A small, familiar sound.':'Rue finds Moth’s blanket. There’s room underneath it for two.','Read again');
  return pages;
}
