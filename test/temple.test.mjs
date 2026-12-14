import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expedition,step,score} from '../games/temple.js';

test('uniform framing ignores 255, commitment before draw and missed gold is logged',()=>{
  const bytes=[255,2];
  const run=expedition(()=>bytes.shift());
  assert.equal(run.frame,'influence');
  assert.throws(()=>step(run,2,0));
  for(let i=0;i<12;i++) step(run,0,17,()=>{
    assert.equal(run.turns[i].choice,0);
    return i%2;
  });
  assert.throws(()=>step(run,1,0));
  assert.equal(run.turns[3].fruit,3);
  assert.equal(run.turns[3].hit,false);
  assert.equal(score(run).hits,6);
  assert.equal(score(run).fruit,6);
  const perfect=expedition(()=>0);
  for(let i=0;i<12;i++)step(perfect,1,5,()=>1);
  assert.deepEqual(score(perfect),{hits:12,fruit:18,p:1/4096});
});
