// Food only affects the arcade scene. Never consume randomness here.
export function bowls(turns) {
  return [0,10,20,30].map(start=>Math.min(5,
    turns.slice(start,start+10).filter(turn=>turn.hit).length));
}
