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

## 2026-11-08 — M1/M2 review fixes (Codex)

- Done. Fixed the review findings on `codex/core-review-fixes`, based on M3
  at `c7a4b39`. Falls end the attempt, guards can hit an exposed leaned head,
  and vaults lift, cross and land with clearance checks. Player door use
  checks for obstructions, and restart closes doors and restores collision
  silently. Guards and the automatic rifle preserve fractional cadence.
  Actor IDs are unique across guards and civilians. The sandbox pauses
  simulation when pointer lock is released and builds HUD hints from the
  configured bindings. Updated the architecture and added coverage for the
  input adapter and stepper. All 121 tests and the build passed.
- Next. Playtest the new vault motion and a head-only peek, then verify that
  Escape pauses an active guard engagement and clicking resumes it.
- Half-finished / watch out. Chromium initially exited under the sandbox.
  The second run loaded the production build and verified the initial pause
  and reload hint. Its automated click did not acquire pointer lock, so
  pause after release and resume still need a manual check.
- Shared files touched. `docs/CONTRACTS.md` documents quiet door noise in
  both directions and specifies `shot-hit.enemyId` for guard impacts.
  Player impacts still carry `weaponId`. Config additions cover the fall
  plane, leaned head radius, near-door reach, and guard movement, hearing
  and navigation thresholds. `docs/ARCHITECTURE.md` and this log record
  the simulation and browser boundaries.
- Try it. From the fix worktree run `npm run dev`. Click to play and hold
  **S** from spawn until the fall ends the attempt. Press **R** to restart.
  Use **Escape** while a guard is active, wait with the overlay up, then
  click to resume. House-a's east window still vaults crouched.

