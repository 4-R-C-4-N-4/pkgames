import {tailAtLeast} from '../core/stats.js';
const byte=()=>crypto.getRandomValues(new Uint8Array(1))[0];
export const frames={feed:'Feed Pip. Which door brings dinner?',predict:'Predict the door that will hold fruit.',influence:'Try to pull the fruit to your door.'};
export function expedition(random=byte){
  let n;
  do {n=random()} while(n===255);
  return {version:'temple-1',id:crypto.randomUUID(),started:Date.now(),frame:Object.keys(frames)[n%3],turns:[]};
}
export function step(run,choice,ms,random=byte){
  if(![0,1].includes(choice)||run.turns.length>=12)throw new RangeError('Invalid door');
  const t={choice,ms};
  run.turns.push(t);
  t.target=random()&1;
  t.hit=t.choice===t.target;
  t.fruit=run.turns.length%4===0?3:1;
  return t;
}
export function score(run){
  const wins=run.turns.filter(t=>t.hit);
  return {hits:wins.length,fruit:wins.reduce((s,t)=>s+t.fruit,0),
    p:tailAtLeast(run.turns.map(()=>.5),wins.length)};
}
