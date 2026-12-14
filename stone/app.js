import {pick,start,cabinet,accuracyByCondition,ARTIFACTS,SLOTS,CONDITIONS,TURNS} from '../games/stone.js';
import {tailAtLeast} from '../core/stats.js';
const $ = id => document.getElementById(id);
const slots = [...document.querySelectorAll('.grid button')];
const colors = ['#bdeaff','#5bf1ac','#ff647d','#cd93ff','#ffd665','#ff93de'];
const prefix='pkgames.stone.1.';
const records=[];
function warn(){ $('storage').textContent='Storage limited · export before leaving'; }
try {
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    try {
      const r=JSON.parse(localStorage.getItem(key));
      if(r.version==='stone-1' && Array.isArray(r.turns)) records.push(r);
    } catch { warn(); }
  }
} catch { warn(); }
let run=start(), locked=false, ready=performance.now(), saved=false;
function drawCabinet(){
  const totals=ARTIFACTS.map(()=>0);
  for(const r of records) cabinet(r).forEach((v,i)=>totals[i]+=v);
  $('cabinet').replaceChildren(...ARTIFACTS.map((name,i)=>{
    const slot=document.createElement('div');
    slot.style.setProperty('--gem',colors[i]);
    slot.innerHTML=`<b></b>${name}<strong>${totals[i]}</strong>`;
    return slot;
  }));
}
function showMarks(){
  const {condition,marked}=run.pending || {};
  $('condition').textContent = condition ? `Condition: ${condition}` : '';
  slots.forEach((b,i)=>{
    const m=b.querySelector('.mark');
    m.className='mark';
    m.textContent='';
    if(marked===i && condition!=='hidden'){
      m.textContent=condition==='coveted'?'✦ Coveted':'Ordinary';
      m.classList.add(condition);
    }
  });
}
function finish(){
  const n=run.turns.filter(t=>t.hit).length;
  const pct=100*tailAtLeast(Array(TURNS).fill(1/SLOTS),n);
  $('play').hidden=true;
  $('result').hidden=false;
  document.querySelector('h2').textContent=`${n} / ${TURNS} hits · ${Math.round(1000*n/TURNS)/10}%`;
  $('stats').textContent=`Chance averages ${TURNS/SLOTS} hits across ${TURNS} vaults. The probability of ${n} or more by chance alone is ${Number(pct.toPrecision(4))}%.`;
  const acc=accuracyByCondition(run);
  $('acc').replaceChildren(...CONDITIONS.map(c=>{
    const row=document.createElement('div');
    const a=acc[c];
    const p=a.turns?Math.round(1000*a.hits/a.turns)/10:0;
    row.innerHTML=`<span>${c}</span><span>${a.hits}/${a.turns} · ${p}%</span>`;
    return row;
  }));
  $('haul').textContent=cabinet(run).map((v,i)=>v?`${ARTIFACTS[i]} × ${v}`:'').filter(Boolean).join(' · ') || 'No artifacts this run';
  drawCabinet();
  $('export').disabled=false;
  $('again').focus();
}
function choose(i){
  if(locked || $('play').hidden)return;
  locked=true;
  const ms=Math.round(performance.now()-ready);
  if(!saved){
    saved=true;records.push(run);
    $('export').disabled=true;
  }
  const t=pick(run,i,ms);
  try {localStorage.setItem(prefix+run.id,JSON.stringify(run))} catch {warn()}
  const count=run.turns.length;
  document.querySelector('progress').value=count;
  const feedback=$('feedback');
  const outcome = !t.hit ? 'Missed' : `✦ ${t.artifact}`;
  feedback.textContent=`Picked urn ${i+1} · Real urn ${t.location+1} · ${outcome}`;
  feedback.style.color=t.hit?colors[ARTIFACTS.indexOf(t.artifact)]:'';
  slots[t.location].classList.add('win');
  if(!t.hit)slots[i].classList.add('miss');
  if(t.hit)drawCabinet();
  slots.forEach(b=>b.disabled=true);
  setTimeout(()=>{
    slots.forEach(b=>{ b.className=''; b.disabled=false; });
    if(count===TURNS)return finish();
    showMarks();
    $('progress').textContent=`Vault ${String(count+1).padStart(2,'0')} / ${TURNS}`;
    locked=false;ready=performance.now();
  },800);
}
slots.forEach(b=>b.onclick=()=>choose(Number(b.dataset.i)));
window.addEventListener('keydown',e=>{
  if(e.altKey || e.ctrlKey || e.metaKey || e.repeat)return;
  const i=['1','2','3','4'].indexOf(e.key);
  if(i>=0)choose(i);
});
$('again').onclick=()=>{
  run=start();locked=false;saved=false;
  $('play').hidden=false;$('result').hidden=true;
  $('progress').textContent=`Vault 01 / ${TURNS}`;
  document.querySelector('progress').value=0;
  $('feedback').textContent='Tap or press 1-4';$('feedback').style.color='';
  slots.forEach(b=>{ b.className=''; b.disabled=false; });
  showMarks();
  ready=performance.now();
};
$('export').disabled=!records.length;
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}));
  a.download='stone-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
drawCabinet();
showMarks();
$('play').inert=false;
