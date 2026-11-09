# Dev Log

Newest first. Every session appends a short entry. Read the top few before starting work.

Format:
```
## YYYY-MM-DD — <agent / model>
- Did: ...
- Next: ...
- Half-finished / watch out: ...
- Shared files touched (config/contracts): ...
```

---

## 2026-11-08 — M1/M2 core review (Codex)

- Done. Merged `main` into `ui-logic`, which was already up to date. Reviewed
  Claude's M1/M2 work at `a512cff` and checked carryover at the committed
  `core` tip, `b956a08`. Ranked 12 findings in `docs/REVIEW-2026-11.md`.
  The snapshot suites passed (71 and 88 tests).
- Next. Core lane can start with the graybox fall and add reproductions for
  the one-way lean peek and the stock window vault clearance.
- Half-finished / watch out. Findings are documented for the core lane.
  The review used committed snapshots and headless checks. Browser behavior
  was traced from code, and in-progress M3 work was outside scope.
- Shared files touched. `docs/DEVLOG.md` only. No source, tests, config, or
  contracts changed.
- Try it. Open `docs/REVIEW-2026-11.md` for reproduction steps and line
  references. Run `npm run dev` from a core checkout to try the graybox.

## 2026-11-08 — Settings, bindings, and profile backups (Codex)

- Done. Merged `main` into `ui-logic`, which was already up to date. Added
  persisted settings with clamped sensitivity, vertical FOV, and master volume,
  plus invert Y and hold/toggle modes. Built a standalone screen that edits
  individual bindings, reports conflicts, and restores the default bindings.
  Profile v2 migrates v1 and unversioned saves, accepts validated JSON backups,
  and supports a confirmed progress reset. All 93 tests and the production
  build passed.
- Next. For the core hookup, import `getSettings()` from
  `src/settings/settings.js` and read a snapshot at startup and when applying
  preferences. Pass `resolveBindings(settings.keybindings)` from
  `src/settings/bindings.js` to the action-mapped input. Apply mouse sensitivity
  in radians per pixel, invert vertical input when `invertY` is set, set the
  camera's vertical FOV in degrees, and use `volume` as a 0–1 master gain.
  Use held input or press edges according to `leanMode` and `crouchMode`.
- Half-finished / watch out. The game hookup is pending in the core lane.
  Browser interaction is unverified. The local Chromium smoke check failed
  twice before the settings page mounted. The diagnostic run reported
  `net::ERR_ABORTED` on navigation to the local production build.
- Shared files touched. `docs/CONTRACTS.md` documents Settings, bindings,
  and the v2 ProgressionState and profile API. `src/config/settings.js` adds
  preference defaults and slider bounds. `src/config/progression.js` adds the
  starting profile's version. `vite.config.js` includes the settings entry in
  the production build. `docs/DEVLOG.md` records the handoff.
- Try it. Run `npm run dev` and open `/src/ui/settings.html`, or click
  **Settings** in the operations preview. Change a preference and reload to
  check persistence. Click **KeyR** in the Reload row, press W to see the
  conflict, then T to save. Use **Export JSON** to copy a backup before
  testing **Reset progress**. Paste the backup and use **Import and replace
  progress** to restore it.

## 2026-11-08 — Recon tags, mission HUD, and night vision (Codex)

- Done. Merged `main` into `ui-logic`, which was already up to date. Added
  mission-scoped drone tags with spotted and identified levels, a six-tag cap,
  and observation thresholds of 0.5 and 1.5 seconds. Tags clear on entity
  death. Black Current requires identifying the commander before neutralizing
  him. Added the snapshot-driven DOM HUD, its standalone demo, and the CSS
  night-vision tint and grain. All 80 tests and the production build passed
  before each commit. Checked the built demo in Chromium at desktop and 360px
  widths, including marker upgrades and removal and toggling night vision.
- Next. The core runner can create one tag registry per run, activate objectives
  before recon, and forward tag and death events to the objective tracker.
  Pass continuous visible observation time to the registry, project live tag
  positions into `HudState.tagMarkers`, and call `hud.setNightVision(enabled)`
  when the active night-vision mode changes.
