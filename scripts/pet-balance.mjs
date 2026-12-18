// Run with node scripts/pet-balance.mjs. Deterministic simulation only.
import {advance, dailyLimit, hatch, threshold} from '../games/pk-pet.js';

const lives = 10000;
function simulate(goal) {
  let seed = 20261215;
  function fairHit() {
    // xorshift32, independent of the arcade's Web Crypto draws
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return seed < 0;
  }
  const first = [], lifetime = [], ascended = [];
  let evolved = 0, earlyLoss = 0, earlyWin = 0;
  for (let i = 0; i < lives; i++) {
    let pet = hatch('ears', goal);
    while (!pet.ending) {
      const before = pet.stage;
      // Activity changes the form only.
      pet = advance(pet, 'seedpods', fairHit());
      if (before === 'hatchling' && (pet.stage !== before || pet.ending)) {
        first.push(pet.draws);
        if (pet.stage === 'juvenile') {
          evolved++;
          if (pet.draws <= dailyLimit) earlyWin++;
        } else if (pet.draws <= dailyLimit) earlyLoss++;
      }
    }
    lifetime.push(pet.draws);
    if (pet.ending === 'transcendent') ascended.push(pet.draws);
  }
  const rate = count => (100 * count / lives).toFixed(2) + '%';
  function summary(samples) {
    samples.sort((a,b) => a-b);
    const mean = samples.reduce((a,b) => a+b, 0) / samples.length;
    const day = p => Math.ceil(samples[Math.ceil(samples.length * p)-1] / dailyLimit);
    return {meanDraws: mean.toFixed(1), medianDay: day(.5), p90Day: day(.9)};
  }
  return {goal, lives, firstEvolution: rate(evolved), transcendence: rate(ascended.length),
    firstDayEvolution: rate(earlyWin), firstDayDeparture: rate(earlyLoss),
    firstStage: summary(first), lifetime: summary(lifetime), successfulLife: summary(ascended)};
}
for (const goal of [20, threshold]) console.log(simulate(goal));
