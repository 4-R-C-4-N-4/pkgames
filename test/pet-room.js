
import {renderScene} from '../pk-pet/scene.js';
import {mountAlbum} from './pet-album.js';

import {story} from './fixtures/pet-story.mjs';

const $ = selector => document.querySelector(selector);
const pets = document.querySelectorAll('header button');
const stories = Array.from(pets,b => story(b.textContent));
const jump = $('select');
stories[0].forEach(({title},i)=>jump.add(new Option(`${i+1}. ${title}`,i)));
let current = 0, index = 0;
function show(i) {
  index = i % stories[current].length;
  const {view,cue,title,text,action} = stories[current][index];
  renderScene($('#scene'),view,cue);
  $('#when').textContent = title;
  $('#story').textContent = text;
  $('#prev').disabled = !index;
  $('#next').textContent = action;
  jump.value = String(index);
}
pets.forEach((b,n)=>b.onclick=()=>{
  current = n;
  pets.forEach((button,j)=>button.setAttribute('aria-pressed',String(j===n)));
  show(index);
});
$('#next').onclick = ()=>show(index+1);
$('#prev').onclick = ()=>show(index-1);
jump.onchange = ()=>show(Number(jump.value));
show(0);

// Don't fetch a collection of spoilers until the visitor opens the album.
const album = $('#evolution');
album.addEventListener('toggle',()=>{
  if (album.open && !$('#forms').childElementCount) mountAlbum(stories);
});
function openAlbum() {
  if (location.hash !== '#evolution') return;
  album.open = true;
  requestAnimationFrame(()=>album.scrollIntoView());
}
window.addEventListener('hashchange',openAlbum);
openAlbum();