- Half-finished / watch out. The demo plays fake snapshots. Live observation,
  projection, input, and HUD mounting belong to the core integration. The
  registry retains the position where the tag was placed or upgraded. Use
  the entity's current position for live marker projection.
- Shared files touched. `docs/CONTRACTS.md` defines `TagState`, updates the
  `tag-placed` payload, and adds `HudState` and the HUD mounting and toggle
  API. `src/config/recon.js` sets capacity and observation times.
  `src/config/missions/hvt-01.js` adds the required identification objective.
  `src/config/uiPreview.js` holds demo snapshots and timing. `AGENTS.md`
  adds the recon model to this lane. `vite.config.js` builds the demo entry.
  `docs/DEVLOG.md` records the handoff.
- Try it. Run `npm run dev` and open `/src/ui/hud-demo.html` on the Vite URL.
  Use **Next snapshot** to step through spotting, identification, and marker
  removal. Use **Play** to resume and **Night vision** to toggle the overlay.
  Run `node --test tests/tagging.test.js` to exercise recon and the HVT objective.

## 2026-11-08 — Gear, perks, and deployment checks (Codex)

- Done. Confirmed `ui-logic` and ran the merge from `main`, which was already up to date.
  Added gadget and perk definitions, pure perk application, automatic operation
  rewards, and loadout validation. The operations preview shows locked gear and
  perks with their requirements, and Deploy requires a valid loadout.
- Next. The mission runner can call `applyPerks` with the chosen perk IDs and use
  the validated loadout at spawn. Perk stat multipliers stack and the last
  distinct perk to set a flag wins. The order comes from the caller.
- Half-finished / watch out. The standalone preview uses simulated debriefs.
  Live gadget behavior and perk flag consumers belong to the core lane. Explicit
  purchases still use the existing currency and tier rules. The preview earns
  unlocks through debriefs.
- Shared files touched. `src/config/progression.js` defines gadget points, perk
  effects, and milestone requirements. `src/config/loadout.js` defines weapon
  slots and point budgets. `src/config/missions/rescue-01.js` prohibits breaching
  charges. `docs/CONTRACTS.md` records player stats flags, operation awards,
  mission gear restrictions, and the validator API. `docs/DEVLOG.md` records this
  handoff.
- Try it. Run `npm run dev` and open `/src/ui/index.html` on the Vite URL. Deploy
  on Nightfall once to earn Flashbang and Smoke grenade, return to the mission
  board, and open Nightfall again. Select both gadgets to see the slot and budget
  errors, then remove one to enable Deploy. Clear Cold Signal to earn Breaching
  charge and revisit Nightfall to see its mission restriction.

## 2026-11-08 — Mission events, phases, and debrief scoring (Codex)

- Did: Verified `main` was already merged into `ui-logic`. Cataloged the event bus,
  collected run stats from it, and added the briefing → recon → insertion → op →
  extraction → debrief sequence. Player or hostage death leads to a failed debrief.
  Tests drive the objective tracker, phase machine, and scoring through successful
  extraction and a player death after the rescue objective is complete.
- Next: Wire a live mission runner. Create run stats with a monotonic simulation
  clock in seconds and pass the same bus to the objective tracker and phase machine.
  Forward the mission's condition events to the objective tracker and forward
  `entity-died` to `phases.handleDeath`. Finish processing the triggering event
  and any objective changes before emitting `mission-ended`. Then call
  `scoreRun(stats.snapshot)` and pass the result to the debrief and profile award.
- Half-finished / watch out: The operations preview still uses its demo stats. The
  browser game needs the live runner and the producer wiring below. The event
  inventory includes events from the current core checkout that have yet to land
  on `main`. Elapsed time starts when the runner creates the collector.
- Shared files touched: `docs/CONTRACTS.md` documents the event inventory, adds
  `kind` to the death payload, documents the existing optional sound `source`,
  and specifies phase, stats, and scoring APIs. Scoring accepts the optional
  run outcome. The DebriefResult shape stays the same. `docs/DEVLOG.md` records
  the handoff.

