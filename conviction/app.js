import {
  start, bank, risk, remaining, treasure, accuracyByConfidence, allowedMax,
  simulateShadowRuns, histogram, exactHistogram, matchedShadow,
  SLOTS, TURNS, TOKENS, MAX_CONFIDENCE,
} from '../games/conviction.js';
import {tailAtLeast} from '../core/stats.js';
const $ = id => document.getElementById(id);
const confBtns = [...document.querySelectorAll('#confidence button')];
const chestBtns = [...document.querySelectorAll('.grid button')];
const prefix='pkgames.conviction.1.';
const records=[];
function warn(){ $('storage').textContent='Storage limited · export before leaving'; }
try {
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
    try {
      const r=JSON.parse(localStorage.getItem(key));
      if(r.version==='conviction-1' && Array.isArray(r.turns)) records.push(r);
    } catch { warn(); }
  }
} catch { warn(); }
let run=start(), locked=false, ready=performance.now(), saved=false, confidence=null, inGrid=false;

function setConfidence(c){
  if(locked || inGrid || $('play').hidden)return;
  const max=allowedMax(run);
  if(c>max)return;
  confidence=c;
  confBtns.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.c)===c));
  $('bank').disabled=false;
  $('riskBtn').disabled=false;
  $('prize').textContent=`+${2*c}`;
  $('feedback').textContent=`Both spend ${c} token${c===1?'':'s'}. `+(c>1?'Bank still pays just 1.':'Choose Bank or Risk.');
}
function refreshTokens(){
  const left=remaining(run);
  const max=allowedMax(run);
  $('score').textContent=treasure(run);
  $('tokens').textContent=`Tokens left: ${left} · Max allowed this turn: ${max}`;
  confBtns.forEach(b=>b.disabled = locked || Number(b.dataset.c)>max);
}
function resetAction(){
  confidence=null;inGrid=false;
  $('back').hidden=true;
  $('guide').textContent='More tokens raise the prize, not your odds.';
  $('prize').textContent='+2 to +8';
  confBtns.forEach(b=>b.setAttribute('aria-pressed','false'));
  $('bank').disabled=true;$('riskBtn').disabled=true;
  document.querySelector('.grid').classList.remove('show');
  chestBtns.forEach(b=>{b.className='';b.disabled=false;});
  refreshTokens();
}
function record(t){
  if(!saved){saved=true;records.push(run);$('export').disabled=true;}
  try {localStorage.setItem(prefix+run.id,JSON.stringify(run))} catch {warn()}
  const count=run.turns.length;
  document.querySelector('progress').value=count;
  refreshTokens();
  if(count===TURNS)return finish();
  locked=false;
  resetAction();
  $('progress').textContent=`Turn ${String(count+1).padStart(2,'0')} / ${TURNS}`;
  ready=performance.now();
}
function doBank(){
  if(locked || inGrid || !confidence || $('play').hidden)return;
  locked=true;
  const ms=Math.round(performance.now()-ready);
  const t=bank(run,confidence,ms);
  $('feedback').textContent=`Banked +${t.reward} treasure · spent ${confidence} token${confidence===1?'':'s'}`;
  setTimeout(()=>record(t),650);
}
function doRisk(){
  if(locked || inGrid || !confidence || $('play').hidden)return;
  inGrid=true;
  confBtns.forEach(b=>b.disabled=true);
  $('riskBtn').disabled=$('bank').disabled=true;
  $('back').hidden=false;
  $('guide').textContent=`3 · Pick one chest for a chance at +${confidence*2}`;
  document.querySelector('.grid').classList.add('show');
  $('feedback').textContent='One winner. Three empty chests.';
  chestBtns[0].focus();
}
function goBack(){
  if(locked || !inGrid)return;
  const stake=confidence;
  resetAction();setConfidence(stake);
  $('riskBtn').focus();
}
$('back').onclick=goBack;
function pickChest(i){
  if(locked || !inGrid)return;
  locked=true;
  const ms=Math.round(performance.now()-ready);
  const t=risk(run,confidence,i,ms);
  const outcome=t.hit?`Hit! +${t.reward} treasure`:'Missed · no treasure';
  $('feedback').textContent=`Picked chest ${i+1} · Winner ${t.location+1} · ${outcome}`;
  chestBtns[t.location].classList.add('win');
  if(!t.hit)chestBtns[i].classList.add('miss');
  chestBtns.forEach(b=>b.disabled=true);
  setTimeout(()=>record(t),800);
}
function drawHistogram(risks,hits){
  if(risks===0){
    $('histogram').replaceChildren();
    $('shadowNote').textContent='No risk turns this run — every stake was banked, so there is no hit-count distribution to compare.';
    return;
  }
  const runs=simulateShadowRuns(500,undefined,risks);
  const h=histogram(runs,risks);
  const exact=exactHistogram(500,risks);
  const max=Math.max(...h,...exact,1);
  $('histogram').replaceChildren(...h.map((v,i)=>{
    const bar=document.createElement('div');
    bar.className=i===hits?'bar mine':'bar';
    bar.dataset.hits=i;
    bar.style.height='100%';
    bar.title=`${i} hits: ${v} shadow runs, ${exact[i].toFixed(1)} expected`;
    const obs=document.createElement('div');
    obs.className='observed';
    obs.style.height=`${100*v/max}%`;
    const exp=document.createElement('div');
    exp.className='expected';
    exp.style.bottom=`${100*exact[i]/max}%`;
    bar.append(obs,exp);
    return bar;
  }));
  $('shadowNote').textContent=`${h[hits]} of 500 simulations got exactly ${hits} hits in ${risks} tries. Your hit count is highlighted. Taller bars mean more runs. Blue marks show the expected counts at 25% odds.`;
}
function finish(){
  const risks=run.turns.filter(t=>t.action==='risk');
  const n=risks.filter(t=>t.hit).length;
  const pct=risks.length?100*tailAtLeast(risks.map(()=>1/SLOTS),n):0;
  $('play').hidden=true;
  $('result').hidden=false;
  document.querySelector('h2').textContent=`${treasure(run)} treasure · ${n}/${risks.length} risk hits`;
  $('stats').textContent=risks.length
    ? `Chance averages ${(risks.length/SLOTS).toFixed(1)} hits over ${risks.length} risk turns. For a fixed number of independent picks, the chance of at least ${n} hits is ${Number(pct.toPrecision(4))}%.`
    : 'No risk turns this run — every stake was banked.';
  const acc=accuracyByConfidence(run);
  $('acc').replaceChildren(...Array.from({length:MAX_CONFIDENCE},(_,i)=>i+1).map(c=>{
    const row=document.createElement('div');
    const a=acc[c];
    const p=a.turns?Math.round(1000*a.hits/a.turns)/10:0;
    row.innerHTML=`<span>Confidence ${c}</span><span>${a.turns?`${a.hits}/${a.turns} · ${p}%`:"No picks"}</span>`;
    return row;
  }));
  $('haul').textContent=`Banked ${run.turns.filter(t=>t.action==='bank').length} turns · Risked ${risks.length} turns`;
  const shadow=matchedShadow(run);
  $('shadowRun').textContent=`Your shadow used the same stakes and actions with fresh random picks and draws: ${shadow.treasure} treasure · ${shadow.hits}/${shadow.risks} risk hits`;
  drawHistogram(risks.length,n);
  $('export').disabled=false;
  $('again').focus();
}
confBtns.forEach(b=>b.onclick=()=>setConfidence(Number(b.dataset.c)));
$('bank').onclick=doBank;
$('riskBtn').onclick=doRisk;
chestBtns.forEach(b=>b.onclick=()=>pickChest(Number(b.dataset.i)));
window.addEventListener('keydown',e=>{
  if(e.altKey || e.ctrlKey || e.metaKey || e.repeat)return;
  const key=e.key.toLowerCase();
  if(['1','2','3','4'].includes(key)){
    if(inGrid) pickChest(Number(key)-1);
    else setConfidence(Number(key));
    return;
  }
  if(key==='escape')goBack();
  if(key==='b')doBank();
  if(key==='r')doRisk();
});
$('again').onclick=()=>{
  run=start();locked=false;saved=false;
  $('play').hidden=false;$('result').hidden=true;
  $('progress').textContent=`Turn 01 / ${TURNS}`;
  document.querySelector('progress').value=0;
  $('feedback').textContent='Choose tokens, then Bank or Risk';
  resetAction();
  ready=performance.now();
};
$('export').disabled=!records.length;
$('export').onclick=()=>{
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([JSON.stringify(records)],{type:'application/json'}));
  a.download='conviction-history.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
};
refreshTokens();
$('play').inert=false;
