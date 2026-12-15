# PK Pet · browser implementation specification

Target branch `feat/pk-pet` · rules baseline `7d56d3b` · status **ready to assign, browser work pending**

Read the [design and pacing results](PK-PET.md) for intent. This document fixes the first implementation contracts. A player should recognize their own pet tomorrow, see what their choices changed, and keep a record after it leaves. The room is the home screen. Put numbers beyond energy and remaining draws behind **Record**.

## 1. Scope and checkpoints

- **Already built** — [hatch and advance](../games/pk-pet.js), [unit tests](../test/pk-pet.test.mjs), [balance simulator](../scripts/pet-balance.mjs). Import these rules. The simulator's seeded generator must never enter browser play.
- **Internal art and interaction review** — preview hatchling, both juvenile branches, farewell and ritual in an isolated fixture. Stop the walkthrough at juvenile as proposed in the design. Do not save a juvenile-only profile that strands a player.
- **First hub release** — one room, naming and persistent identity, daily care, adjustable ritual, two activities, three scored stages, both endings, new egg, bestiary, local history and JSON export. Use existing adult and transcendence logic with simple visual variants. Keep the route unlisted until a whole life works.
- **Deferred** — Night watch, playable powers, rescue at zero, breeding, mentor bonuses, furniture editor, notifications, public beacon, accounts, sync, import and leaderboards. No dependencies, build step, network assets or changes to other games' rules. Use browser ES modules and relative URLs under both `/` and `/pkgames/`.

## 2. Assignment map

Use the letters below as independent task briefs. Each owner adds tests in their listed files. The integrator resolves contract changes here first. Do not commit another owner's files or duplicate a missing module in production.

| Owner | Exclusive files | Deliverable and acceptance |
| --- | --- | --- |
| A · session rules | `games/pk-pet-session.js`, `test/pk-pet-session.test.mjs`, `test/fixtures/pet.mjs` | Pure transitions, selectors and deterministic sample saves. Pass §4 and §9 vectors. |
| B · browser storage | `pk-pet/store.js`, `scripts/pet-store-smoke.cjs` | Atomic IndexedDB adapter, optimistic revision check, tab updates and failure handling. Prove §5 with real tabs. |
| C · creature and room | `pk-pet/scene.js`, `pk-pet/scene.css`, optional original assets in `pk-pet/art/`, `scripts/pet-preview-smoke.cjs` | Responsive room, reusable portrait, distinct stages and feedback. Render §6 states using fixtures. |
| D · training | `pk-pet/training.js`, `pk-pet/training.css`, `scripts/pet-training-smoke.cjs` | Two input modes, cancellation, accessible reveal and cleanup. Pass §7 in isolation. |
| E · record and bestiary | `games/pk-pet-record.js`, `pk-pet/record.js`, `pk-pet/record.css`, `test/pk-pet-record.test.mjs` | Replay, summary, gallery and download per §8. Test valid and altered saves. |
| F · integration | `pk-pet/index.html`, `pk-pet/app.js`, `pk-pet/pet.css`, `scripts/pet-smoke.cjs`, root `index.html`, `README.md`, `ROADMAP.md`, `scripts/hub-smoke.cjs` | Shell, controller, dates, coordination, end-to-end checks, final hub listing and docs. Owns §10 sign-off. |

**Order.** A publishes fixture builders and named exports first. B–E can work concurrently against §3 using test-local fakes. F can build the shell in parallel. Integrate A → B, then C + D + E → F. With three workers, start A/C/D, then B/E/F. Use separate branches or worktrees based on the same contracts commit. Each handoff includes commit ID, owned files, tests run, outstanding failures and any changed assumptions. Only F edits shared navigation. No deployment in these tasks.

## 3. Shared data and exports

All field names below are literal. Use plain structured-cloneable, JSON-safe objects. Times are integer Unix milliseconds unless named `ms` (elapsed milliseconds). IDs are UUID strings in production. Event order comes from arrays and revision, never wall time. Null means absent. All lists start empty.

