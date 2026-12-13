// pkgames core · how a run compares with chance.
// tailAtLeast, normalTail, oneIn and fmtP are as in precog.

// P(X >= k) where X is the number of successes in independent trials with
// success chances ps (a Poisson-binomial). Exact, by dynamic programming.
export function tailAtLeast(ps, k) {
  if (k <= 0) return 1;
  if (k > ps.length) return 0;
  let dist = [1];
  for (const p of ps) {
    const next = new Array(dist.length + 1).fill(0);
    for (let j = 0; j < dist.length; j++) {
      next[j] += dist[j] * (1 - p);
      next[j + 1] += dist[j] * p;
    }
    dist = next;
  }
  let t = 0;
  for (let j = k; j < dist.length; j++) t += dist[j];
  return Math.min(1, Math.max(0, t));
}

// Upper tail of the standard normal, P(Z >= z).
export function normalTail(z) {
  // erfc by the Numerical Recipes rational approximation (|error| < 1.2e-7).
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.5 * x);
  const erfc = t * Math.exp(-x * x - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
    t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
  return z >= 0 ? erfc / 2 : 1 - erfc / 2;
}

// turns: [{ k, hit }] for every resolved turn, k legal moves.
// games: [{ result, odds }] for every finished game, odds = chance of each
// result from that game's start.
//
// Each turn is a hit with chance 1/k, and a hit scores log2(k) bits. The run
// is compared with what chance gives for the very turns played.
export function summarize(turns, games = []) {
  const ps = turns.map((t) => 1 / t.k);
  const hits = turns.filter((t) => t.hit).length;
  const expected = ps.reduce((a, b) => a + b, 0);
  const hv = ps.reduce((a, p) => a + p * (1 - p), 0);
  let bits = 0, mean = 0, variance = 0;
  for (const t of turns) {
    const b = Math.log2(t.k), p = 1 / t.k;
    if (t.hit) bits += b;
    mean += p * b;
    variance += p * (1 - p) * b * b;
  }
  const z = variance > 0 ? (bits - mean) / Math.sqrt(variance) : 0;
  const scored = games.filter((g) => g.odds); // a game too large to play out has no odds
  const wins = games.filter((g) => g.result === "win").length;
  const wps = scored.map((g) => g.odds.win);
  const expWins = wps.reduce((a, b) => a + b, 0);
  return {
    turns: turns.length,
    hits: { hits, expected, z: hv > 0 ? (hits - expected) / Math.sqrt(hv) : 0, p: tailAtLeast(ps, hits) },
    bits: { total: bits, expected: mean, sd: Math.sqrt(variance), z, p: turns.length ? normalTail(z) : 1 },
    games: {
      played: games.length,
      wins, draws: games.filter((g) => g.result === "draw").length, losses: games.filter((g) => g.result === "loss").length,
      expectedWins: scored.length === games.length ? expWins : null,
      p: scored.length === games.length ? tailAtLeast(wps, wins) : null,
    },
  };
}

export function oneIn(p) {
  if (p >= 0.5) return "about what luck gives";
  const n = 1 / p;
  return "luck does this about 1 time in " + (n < 100 ? n.toFixed(1) : Math.round(n).toLocaleString("en-US"));
}

export function fmtP(p) {
  return p < 0.0001 ? p.toExponential(1) : p.toFixed(4);
}
