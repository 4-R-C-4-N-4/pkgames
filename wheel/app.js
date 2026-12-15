// pkgames · Take the Wheel page. The rules live in games/wheel.js; this file
// draws the night drive, keeps the schedule and stores your drives.

import * as W from "../games/wheel.js";
import { drandSource } from "../core/source-drand.js";
import { randomHex } from "../core/hash.js";
import { fmtP } from "../core/stats.js";

const $ = (id) => document.getElementById(id);
const reduceMotion = () => !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmtRound = (r) => r.toLocaleString("en-US");
const short = (h) => h.slice(0, 10) + "…" + h.slice(-6);

const source = drandSource();
const STORE = "pkgames-wheel-v1";

// ---------- storage ----------

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE));
    if (d && Array.isArray(d.encounters)) return d;
  } catch (e) { /* fall through */ }
  return { id: randomHex(8), encounters: [] };
}
let store = load();
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(store)); } catch (e) {
    setStatus("This browser wouldn't save the drive. Export the log before you leave.");
  }
}

// ---------- the scene ----------

const canvas = $("scene");
const ctx = canvas.getContext ? canvas.getContext("2d") : null;
const SPEED = 25;       // m/s, about 55 mph
const CAM_H = 1.2;      // eye height in metres
const LANE_X = 1.75;    // the car drives in the right lane
const ROAD_HALF = 3.6;
const DEER_FROM = ROAD_HALF + 3;  // steps out of the trees on the right
const DEER_TO = LANE_X - 0.1;     // and stops in the middle of your lane

// Seeded so the same trees and stars come back each drive.
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }

function makeWorld() {
  const r = rng(7);
  const trees = [];
  for (let i = 0; i < 70; i++) {
    const side = i % 2 ? 1 : -1;
    trees.push({ x: side * (ROAD_HALF + 1.6 + r() * 10), z: 4 + i * 2.6 + r() * 2, h: 7 + r() * 9, w: 1.8 + r() * 2.2, shade: r() });
  }
  const stars = Array.from({ length: 90 }, () => ({ x: r(), y: r() * r(), a: 0.3 + r() * 0.7 }));
  const ridge = Array.from({ length: 64 }, () => r());
  return { trees, stars, ridge };
}
const world = makeWorld();

const scene = {
  mode: "idle",     // idle · drive · deer · reveal · save · crash · done
  traveled: 0,
  camX: LANE_X,
  wheel: 0,         // steering wheel angle, radians
  shake: 0,
  flash: 0,
  black: 0,
  deer: null,       // { x, z (absolute along road), walk, bolt }
  ts: 1,            // time scale (slow motion near the deer)
  last: 0,
};

function fitCanvas() {
  if (!ctx) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(canvas.clientWidth * dpr) || 960;
  const h = Math.round(w * 10 / 16);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}

