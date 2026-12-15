// Pure lifecycle rules. The caller owns draws, daily allowance and persistence.
const start = 10;
export const threshold = 16;
export const dailyLimit = 15;

export function hatch(tieTrait, goal = threshold) {
  if (!['ears', 'wings'].includes(tieTrait) || !Number.isSafeInteger(goal) || goal <= start)
    throw new RangeError('Invalid hatch settings');
  return {tieTrait, goal, energy: start, stage: 'hatchling', trait: null,
    balance: 0, draws: 0, ending: null};
}

export function advance(pet, activity, hit) {
  if (pet.ending) throw new Error('Life has ended');
  if (!['seedpods', 'firefly', 'night-watch'].includes(activity) || typeof hit !== 'boolean')
    throw new TypeError('Expected a training activity and a hit or miss');

  const next = {...pet, energy: pet.energy + (hit ? 1 : -1), draws: pet.draws + 1};
  if (pet.stage === 'hatchling') next.balance += activity === 'firefly' ? -1 : 1;
  if (next.energy === 0) next.ending = 'departed';
  if (next.energy === pet.goal) {
    if (pet.stage === 'adult') next.ending = 'transcendent';
    else {
      next.energy = start;
      if (pet.stage === 'hatchling') {
        next.stage = 'juvenile';
        next.trait = next.balance === 0 ? pet.tieTrait : next.balance > 0 ? 'ears' : 'wings';
      } else next.stage = 'adult';
    }
  }
  return next;
}