### Game event wiring for Claude

| Game emits | Payload and when |
| --- | --- |
| `shot-fired` | `{ weaponId, origin, dir, ammo }` once per player round. Already emitted in core. |
| `actor-hit` | `{ weaponId, actorId, damage, point, distance }` once per player round that hits an actor. Already used for enemies in core. Use this for the requested `hit`. `shot-hit` is a separate world-impact event. |
| `entity-died` | `{ entity, kind }` once per death, with `kind` set to `enemy`, `civilian`, `hostage`, or `player`. Add `kind` to the existing enemy and player emissions. Use `entity: 'player'` for the player. |
| `entity-reached` | `{ entity, zone }` when an objective entity or item reaches the named zone, such as the hostage or the radio ledger at `extraction`. |
| `mission-ended` | `{ outcome: 'success' \| 'failed' }` once per run, after the terminal phase and all final objective updates. |
| `sound` | `{ position, loudness, type, source? }` for gunfire, movement, doors, and reloads. The existing core emits this for hearing. |
| `door-opened` | `{ id }` when a closed door is opened normally. Proposed event. Keep the existing `door-changed` and `sound` emissions. |
| `door-kicked` | `{ id }` when a closed door is kicked open. Proposed event. Keep the existing `door-changed` and `sound` emissions. |
| `tag-placed` | `{ entity, position }` when drone recon tags an entity. Proposed event. |

The tracker emits `objective-changed { id, state }` and the phase machine emits
`phase-changed { from, to, outcome?, reason? }` on the same bus.

Try it from `ui-logic` with `node --test tests/runStats.test.js tests/phases.test.js
tests/missionDebrief.test.js`, or run `npm test` for the full suite.

## 2026-11-08 — Validated missions, scoring, and persistent hub (Codex)

- Did: Merged main into the ui-logic worktree (already up to date). Added a mission
  validator and loader, three compound operations as data, and configurable scoring.
  The standalone hub uses validated missions and fake run stats, scores the run, and
  saves the award to localStorage at debrief. Tests and build passed before each commit.
- Try it: Run `npm run dev` from this worktree and open `/src/ui/index.html` on
  the Vite URL. Choose Nightfall → Configure loadout → Confirm loadout → Return to
  mission board. The clean run unlocks Cold Signal. Reload to verify the saved balance
  and tier.
- Next: Hook the live runner up to the validated mission and final objective snapshot.
  Tune scoring after playtesting.
- Watch out: All positions are placeholders and need adjusting once the real compound
  map exists. The guard archetype ID is provisional. The sample catalog has two
  missions below tier 3, while the profile requires three distinct clean clears to
  unlock tier 3. Black Current is visible but locked on a fresh profile.
- Shared files touched: CONTRACTS.md adds optional item spawns and documents Mission
  validation rules and the scoring input. DebriefResult retains its existing fields.
  Config adds the mission catalog and scoring weights, and replaces preview fixtures
  with raw demo stats and the initial loadout.

## 2026-11-08 — M4 logic and operations UI (Codex)

- Did: Implemented distance-based sound hearing, the event-driven objective tracker,
  localStorage-backed profiles, debrief awards, gear and perk purchases, and tier gates.
  Built a standalone mission board, briefing, loadout, and debrief preview with sample
  data. The 16 Node tests and production build pass. Headless Chrome verified locked
  missions, loadout limits, both debrief outcomes, credit updates, and narrow layouts.
- Try it: From the `ui-logic` worktree, run `npm run dev` and open `/src/ui/index.html`
  on the URL Vite prints. Select **Nightfall** for a successful debrief or **Cold
  Signal** for a failed one. The preview keeps changes in memory until reload.
- Next: During M2/M5 integration, publish configured loudness through sound emitters,
  feed the returned sound origins to enemy AI, activate the objective tracker and
  forward bus events from the mission runner, then apply and save each run's award.
  Use the actual mission and map data for the operations screens when available.
