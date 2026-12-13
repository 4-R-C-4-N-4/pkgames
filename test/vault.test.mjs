test('delayed loot stays hidden through 39 and stops at 40',()=>{
  const r=start('pilot',()=>1);
  for(let i=0;i<39;i++) pick(r,0,12,()=>0);
  assert.equal(gems(r)[0],0);
  pick(r,0,12,()=>0);
  assert.equal(gems(r)[0],40);
  assert.throws(()=>pick(r,1,0));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {pick, start, gems} from '../games/vault.js';

test('choice precedes draws, rejection is unbiased and a miss still records loot',()=>{
  const r=start('arcade');
  const words=[1,4294967295,999];
  pick(r,0,23,()=>{assert.equal(r.turns[0].choice,0);return words.shift()});
  assert.deepEqual(r.turns[0],{choice:0,ms:23,target:1,ticket:999,gem:'Singularity',hit:false});
  assert.deepEqual(gems(r),[0,0,0,0,0,0]);
});