function draw() {
  if (!ctx) return;
  const W_ = canvas.width, H = canvas.height;
  const hz = H * 0.44;            // horizon
  const f = H * 0.95;             // focal length in pixels
  const sx = (x, z) => W_ / 2 + ((x - scene.camX) * f) / z;
  const sy = (y, z) => hz + ((CAM_H - y) * f) / z;
  const lit = (z, x) => {
    // headlights: bright near and ahead, gone by ~80 m and off to the sides
    const ahead = Math.pow(Math.max(0, 1 - z / 70), 1.4);
    const side = Math.max(0, 1 - Math.abs(x - scene.camX) / (2.2 + z * 0.35));
    return Math.min(1, ahead * (0.35 + 0.65 * side));
  };

  ctx.save();
  if (scene.shake > 0 && !reduceMotion()) ctx.translate((Math.random() - 0.5) * scene.shake * W_ * 0.03, (Math.random() - 0.5) * scene.shake * H * 0.03);

  // sky and stars
  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, "#02030a"); sky.addColorStop(1, "#0b1426");
  ctx.fillStyle = sky; ctx.fillRect(-W_, -H, W_ * 3, hz + H);
  for (const s of world.stars) {
    ctx.fillStyle = `rgba(220,228,255,${s.a * 0.8})`;
    ctx.fillRect(s.x * W_, s.y * hz * 0.95, Math.max(1, W_ / 700), Math.max(1, W_ / 700));
  }
  // far ridge of trees on the horizon
  ctx.fillStyle = "#03060b";
  ctx.beginPath(); ctx.moveTo(-W_, hz + 2);
  world.ridge.forEach((v, i) => ctx.lineTo((i / (world.ridge.length - 1)) * W_ * 1.4 - W_ * 0.2 - (scene.camX - LANE_X) * 8, hz - H * (0.03 + v * 0.06)));
  ctx.lineTo(W_ * 2, hz + 2); ctx.fill();

  // ground, with a faint spill of headlight on the verges
  ctx.fillStyle = "#030503"; ctx.fillRect(-W_, hz, W_ * 3, H);
  const spill = ctx.createRadialGradient(W_ / 2, H * 0.95, H * 0.05, W_ / 2, H * 0.9, H * 0.65);
  spill.addColorStop(0, "rgba(60,72,40,0.55)"); spill.addColorStop(1, "rgba(60,72,40,0)");
  ctx.fillStyle = spill; ctx.fillRect(-W_, hz, W_ * 3, H);

  // road surface, built from strips so it fades with the headlights
  const zFar = 160, zNear = 1.2;
  for (let z = zFar; z > zNear; z -= z > 40 ? 6 : z > 12 ? 2 : 0.6) {
    const z2 = Math.max(zNear, z - (z > 40 ? 6 : z > 12 ? 2 : 0.6));
    const L = lit(z, scene.camX);
    const g = Math.round(7 + 105 * Math.pow(L, 1.6));
    ctx.fillStyle = `rgb(${g},${g},${g + 3})`;
    ctx.beginPath();
    ctx.moveTo(sx(-ROAD_HALF, z), sy(0, z)); ctx.lineTo(sx(ROAD_HALF, z), sy(0, z));
    ctx.lineTo(sx(ROAD_HALF, z2), sy(0, z2)); ctx.lineTo(sx(-ROAD_HALF, z2), sy(0, z2));
    ctx.fill();
  }
  // edge lines and the dashed centre line
  const off = scene.traveled % 12;
  for (let k = 0; k < 14; k++) {
    const a = k * 12 - off + 1.5, b = a + 4;
    if (b < zNear) continue;
    const za = Math.max(zNear, a), zb = b;
    const L = lit(za, 0);
    ctx.fillStyle = `rgba(232,196,96,${0.15 + 0.85 * L})`;
    const wa = 0.12;
    ctx.beginPath();
    ctx.moveTo(sx(-wa, za), sy(0, za)); ctx.lineTo(sx(wa, za), sy(0, za));
    ctx.lineTo(sx(wa, zb), sy(0, zb)); ctx.lineTo(sx(-wa, zb), sy(0, zb)); ctx.fill();
  }
  for (const ex of [-ROAD_HALF + 0.2, ROAD_HALF - 0.2]) {
    ctx.strokeStyle = "rgba(220,224,235,0.35)"; ctx.lineWidth = Math.max(1, W_ / 500);
    ctx.beginPath(); ctx.moveTo(sx(ex, zFar), sy(0, zFar)); ctx.lineTo(sx(ex, zNear + 0.4), sy(0, zNear + 0.4)); ctx.stroke();
  }

  // trees and the deer, far to near
  const things = [];
  for (const t of world.trees) {
    let z = t.z - (scene.traveled % 182);
    if (z < 1) z += 182;
    things.push({ kind: "tree", t, z });
  }
  if (scene.deer) things.push({ kind: "deer", z: scene.deer.z - scene.traveled });
  things.sort((a, b) => b.z - a.z);
  for (const o of things) {
    if (o.z < (o.kind === "deer" ? 2.6 : 0.6) || o.z > 175) continue;
    if (o.kind === "tree") drawTree(o.t, o.z, sx, sy, lit);
    else drawDeer(scene.deer, o.z, sx, sy, lit, f);
  }

  // headlight glow
  const glow = ctx.createRadialGradient(W_ / 2, H * 0.78, H * 0.05, W_ / 2, H * 0.7, H * 0.7);
  glow.addColorStop(0, "rgba(255,240,200,0.10)"); glow.addColorStop(1, "rgba(255,240,200,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W_, H);

  drawCabin(W_, H);
  ctx.restore();

  if (scene.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${scene.flash})`; ctx.fillRect(0, 0, W_, H); }
  if (scene.black > 0) { ctx.fillStyle = `rgba(0,0,0,${scene.black})`; ctx.fillRect(0, 0, W_, H); }
}

function drawTree(t, z, sx, sy, lit) {
  const L = lit(z, t.x);
  const x0 = sx(t.x, z), yb = sy(0, z), yt = sy(t.h, z), yc = sy(t.h * 0.22, z);
  const w = (t.w * canvas.height * 0.95) / z;
  const tw = Math.max(1, w * 0.12);
  const c = (base, k) => Math.round(base + k * L);
  ctx.fillStyle = `rgb(${c(6, 40)},${c(5, 30)},${c(4, 20)})`;
  ctx.fillRect(x0 - tw / 2, yc, tw, yb - yc);
  ctx.fillStyle = `rgb(${c(3, 18 + 10 * t.shade)},${c(7, 52)},${c(5, 28)})`;
  ctx.beginPath(); ctx.moveTo(x0, yt); ctx.lineTo(x0 + w / 2, yc + (yb - yc) * 0.1); ctx.lineTo(x0 - w / 2, yc + (yb - yc) * 0.1); ctx.fill();
}

function drawDeer(d, z, sx, sy, lit, f) {
  const L = Math.max(0.12, lit(z, d.x));
  const s = f / z;                 // pixels per metre at this distance
  const x0 = sx(d.x, z), yg = sy(0, z);
  const dir = d.dir;               // +1 faces right, -1 faces left
  const col = `rgb(${Math.round(30 + 150 * L)},${Math.round(20 + 100 * L)},${Math.round(12 + 60 * L)})`;
  const bodyY = yg - 1.0 * s, bodyW = 1.35 * s, bodyH = 0.5 * s;
  ctx.fillStyle = col;
  // legs
  const legH = 0.85 * s, legW = Math.max(1, 0.07 * s);
  const swing = Math.sin(d.walk * 9) * 0.12 * s;
  for (const [lx, ph] of [[-0.48, 1], [-0.34, -1], [0.38, -1], [0.52, 1]]) {
    ctx.fillRect(x0 + lx * s * dir + ph * swing - legW / 2, yg - legH, legW, legH);
  }
  // body
  ctx.beginPath(); ctx.ellipse(x0, bodyY, bodyW / 2, bodyH / 2, 0, 0, Math.PI * 2); ctx.fill();
  // neck and head, turned toward the car
  const nx = x0 + dir * 0.55 * s, ny = bodyY - 0.15 * s;
  ctx.beginPath(); ctx.moveTo(nx - 0.12 * s * dir, ny + 0.15 * s); ctx.lineTo(nx + 0.08 * s * dir, ny - 0.4 * s);
  ctx.lineTo(nx + 0.3 * s * dir, ny - 0.36 * s); ctx.lineTo(nx + 0.2 * s * dir, ny + 0.2 * s); ctx.fill();
  const hx = nx + 0.2 * s * dir, hy = ny - 0.48 * s;
  ctx.beginPath(); ctx.ellipse(hx, hy, 0.14 * s, 0.12 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(hx, hy + 0.1 * s, 0.07 * s, 0.08 * s, 0, 0, Math.PI * 2); ctx.fill(); // muzzle
  // ears
  ctx.beginPath(); ctx.ellipse(hx - 0.14 * s, hy - 0.14 * s, 0.09 * s, 0.04 * s, -0.6, 0, Math.PI * 2);
  ctx.ellipse(hx + 0.14 * s, hy - 0.14 * s, 0.09 * s, 0.04 * s, 0.6, 0, Math.PI * 2); ctx.fill();
  // eyeshine in the headlights
  if (!d.bolt && L > 0.2) {
    ctx.fillStyle = `rgba(210,255,220,${Math.min(1, L * 1.4)})`;
    const er = Math.max(1.2, 0.035 * s);
    ctx.beginPath(); ctx.arc(hx - 0.06 * s, hy - 0.01 * s, er, 0, Math.PI * 2); ctx.arc(hx + 0.06 * s, hy - 0.01 * s, er, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCabin(W_, H) {
  // dashboard
  ctx.fillStyle = "#020306";
  ctx.beginPath(); ctx.moveTo(0, H * 0.84); ctx.quadraticCurveTo(W_ * 0.5, H * 0.79, W_, H * 0.84); ctx.lineTo(W_, H); ctx.lineTo(0, H); ctx.fill();
  // instrument glow
  const ix = W_ * 0.4, iy = H * 0.93;
  ctx.fillStyle = "rgba(120,170,255,0.18)"; ctx.beginPath(); ctx.ellipse(ix, iy, W_ * 0.07, H * 0.035, 0, 0, Math.PI * 2); ctx.fill();
  // steering wheel, seen from the driver's seat
  const cx = W_ * 0.4, cy = H * 1.07, r = H * 0.25;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(scene.wheel);
  ctx.strokeStyle = "#11141b"; ctx.lineWidth = H * 0.045;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#252a36"; ctx.lineWidth = H * 0.012;
  ctx.beginPath(); ctx.arc(0, 0, r + H * 0.012, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
  ctx.fillStyle = "#0c0e14";
  ctx.fillRect(-r, -H * 0.02, r * 2, H * 0.04);
  ctx.beginPath(); ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // windscreen frame
  ctx.fillStyle = "#010204";
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(W_ * 0.07, 0); ctx.lineTo(0, H * 0.7); ctx.fill();
  ctx.beginPath(); ctx.moveTo(W_, 0); ctx.lineTo(W_ * 0.93, 0); ctx.lineTo(W_, H * 0.7); ctx.fill();
  ctx.fillRect(0, 0, W_, H * 0.025);
}

// ---------- the drive itself ----------

let busy = false;
const ui = {
  number: $("number"), digits: [...document.querySelectorAll("#number .dg")],
  caption: $("caption"), hudL: $("hud-left"), hudR: $("hud-right"),
};
function setStatus(t) { $("status").textContent = t; }
function caption(t) { ui.caption.textContent = t || ""; ui.caption.classList.toggle("show", !!t); }
function setDigits(text, save) {
  ui.digits.forEach((d, i) => { d.textContent = text[i] || "·"; });
  ui.number.classList.toggle("save", !!save);
}

// Runs the scene against the wall clock until `until()` is true.
function animate(step, until) {
  return new Promise((resolve) => {
    let prev = performance.now();
    const frame = () => {
      const t = performance.now();
      const dt = Math.min(0.1, (t - prev) / 1000);
      prev = t;
      step(dt, Date.now());
      fitCanvas(); draw();
      if (until()) resolve(); else requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  });
}

// One drive. `plan` gives the schedule; `getNumber()` resolves with
// { number, saved } once the deciding number exists.
async function playDrive({ plan, getNumber, label }) {
  Object.assign(scene, { mode: "drive", traveled: 0, camX: LANE_X, wheel: 0, shake: 0, flash: 0, black: 0, deer: null, ts: 1 });
  setDigits("···"); ui.number.classList.remove("show"); caption("");
  let outcome = null, failed = null;
  const pending = getNumber().then((o) => { outcome = o; }, (e) => { failed = e; });
  let worldT = 0;

  // 1. normal driving, then the deer steps out of the trees on the right
  setStatus(`${label} Driving.`);
  await animate((dt, now) => {
    scene.traveled += SPEED * dt;
    scene.wheel = Math.sin(now / 900) * 0.02;
    ui.hudL.textContent = `55 mph`;
    ui.hudR.textContent = plan.round ? `round ${fmtRound(plan.round)} sealed` : "practice";
    if (now >= plan.deerAt && !scene.deer) {
      scene.deer = { x: DEER_FROM, z: scene.traveled + 46, walk: 0, dir: -1, bolt: false };
      scene.mode = "deer";
      setStatus("A deer steps into the road.");
    }
  }, () => scene.mode === "deer");

  // 2. the PK window: slow motion while the round doesn't exist yet
  await animate((dt, now) => {
    const sinceDeer = (now - plan.deerAt) / 1000;
    const dz = scene.deer.z - scene.traveled;
    scene.ts = Math.max(0.03, Math.min(1 - (sinceDeer / (W.DEER_LEAD_MS / 1000)) * 0.85, (dz - 7) / 30));
    const wdt = dt * scene.ts;
    worldT += wdt;
    scene.traveled += SPEED * wdt;
    scene.deer.walk += wdt;
    // the deer reaches the middle of your lane as the round comes due
    const k = Math.min(1, sinceDeer / (W.DEER_LEAD_MS / 1000 - 0.3));
    scene.deer.x = DEER_FROM + (DEER_TO - DEER_FROM) * (1 - (1 - k) * (1 - k));
    scene.wheel = 0;
    const toRound = (plan.revealAt - now) / 1000;
    ui.hudL.textContent = `${Math.round(55 * scene.ts)} mph`;
    ui.hudR.textContent = toRound > 0
      ? (plan.round ? `round ${fmtRound(plan.round)} in ${toRound.toFixed(1)}s` : `number in ${toRound.toFixed(1)}s`)
      : "waiting for the number…";
  }, () => (outcome || failed) && Date.now() >= plan.revealAt);
  await pending;
  if (failed) {
    scene.mode = "done"; ui.hudR.textContent = "";
    caption("The beacon didn't answer.");
    await animate((dt) => { scene.black = Math.min(0.7, scene.black + dt); }, () => scene.black >= 0.7);
    throw failed;
  }

  // 3. the number, one digit at a time, while the car crawls on
  scene.mode = "reveal";
  const digits = W.fmtNumber(outcome.number);
  ui.number.classList.add("show");
  setDigits("···");
  const fast = reduceMotion();
  for (let i = 1; i <= digits.length; i++) {
    const until = performance.now() + (fast ? 120 : 520);
    await animate((dt) => { scene.traveled += SPEED * scene.ts * dt; scene.deer.walk += scene.ts * dt; }, () => performance.now() >= until);
    setDigits(digits.slice(0, i) + "···".slice(i), outcome.saved && i === digits.length);
  }

  // 4. the wheel turns itself, or it doesn't
  if (outcome.saved) {
    scene.mode = "save";
    caption("The wheel turned by itself.");
    let t = 0;
    await animate((dt) => {
      t += dt;
      scene.ts = Math.min(1, scene.ts + dt * 0.8);
      scene.traveled += SPEED * scene.ts * dt * (t > 2.2 ? Math.max(0, 1 - (t - 2.2)) : 1);
      const k = Math.min(1, t / 0.7);
      scene.wheel = -0.9 * Math.sin(Math.min(Math.PI, t * 1.6));
      scene.camX = LANE_X - 3.4 * (k * k * (3 - 2 * k)) + (t > 1.6 ? Math.min(3.4, (t - 1.6) * 2.2) : 0);
      scene.deer.bolt = true; scene.deer.dir = 1;
      scene.deer.x += 7 * dt; scene.deer.walk += dt * 1.6;
    }, () => t > 3.4);
  } else {
    scene.mode = "crash";
    let t = 0;
    await animate((dt) => {
      t += dt;
      const dz = scene.deer.z - scene.traveled;
      if (dz > 3) { scene.ts = Math.min(1, scene.ts + dt * 2); scene.traveled += SPEED * 0.7 * scene.ts * dt; }
      else if (!scene.hit) { scene.hit = true; scene.flash = fast ? 0 : 0.85; scene.shake = 1; }
      if (scene.hit) {
        scene.flash = Math.max(0, scene.flash - dt * 2.5);
        scene.shake = Math.max(0, scene.shake - dt * 1.5);
        scene.black = Math.min(0.92, scene.black + dt * 0.9);
      }
    }, () => scene.hit && scene.black >= 0.92);
    scene.hit = false;
    caption("Impact.");
  }
  scene.mode = "done";
  ui.hudL.textContent = ""; ui.hudR.textContent = "";
  return outcome;
}

async function fetchRoundWhenOut(round, revealAt) {
  const giveUp = revealAt + 25000;
  await sleep(Math.max(0, revealAt + 250 - Date.now()));
  let lastErr;
  while (Date.now() < giveUp) {
    try { return await source.get(round); } catch (e) { lastErr = e; await sleep(700); }
  }
  throw lastErr || new Error("no beacon");
}

function lock(on) {
  busy = on;
  $("btn-drive").disabled = on;
  $("btn-practice").disabled = on;
  $("btn-reset").disabled = on;
  $("btn-export").disabled = on || store.encounters.length === 0;
}

async function beaconDrive() {
  if (busy) return;
  lock(true);
  $("result").hidden = true;
  try {
    setStatus("Checking the beacon clock…");
    let latest;
    try { latest = await source.latest(); } catch (e) {
      setStatus("I couldn't reach drand, so this drive can't be sealed. A practice drive works offline.");
      return;
    }
    const startMs = Date.now();
    const plan = W.planDrive(startMs, source);
    if (!W.roundStillAhead(plan, latest.round)) {
      setStatus("This device's clock looks more than a few seconds behind, so the round can't be sealed in time. Set the clock to automatic and try again.");
      return;
    }
    const n = store.encounters.length + 1;
    const { hash, secret } = await W.sealDrive({ n, round: plan.round, timestamp: new Date(startMs).toISOString() });
    console.log(`%cwheel%c sealed drive ${n} for round ${plan.round}: ${hash}`, "color:#f2d08b", "color:#8f9bb6");
    let beacon = null;
    const getNumber = async () => {
      beacon = await fetchRoundWhenOut(plan.round, plan.revealAt);
      return W.outcome(beacon.randomness);
    };
    let o;
    try {
      o = await playDrive({ plan, getNumber, label: `Drive ${n}. Intention sealed for round ${fmtRound(plan.round)}.` });
    } catch (e) {
      setStatus(`Round ${fmtRound(plan.round)} never arrived from drand, so this drive isn't counted.`);
      return;
    }
    const entry = W.logEntry({ n, sealHash: hash, secret, beacon, number: o.number, saved: o.saved, plan });
    store.encounters.push(entry);
    save();
    showResult(entry, false);
    renderTotals();
  } finally {
    lock(false);
  }
}