- Half-finished / watch out: The preview runs through fixture results. The briefing
  plots entry and extraction positions, and the loadout uses the current one-weapon
  catalog per slot. Live mission wiring and gameplay effects of gear and perks are
  integration work.
- Shared files touched: `docs/CONTRACTS.md` documents the listener input, tracker API,
  and persistence and award semantics. Existing data shapes were preserved. The
  debrief payout serves as the score for successful clears because the result has no
  separate score field. `src/config/progression.js` adds purchase prices, tier gates,
  and gadget limits. `src/config/uiPreview.js` adds isolated fixtures.
  `vite.config.js` adds the standalone preview as a separate build entry.
  `docs/DEVLOG.md` records this handoff. The existing `src/config/audio.js` radii
  were used without retuning.

## 2026-11-08 — M0 scaffold (Claude Code, Opus)
- Did: M0 done, committed on `main` (98ad513). Vite 5.4.21 + three 0.169.0 (pinned exact).
  `npm run dev` shows a blank night-sky scene (clear color 0x05070c) driven by the fixed
  60 Hz loop; `window.__game` = `{ game, scene, camera, renderer, input }`. `createGame()`
  is DOM/WebGL-free: event bus, ordered `g.systems`, `g.tick` / `g.time`. Every folder
  from ARCHITECTURE.md exists with importable stubs (all 44 non-main modules import
  cleanly in Node). `npm test` = 1 headless smoke test, green. `npm run build` clean.
- Next: **parallel lanes can start.** Claude → branch `core`, M1 gray box (ground + box
  buildings, pointer lock, walk/slow-walk/lean/crouch/vault, raycast gun with hit marks;
  fill `config/feel.js`). Codex → branch `ui-logic`: `soundModel.hearersOf`, objectives,
  progression, UI screens, with tests.
- Half-finished / watch out:
  - Stubs return `{}` / `[]` / `null`; signatures beyond `hearersOf` are not contracts yet.
  - `config/controls.js` has `kick: []` — kick key still undecided (DESIGN.md).
  - `config/audio.js` loudness values and `config/weapons.js` stats are placeholders.
  - `.gitattributes` forces LF everywhere (global `core.autocrlf=true` would have made
    checkouts CRLF). All files are LF now, so the "mixed endings" note shouldn't apply.
  - Git identity is repo-local: "tac-fps Dev" (mirrors mall-zombies).
  - The in-app Browser pane pauses requestAnimationFrame while hidden; check the loop with
    the pane visible (or after a screenshot), not from a background tab.
  - Not done: the "every src file is described in docs" forcing test from WORKFLOW.md.
- Shared files touched: created all of `src/config/*`; CLAUDE.md (Commands section);
  ARCHITECTURE.md (actual folder map, loop, coordinate conventions fixed: right-handed,
  +Y up, yaw 0 → −Z, +yaw = turn left, forward = (−sin yaw, 0, −cos yaw), pitch + = up,
  camera order 'YXZ'). CONTRACTS.md unchanged.

## 2026-11-08 — planning (Claude, Opus)
- Did: wrote the foundation docs — DESIGN, ARCHITECTURE, CONTRACTS, MILESTONES, WORKFLOW —
  plus CLAUDE.md and AGENTS.md. Design brainstormed with the project owner: single-player
  tactical FPS, Ghost Recon recon + Ready or Not CQB, hub/ops structure, mutual lethality,
  sound-driven AI, missions-as-data, perk-based progression. Controls locked.
- Next: **M0 — scaffold.** A fresh Claude Code (Opus) session: Vite + Three.js project
  that loads a blank scene, git init, folder structure per ARCHITECTURE.md, config stubs,
  node:test harness with one headless smoke test. Commit it. THEN start parallel lanes.
- Half-finished / watch out: nothing built yet — this is docs only. Do not start Codex's
  lane until M0 is committed (an empty repo gives two agents nothing to agree on).
- Shared files touched: created CONTRACTS.md (initial shapes — refine deliberately).
