import {expedition,frames,score,step} from '../games/temple.js';
const $=id=>document.getElementById(id);
const doors=[$('left'),$('right')];
const side=['left','right'];
const key='pkgames.temple.1';
function resume(){
  try{
    const r=JSON.parse(localStorage.getItem(key));
    if(r?.version==='temple-1' && Object.hasOwn(frames,r.frame) && Array.isArray(r.turns) && r.turns.length<=12 &&
      r.turns.every((t,i)=>[0,1].includes(t.choice)&&[0,1].includes(t.target)&&t.hit===(t.choice===t.target)&&t.fruit===((i+1)%4?1:3)))return r;
  }catch{ /* storage is optional */ }
  return expedition();
}
let run=resume(), ready;
function store(){
  try{localStorage.setItem(key,JSON.stringify(run))}
  catch{$('key').textContent='Storage unavailable. Export your route before leaving.'}
}
function paint(){
  const n=run.turns.length, done=n===12;
  const {hits,fruit,p}=score(run);
  $('room').textContent=String(Math.min(12,n+1)).padStart(2,'0');
  $('prompt').textContent=frames[run.frame];
  $('fruit').textContent=fruit;
  $('jungle').className=n%4===3?'gold':'';
  doors.forEach(b=>{b.disabled=done;b.className=''});
  $('map').replaceChildren(...Array.from({length:12},(_,i)=>{
    const li=document.createElement('li');
    const t=run.turns[i];
    li.textContent=t?`${t.choice?'→':'←'} ${t.hit?'+'+t.fruit:'×'}`:String(i+1);
    if(t){
      li.className=t.hit?'hit':'miss';
      li.title=`${i+1}: picked ${side[t.choice]}, fruit ${side[t.target]}`;
      li.setAttribute('aria-label',li.title);
    }
    return li;
  }));
  $('results').hidden=!done;
  if(done){
    document.querySelector('h2').textContent=`Pip brought home ${fruit} bananas!`;
    $('odds').textContent=`${hits}/12 hits · Chance of at least this many in a single fair trek: ${Number((p*100).toPrecision(4))}%.`;
    $('again').focus({preventScroll:true});
  }
  $('save').disabled=n===0;
  ready=performance.now();
}
function choose(i){
  if(doors[i].disabled)return;
  const t=step(run,i,Math.round(performance.now()-ready));
  store();
  doors.forEach(b=>b.disabled=true);
  doors[t.target].className='winner';
  if(!t.hit)doors[i].className='wrong';
  $('jungle').style.setProperty('--dx',i?'103%':'-103%');
  $('jungle').classList.add('moving');
  $('status').textContent=`Picked: ${side[i]} · Fruit: ${side[t.target]} · ${t.hit?'+'+t.fruit:'Miss'}`;
  setTimeout(paint,760);
}
doors.forEach((b,i)=>b.onclick=()=>choose(i));
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
  const side=['a','d'].indexOf(e.key.toLowerCase());
  if(side!==-1)choose(side);
});
$('again').onclick=()=>{
  run=expedition();store();paint();
  $('status').textContent='Pick a door or press A / D.';
  doors[0].focus();
};
$('save').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(run)],{type:'application/json'}));
  a.download='temple-route.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
paint();$('doors').inert=false;
