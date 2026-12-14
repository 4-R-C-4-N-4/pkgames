// pkgames · every game, by id, so a log is checked against its own game.
import { game as tictactoe } from "./tictactoe.js";
import { game as nim } from "./nim.js";
import { game as connect4 } from "./connect4.js";
import { game as mancala } from "./mancala.js";
import { game as hex } from "./hex.js";
import { game as reversi } from "./reversi.js";

export const GAMES = Object.freeze({
  [tictactoe.id]: tictactoe,
  [nim.id]: nim,
  [connect4.id]: connect4,
  [mancala.id]: mancala,
  [hex.id]: hex,
  [reversi.id]: reversi,
});

export const gameForLog = (data) => (data && GAMES[data.game]) || null;