```text
Save     {version:1, rev, startHour, visits:[Day], rituals:[Day],
          lives:[Life], bouts:[Bout], pending:null|DrawId}
Life     {id, name, bornAt, endedAt:null|Time, look, tieTrait, pet,
          lastCare:null|Day, milestones:[Milestone]}
Look     {shape:"round"|"tufted", hue:"plum"|"mint"|"amber", habit:"curl"|"hop"}
Pet      exact return value of hatch(tieTrait) or advance(pet, activity, hit)
Milestone {drawId, kind:"detail"|"juvenile"|"adult"|"departed"|"transcendent"}
Bout     {id, lifeId, day, openedAt, rating:1..5|"skip"|null,
          close:null|"full"|"limit"|"midnight"|"ending", draws:[Draw]}
Draw     {id, at, offsetMin, ms, activity:"seedpods"|"firefly",
          input:"pick"|"hold"|"tap", choice:0|1, target:0|1, hit:boolean,
          ritual:boolean, before:Pet, after:Pet}
Day      local YYYY-MM-DD, zero padded from device calendar
```

`offsetMin` is JS getTimezoneOffset() at the draw. A draw inherits life ID, day and rating via its bout. Activity identifies the fixed prompt in §7 for version 1. The last life is current until its pet has an ending. Keep ended lives in insertion order. The last bout alone can be open. A pending ID references the last saved draw, even if that draw closed the bout. Default save has version 1, rev 0, startHour 18 and no pending draw.

**A exports** from `games/pk-pet-session.js`

```js
emptySave()                                  // new Save
calendar(now)                                // {day, hour, offsetMin} in local time
select(save, now)                            // View below, no side effects
apply(save, action, now, deps)               // new Save or throws Error with .code
// deps = {id:()=>string, appearance:()=>({look,tieTrait}), bit:()=>0|1}
// View = {life, bout, pendingDraw, day, remaining, inWindow, claimed,
//         needsRating, canTrain, detailCount, hint}
// life includes latest ended life. bout is today's open bout only.
// absent life, bout, pendingDraw and hint are null. hint is 'ears' or 'wings'.
```

A's fixture module exports `fixture(label)` returning a fresh `{save, now}` for each of `empty`, `hatchling`, `pending`, `ears`, `wings`, `adult`, `departed`, `transcendent`, `exhausted`. Build through actions with a local noon anchor, deterministic IDs, appearance and bit queue. Keep fixtures outside browser imports.

## 4. Transition contract

Every successful mutation increments rev once. Reject invalid actions before drawing. Never mutate input snapshots. Failures carry codes `INVALID`, `PENDING`, `NO_LIFE`, `ACTIVE_LIFE`, `LIMIT`, `RATING`, `CLOSED` or `WINDOW`. Idempotent visits with no changes return the original object. While pending, allow only the matching reveal acknowledgement. Reads and JSON export remain available.

| Action object | Rules |
| --- | --- |
| `{type:'visit'}` | Append today's date once per profile. Close a prior-date open bout as midnight, including an empty one. No energy decay, automatic draws or catch-up gifts. |
| `{type:'hatch', name}` | Allow only with no live pet. Trim, require 1–24 Unicode code points, reject control characters. Generate ID and appearance once. Call hatch with tie trait and default goal. Preserve all history and today's budget. |
| `{type:'care'}` | Set live pet's lastCare to today. Repeated petting can animate without further writes. |
| `{type:'schedule', startHour}` | Integer 0–22. Apply immediately. Window is [startHour, startHour + 2) in local clock hours. |
| `{type:'claim'}` | Live pet, in window, no claim yet today. Append day to rituals. Give one lantern keepsake and hint, even at zero remaining draws. Changing schedule or pet never duplicates it. |
| `{type:'begin', rating}` | Require live pet, allowance and no open bout. First bout on this day across all lives requires integer 1–5 or explicit skip. Later bouts require null. Store before showing activities. |
| `{type:'draw', boutId, activity, input, choice, ms}` | Require today's matching open bout, live pet and remaining allowance. Validate §7 pair, binary integer and finite nonnegative integer ms. Generate exactly one bit after validation, compute hit by equality, call advance once. Append draw and set pending. |
| `{type:'ack', drawId}` | Clear only the matching pending ID. Never apply a second energy change. |

Count draws from **all** bouts for the local date against `dailyLimit`, including pending results. A visit reconciles date changes before further play. Reject an old-day submission with CLOSED even if its timer started yesterday. Revisit any previously seen date using its existing budget, rating history and claim. Daylight saving changes follow local civil time. A skipped hour may shorten a ritual. A repeated hour earns no extra gift. Device time is untrusted.

