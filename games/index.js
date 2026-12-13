// pkgames · every game, by id, so a log is checked against its own game.
import { game as tictactoe } from "./tictactoe.js";

export const GAMES = Object.freeze({ [tictactoe.id]: tictactoe });

export const gameForLog = (data) => (data && GAMES[data.game]) || null;
