import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures/pet.mjs';
import {select} from '../games/pk-pet-session.js';
import {beforeReveal, resultText, garden} from '../pk-pet/presentation.js';

test('one garden across lives, without showing the pending hit in the before scene', () => {
  const bouts = [
    {lifeId:'a',draws:[{rev:1,activity:'seedpods',hit:true},{rev:2,activity:'firefly',hit:false}]},
    {lifeId:'b',draws:[{rev:3,activity:'seedpods',hit:false},{rev:5,activity:'firefly',hit:true}]}
  ];
  const copy = structuredClone(bouts);
  assert.deepEqual(garden(bouts,1),{flowers:0,lights:0});
  assert.deepEqual(garden(bouts,5),{flowers:1,lights:0});
  assert.deepEqual(garden(bouts),{flowers:1,lights:1});
  assert.deepEqual(bouts,copy);
});

// Stop just before the fixture's final ack, even if the bout has closed.
function pending(label) {
  const {save,now} = fixture(label);
  const draw = save.bouts.at(-1).draws.at(-1);
  return select({...save, rev:draw.rev, pending:draw.id},now);
}

test('pre-reveal shows only the pre-draw companion, even on reload into an ending', () => {
  for (const label of ['firstFind','ears','wings','adult','departed','transcendent']) {
    const view = pending(label);
    const original = structuredClone(view);
    const before = beforeReveal(view);
    const {pendingDraw:draw} = view;
    assert.deepEqual(before.life.pet, draw.before);
    assert.equal(before.life.endedAt,null);
    assert.equal(before.life.milestones.some(m=>m.drawId===draw.id),false);
    assert.equal(before.memories.some(m=>m.rev===draw.rev),false);
    assert.equal(before.detailCount,Math.floor(draw.before.draws/10));
    if (label==='firstFind') assert.equal(before.hint,null);
    if (label==='departed') assert.deepEqual(before.memories.map(m=>m.kind),['husk']);
    assert.equal(before.canTrain,false);
    assert.deepEqual(view,original);
  }
});

test('result text explains resets, first finds, details and endings', () => {
  assert.match(resultText(pending('firstFind')), /husk/i);
  assert.match(resultText(pending('ears')), /16.*juvenile.*10/i);
  assert.match(resultText(pending('adult')), /16.*adult.*10/i);
  assert.match(resultText(pending('departed')), /0.*detail.*blanket/i);
  assert.match(resultText(pending('transcendent')), /16.*transcend.*star/i);
});