Set ritual on each draw when the window is active and already claimed. Set needsRating when there is no bout yet for the date. Set canTrain for a live life with allowance and no pending result. Keep the hint neutral on a tied balance, otherwise use positive for ears and negative for wings. After evolution hint follows the fixed trait. Detail count is floor(lifetime draws / 10). Append a detail milestone at each multiple of ten, then a stage change or ending if applicable. On an ending set endedAt and preserve the final pet. Close bouts in priority order ending, daily limit, five draws. Evolution alone never closes a bout. Zero draws in a started bout still consumes the rating prompt. Leaving and returning resumes that bout.

## 5. Persistence and recovery

B exports `openStore({now, id, appearance, bit} = {})` returning a Promise of `{read, dispatch, subscribe, close}`. Defaults use Date.now, crypto.randomUUID, separate appearance draws and one low bit from crypto.getRandomValues on a fresh Uint8Array(1) per scored draw. Never use Math.random or prefetch scored bits. Test injection is module-level only. subscribe calls fn(rev) on external commits. F uses the Save returned by dispatch for its own writes. B imports apply and emptySave from A. B checks structural integrity including missing or orphaned bout IDs. E owns deeper replay checks.

- `await read()` returns one consistent Save. `await dispatch(expectedRev, action)` returns the committed Save. `subscribe(fn)` returns unsubscribe. Notify other tabs with the committed revision via BroadcastChannel, reread on focus and pageshow regardless. `close()` releases resources.
- Use IndexedDB `pkgames.pet.1` version 1. Store Save minus bouts at key `current` in `profile`, one Bout per id in `bouts`. Add ordered bout IDs to the private profile representation and strip them on read. Write the profile and changed bout in **one readwrite transaction**. Avoid rewriting historical bouts. Wait for transaction completion before resolving or notifying.
- Take exclusive Web Lock `pkgames.pet.1.write` when available. Inside the transaction reread state, compare revision, validate and apply synchronously in the IDB callback. Do not await unrelated work inside an active transaction. Without Web Locks the overlapping IDB readwrite transaction plus revision check provides serialization. Never trust a cached allowance. Return STALE on mismatch. Never retry an intent automatically.
- Reject unavailable storage, aborts or quota failures as STORAGE. Reject unsupported or malformed data as CORRUPT. Fresh means absent profile and zero bouts. Never silently wipe or replace existing data. Display an actionable error, pause mutations, allow reread and export of readable data. No memory-only scored play. On abort discard any unsaved bit without showing it. If ack failed, replay the same stored result. Local records cannot prove randomness or prevent deliberate edits.

## 6. Room and controller

F owns markup, headings, control state and focus. Load pet.css followed by scene.css, training.css and record.css. Scope each component under its host. Use `../` for the arcade link. Include hosts `#scene`, `#training`, `#record` and a persistent polite live region `#status`. Use native buttons, visible focus, comfortable touch targets (at least 44 CSS px), readable contrast, wrapping names and a single-column layout at 320 px. Respect reduced motion without skipping information. Render user text with textContent.

C exports `renderScene(host, view, cue = 'idle')` and `portrait(life)` from scene.js. Replace owned contents synchronously. Portrait returns a fresh accessible DOM node with no document-global SVG ID collisions. Neither function touches storage, chooses outcomes or owns controls. Cues are idle, care, lantern, hit, miss, evolve, departed and transcendent. Use original local art. Show a consistent silhouette, palette and habit, subtle branch hints, clearly different ears and wings, larger adult features and a final glow. Make each ten-draw milestone visible, using a count for overflow. Show a saved care interaction on return. An empty room contains an egg. A departure leaves a memento. Provide a static equivalent for every animated state.

F implements the following flow. For pending results derive the pre-reveal scene from draw.before, suppressing new milestones and ending cues until reveal completes. After a reveal, Continue is the only mutation available. If another tab acknowledges first, reload the committed view.

