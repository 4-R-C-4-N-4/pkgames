// pkgames · page parts every game shares: the view switch, the Record
// (transmission log), the log check and exporting a log. Each game's page
// brings its own board. Adapted from precog's ui/shared.js.

import { verifyLog } from "../core/index.js";
import { gameForLog } from "../games/index.js";

export const $ = (id) => document.getElementById(id);
export const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
export const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion() ? Math.min(ms, 200) : ms));
export const fmtRound = (r) => r.toLocaleString("en-US");
export const short = (h) => h.slice(0, 10) + "…" + h.slice(-6);
export const pad = (n) => String(n).padStart(2, "0");

// console voice
export const C_TAG = "color:#c9b37e;font-family:monospace";
export const C_DIM = "color:#8b877e;font-family:monospace";

// Table / Record switch. Returns setMode.
export function setupModes() {
  function setMode(m) {
    document.body.dataset.mode = m;
    $("table").hidden = m !== "table";
    $("record").hidden = m !== "record";
    document.querySelectorAll(".mode-btn").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mode === m)));
    if (m === "record") $("screen").scrollTop = $("screen").scrollHeight;
  }
  document.querySelectorAll(".mode-btn").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  return setMode;
}

// The Record: append a row, or type text into one.
export function createRecord(screen) {
  function line(cls, html) {
    const d = document.createElement("div");
    d.className = "row " + cls;
    d.innerHTML = html;
    screen.appendChild(d);
    screen.scrollTop = screen.scrollHeight;
    return d;
  }
  function typeInto(el, text) {
    if (reduceMotion()) { el.textContent = text; return Promise.resolve(); }
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        i = Math.min(text.length, i + 3);
        el.textContent = text.slice(0, i);
        if (i < text.length) setTimeout(step, 10); else resolve();
      };
      step();
    });
  }
  return { line, typeInto };
}

// Show the result of a log check.
export function showVerify(el, v) {
  if (v.checked === 0) {
    el.textContent = v.problems.length ? v.problems[0] + "." : "No resolved turns to check.";
    el.className = "verify bad";
    return;
  }
  const what = v.game ? `${v.game.title}: ` : "";
  const games = v.finished.length ? ` ${v.finished.length} game${v.finished.length > 1 ? "s" : ""} replayed.` : "";
  if (v.problems.length === 0) {
    el.textContent = `${what}${v.good} of ${v.checked} turns check out: sealed before their round, signed by drand, moves drawn by the published rule, the opponent by its rule.${games} ${v.summary.bits.total.toFixed(2)} bits.`;
    el.className = "verify ok";
  } else {
    el.textContent = `${what}${v.good} of ${v.checked} turns check out. ${v.problems.slice(0, 3).join("; ")}.`;
    el.className = "verify bad";
  }
}

// Check a log from any pkgames game, picked by the game id it carries.
export async function verifyAnyLog(data, source) {
  const game = gameForLog(data);
  if (!game) return { checked: 0, good: 0, problems: ["not a pkgames log I know"], finished: [] };
  return { ...(await verifyLog(data, { game, source })), game };
}

// Wire up the "Check an exported log" file input.
export function setupLogCheck(input, out, source) {
  input.addEventListener("change", async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      showVerify(out, await verifyAnyLog(data, source));
    } catch (err) {
      out.textContent = "That file isn't a pkgames log I can read.";
      out.className = "verify bad";
    }
  });
}

export function downloadLog(run, prefix) {
  if (!run) return;
  const data = run.exportData();
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${prefix}-${run.id}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