## 2026-11-08 — M3: room-clearing loop (Claude Code, Sonnet) — branch `core`
- Did: four commits, each with `npm test` + `npm run build` green (108 tests now).
  1. **Patrols.** `config/missions/graybox-dev.js` is a real Mission-shaped dev mission (replaces
     `config.game.devSpawns`; `game.devMission` names it). `createGame({ mission })` spawns its
     `enemySpawns` / `civilianSpawns`, also on restart. A guard with a `patrolRoute` (looped
     `{x, z, wait?, yaw?}`) walks it, stands at waypoints, is interrupted by noise, and after
     investigate → search goes back to the waypoint it was heading to. New `patrol` AI state.
  2. **Navigation.** `world/navGrid.js`: lazy 0.25 m grid inflated by the guard's radius, 8-way A* to
     any free cell near the target with a clear line to it, string-pulled. Investigate and patrol walk
     paths, re-route when stuck, give up (search at once) when there is no way there. `g.nav`.
  3. **Doors.** `world/door.js` is a hinged leaf with an angle. F: slow swing (1.2 s), quiet. X: kick,
     fast (0.25 s), loud. Swings away from whoever opened it, is 4 collision/sight boxes while it
     moves, stops at a body in its way. Guards route through shut doors (small cost), stop, pause 0.4 s,
     open them (their noise, `source` = the guard) and wait for the leaf to clear. `doorView.js` rotates
     a pivot to the logic's angle.
  4. **Civilian.** `enemies/civilian.js`, `civilianManager.js`, `civilianView.js`. Cowers (crouched hit
     cylinder 1.0 m, back turned, stays down) at gunshots (anyone's), kicks, or seeing you within 7 m
     in its view. Player bullets kill it: `civilian-died` + `entity-died`. Guards' bullets only ever
     go for the player.
- Try it: `npm run build`, then `npm run dev`, click to lock, **F3** for guard states, **F4** god mode.
  Four guards, one civilian:
  - **guard-yard** loops the yard (z −2…6, x ±1.5) between house-a and house-b. Watch from the south
    gate: does his turn at the far corners give you a window to cross?
  - **guard-hall** walks house-b's hallway (z −5, x 5…13.5), passing the doorways of both back rooms.
  - **guard-house-a** walks between house-a's back and front rooms through the shut inner door:
    he stops, pauses, opens it and goes through. Stand in the front room, shut (F) the door behind
    him, wait.
  - **guard-shed** stands watch (no route). The **civilian** is in house-b's west room (x 4.6, z −10.8):
    he stays standing until a shot, a kick or he sees you close; then crouches facing away.
  Things to check: kick (X) house-a's front door from the yard — the house-a guard should come
  *through* the building (inner door), not round the outside. Open a door with F and watch it swing
  away from you; walk into the swing (it stops). Shoot into the air near the civilian, then look for
  his smaller hit cylinder.
  Knobs: `config/feel.js` → `doors` (`openSeconds`, `kickSeconds`), `config/enemies.js` →
  `guard.patrol` (`speed`, `waitSeconds`), `guard.nav` (door pause, stuck handling), `civilian`
  (`vision.range`, `cowerHeight`, `scaredBy`), `config/nav.js` (`doorPenalty`, cell).
- Next: M4 (drone, objectives wiring) or tune M3 by playing. A closed-door-aware `soundModel` is still
  the obvious Codex follow-up (a shut door should muffle noise); the stealth/awareness meter is still
  parked per DESIGN.md.
- Half-finished / watch out:
  - Feel not judged by a human: verified headless, plus one preview-pane check of the swing and the
    cower pose (that pane pauses rendering while hidden, so frames can look stale).
  - Guards open doors but never close them; patrol lanes through doors leave them open.
  - Navigation grid is built once; the swinging leaf of an OPEN door is not in it (open leaf hugs the
    jamb, so it only narrows the doorway by ~0.1 m).
  - Nav uses one grid sized for guards; civilians don't path. `behavior: 'flee'` acts as `cower`.
  - Civilian doesn't block bullets or sight for guards; guards ignore it entirely. Cowering is
    permanent, there is no calming down.
  - Kick key `X` is still provisional. `investigateTimeoutSeconds` went 15 → 30 because routes round
    walls can be long.
  - Changed M2 test assumptions on purpose: the hearing test used to expect a guard to stall at the wall;
    now a guard walks round it, so that guard is made blind in the test.
- Shared files touched: `config/game.js` (`devSpawns` → `devMission`), `config/enemies.js` (+`guard.nav`,
  `guard.patrol`, `civilian`; investigate timeout), `config/feel.js` (+`doors`), new `config/nav.js`
  (+ `config/index.js`), `config/missions/` (+`graybox-dev.js`), `game/events.js` (+4 civilian events),
  `docs/CONTRACTS.md` (`patrolRoute`, door `hinge` + leaf boxes, civilianSpawns), `docs/ARCHITECTURE.md`
  (folder map). Not touched: `src/ui`, `src/mission`, `src/progression`, `src/sound`.

## 2026-11-08 — Note: first playtest + load-bearing numbers (Claude Code, Sonnet) — branch `core`
- Did: docs only. Owner played M1/M2 and says movement and gun feel good for now (first human
  judgment; earlier entries were checked headless only). Good enough to move on; no polishing before M3.
- Feel numbers are safe to retune any time (all in `config/`, live-tweakable from the console): mouse
  `look.sensitivity`, `move.accel` / `decel`, `lean.*`, weapon `recoil`, fire modes, magazine counts.
- **Load-bearing: change these only deliberately.** Maps, doors and guard tuning are sized against
  them, so changing one means re-checking every map and the guard numbers:
  - Body size / eye height: `config/feel.js` → `body.radius`, `standHeight`, `crouchHeight`, `standEye`,
    `crouchEye` (door widths, corridors, window sills, guard sight points).
  - Vault limits: `vault.minHeight`, `maxHeight`, `reach` (cover and sill heights).
  - Walk / slow-walk speed: `move.walkSpeed`, `slowWalkSpeed` (room-clearing tempo; guard
    `reactionSeconds`, `fire.aimError`, `vision` and the sound radii in `config/audio.js` were set
    against these).
- Next: M3 (see the M2 entry and MILESTONES.md). Structural additions like sprint, aim-down-sights,
  head bob or weapon swap are new features, not retuning: plan them separately.
- Shared files touched: docs/DEVLOG.md.

## 2026-11-08 — Note: detection / stealth (Claude Code, Sonnet) — branch `core`
- Did: docs only. Added **Detection and stealth** to DESIGN.md. The fixed 0.4 s `reactionSeconds`
  (a guard kills you ~0.6 s after first sight, even one that hadn't noticed you before) is a
  stand-in for an awareness meter. Owner's call: leave it until the full stealth system is
  designed, so we don't build a partial version and rewrite it. Pointer comment added at
  `reactionSeconds` in `config/enemies.js` (comment only, no value change).
- Next: when stealth is designed, replace `createReactionTimer`'s fixed rate with an awareness
  meter (readiness, exposure, noise, first-shot warm-up); see the DESIGN.md section for the ideas.
- Half-finished / watch out: for playtesting, bump `reactionSeconds` to ~1.0–1.5 or use F4 god mode.
- Shared files touched: docs/DESIGN.md, docs/DEVLOG.md, config/enemies.js (comment).

## 2026-11-08 — Asset pipeline (Claude Code, Opus) — branch `core`
- Did: set up how outside models/sounds get in. **Budget is $0** (owner): free/CC assets only.
  - `docs/ASSETS.md`: what's code vs asset, free sources, license rules (CC0/CC-BY ok, avoid
    -ND/-NC, web-distribution catch, no brand names on screen), Blender fix-up checklist
    (metres, grip origin, barrel along Blender +Y, `muzzle` empty, `mag` object, budgets).
  - `CREDITS.md`: one row per asset, added before the asset is committed.
  - `src/config/assets.js`: per-weapon `model` path + fit (scale/rotation/offset/muzzle);
    `model: null` = gray box. `src/assets/models.js`: browser-side glTF loader (cached,
    cloned). `weapons/viewModel.js` uses the model when set, puts the flash at the
    model's `muzzle` node, and keeps the gray box if the file is missing/broken.
  - `public/assets/weapons/`, `public/assets/audio/` created (empty).
  - Verified with a throwaway generated `.gltf` (loaded, stand-in swapped, flash moved to
    `muzzle`) and a missing path (rejected → gray box stays). Test file removed.
- Next: pick a free low-poly rifle + pistol that match each other, run them through the
  ASSETS.md checklist. Then gunshot sounds (needs an audio loader in `src/audio/`).
- Half-finished / watch out: no models committed yet; sound loading not built. View model
  shows the default weapon only (no weapon switching yet).
- Shared files touched: new `src/config/assets.js` (+ `config/index.js` export),
  CLAUDE.md (docs table), ARCHITECTURE.md (folder map: `src/assets/`, `public/assets/`).
  Committed only my hunk of `src/main.js` — the in-progress door/footstep work in the
  working tree was left uncommitted and untouched.

## 2026-11-08 — M2: something shoots back (Claude Code, Sonnet) — branch `core`
- Did: merged `ui-logic` into `core` first (e33a1b5; only DEVLOG conflicted, all entries kept) so
  `soundModel.hearersOf` is Codex's real one. Then three commits:
  1. **Enemy.** `config/enemies.js` → `guard`. Pure `enemies/ai/perception.js` (cone, line of
     sight with the raycast passed in, head + torso sight points so peeking a corner counts, reaction
     timer), `ai/stateMachine.js` (idle → engage; alert → investigate → search → idle), `ai/aim.js`
     (aim error as a random point in a cone), `enemyManager.js`. Enemy bullets are rays with aim error
     tested against the player's cylinder (new `rayVsCylinder` in `world/collision.js`) and walls;
     misses leave hit marks. Player bullets hit enemies via `hitscan` (`actor-hit` event).
  2. **Lethality.** Player 100 hp, guard hit 50 → two hits. Rifle (100) kills a guard in one, pistol
     (60) in two. `player/health.js`: every death goes through `onPlayerDown(g)`; `g.state` is
     `'playing' | 'dead'`; dead freezes player + gun; R (the reload action) → `g.restart()`.
     Debug (`g.debug`, keys in `main.js`): **F2** spawn unaware guard ahead, **F7** hostile guard,
     **F4** god mode, **F6** clear guards.
  3. **Hearing.** `weapons/noise.js` (shots, suppressed, reload, enemy gunfire), `player/footsteps.js`
     (one per 1.7 m; slow-walk scaled by `slowWalkFootstepScale`), `world/door.js` (+ `doorView.js`):
     three doors in the gray box; **F** opens/closes (quiet), **X** kicks (loud, provisional key).
     Enemy manager listens to `sound`, asks `hearersOf`, and `hearSound` turns the enemy toward it,
     then it walks there, searches, and goes back to idle. Seeing the player beats hearing.
  Tests: 71 green (perception with fake raycast, reaction delay, aim error bounds, both-way lethality,
  death/restart, noise sources, door blocking sight, hearing → turn → investigate). Hearing/LOS/reaction
  tests were mutation-checked (break the code, watch them fail).
- Try it: `npm run dev`, click to lock. Three guards are placed (`config/game.js` → `devSpawns`): house-a's
  back room (watching its inner door), the shed (watching its door), and the yard north of the cover
  crates. Guard colour = state: grey idle, pale while it's spotting you (the reaction delay), amber
  alerted/investigating, red engaged. F3 lists their states.
  Pay attention to: does peeking a corner (Q/E) feel scary — can you shoot first in the 0.4 s reaction
  window? Fire a shot from the yard: do the guards inside turn toward it? Kick a door (X) near house-a:
  the back-room guard should react from ~8 m. Slow-walk (Shift) vs walk past a guard blind to you:
  footsteps only reach 4 m (1.6 m slow) so they rarely matter yet. F4 for god mode while tuning.
  Knobs: `config/enemies.js` (`reactionSeconds`, `fire.aimError`, `fire.rpm`, `vision`),
  `config/audio.js` (radii, `footstepStride`), `config/feel.js` (`health.max`, `interact`).
- Next: M3 — patrol routes, pathfinding or at least door-aware investigating, slow/kick door opening
  with real swing, a cowering civilian.
- Half-finished / watch out:
  - Feel not judged by a human yet: I checked it headless and by stepping the sim in the preview pane.
  - Investigating is a straight-line walk; it gives up when blocked (a guard that hears a kick from
    the next room just stands at the wall, then searches). Enemies can't open doors.
  - An open door just disappears (placeholder visual). Closing a door on someone pushes them out.
  - Engaged enemies stand and shoot; after 1.2 s blind they investigate where they last saw you.
  - No headshots, no cover use, one hit cylinder per body. Crouch isn't quieter.
  - Kick key `X` is provisional: DESIGN.md still hasn't decided hold-F vs a dedicated key.
  - The Browser pane pauses `requestAnimationFrame` while hidden, so HUD text can look stale there.
  - The working tree was shared with another session (asset loading: `weapons/viewModel.js`,
    `config/assets.js`, `config/index.js`, `src/assets/`, `public/`, one line in `main.js`). I did not
    commit any of it.
- **For Codex (not touched, `src/sound/`):** `hearersOf` is distance only, so a gunshot is "heard" through
  walls at full strength. Wall/door occlusion (a closed door should dampen loudness) is the obvious next
  upgrade; the event shape can stay. Also: events carry an optional `source`; objectives can now
  listen for `entity-died` with `entity: 'player'` or a guard id, and `player-died`.
- Shared files touched: `config/enemies.js`, `config/audio.js` (+`footstepStride`, `footstepMinSpeed`),
  `config/feel.js` (+`health`, `interact`), `config/controls.js` (`kick` → X, provisional),
  `config/game.js` (+`devSpawns`), `config/render.js` (+`colors.door`), `config/maps/graybox.js`
  (+`doors`), `game/events.js` (new events), `index.html` (HUD styles). CONTRACTS.md: Map gained
  `doors`; SoundEvent gained optional `source`.

## 2026-11-08 — M1: fire discipline (Claude Code, Opus) — branch `core`
- Did: made sustained full-auto a bad idea, per owner feedback ("too easy to spray").
  - Fire selector: rifles start on **semi**; **B** cycles semi ↔ auto (`fire-mode` action,
    `fire-mode` event). Pistol is semi-only.
  - Recoil (`weapons/recoil.js`) rewritten: kick ramps up per shot in a string (cap 3×),
    sideways drift in one direction per string + jitter, and only 40% recovers (after
    0.12 s) — the rest moves the player's aim for real (`player.addAim`), so you pull
    down yourself. Measured, rifle on auto: 3 rounds settles 1.4° up, 10 rounds 8°,
    a full mag 29°. A string resets after 0.3 s off the trigger.
  - Magazines: 4 spare mags; reload swaps in the fullest spare and keeps the partial one
    (empty ones are dropped). Ammo is finite. HUD: `SEMI  30 / 30  4 mags`.
  - Tests: 19 green (selector, cadence, mag rules, ammo runs out, string climbs more than
    spaced shots and some climb is permanent).
- Next: play-tune `config/weapons.js` → `recoil` alongside `config/feel.js`. Gunfire noise
  (M2) is the other half of fire discipline.
- Half-finished / watch out: no invisible random spread, on purpose (recoil you see and
  fight, not dice). Mags don't refill anywhere yet. Gun model + wall clipping still later.
- Shared files touched: `config/weapons.js` (`fireMode` → `fireModes`, + `spareMags`, new
  recoil fields), `config/controls.js` (+ `fire-mode`: B), CONTRACTS.md (Weapon def
  updated to match), DESIGN.md (Controls: B selector, mag-based reload).

## 2026-11-08 — M1 gray box, first playable pass (Claude Code, Opus) — branch `core`
- Did: the whole M1 checklist, first pass, ready to be tuned by playing.
  - World: `config/maps/graybox.js` (walled compound: 3 buildings with doorways, interior
    rooms, crouch-height windows, low walls + crates outside). `world/blocks.js` turns Map
    data into AABBs (ground included); `world/collision.js` = ray vs box, cylinder pushout,
    support/headroom queries. `world/worldView.js` draws it (night lights, fog, 1 m grid).
  - Player (`player/controller.js`, pure logic): walk 2.6 / slow-walk 1.3 m/s with accel,
    toggle crouch (won't stand without headroom), hold-lean Q/E (eye clamped off walls,
    camera roll), vault (Space: over thin things, onto deep ones, crouched through windows;
    0.35–1.2 m tall). Step-up 0.3 m. No jump, no sprint.
  - Gun (`weapons/weaponState.js`): carbine, 600 rpm auto, 30 rounds, R reload 2.4 s,
    hitscan from the (leaned) eye, recoil kick that settles back. Hit marks
    (`weapons/hitMarksView.js`), box gun + muzzle-flash light (`weapons/viewModel.js`).
  - main.js: pointer lock (raw mouse where supported), click-to-play overlay, crosshair dot,
    ammo, F3 debug readout (pos/speed/stance/lean/fps).
  - Input gained `actionPressed` / `endTick` (edge presses survive between ticks).
  - Tests: 16 green — world geometry/collision, player outcomes (walls stop, doorways pass,
    vault cases, headroom, lean clamp), weapon cadence/semi/reload/hit.
- Next: **play it and tune** (`npm run dev`, click, F3). Likely first knobs, all in
  `config/feel.js`: `look.sensitivity`, `move.walkSpeed` / `slowWalkSpeed` / `accel`,
  `lean.offset` / `roll` / `rate`, `vault.duration`. Live-tweak without reload:
  `__game.game.player.stats.move.walkSpeed = 3`. Candidates after tuning: head bob /
  footstep sway, a live tuning panel, a dedicated kick key decision, weapon switch.
- Half-finished / watch out:
  - Recoil fully recovers (no permanent climb); fire mode is per weapon, no selector.
  - Vault ignores collision mid-motion (checked up front: mid-point + landing must fit).
  - The view-model gun can clip into walls (no separate render pass yet).
  - Hidden Browser pane = rAF paused; I verified by stepping `g.update()` from JS +
    screenshots, so *feel* hasn't been judged by a human yet.
- Shared files touched: `src/config/*` (feel filled in; weapons gained fireMode,
  reloadSeconds, range, recoil numbers; render gained lights/colours/viewModel/hitMarks;
  game gained startMap/seed; new `config/maps/`). CONTRACTS.md: **new draft Map shape**,
  Weapon def gained `fireMode`, `reloadSeconds`, `range`, recoil fields. ARCHITECTURE.md:
  logic-vs-view rule, game object, input interface, folder map.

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