1. Read on boot. Resume pending before visit or showing post-draw energy. Otherwise dispatch visit, select and render. Offer name input and **Hatch** for an empty save. Explain local saves and possible departure before naming.
2. Show the pet, name, stage, energy out of 16, remaining daily draws, **Pet**, ritual schedule and **Record**. Explain that 0 means departure, 16 means growth, and time away costs nothing. Show claim only when eligible and a lantern count after claim. Prompt for attachment only after **Train** on the first bout. Ask “How attached do you feel to [name] today?” with labeled endpoints and Skip. Later bouts start directly. Enable training only for a live pet with remaining draws and no pending reveal.
3. Resume open bouts with progress and activity choice. After a draw commits, present its saved before state while D reveals the target. Then show after state, energy effect, milestones and **Continue**. Continue dispatches ack. A reload before Continue repeats the result without a new draw. Reveal both threshold crossing and reset, e.g. “16 reached · Juvenile · 10 energy”. Finish a bout back in the room. Allow returning to the room between draws.
4. On departure or transcendence show farewell or final form, gallery link and **New egg** after ack. New egg opens naming. Cancel leaves the ending intact. Hatch only on submission. Allow hatching with zero remaining draws. Offer care and record while training is unavailable.
5. Disable duplicate submits synchronously. On changed revision cancel input, reread and explain that another tab changed the pet. On visibility loss cancel transient holds. Refresh on focus, midnight and window boundaries without interrupting valid same-day inputs unnecessarily. Pending always takes priority. Handle stale, failed and cancelled renders without moving focus to detached controls. No timer may enable training after an ending.

## 7. Training boundary

D exports `mountTraining(host, {bout, ritual, onSubmit, onBack})` returning a synchronous cleanup function, and `reveal(host, draw)` returning Promise<void>. F passes ritual as `view.inWindow && view.claimed`. The session recomputes it at commit. F unmounts before replacing UI. D removes listeners, timers and pointer capture on cleanup. No game-state writes from D.

- Show both activities for each draw. **Seedpods** asks “Which pod will bloom?” Left or right submits immediately with input pick. **Firefly** asks “Which perch will you call the light to?” Select a side, then hold the call button for 1000 ms or use a separate single-activation **Call now** button with input tap. A lantern changes the scene only.
- Encode left as 0, right as 1. Start performance.now when the chosen activity enables input. Include idle and hold time, round elapsed milliseconds. Call `onSubmit({activity,input,choice,ms})` exactly once per mount. F adds type and boutId. Lock inputs before callback. Rebuild after errors from the latest committed state.
- A hold locks side at press. Early release, pointercancel, lost capture before completion, blur, page hidden, back and unmount cancel without submitting. Ignore repeats, extra pointers and synthetic clicks after a hold. Offer full keyboard access through native side and tap buttons. No correctness cues before persistence.
- Reveal the actual target even on misses. Include text identifying chosen side, actual side and hit/miss. Resolve within one second or immediately with reduced motion. A stale completion cannot acknowledge a result or submit another draw. Back calls onBack without closing the bout.

## 8. Record, replay and export

E exports `verify(save)` returning `{ok, errors:string[]}` and `summarize(save)` from games/pk-pet-record.js. Export `renderRecord(host, save, {portrait, onClose})` from pk-pet/record.js. F supplies C's portrait function. Keep record read-only, rerender on changed revision, and return focus to Record on close.

