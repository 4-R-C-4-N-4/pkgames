import test from 'node:test';
import assert from 'node:assert/strict';
import {bowls} from '../games/rescue.js';
test('ten turns per pup; extras cannot spill into the next bowl',()=>{
 const turns='1111111111000000111110101010100000000000'.split('').map(c=>({hit:c==='1'}));
 assert.deepEqual(bowls([]),[0,0,0,0]);
 assert.deepEqual(bowls(turns.slice(0,11)),[5,0,0,0]);
 assert.deepEqual(bowls(turns),[5,4,5,0]);
});