async function practiceDrive() {
  if (busy) return;
  lock(true);
  $("result").hidden = true;
  try {
    const startMs = Date.now();
    const deerAt = startMs + W.MIN_DRIVE_MS;
    const plan = { round: null, startMs, deerAt, revealAt: deerAt + W.DEER_LEAD_MS };
    const o = await playDrive({
      plan,
      label: "Practice drive, local number.",
      getNumber: async () => { await sleep(Math.max(0, plan.revealAt - Date.now())); const number = W.localNumber(); return { number, saved: W.isSave(number) }; },
    });
    showResult({ number: o.number, saved: o.saved }, true);
  } finally {
    lock(false);
  }
}

function showResult(e, practice) {
  const num = W.fmtNumber(e.number);
  const p = W.chanceAtMost(e.number);
  const rare = p >= 0.5 ? "about half of all numbers are this low" : `a number this low comes 1 time in ${(1 / p).toFixed(p > 0.01 ? 1 : 0)}`;
  $("result").hidden = false;
  $("result").classList.toggle("save", e.saved);
  $("r-title").textContent = e.saved ? `${num}. The wheel took itself.` : `${num}. You needed 000.`;
  $("r-detail").textContent = (practice ? "Practice drive, not recorded. " : "") +
    (e.saved ? `You swerved clear and the deer bolted into the trees. Chance gives this 1 time in ${W.ODDS / W.SAVE_BELOW}.` : `The car hit the deer. ${rare[0].toUpperCase() + rare.slice(1)}.`);
  $("r-proof").textContent = practice ? "Drawn by this browser's own random numbers."
    : `round ${fmtRound(e.round)} · randomness ${short(e.beacon.randomness)} · seal ${short(e.seal)} · signature checked`;
  setStatus(e.saved ? `${num}: the wheel took itself.` : `${num}: impact. Press Drive to go again.`);
}

