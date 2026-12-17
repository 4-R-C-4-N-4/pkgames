// The garden belongs to the shared room. Never write a second reward ledger.
export function garden(bouts, beforeRev = Infinity) {
  let flowers = 0, lights = 0;
  for (const bout of bouts) for (const draw of bout.draws) {
    if (!draw.hit || draw.rev >= beforeRev) continue;
    if (draw.activity === 'seedpods') flowers++;
    if (draw.activity === 'firefly') lights++;
  }
  return {flowers, lights};
}

// The saved snapshot is already final when the lights start to move. Keep
// its earned items, branch and ending out of both the artwork and the HUD.
export function beforeReveal(view) {
  const {life, pendingDraw:draw} = view;
  const pet = draw.before;
  return {
    ...view,
    life:{...life, pet, endedAt:null, milestones:life.milestones.filter(m => m.drawId !== draw.id)},
    memories:view.memories.filter(m => m.rev < draw.rev),
    detailCount:Math.floor(pet.draws / 10),
    hint:pet.trait ?? (pet.balance === 0 ? null : pet.balance > 0 ? 'ears' : 'wings')
  };
}

export function resultText({life, pendingDraw:draw, memories}) {
  const {before, after} = draw;
  const parts = [draw.hit ? '+1 energy.' : '−1 energy.'];
  if (before.stage !== after.stage) {
    parts.push(`${after.goal} reached · ${after.stage} · ${after.energy} energy.`);
  } else if (after.ending === 'transcendent') {
    parts.push(`${after.energy} reached · ${life.name} has transcended.`);
  } else if (after.ending) {
    parts.push(`At 0 energy, ${life.name} moves on.`);
  }
  if (life.milestones.some(m => m.drawId === draw.id && m.kind === 'detail')) {
    parts.push('A new star detail marks ten more draws.');
  }
  for (const item of memories.filter(m => m.rev === draw.rev)) {
    if (item.kind === 'husk' || item.kind === 'bead') {
      parts.push(`${life.name} kept a ${item.kind === 'husk' ? 'seedpod husk' : 'firefly bead'} for the shrine.`);
    } else {
      parts.push(`A ${item.kind === 'star' ? 'star shard' : item.kind} stays behind.`);
    }
  }
  return parts.join(' ');
}

export function greeting({life, careDays, remaining, memories}) {
  const {name, look, pet, care} = life;
  if (pet.ending === 'departed') {
    return `${name} has moved on. The ${look.favorite} is still here, right where they left it.`;
  }
  if (pet.ending === 'transcendent') return `${name} has become a light over the lake. Their star shard rests at the shrine.`;
  if (!remaining) return `${name} ${care.length ? 'has settled in for a nap' : 'is resting'}. Training starts again at local midnight.`;
  if (careDays >= 5) return look.habit === 'hop'
    ? `Two hops, then a pause. ${name} nudges the ${look.favorite} your way. Your turn.`
    : `${name} curls around the ${look.favorite} and leaves a little room for you.`;
  if (careDays >= 3) return `${name} brought their ${look.favorite} to show you.`;
  if (careDays >= 2) return `${name} recognizes your footsteps and comes to meet you.`;
  if (careDays) return `${name} edges closer to your hand.`;
  const past = memories.findLast(m => m.lifeId !== life.id);
  if (past && !pet.draws) return `${name} sniffs the keepsakes at the shrine. A new friendship starts here.`;
  return {
    shy:`${name} peeks out, waiting for you to make the first move.`,
    curious:`${name} leans in to inspect your fingertips.`,
    excitable:`${name} bounces twice at the sound of your steps.`,
    sleepy:`${name} stretches out, one eye still closed.`
  }[look.temperament];
}
