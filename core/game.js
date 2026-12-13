// pkgames core · what a game supplies, and its odds by chance.
//
// A game is a file in games/ that passes these to defineGame:
//
//   id, title          the id names the game's folder and goes in every seal
//   start()            the starting position
//   turn(pos)          "you", "opponent", or null when the game is over
//   moves(pos)         the legal moves for whoever's turn it is, as text, in
//                      a fixed order; the beacon's draw is an index into it
//   play(pos, move)    the position after a move
//   opponent(pos)      the other side's move, by a fixed rule with no
//                      randomness (a game with one player never asks)
//   result(pos)        null while the game goes on, else "win", "draw" or "loss"
//   describe(move)     a move in words
//   enumerable         true if every game can be played out to work out the
//                      odds; a large game says false and keeps per-move scores
//
// A position is plain text (it goes into the seal), with no "|".
//
// odds(pos) is the chance of each result from a position when your moves are
// picked uniformly from the legal moves and the opponent follows its rule,
// worked out exactly by playing out every game.

const RESULTS = ["win", "draw", "loss"];

export function defineGame(spec) {
  const need = ["start", "turn", "moves", "play", "opponent", "result", "describe"];
  if (!spec.id || /[|/]/.test(spec.id)) throw new Error("a game needs a plain id");
  for (const k of need) if (typeof spec[k] !== "function") throw new Error(`a game needs ${k}()`);

  const memo = new Map();
  function odds(pos) {
    if (!spec.enumerable) return null;
    if (memo.has(pos)) return memo.get(pos);
    let out;
    const r = spec.result(pos);
    if (r) {
      out = { win: 0, draw: 0, loss: 0, [r]: 1 };
    } else if (spec.turn(pos) === "you") {
      const ms = spec.moves(pos);
      out = { win: 0, draw: 0, loss: 0 };
      for (const m of ms) {
        const o = odds(spec.play(pos, m));
        for (const k of RESULTS) out[k] += o[k] / ms.length;
      }
    } else {
      out = odds(spec.play(pos, spec.opponent(pos)));
    }
    memo.set(pos, out);
    return out;
  }

  return Object.freeze({
    ...spec,
    odds,
    isMove: (pos, move) => spec.turn(pos) === "you" && spec.moves(pos).includes(String(move)),
  });
}
