import {names,start,pick,gems} from '../games/vault.js';
import {tailAtLeast} from '../core/stats.js';
const $ = id => document.getElementById(id);
const sides = [$('left'),$('right')];
const colors = ['#bdeaff','#5bf1ac','#ff647d','#cd93ff','#ffd665','#ff93de'];
const prefix='pkgames.vault.1.';
const records=[];
function warn(){ $('storage').textContent='Storage limited · export before leaving'; }
try {
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    try {
      const r=JSON.parse(localStorage.getItem(key));
      if(r.version==='vault-1' && !('scene' in r) && ['arcade','pilot'].includes(r.mode) && Array.isArray(r.turns) && r.turns.every(t=>t && names.includes(t.gem))) records.push(r);
    } catch { warn(); }
  }
} catch { warn(); }
let mode='arcade', run, locked=false, ready=performance.now(), audio, sound=false;
function select(m){
  mode=m;
  for(const id of ['pilot','arcade']) $(id).setAttribute('aria-pressed',id===mode);
  $('hint').textContent=m==='pilot'?'Random reveal timing: now or at the end.':'Choose a chest. Each hit reveals a gem.';
  ready=performance.now();
}
$('pilot').onclick=()=>select('pilot');
$('arcade').onclick=()=>select('arcade');
$('sound').onclick=()=>{
  sound=!sound;
  $('sound').textContent=sound?'Sound on':'Sound off';
};
function ring(hit){
  if(!sound || !window.AudioContext)return;
  try {
    audio ??= new AudioContext();
    const o=audio.createOscillator(), g=audio.createGain(), now=audio.currentTime;
    o.frequency.value=hit?660:165;
    g.gain.setValueAtTime(.09,now);
    g.gain.exponentialRampToValueAtTime(.0001,now+.45);
    o.connect(g).connect(audio.destination);o.start();o.stop(now+.5);
  } catch {sound=false;$('sound').textContent='Sound unavailable'}
}
function drawCollection(){
  const totals=names.map(()=>0);
  for(const r of records) gems(r).forEach((v,i)=>totals[i]+=v);
  $('collection').replaceChildren(...names.map((name,i)=>{
    const slot=document.createElement('div');
    slot.style.setProperty('--gem',colors[i]);
    slot.innerHTML=`<b></b>${name}<strong>${totals[i]}</strong>`;
    return slot;
  }));
}
function finish(){
  const n=run.turns.filter(t=>t.hit).length;
  const pct=100*tailAtLeast(Array(40).fill(.5),n);
  $('play').hidden=true;
  $('result').hidden=false;
  document.querySelector('h2').textContent=`${n} / 40 hits · ${n*2.5}%`;
  $('stats').textContent=`${mode} · ${run.timing} reveal. Chance averages 20 hits. The probability of ${n} or more in one fair run is ${Number(pct.toPrecision(4))}%. Repeated attempts make high scores more likely.`;
  $('haul').textContent=gems(run).map((v,i)=>v?`${names[i]} × ${v}`:'').filter(Boolean).join(' · ') || 'No gems this run';
  drawCollection();
  $('export').disabled=false;
  $('again').focus();
}
function choose(side){
  if(locked || $('play').hidden)return;
  locked=true;
  const ms=Math.round(performance.now()-ready);
  if(!run){
    run=start(mode);records.push(run);
    $('export').disabled=true;
    for(const id of ['pilot','arcade']) $(id).disabled=true;
    $('hint').textContent=run.timing==='delayed'?'Gems revealed after chamber 40.':'Gems revealed on each hit.';
  }
  const t=pick(run,side,ms);
  try {localStorage.setItem(prefix+run.id,JSON.stringify(run))} catch {warn()}
  const count=run.turns.length;
  document.querySelector('progress').value=count;
  const reveal=run.timing==='immediate';
  const feedback=$('feedback');
  const label = ['Left','Right'];
  const outcome = !t.hit ? 'Miss' : reveal ? `✦ ${t.gem}` : 'Hit · gem sealed';
  feedback.textContent=`Picked ${label[t.choice]} · Draw ${label[t.target]} · ${outcome}`;
  feedback.style.color=t.hit && reveal?colors[names.indexOf(t.gem)]:'';
  sides[t.target].className='win';
  if(!t.hit)sides[side].className='miss';
  if(reveal)drawCollection();
  ring(t.hit);
  setTimeout(()=>{
    sides.forEach(b=>b.className='');
    if(count===40)return finish();
    $('progress').textContent=`Chamber ${String(count+1).padStart(2,'0')} / 40`;
    locked=false;ready=performance.now();
  },800);
}
sides.forEach((b,i)=>b.onclick=()=>choose(i));
window.addEventListener('keydown',e=>{
  if(e.altKey || e.ctrlKey || e.metaKey || e.repeat)return;
  const i=['a','d'].indexOf(e.key.toLowerCase());
  if(i>=0)choose(i);
});
$('again').onclick=()=>{
  run=null;locked=false;
  $('play').hidden=false;$('result').hidden=true;
  for(const id of ['pilot','arcade']) $(id).disabled=false;
  $('progress').textContent='Chamber 01 / 40';
  document.querySelector('progress').value=0;
  $('feedback').textContent='Tap or press A / D';$('feedback').style.color='';
  select(mode);
};
$('export').disabled=!records.length;
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}));
  a.download='vault-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
drawCollection();
$('play').inert=false;