- Show current and archived portraits, name, stage, trait, milestones, dates, ending and per-life hits/draws. Include failed lives and empty bouts. A departed life stays visible after a new hatch. No deletion or reroll of a living pet.
- Download `pk-pet-v1-<rev>.json` containing exactly Save, including pending, open and partial records, without private IDB fields. Explain that names and ratings are included. Create a Blob and revoke its object URL. No upload. Check replay on a snapshot, report discrepancies and still permit saving that snapshot for diagnosis.
- Verify schema, unique IDs, references, lifecycle order, valid side and input values, day limits, first-bout rating rules, closure reasons, milestone order and pending linkage. For each life initialize hatch with recorded tieTrait. In stored order recompute hit, before, advance, after and final pet. Reject draws after an ending. Derive local draw day using stored offset, not the reviewing machine's zone. Do not invent missing history or claim proof of when a choice was made. Schedule edits are not logged, so ritual flags are descriptive.
- Summary returns `{all, high, low, byActivity, delta, partialBouts, departures, returned}`. Groups contain `{hits, draws}`. byActivity has seedpods and firefly keys. Count every committed draw once, pending included. High = first bouts rated 4–5, low = 1–2. Include partial scored bouts. Keep 3, skip and subsequent bouts in totals only. Delta is high fraction minus low fraction, null if either denominator is zero. Show percentage points with both denominators or “Need both rating groups”. Count partial bouts with fewer than five draws, including open and empty. Returned counts departed lives followed by a visit on a strictly later calendar date than the ending bout. Label this descriptive measure, which can count one visit for several departures.
- Show the 50% chance baseline and the limitations from [the design](PK-PET.md#what-we-want-to-learn). No ability labels or causal conclusions. Keep hit comparisons separate from pet survival.

## 9. Required test vectors

Use injected time, appearances and scored bits. For F's deterministic browser runs, intercept the store module with Playwright page.route and serve a wrapper around the original openStore with test deps. Import the original via a distinct unmodified request URL. Leave IDB, the controller and all game code real. Run a separate normal page load with Web Crypto. Test the actual modules with Node's built-in test runner or Playwright. Never expose a production cheat URL, debug clock, seeded draw mode or live profile reset. C and D can mount modules on a same-origin blank test page created by Playwright routing. Follow [Temple smoke](../scripts/temple-smoke.cjs) for launch options.

| Owner | Arrange and act | Assert |
| --- | --- | --- |
| A | Five Seedpods hits then a sixth in bout two | First bout full. Energy 15 → juvenile ears at 10. Second bout remains open with one draw. |
| A | Three Seedpods and three Firefly hits, both possible tie traits | Hatch trait breaks tie. Repeat with six Firefly hits for wings. |
| A | Ten misses then a new egg on the same day | Detail then departed on draw 10. Five draws remain, no second rating, old record intact. |
| A | Fifteen hits on day one and three on day two | Adult at draw 12. Limit at 15. Transcendent at 18. Reject draw 19 on same life. |
| A | Claim at 18:00, change window, revisit date, then skip a week | No duplicate. End hour exclusive. No energy or draws from time or care. Reject malformed actions without bit calls. |
| A/B | Start before midnight, finish hold after midnight, revisit prior date | Reject old submission. Close partial as midnight on visit. Restore that date's consumed quota on rollback. |
| B | Two tabs submit same revision for final allowance slot | Exactly one draw committed. Other tab gets STALE. Repeat with Web Locks absent. |
| B/F | Force transaction abort before reveal, then fail an ack separately | No visible unsaved outcome. Pending committed result survives reload and ack retry. Corrupt data never resets silently. |
| C | Render all fixture states, long name, multiple portraits, reduced motion | Distinguishable forms, no clipping or duplicate SVG IDs, no persistent writes. |
| D | Release at 999 ms, cancel or hide, then complete a fresh hold, double tap | No early submits, one completion. Keyboard tap path works. Miss reveals actual side. |
| E | High bout 3/5, low bout 1/2 on next date, skipped bout 1/1 on third date | Overall 5/8, delta +10 percentage points, two partial bouts. Removing low group yields null. |
| E | Alter target, pet snapshot, pending ID, day or rating in copies | Each invalid copy fails with useful location. Original valid save replays after JSON round trip. |
| F | Reload after commit before Continue, switch tabs, open Record, export, hatch again | Same saved draw and energy once. Export verifies. Prior pet survives. No requests outside local site. |

## 10. Merge and release checklist

F runs from the repo root with Node 20+ and the repo's optional Playwright setup. Serve the checkout in a separate terminal with `python3 -m http.server 8000`. Each new browser script accepts a base URL ending in slash and honors PLAYWRIGHT_MODULE and CHROME_BIN. Use disposable contexts.

```sh
npm test
node scripts/pet-balance.mjs
for check in pet-store pet-preview pet-training pet hub temple vault alchemy loot boards; do
  node "scripts/$check-smoke.cjs" http://localhost:8000/ || exit 1
done
```

- Verify 320, 360, 375, 390 and 1280 px widths, portrait and landscape, touch, keyboard only and reduced motion. Check overflow in room, training, record, error and ending states. Verify focus and status messages manually. Capture preview screenshots outside the tracked tree.
- Test a nested base path as well as root. Check hub card wrapping, update both description metadata fields and visible count to 13, add `pk-pet/` to Arcade and hub-smoke's list. Update README game count, storage and smoke instructions. Replace the roadmap development line only after the route passes.
- Confirm existing arcade histories remain untouched and no board registration or drand dependency was added. Document test results and any untested environments. A local smoke pass does not verify production deployment.