function renderTotals() {
  const enc = store.encounters;
  const s = W.summarize(enc);
  $("t-cards").innerHTML = "";
  const card = (big, small) => { const d = document.createElement("div"); d.innerHTML = `<b></b>`; d.firstChild.textContent = big; d.append(small); $("t-cards").append(d); };
  card(String(s.drives), s.drives === 1 ? "drive" : "drives");
  card(String(s.saves.count), `saves · ${s.saves.expected.toFixed(3)} expected`);
  card(s.drives ? Math.round(s.low.mean).toString() : "–", "average number · chance 499.5");
  card(s.drives ? W.fmtNumber(s.lowest) : "–", "lowest number");
  $("t-recent").innerHTML = "";
  for (const e of enc.slice(-12)) {
    const sp = document.createElement("span");
    sp.textContent = W.fmtNumber(e.number);
    if (e.saved) sp.className = "save";
    $("t-recent").append(sp);
  }
  $("t-stats").textContent = s.drives
    ? `saves p = ${fmtP(s.saves.p)} · numbers ran low: z = ${s.low.z.toFixed(2)}, p = ${fmtP(s.low.p)} (normal approximation)`
    : "No drives yet.";
  $("btn-export").disabled = busy || enc.length === 0;
}

function exportLog() {
  const data = W.exportLog({ id: store.id, source, encounters: store.encounters });
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `pkgames-wheel-${store.id}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

$("log-file").addEventListener("change", async (ev) => {
  const out = $("file-verify");
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  try {
    const v = await W.verifyLog(JSON.parse(await file.text()), { source });
    if (v.checked === 0) { out.textContent = (v.problems[0] || "No drives in that log") + "."; out.className = "verify bad"; }
    else if (v.problems.length === 0) { out.textContent = `${v.good} of ${v.checked} drives check out: sealed before their round, signed by drand, numbers drawn by the published rule. ${v.summary.saves.count} saves.`; out.className = "verify ok"; }
    else { out.textContent = `${v.good} of ${v.checked} drives check out. ${v.problems.slice(0, 3).join("; ")}.`; out.className = "verify bad"; }
  } catch (e) {
    out.textContent = "That file isn't a Take the Wheel log I can read."; out.className = "verify bad";
  }
  ev.target.value = "";
});

$("btn-drive").addEventListener("click", beaconDrive);
$("btn-practice").addEventListener("click", practiceDrive);
$("btn-export").addEventListener("click", exportLog);
$("btn-reset").addEventListener("click", () => {
  if (!store.encounters.length || !confirm("Clear every drive saved in this browser? Export the log first if you want to keep it.")) return;
  store = { id: randomHex(8), encounters: [] };
  save(); renderTotals(); $("result").hidden = true;
});
window.addEventListener("resize", () => { fitCanvas(); draw(); });

renderTotals();
fitCanvas();
draw();
