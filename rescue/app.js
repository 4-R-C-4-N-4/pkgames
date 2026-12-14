const $ = id => document.getElementById(id);
const sides = [$('left'),$('right')];
const prefix='pkgames.rescue.1.';
const records=[];
function warn(){ $('storage').textContent='Storage limited · export before leaving'; }
try {
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix)||k.startsWith('pkgames.vault.1.'))){
    try {
      const r=JSON.parse(localStorage.getItem(key));
      const legacy=key.startsWith('pkgames.vault.1.') && r.version==='vault-1' && r.mode==='arcade' && r.scene==='rescue-1';
      if((legacy || (key.startsWith(prefix) && r.version==='rescue-1')) && Array.isArray(r.turns) && r.turns.every(t=>typeof t?.hit==='boolean')) records.push(r);
    } catch { warn(); }
  }
} catch { warn(); }
let run, locked=false, ready=performance.now(), audio, sound=false;
import {bowls} from '../games/rescue.js';
const pups=['Biscuit','Pepper','Mochi','Maple'];
function rescue(turn=null){
  const scene=$('rescue');
  scene.hidden=false;
  const turns=run?.turns || [];
  const index=Math.floor((turns.length-(turn?1:0))/10);
  const left=10-(turns.length-index*10);
  const food=bowls(turns)[index];
  scene.dataset.pup=index;
  scene.className=turn?(turn.hit?'yum':'oops'):'';
  scene.classList.toggle('safe',food===5);
  scene.style.setProperty('--from',turn?.choice?'126px':'-126px');
  $('mission').textContent=food===5?`${pups[index]} is full!`:left===0?'Out of time!':`Feed ${pups[index]}!`;
  $('ration').textContent=`Pup ${index+1}/4   ·   ${food}/5 meals   ·   ${left} picks left`;
  $('mood').textContent=food===5?'💖':turn?.hit?'❤️':'💧';
  [...$('food').children].forEach((c,i)=>c.style.opacity=Number(i<food));
}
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
function totals(){
  const complete=records.filter(r=>r.turns.length===40);
  const fed=complete.reduce((sum,r)=>sum+bowls(r.turns).filter(n=>n===5).length,0);
  $('total').textContent=`Full bowls: ${fed} across ${complete.length} completed runs`;
}
function finish(){
  const n=run.turns.filter(t=>t.hit).length;
  $('play').hidden=true;
  $('result').hidden=false;
  const food=bowls(run.turns);
  $('report').textContent=`${food.filter(n=>n===5).length} / 4 full bowls! `+
    pups.map((p,i)=>`${p} ${food[i]}/5`).join(' · ');
  document.querySelector('h2').textContent=`You fed ${food.filter(n=>n===5).length} of 4 pups`;
  $('stats').textContent=`${n} hits in 40 picks. Chance averages 20.`;
  totals();
  $('export').disabled=false;
  $('again').focus();
}
function choose(side){
  if(locked || $('play').hidden)return;
  locked=true;
  const ms=Math.round(performance.now()-ready);
  if(!run){
    run={version:'rescue-1',id:crypto.randomUUID(),started:Date.now(),turns:[]};
    records.push(run);
    $('export').disabled=true;
  }
  const target=crypto.getRandomValues(new Uint32Array(1))[0]&1;
  const t={choice:side,ms,target,hit:side===target};
  run.turns.push(t);
  try {localStorage.setItem(prefix+run.id,JSON.stringify(run))} catch {warn()}
  const count=run.turns.length;
  document.querySelector('progress').value=count;
  const feedback=$('feedback');
  const label = ['Left','Right'];
  const outcome=t.hit?'Meal found!':'Empty bowl';
  feedback.textContent=`Picked ${label[t.choice]} · Food: ${label[t.target]} · ${outcome}`;
  sides[t.target].className='win';
  if(!t.hit)sides[side].className='miss';
  sides.forEach(b=>b.disabled=true);
  rescue(t);
  ring(t.hit);
  setTimeout(()=>{
    sides.forEach(b=>{ b.className=''; b.disabled=false; });
    if(count===40)return finish();
    rescue();
    $('progress').textContent=`Pick ${String(count+1).padStart(2,'0')} / 40`;
    locked=false;ready=performance.now();
  },count%10===0?1100:800);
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
  $('progress').textContent='Pick 01 / 40';
  document.querySelector('progress').value=0;
  $('feedback').textContent='Tap or press A / D';$('feedback').style.color='';
  rescue();
};
$('export').disabled=!records.length;
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}));
  a.download='rescue-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
totals();
rescue();
$('play').inert=false;
