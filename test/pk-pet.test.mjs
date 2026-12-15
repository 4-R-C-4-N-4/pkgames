import test from 'node:test';
import assert from 'node:assert/strict';
import {advance, hatch} from '../games/pk-pet.js';

function play(pet, n, hit, activity = 'seedpods') {
  for (let i = 0; i < n; i++) pet = advance(pet, activity, hit);
  return pet;
}

test('three stages resolve exactly at the boundary and retain the first trait', () => {
  const egg = Object.freeze(hatch('wings'));
  const juvenile = play(egg, 6, true);
  assert.equal(egg.draws, 0);
  assert.equal(juvenile.stage, 'juvenile');
  assert.equal(juvenile.energy, 10);
  assert.equal(juvenile.trait, 'ears');
  const adult = play(juvenile, 6, true, 'firefly');
  assert.equal(adult.stage, 'adult');
  assert.equal(adult.trait, 'ears');
  const final = play(adult, 6, true);
  assert.equal(final.ending, 'transcendent');
  assert.equal(final.draws, 18);
  assert.throws(() => advance(final, 'seedpods', false), /ended/);
});

test('zero ends any stage without resetting energy', () => {
  for (const n of [0, 6, 12]) {
    const low = play(play(hatch('ears'), n, true), 9, false);
    assert.equal(low.ending, null);
    const gone = advance(low, 'firefly', false);
    assert.equal(gone.ending, 'departed');
    assert.equal(gone.energy, 0);
    assert.throws(() => advance(gone, 'firefly', true), /ended/);
  }
});

test('all activities count, including misses and the deciding draw', () => {
  for (const tie of ['ears', 'wings']) {
    const pet = play(hatch(tie), 3, true, 'night-watch');
    assert.equal(play(pet, 3, true, 'firefly').trait, tie);
  }
  const pet = play(hatch('ears'), 2, false, 'firefly');
  assert.equal(play(play(pet, 4, true), 4, true, 'firefly').trait, 'wings');
});

test('alternate balance and invalid inputs', () => {
  const pet = hatch('ears', 20);
  assert.equal(play(pet, 9, true).energy, 19);
  assert.equal(play(pet, 10, true).stage, 'juvenile');
  assert.throws(() => hatch('ears', 10), RangeError);
  assert.throws(() => advance(pet, 'visit', true), TypeError);
  assert.throws(() => advance(pet, 'seedpods', null), TypeError);
});
