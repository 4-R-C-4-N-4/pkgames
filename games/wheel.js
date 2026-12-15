// pkgames take the wheel · one night drive, one deer, one beacon number.
//
// You drive at night for at least seven seconds. Then a deer steps into the
// road. The deer appears a little before a drand round that was chosen and
// sealed when the drive began, so the number that decides the swerve does not
// exist yet while the deer is in your headlights. That window is the PK window.
//
// The round's randomness is turned into a number from 000 to 999 by the same
// unbiased draw the boards use. The wheel takes itself only on 000, a 1 in
// 1000 event. Every other number is a collision. Lower is closer, so each
// encounter also reports how rare a number that low or lower is.
//
// Nothing here touches the page, so the whole rule can be tested and an
// exported log can be checked offline.

import { drawIndex, DRAW_RULE } from "../core/draw.js";
import { seal as makeSeal, checkSeal, SEAL_FORMAT } from "../core/commit.js";
import { tailAtLeast, normalTail } from "../core/stats.js";

export const ID = "wheel";
export const TITLE = "Take the Wheel";
export const LOG_FORMAT = 1;
export const ODDS = 1000;        // the number is drawn from 0 … ODDS-1
export const SAVE_BELOW = 1;     // the wheel takes itself when number < SAVE_BELOW
export const MIN_DRIVE_MS = 7000; // normal driving before the deer, at least
export const DEER_LEAD_MS = 2500; // the deer steps out this long before its round is published
export const LEAD_ROUNDS = 2;     // the seal must come at least this many rounds before its round
export const INTENTION = "swerve";

export const RULE = Object.freeze({
  odds: ODDS,
  saveBelow: SAVE_BELOW,
  minDriveMs: MIN_DRIVE_MS,
  deerLeadMs: DEER_LEAD_MS,
  leadRounds: LEAD_ROUNDS,
  draw: DRAW_RULE,
  seal: SEAL_FORMAT,
});

// Pick the round for a drive that starts at `startMs`. The round is the first
// one published at or after start + MIN_DRIVE_MS + DEER_LEAD_MS, so the drive
// before the deer lasts between 7 and 10 seconds.
export function planDrive(startMs, source) {
  const earliest = startMs + MIN_DRIVE_MS + DEER_LEAD_MS;
  let round = source.roundAt(earliest);
  if (source.timeOf(round) < earliest) round += 1;
  const revealAt = source.timeOf(round);
  const deerAt = revealAt - DEER_LEAD_MS;
  return { round, startMs, deerAt, revealAt, driveMs: deerAt - startMs };
}

// The network's newest round must be well before ours, or the device clock is
// too far behind for the round to still be in the future.
export function roundStillAhead(plan, latestRound) {
  return Number.isInteger(latestRound) && latestRound <= plan.round - LEAD_ROUNDS;
}

export const position = (n) => `night-${n}`;

export function sealDrive({ n, round, timestamp, nonce }) {
  return makeSeal({ game: ID, position: position(n), move: INTENTION, round, timestamp, nonce });
}

export const isSave = (number) => number < SAVE_BELOW;

// How often chance gives a number this low or lower.
export const chanceAtMost = (number) => (number + 1) / ODDS;

export async function outcome(randomness) {
  const number = await drawIndex(randomness, ODDS);
  return { number, saved: isSave(number) };
}

// For practice drives only: an unbiased local number, never logged or scored.
export function localNumber(random = () => crypto.getRandomValues(new Uint32Array(1))[0]) {
  const limit = Math.floor(2 ** 32 / ODDS) * ODDS;
  for (;;) {
    const x = random();
    if (x < limit) return x % ODDS;
  }
}

export const fmtNumber = (n) => String(n).padStart(String(ODDS - 1).length, "0");

// encounters: [{ number, saved }]. Two views of the same draws:
//   saves  - how many reached the save number, each with chance SAVE_BELOW/ODDS
//   low    - whether the numbers ran low overall. Under chance the number is
//            uniform on 0 … ODDS-1, so the mean is (ODDS-1)/2.
export function summarize(encounters) {
  const n = encounters.length;
  const saves = encounters.filter((e) => e.saved).length;
  const pSave = SAVE_BELOW / ODDS;
  const mean0 = (ODDS - 1) / 2;
  const sd0 = Math.sqrt((ODDS * ODDS - 1) / 12);
  const mean = n ? encounters.reduce((s, e) => s + e.number, 0) / n : null;
  const z = n ? ((mean0 - mean) * Math.sqrt(n)) / sd0 : null;
  return {
    drives: n,
    saves: { count: saves, expected: n * pSave, p: tailAtLeast(encounters.map(() => pSave), saves) },
    low: { mean, expected: mean0, z, p: n ? normalTail(z) : null },
    lowest: n ? Math.min(...encounters.map((e) => e.number)) : null,
  };
}

// An encounter as it goes in the log, once its round is in.
export function logEntry({ n, sealHash, secret, beacon, number, saved, plan }) {
  return {
    n,
    seal: sealHash,
    reveal: secret,
    round: secret.round,
    startedAt: plan.startMs,
    deerAt: plan.deerAt,
    beacon: { round: beacon.round, randomness: beacon.randomness, signature: beacon.signature, relay: beacon.relay },
    number,
    saved,
  };
}

export function exportLog({ id, source, encounters }) {
  return {
    format: LOG_FORMAT,
    game: ID,
    title: TITLE,
    id,
    exportedAt: new Date().toISOString(),
    source: source.info,
    rule: RULE,
    encounters,
  };
}

// Check a log offline. For every encounter: the seal opens to a swerve
// intention for that round, it was made at least LEAD_ROUNDS before the round,
// the beacon is genuine, and the number and outcome follow from the beacon.
export async function verifyLog(data, { source }) {
  const problems = [];
  const good = [];
  if (!data || data.game !== ID || !Array.isArray(data.encounters)) {
    return { checked: 0, good: 0, problems: ["not a Take the Wheel log"], summary: summarize([]) };
  }
  if (data.source && data.source.chainHash && source.info.chainHash && data.source.chainHash !== source.info.chainHash) {
    problems.push("the log names a different beacon network");
  }
  for (const e of data.encounters) {
    const tag = `drive ${e && e.n}`;
    try {
      const s = e.reveal;
      if (!s || s.game !== ID || s.move !== INTENTION || s.round !== e.round || s.round !== e.beacon.round) {
        problems.push(`${tag}: the seal is not for this drive's round`);
        continue;
      }
      if (!(await checkSeal(e.seal, s))) { problems.push(`${tag}: the seal doesn't open`); continue; }
      const sealedRound = source.roundAt(Date.parse(s.timestamp));
      if (!(sealedRound <= e.round - LEAD_ROUNDS)) { problems.push(`${tag}: sealed too late for its round`); continue; }
      if (!(await source.verify(e.beacon))) { problems.push(`${tag}: the beacon isn't signed by drand`); continue; }
      const o = await outcome(e.beacon.randomness);
      if (o.number !== e.number || o.saved !== e.saved) { problems.push(`${tag}: the number doesn't follow from the beacon`); continue; }
      good.push(o);
    } catch (err) {
      problems.push(`${tag}: unreadable`);
    }
  }
  return { checked: data.encounters.length, good: good.length, problems, summary: summarize(good) };
}
