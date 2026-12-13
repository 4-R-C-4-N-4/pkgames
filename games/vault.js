export const names = ['Quartz','Emerald','Ruby','Amethyst','Starstone','Singularity'];
const word = () => crypto.getRandomValues(new Uint32Array(1))[0];
export function start(mode, random=word) {
  return {version:'vault-1', id:crypto.randomUUID(), started:Date.now(), mode,
    timing:mode==='pilot' && (random() & 1) ? 'delayed' : 'immediate', turns:[]};
}
export function pick(run, choice, ms, random=word) {
  if (run.turns.length >= 40 || ![0,1].includes(choice)) throw new RangeError('Invalid turn');
  const t = {choice, ms};
  run.turns.push(t);
  t.target = random() & 1;
  let n;
  do { n = random(); } while (n >= 4294967000);
  t.ticket = n % 1000;
  t.gem = names[[600,850,950,990,999,1000].findIndex(end => t.ticket < end)];
  t.hit = choice === t.target;
  return t;
}
export function gems(run) {
  if (run.timing==='delayed' && run.turns.length<40) return names.map(()=>0);
  return names.map(name => run.turns.filter(t => t.hit && t.gem===name).length);
}
