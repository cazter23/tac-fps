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

## 2026-11-22 — 006 detection and alert fixes, rebuilt on main (Claude Code / Opus 5.5) — branch `detection-alert-fixes`
- Did: rebuilt task 006 fresh on main (owner's choice over merging the old `detection-fixes`
  branch, which was used as reference only and is NOT merged; it can be deleted later).
  1. `a99b72a` H1 (fix-bug, reproduced first): noise after damage via new `shot-resolved`; a heard
     unsuppressed shot starts a 1.5 s call-in (`callin-*` events), and only a completed call raises Alarm.
  2. `5dcf8cd` A round landing within 3 m, or an ally dropping in view, turns guards to the shooter.
  3. `cb6500e` Gunshots carry 60 m (beyond 35 m sight); suppressed stay 5 m.
  4. `117cd86` Response by distance (`enemies.compoundResponse`): Suspicious sends only guards within
     15 m to spread-out spots; Alarm sends the 2 nearest to hunt last-known (goes cold after 12 s)
     and the rest to hold around the objective, reinforcements hunt. Guards return to their post
     (new `return` state). Nobody goes deaf. A guard turning to a sound is no longer reset by each
     new one (the freeze the trial merge found).
  5. `8783306` Crouch-walk footsteps 0.65 of walk; footsteps carry `pace`; the escort follows the
     player's measured pace.
  6. `bb09480` Guard bullets hit any civilian: `collateralCivilians` on stats, DebriefResult, debrief.
  7. `2c0fd3d` R4: `config.stealth` in the index, injected into `createAlertSystem`.
  8. `0d4ee3b` Handler radio lines (mission data `handlerRadio`), warning 5 s before reinforcements.
  9. `ebb3863` Death recap on the result screen (repeats the handler's warning for reinforcements).
  10. `cd7cbf8`, `b6a0582` Readability: rifle across the guard's chest, pale civilians, hands up when cowering.
  11. `8f0ef19` Bug fix (existed since 004, reproduced on plain main): a crowd of guards jammed at
      Nightingale's east stairhead waiting on a side door they stood in the swing of. Plus
      Nightingale multi-floor sims for Alarm holders and reinforcements under fire.
- Try it: `npm run dev`, open `/?mission=nightingale&insertion=front` (or `/src/ui/index.html?preview`
  and deploy Nightingale). Debug: F4 god mode, F3 readout, F2/F7 spawn guard (unaware/hostile),
  F6 clear guards, F8 next map anchor, R restart.
  Route: slip into the yard and shoot the yard guard from behind with no one else near: no Alarm.
  Then shoot one near a second guard and watch the 1.5 s before Alarm (drop him first to stop it).
  Crouch-walk past a guard's back. After Alarm, wait for the handler's front-gate warning,
  then reinforcements walking in; die to one and read the recap.
  Watch for: Did any death feel like it came from nowhere? Could you tell guards from civilians
  at a glance at night? Did the 1.5 s call-in feel fair and readable? Did the yard feel alive,
  not frozen, after a noise? Knobs: `enemies.guard.hearing.callinSeconds`, `audio.loudness.gunshot`,
  `enemies.compoundResponse.suspiciousRadius`/`alarmResponders`, `stealth.reinforcementWarningLeadSeconds`.
- Next: owner playtest of the above; then task 003 (awareness meter) can use `compoundAlerted`
  and the call-in events.
- Half-finished / watch out: the call-in is a timer only (no radio animation or bark yet), and
  "breaking it off" is only killing him. Nobody calls in on *seeing* the player yet. A guard who
  engages alone with no one in earshot never raises Alarm. The readability check was done by
  screenshot in the browser pane, not by the owner. Guards still use debug state colours.
- Decisions I made: (a) A door kick (25 m) is now quieter than an unsuppressed shot (60 m); the
  old order had kick > shot. (b) At Alarm, nobody leaves his role for a sound: the player's
  noise refreshes last-known, allies' noise is ignored; allies' doors and footsteps are ignored
  at every level. (c) A call-in's heard position doesn't override a fresher sighting. (d) Hostage
  deaths from guard fire also count as collateral (executions don't). (e) The recap quotes the
  handler's warning line rather than naming a site. (f) Civilians are now pale stone, guards
  stay dark slate. (g) Alarm holders guard the first required non-extract objective target,
  falling back to the hostage.
- Shared files touched: `src/config/{enemies,audio,stealth,render,index}.js`, mission data
  (`graybox-dev.js`, `contracts.js`), `docs/CONTRACTS.md` (shot-resolved, call-ins live,
  alert-cause-updated, consequence-warning, handler-radio, entity-died source, collateral,
  crouch-walk pace, handlerRadio), `docs/design/stealth.md`, `progression-and-economy.md`, task index.

## 2026-11-22 — 015 test speed (Claude Code / Sonnet 5.5) — branch `test-speed`
- Did: (1) `npm test` and `npm run test:full` pass `--test-concurrency=2`. (2) Heavy sims
  (`floorsAi`, `liveMission`, `nightingaleMission`) moved to `tests/slow/`; `npm test` is the
  fast tier (384 tests, ~5 s), `test:full` runs all 410 (~7 s). Before the change the uncapped
  suite took ~4 s, so the 15 s target was already met; the gain is the two-core cap. Convention in
  `docs/tests.md`. (3) Testing rules aligned in CLAUDE.md, AGENTS.md and the session-handoff,
  integrate-branch and fix-bug skills; session-handoff now says to stop dev servers and previews.
  (4) Codex lane split removed from CLAUDE.md, AGENTS.md, MILESTONES.md, WORKFLOW.md.
  (5) integrate-branch now fast-forwards main inside the main folder and never leaves it detached.
- Try it: `npm test`, then `npm run test:full`.
- Next: housekeeping, the owner decides which stale worktrees to remove (merged branches:
  audio-synth, audit-fixes, codex/core-review-fixes, core, design-alignment, desk-hub, integration,
  map-graph, mapgraph-builder, scoring-cleanup, skills, stealth-alert, ui-logic). Unmerged, keep:
  audit-gemini, review, weapon-models, detection-fixes. Dirty state of worktrees not checked.
- Half-finished / watch out: a worktree-isolated session cannot run `git -C <main folder>`, so
  the owner ran the main fast-forward by hand; the new integrate-branch procedure is untested.
- Decisions I made: threshold for slow tests is about 0.5 s per file; used a `tests/slow/`
  directory convention rather than file naming.
- Shared files touched: CLAUDE.md, AGENTS.md, package.json scripts, docs, skills. No config or contracts.

## 2026-11-09 — Task 012: operator’s desk and outfit reputation (Codex) — branch `desk-hub`

- Did:
  1. `1ac45dd` Illustrated desk scene with three SVG fallback stages and drop-in PNG support.
  2. `14a0256` Configurable hotspot hitboxes, keyboard and standard gamepad navigation, and a dev overlay.
  3. `a4ddd21` All six destinations, armory kit and restocking, and persisted intel and settlement records.
  4. `263a6d1` Weighted reputation, tier and room thresholds, and v5 migration.
  5. `ca85b79` Debrief returns to the desk. Screen transitions respect reduced motion and restore hotspot focus.
  6. `8826d9a` Regression coverage and browser-driven refinements for focus and narrow layouts.
- Try it:
  1. Run `npm run dev` and open `/src/ui/index.html` on the printed URL. Tab or hover across the desk.
     Add `?hubDebug=1` to outline the six hitboxes while aligning art.
  2. Laptop → Graybox Rescue → Configure loadout → South gate → Deploy. Click to play.
     F4 toggles god mode, F6 clears guards, and F3 shows the position readout.
  3. Cross the yard to house B. Use F to recruit the hostage in the west room and walk
     them back to the south gate extraction zone. View the invoice, then Return to desk.
  4. Check the safe, phone, corkboard and wall map. Does the desk feel like a place between
     jobs? Did you find the board and locker on sight? Did the invoice and follow-up make the
     job feel like work for an outfit? Did the room change register?
  5. For a quick repeat, open `/src/ui/index.html?preview` and deploy on Nightingale.
     Adjust hitboxes and stage thresholds in `src/config/hub.js`, and reputation weights and
     tier thresholds in `src/config/progression.js`.
- Next: Drop in the three owner-supplied PNGs, align each stage with the overlay, and credit
  the source when the actual art is committed. Owner playtest the mood and progression pace.
- Half-finished / watch out: 410 tests and the production build passed after checking against main.
  Vite reported its game bundle size warning. Headless Chrome verified native keyboard activation,
  a simulated standard controller, phone and desktop layouts, every destination, a temporary PNG,
  all three stages, a scripted live extraction and a simulated preview run. Physical controller,
  audible mix and manual mission play still need the owner's check. Legacy history starts with
  the first new settlement, while active purchased intel carries into the archive.
- Decisions I made: The room letterboxes to preserve every object on narrow displays. Failed
  runs below Alarm are recorded as Quiet, and old results with missing alert data can be
  Unclassified. The safe shows five invoice summaries. The armory validates its default kit
  against the highest unlocked tier, then each deployment validates against its own limits.
- Shared files touched: `src/config/hub.js`, `src/config/progression.js`, `docs/CONTRACTS.md`,
  `docs/design/hub.md`, `docs/design/progression-and-economy.md`, and this DEVLOG.

## 2026-11-09 — Task 007: scoring cleanup (Codex) — branch `scoring-cleanup`

- Did: Removed the speed and accuracy bonuses in `d2ddbb2`. Both stats appear
  above the invoice. The five-style regression covers ghost and loud payouts,
  including the civilian deduction. Integrated at `ed029a5`.
- Try it: Run `npm run dev`, open `/src/ui/index.html?preview`, open Nightingale's
  briefing, configure the loadout, and Deploy with **Success · quiet clear**.
  Check **Run statistics** and the 300-credit **Performance award**.
- Next: Desk-hub work can merge the updated main.
- Half-finished / watch out: All 405 tests and the production build passed on
  the merged branch. Headless Chrome verified the simulated debrief.
- Decisions I made: Used Nightingale for the browser check because Graybox
  Rescue appears in the live hub only.
- Shared files touched: Scoring config, CONTRACTS.md, progression design, and DEVLOG.

## 2026-11-09 — Task 004: MapGraph to 3D builder, Nightingale playable (Claude Code / Fable 5.2) — branch `mapgraph-builder`
- Did:
  1. `867dc57` Validator rule and east stairwell fix. `validateMap` rejects a door or opening that
     faces a stair run without a landing or a body-width walkway, and warns on flights too steep to
     walk at pace. Nightingale's east hall door moved to the stairhead, the holding-room door to the
     foot, and the east run shortened by 0.5 m.
  2. `11e8679` Checkpoint A. `world/graphWorld.js` builds a room graph into the same box world as
     the legacy builder: floor slabs, stair steps with the floor cut open above, waist-high railings,
     walls, roofs, cover, doors at each floor's height. `buildWorld` picks the builder by shape.
     The player follows steps down without leaving the ground, the eye follows a flight's slope,
     railings can be vaulted into the stairwell. The world view batches boxes per kind.
  3. `4d9cfb7` Checkpoint B. `world/navGrid.js` has one grid layer per floor, linked by stairs.
     Guards and the hostage follow the ground up and down steps. Arrival and door checks are
     floor-aware. Open door leaves block navigation outside their own doorway.
  4. `ebdee82` Checkpoint C. Nightingale deploys from the hub, with the extract objective, result
     titles and Alarm reinforcements at the front approach. The briefing shows the room-graph plan
     with a floor selector. The audio listener's floor follows the player's height.
- Try it: `npm run dev`, open `/src/ui/index.html`, pick **Nightingale**, switch floors on the
  briefing plan, deploy from either insertion. Main building is on the north side of the yard:
  west door then north along the railing for the west stairs, or the south-east yard door for the
  east stairs. Free the aid worker in the basement with F, leave by the other staircase, walk to the
  green ring outside the north-east wall. Direct play: `/?mission=nightingale&insertion=service`.
  F4 god, F6 clear guards, F3 readout with floor, F8 hop between map anchors.
- Verified: 400 tests and the production build pass. Headless runs walk the mission by keys from
  both insertions, down one staircase and up the other, to success. Chrome ran hub, briefing,
  deploy, a scripted finish, debrief and reload. Stair numbers: west 16 steps, 0.20 m riser,
  0.375 m tread, 28.1°; east 16 steps, 0.20 m, 0.3125 m, 32.6°. On the flights the player walks at
  full pace, guards at 2.20 and 1.40 m/s (their investigate and patrol speeds), the hostage at
  2.57 to 2.59 m/s.
- Next: owner playtest of the full route by hand. Task 006 can build on the floor-aware
  movement: `actions.sameLevel`, `groundFollow`, waypoints with `y` (CONTRACTS.md, "Navigation
  across floors"). Real guard placement for Nightingale. Intel overlays on the briefing plan.
- Half-finished / watch out:
  - Hearing has NO occlusion between floors: it is plain 3D distance, so a basement shot reaches
    the hall above unmuffled. This is the hook for the muffling work.
  - The east stairhead is tight. Its hall door, opened from the hall, rests across the yard
    doorway. Guards route through the hall and the player can close it with F.
  - Ceilings and slab undersides render near-black under the current hemisphere light.
  - A guard waiting at a stair foot can stand with a boot on the first step (0.2 m up).
  - Real pointer-lock play, the audible mix and the generator level were not checked by hand.
  - Raycasts loop over every box (207 on Nightingale). Fine now; a bigger map may want a grid.
  - `.claude/launch.json` in this worktree has an uncommitted `mapgraph-dev` entry on port 5183,
    because another dev server held 5173.
- Decisions I made:
  - Stair steepness is a validator warning, not an error: two existing fixtures use steep stairs.
  - Railings are solid panels 0.9 m high (1.0 m hid a body on the stairs from a standing eye).
    Vaulting one lowers you `vault.maxDrop` and you fall the rest (`vault.railMaxDrop`).
  - The floor above a flight is cut only where a standing body needs headroom, so the lowest
    steps stay roofed over.
  - MapGraph maps draw the 1 m grid on open ground only. Flat terrain extends 12 m past the map.
  - Cover authored `standable: false` can never be climbed onto.
  - Guards and the hostage never drop off ledges or vault. Windows stay player-only.
  - Three stairwell door hinges flipped (`main-west-entry`, `main-hall-west`, `holding-east`) so an
    open leaf does not lie across the way to the stairs.
  - The hostage's "wait clear of a shut door" rule now only applies when it walks at the door.
  - PLACEHOLDER guard layout (owner request): three of the seven generated yard patrols moved
    indoors (ground hall, holding room, a patrol on the west stairs). Four yard lanes remain a
    generated row. Not mission design.
  - Reinforcements arrive at `front-approach` (owner approved). Kill plane is 5 m below the lowest floor.
  - Tests edited: `liveMission.test.js` and `loadMission.test.js` pinned Nightingale as
    unbuildable and now check Proxy; `nightingale.test.js` follows the new guard layout.
- Shared files touched: `config/nightingale.js` (door positions, hinges, anchors),
  `mapgraph/validateMap.js` and `mapgraph/geometry.js` (new rule, `stairGeometry`),
  `config/mapGraph.js`, `config/feel.js`, `config/enemies.js`, `config/render.js`,
  `config/game.js`, `config/maps/index.js`, `config/index.js`, new `config/worldBuild.js`,
  `config/missions/contracts.js`, `ui/briefing.js`, `ui/operations.css`, `docs/CONTRACTS.md`,
  `docs/ARCHITECTURE.md`, `docs/design/maps.md`, `docs/design/stealth.md`.

## 2026-11-09 — Tasks 009 and 010: weapon models and placeholder hands (Codex) — branch `weapon-models`

- Did: Added low-poly gloves and sleeves for both fitted weapons in `3b39adf`.
  Reload lowers the weapon and raises it by the end of the magazine change.
  Switching lowers the outgoing weapon and raises the selected one. The combined
  branch includes main through `c233b0d`. All 357 tests and the build passed.
  Moved both gun-and-hands assemblies 4 cm closer at the owner’s request.
  Both sleeve poses still clear the near plane at full recoil.
- Try it: Open `http://127.0.0.1:5189/` with Vite running from the task worktree,
  click to play and press F6 to clear guards. At the south gate, fire, tap R
  and let the weapon return. Tap V to watch the swap, then repeat with the
  other weapon. Lean with Q and E. Try 50°, 75° and 110° in pause Settings.
  Check that the grip reads as held and that reload and switch are easy to
  distinguish. Tune hand placement in `src/config/assets.js` and motion timing
  in `src/config/render.js`.
- Next: Fast-forward both tasks together once the owner releases the main
  checkout. Replace the placeholder hands with rigged arms in the look-and-feel phase.
- Half-finished / watch out: Chrome verified recoil, muzzle, reload clearance,
  switch, both leans and the missing-file fallback at the three FOVs before the
  final rifle sleeve angle adjustment. The browser debug endpoint failed to
  start on follow-up runs. A direct Three.js check verified the final sleeve
  near-plane clearance at full recoil and checked both full reload poses and
  the rapid-switch reversal. The first browser pass captured idle and firing
  screenshots in `node_modules/weapon-hands-qa/`.
- Decisions I made: Used rigid faceted gloves and tapered sleeves in model space.
  The switch animation is visual and gameplay selects the weapon immediately.
  The gray boxes omit the hands and flash from the front face.
- Shared files touched: `src/config/assets.js` holds per-weapon hand positions,
  `src/config/render.js` holds geometry, colors and timing. Updated the art
  implementation status and this log.

## 2026-11-09 — Task 009: first-person weapon models (Codex) — branch `weapon-models`

- Did: Fitted the CC BY 4.0 Carbine and Sidearm in `d585cf8`. Both use metre-scale
  geometry, a grip origin, a separate magazine and a muzzle anchor. The
  Carbine is 11,632 triangles and 1.24 MB. The Sidearm is 3,652 triangles and
  349 KB. Both use solid materials. All 357 tests and the production build passed.
- Try it: Run `npm run dev` from this worktree and open `http://localhost:5173/`
  or the URL Vite prints. Click to play, press F6 to clear guards and stay at
  the south gate. Fire with left click, reload with R, switch with V during a
  reload, then lean with Q and E. Use Escape → Settings to try 50°, 75° and
  110° FOV. Check whether both silhouettes read at night, whether the stock
  obstructs the aim point, and whether the flash feels anchored to the barrel.
  Fit knobs are each weapon's offset and rotation in `src/config/assets.js`.
- Next: Fast-forward main from the task worktree once the owner releases the
  main checkout. Then use the playtest above to judge the final framing.
- Half-finished / watch out: Headless Chrome used a simulated pointer lock
  and verified firing, reload, switching and lean at all three FOVs. Blocking
  each GLB separately produced a working gray box and a fallback warning.
  At 75° the screenshots show both weapons idle and with the muzzle light on.
  They are in this worktree's `node_modules/weapon-qa-screenshots/` as
  `rifle-basic-idle.png`, `rifle-basic-firing.png`, `pistol-basic-idle.png` and
  `pistol-basic-firing.png`.
- Decisions I made: Edited the source glTF directly and converted it to GLB.
  Removed the loose display rounds, retained the original dimensions, softened
  the material response in night lighting and angled the weapons slightly
  toward the aim point. The rifle stock sits partly below the frame at 75°.
- Shared files touched: `src/config/assets.js` records model paths, fit and
  muzzle defaults. `CREDITS.md` records the source, CC BY 4.0 and changes for
  each weapon. Updated the art implementation status and this log.

## 2026-11-09 — Firefox controls freeze after deploying (Codex) — branch `integration`

- Did: Reproduced the Firefox render-loop exception after the play click.
  Its AudioListener provides `setPosition` and `setOrientation` in place of
  the AudioParams the spatial mixer was trying to update. The mixer now
  supports both listener APIs. Added a regression that failed before the fix.
- Try it: Hard-refresh the deployed game in Firefox, click to play, then
  try WASD, mouse aim, left-click fire and Escape to pause.
- Verified: All 357 tests and the production build passed. The built game
  moved, aimed and fired in headless Firefox after audio unlocked.
- Half-finished / watch out: Headless Firefox rejected native pointer lock
  because its document lacked focus. The browser test simulated the
  pointer-lock event. Normal desktop pointer capture remains a manual check.
- Shared files touched: DEVLOG only.

## 2026-11-09 — Graybox integration, Checkpoint C (Codex) — branch `integration`

- Did: Resumed Checkpoint B at `da6f268` on `integration` after verifying and
  detaching its previous clean worktree. The operations room now plays ambience
  and deploys Graybox Rescue to the game page with the selected insertion and
  validated loadout. The game freezes and scores the run. The hub settles it
  once and shows the saved invoice. The simulation preview is development-only
  at `/src/ui/index.html?preview` with a separate profile.
- Did: Mounted the live contract HUD with ammo, alert, objectives, extraction
  distance and the hostage prompt. The game disposes input, event listeners,
  views, audio and pointer lock when leaving. Guard state colors remain visible
  until the awareness work.
- Did: Nightingale passes the two-entry check and uses named geometry anchors
  with mission-owned actors, patrol routes and insertion and extraction choices.
  Lullaby is gated on live capture support. Removed the unused drone and mission
  loader stubs and the alert RNG parameter. Updated the architecture, design
  status and gear and perk milestone notes.
- Reproduced: Aimed interaction with the swung door leaf, restart leaks in tick
  and time counters, generated IDs, decals and tracers, and unseeded hit mark
  transforms. Each failed before its fix. Standing still after dying and
  restarting stayed silent in the baseline reproduction.
- Verified: All 356 headless tests and the production build passed after merging
  main into integration. Vite reported its existing chunk-size warning. Chrome
  completed the production hub, scripted rescue, shared HUD, invoice and debrief
  reload without a duplicate award. The development preview wrote only to its
  isolated profile. The gate sight test adds a sentry to the test mission and
  uses the default guard tuning.
- Try it: Run `npm run dev` from the integration worktree. Open
  `http://localhost:5173/src/ui/index.html` and pick **Graybox Rescue**, choose
  **South gate** and deploy. Go north through the gate and keep east of the
  yard crate. Enter house B at x 12, z -4, turn left down the hall and right
  into the west room at x 6, z -6.5. Face the orange hostage and press F when
  prompted. Retrace the route to the center of the green ring and choose
  **View debrief**. F3 shows coordinates, F4 toggles god mode and F6 clears
  guards for a route check. Try the run with guards present to judge warning
  readability, escort tension and the sound mix.
- Next: Owner playtest, then the director's phase-one tasks. Nightingale awaits
  the 3D MapGraph builder.
- Half-finished / watch out: The browser rescue used scripted input with guards
  cleared. Native pointer lock and the audible mix need the owner playtest.
  Recon, gadget use and most authored operations are still future milestones.
- Decisions I made: Graybox Rescue is a permanent starter offer at 500 credits
  base pay. The deployment uses tab-scoped storage and settlement receipts live
  beside the profile in its atomic write. Intel items use a planned
  `intel-extracted` event so the live arrival event can validate player and
  hostage targets. The simulated preview uses a query flag in dev builds.
- Shared files touched: Config for the starter offer, deployment key, mission
  text, preview namespace, per-mission alert rules and reinforcements,
  Nightingale anchors, HUD noise decay and hit mark seed. CONTRACTS.md documents
  deployment and settlement, the extended HudState, known and planned events,
  mission-owned reinforcements and the MapGraph anchor and entry rules.

## 2026-11-09 — Task 001: install repo skills (Claude Code / Sonnet 5.5) — branch `skills`
- Did: 1) moved the five skills from `docs/skills-staging/` to `.claude/skills/`; fixed two
  factual errors (playtest-prep cited a `?insertion=` query string that `src/main.js` doesn't
  read; session-handoff said every design doc has "Current implementation", but `narrative.md`
  and `setting-and-factions.md` don't). 2) Added the skills pointer to `AGENTS.md` and
  `CLAUDE.md`. 3) Committed the director files and `docs/tasks/` unchanged. No docs index test
  exists, so no index entries were needed. 4) Integrated into main by fast-forward.
- Try it: `ls .claude/skills`; `npm test` (314 pass) and `npm run build`.
- Next: task 002.
- Half-finished / watch out: the original untracked `docs/skills-staging/`, `docs/DIRECTION.md`,
  `docs/PLAYBOOK.md`, `docs/brainstorm-session-2.md` and `docs/tasks/` still sit untracked in the
  main project folder (`core` branch). Merging main there will refuse until they're removed.
  I left them because that folder isn't mine to touch.
- Decisions I made: the two skill wording fixes above; copied the untracked files into my
  worktree because a new worktree doesn't contain untracked files.
- Shared files touched: `AGENTS.md`, `CLAUDE.md`.

## 2026-11-09 — Graybox integration, Checkpoint B (Codex)

- Checkpoint A review. Suspicious orders non-engaged guards to investigate the
  reported world position, search, and resume their patrol after cooldown.
  Alarm orders guards and arriving reinforcements to the latest player
  sighting, or the hostage's position until a player sighting exists.
  Reinforcements take that order from the east edge. Escorted hostages hurry
  when lagging, with a capped pace and louder footsteps. The shut-door test
  failed before the fix. Escorts now approach, wait outside the swing path,
  then continue through the door when it opens.
- Guard events. The game emits investigation-ended and player-sight-lost
  from the real guard state transitions, with the cause or sighting position.
  Takedowns, body discovery, check-ins, call-ins, and awareness barks are
  deferred. Drone recon and tags still have no live producers.
- Loadout. V switches between the carbine and sidearm. Switching cancels the
  reload before any magazine transfer. Both weapons keep their ammo, partial
  mags, and selector. Carried gadgets are counted per ID and usage starts at
  zero. Default weapon controls leave 1 through 4 available for gadget use.
- Settings and audio. Escape, then Settings opens the live controls. Saves
  apply to the current camera, player and input. The browser starts audio on
  the play gesture, updates the listener from the rendered pose, and plays
  shed-generator and yard-wind ambience on floor 0. Check levels in the pause
  panel and try moving toward and away from the shed.
- Core changes. enemies/enemyManager.js and enemies/ai/stateMachine.js handle
  compound orders and report guard transitions. enemies/hostageEscort.js
  handles catch-up and shut doors. game/createGame.js equips weapons and counts
  gadgets. weapons/weaponState.js cancels reloads and weapons/viewModel.js
  renders the active slot. player/controller.js and core/input.js apply saved
  settings. main.js and index.html wire the pause UI and Web Audio.
- Shared changes. CONTRACTS.md records positional alert and guard events,
  carried gadget and weapon state, hurry footsteps and flat-map ambience.
  Config adds alert and catch-up tuning, V, the starter loadout, a sidearm
  stand-in and graybox emitters. Existing custom V bindings take precedence.
- Verified. Node tests cover guard orders and events, the escort cap and
  shut-door crossing, reload cancellation, bindings and stance modes.
  Headless Chrome verified live FOV, invert Y, the switched weapon HUD and
  Web Audio cue playback in the built game. It used the input hook for the
  switch because headless pointer lock was unavailable. The sound mix and
  native pointer lock remain manual checks.
- Next. Stop at B. C connects the live hub, debrief and saved settlement,
  then reproduces the four audit reports before any fixes.

## 2026-11-09 — Graybox integration, Checkpoint A (Codex)

- Playable rescue. From the integration worktree run npm run dev and open the root.
  Click to play. From the south spawn, head north through the perimeter gap.
  Keep east of the yard crate, then enter the south doorway of house B at
  x 12, z -4. Turn left in the hallway, then right into the west room at
  x 6, z -6.5. Face the orange hostage, approach until prompted, and press F.
  Retrace the route and walk well into the green ring at x 0, z 34. Both must
  reach the ring. F3 shows coordinates. F4 enables god mode and F6 clears the
  guards for a route-only pass. R restarts after success or failure.
- Alarm. Open /?insertion=east, click to play, walk west to the perimeter
  breach and fire into the air within earshot of a guard. Watch the HUD change
  to Alarm. After 30 unpaused simulation seconds two guards arrive from the
  east edge. F3 shows their IDs. The escort matches walking or slow-walking
  pace, and the hostage's steps are 1.5 times as loud as the player's at
  either pace. Audible playback is scheduled for B.
- Core changes. game/events.js indexes contract events, and player/health.js,
  enemies/enemyManager.js, and enemies/civilianManager.js emit typed deaths.
  game/createGame.js resolves insertion and owns the fixed-step run and
  interaction order. game/missionRunner.js wires phases, objectives, stats,
  alert, reinforcements, and terminal outcomes. enemies/ai/stateMachine.js
  reports whether a guard accepted a sound. enemies/civilian.js and
  enemies/hostageEscort.js handle cowering, escort movement and footsteps.
  enemies/enemyManager.js also resolves guard bullets that intercept a hostage.
  world/door.js exposes door targeting while retaining swing and collision.
  enemies/civilianView.js distinguishes the hostage by color. main.js and
  index.html expose direct play, mission status, prompts, extraction and outcome.
- Shared changes. CONTRACTS.md records typed deaths, the hostage role, patrol Y,
  insertion yaw, the reserved player ID and extract objective, escort sound source,
  reinforcement spawns and recon skip. Config authors the rescue, extraction
  dimensions, arrivals, escort movement and sound, and the marker and hostage color.
- Verified. Headless tests walk both authored insertion routes to extraction,
  cover player and hostage deaths (including a fatal extraction tick), and
  verify guard hearing and delayed reinforcement spawning. Headless Chrome loaded the built
  game at both insertions and showed the success and failure screens. The
  browser rescue used scripted input with guards cleared. Headless Chrome
  did not acquire pointer lock, so the browser check enabled the input
  adapter through the debug hook. Check normal pointer lock manually.
  npm test and npm run build passed with Vite's existing chunk-size warning.
- Next. Checkpoint B adds investigation-ended and player-sight-lost, loadout
  switching, pause settings and audio. Drone tags, awareness barks, takedowns,
  body discovery, check-ins and call-ins still lack live game producers.
  Intel wipe, target flight and hot extraction currently log when triggered.
  Contract settlement and the full operations flow are scheduled for C.

## 2026-11-09 — Design alignment (Codex)

- Civilian casualties now cost client and Government trust. Contract settlement
  itemizes the casualty deduction as 15% of base pay per civilian on success,
  capped at the unpaid balance to protect deposits.
- Audited the design status sections and recorded the gear and progression
  handoff for rig capacity, faction-taught perks, and protection tuning.
- Shared changes. Progression config adds the per-casualty trust losses and
  their caps. Scoring config replaces the flat civilian deduction with a
  base-pay fraction. CONTRACTS.md documents both rules and adds
  `civilianPenalty` to the invoice contract.
- 3D handoff. Wire the mission runner to compound alert and run stats. Supply
  typed deaths, the outstanding guard and takedown events, and apply the
  scheduled consequences in the live game.
- Verified. The 314 headless tests cover trust scaling, payout caps, and the
  signed invoice line. The production build succeeds with Vite's existing
  game chunk-size warning.

## 2026-11-09 — Audit fixes (Codex)

- Contract settlement pays ghost and non-lethal bonuses on base pay. The debrief
  shows the bonus separately, alongside peak alert and ghost tier. Non-lethal
  pay requires a completed non-lethal takedown and exempts only designated
  elimination kills. Failed jobs earn no stealth pay. High-trust deposits still
  follow the existing failure terms.
- The HUD demo loads its stylesheet from HTML. Every UI module imports under
  Node. The peek perks now set `flags.peekStyle`, and loadout validation rejects
  equipping both.
- Reproduced and fixed a side door masking a long-corridor warning, partial or
  unnormalized profile writes, invalid v3 intel surviving a write, and missing
  controls to unbind an action or restore its second binding. The side-window
  case already passed, so window handling stayed as it was. The regression test
  covers both portal kinds.
- Shared changes. CONTRACTS.md adds `killedEntities` and `nonTargetKills` to
  DebriefResult and `stealthBonus` to the invoice. It records the peek flag and
  loadout exclusion, the four live civilian events, the door events in use, and
  profile save normalization. Progression config renames the perk flag.
  Settings config keeps two binding slots visible even when empty.
- Core handoff. The live runner still needs to supply `kind` on legacy
  `entity-died` events for run stats. Include the mission's objective definitions
  when creating run stats so scoring can identify designated elimination targets.
- Verified. All 311 headless tests passed and the production build succeeded
  with Vite's existing game chunk-size warning.

## 2026-11-09 — Synthesized audio and audition page (Codex)

- Done. Added browser Web Audio playback with 18 tactical cues, seeded variation,
  HRTF positioning, independent saved mix controls, MapGraph point and floor-area
  ambience, and the operations-room bed. Merged audio-synth after the alert and
  MapGraph integrations. Legacy graybox audio can be wired in immediately.
- Shared files touched. AGENTS.md and CLAUDE.md assign playback to Codex and
  game wiring to Claude. CONTRACTS.md adds playback hints to SoundEvent,
  the guard-bark event, and the Effects and Ambience settings. Added audio bank
  and demo tuning, settings config, and the Vite preview entry. MapGraph's
  AmbientEmitter records pass directly to playback.
- Verified. All 283 headless tests passed and the production build succeeded
  with the existing Vite game chunk-size warning. Chrome verified gesture
  activation, every cue button, listener movement and heading, door speed,
  the four map emitter toggles, and the hub toggle. Checked the merged
  Nightingale emitter against the playback reader.
- Try it. From the audio-synth worktree, run `npm run dev` and open
  [the audio audition page](http://localhost:5173/src/audio/demo.html).

### Claude handoff for `src/main.js`

Add these imports.

```js
import { createAudio } from './audio/audioPlayer.js';
import { getSettings } from './settings/settings.js';
```

Add this immediately after `createGame`.

```js
let listenerPose = game.viewPose();
const audio = createAudio(game.events, () => listenerPose, { getSettings });
```

In `render(alpha, frameSeconds)`, add these lines after
`const pose = game.viewPose(alpha);`.

```js
listenerPose = pose;
audio.update();
```

Add this as the first line of `lockPointer()`, in the click handler's activation
window before the first `canvas.requestPointerLock()`.

```js
void audio.unlock();
```

When the live runner selects a MapGraph, pass its emitters and use the runner's
active floor index in the pose assignment above.

```js
audio.setAmbience({ emitters: mapGraph.ambientEmitters });
// In render(), in place of listenerPose = pose
listenerPose = { ...pose, floor: activeFloor };
```

Use `audio.setAmbience({ hub: true })` on entering the operations room and
`audio.setAmbience()` to clear ambience. The awareness producer can emit
`guard-bark` with a world position and `mutter`, `question`, or `shout` intensity.
The door and footstep producers can opt into the documented playback hints.

## 2026-11-09 — MapGraph and Nightingale (Codex)

- Done. Merged four MapGraph implementation commits into main. Nightingale
  validates with no errors or warnings and has two traversable entrances per
  room, two separate basement stairs, and the preview mission's nine guards,
  patrols, and entry and extraction coordinates. The graph places the hostage
  in the main building's holding room at floor −1, Y = −3.2 m.
- Shared files touched. CONTRACTS.md owns MapGraph, its derived records, and the
  AmbientEmitter schema. Generators and TVs use a position and radius. Rain
  and wind use a floor and footprint. Omitted gain defaults to 1. AGENTS.md
  lists the mapgraph lane. Config sets the corridor warning limit and authors
  the graph and its preview mission placement data.
- Builder handoff. Validate the graph, then use `deriveWalls` for wall boxes.
  Segments give world-space axis, centreline, length bounds, thickness and Y
  bounds. Place hinged leaves from door portals and keep sills and lintels
  from the wall output. Use floor outlines and cover footprints for slabs and
  props. Use stair portal landings and width for the stair run and cutouts.
  The current builder assembles shells and building-local partitions, with a
  single ground box, door slabs based at Y = 0, and navigation at one height.
  The graph builder needs floor-aware slabs with a basement opening,
  vertically offset door colliders and sound origins, and navigation keyed by
  floor with stair links. Use `standable` to preserve the authored cover intent
  when adapting props to collision. Feed the shared emitters to the audio adapter.
- Verified. All 271 tests passed after integrating the stealth work. The
  production build passed with the existing Vite chunk-size warning. Both
  preview floors rendered in Chrome with the expected stairs and markers.
- Try it. Run `npm run dev` and open `/src/mapgraph/nightingale.html`. Use the
  floor selector to switch between the compound and the basement.

## 2026-11-09 — Compound alert and stealth debrief (Codex)

- Done. Added the compound alert dial, interruptible call-ins, scheduled mission
  consequences, and run stats for peak alert, both ghost tiers, kills, and
  non-lethal takedowns. Alarm schedules Nightingale reinforcements after 30
  seconds, Lullaby's target flight immediately, and Ledger's intel wipe immediately.
- Shared files touched. CONTRACTS.md specifies alert events, mission rules,
  and debrief fields. Stealth config sets the 20-second cooldown and preview
  rules. Scoring config sets ghost at 25%, strict ghost at 40% in place of ghost,
  and the clean non-lethal bonus at 15% of contract base pay. AGENTS.md lists
  `src/stealth/*` in the logic lane.
- Settlement handoff. Use `Math.round(contract.pay.base * stealthBonusFraction(result))`
  once in the successful performance award. The helper is in
  `src/progression/scoring.js`.
- Claude's 3D event wiring, with mission-scoped IDs
  - `body-found { entity, foundBy }` when a guard discovers a dead or unconscious guard.
  - `checkin-missed { entity }` when a guard's scheduled radio check-in passes unanswered.
  - `investigation-ended { entity, foundCause }` when a guard finishes investigating.
    Use `foundCause: false` if it did not find the cause.
  - `player-sight-lost { entity }` when a guard loses sight after a glimpse before
    confirming the player sighting.
  - `unsuppressed-shot-reacted { entity }` when a guard reacts to an unsuppressed gunshot.
  - `callin-started { entity }` when a guard starts its interruptible radio action.
  - `callin-interrupted { entity }` when an active call is stopped. Deliver the
    interruption or death before evaluating completion in the same tick.
  - `callin-completed { entity }` when the living guard finishes its active call uninterrupted.
  - `takedown { entity, lethal }` when a player takedown completes on a guard.
    Lethal takedowns also emit `entity-died`.
  - `entity-died { entity, kind }` when an entity dies. Supply `enemy`,
    `civilian`, `hostage`, or `player` as `kind`.
  - `mission-ended { outcome }` once after final gameplay events and objective
    changes, with `success` or `failed`.
- Runner handoff. Attach consequence listeners before creating the alert system,
  pass `mission.alertRules`, and call `alert.update(dt)` with elapsed simulation
  seconds. Consume `alert-changed` and `consequence-triggered` for gameplay effects.
- Verified. All 251 tests passed after integrating the latest main. The production
  build succeeded with Vite's existing chunk-size warning.

## 2026-11-08 — Factions and economy fix pass (Codex)

- Done. Consumables can occupy several loadout slots. The preview has quantity
  controls and records units used. Briefings offer four independent intel purchases.
  The v4 migration preserves old reports and total cost. Fixed the Underworld
  risk cutoff and high-trust Corporate accuracy.
- Next. Have the live runner count each entry in the gadget array, record actual
  units used, and pass the selected intel packets and support through deployment.
- Shared contract changes. Loadout.gadgets now represents units. Debrief usage
  is capped per carried ID. IntelPackage has a kind, and the saved profile stores
  an array of receipts per contract. Config sets the tier 3 limit to three slots,
  splits faction intel prices, and sets inclusive Underworld payout risk at 50.
- Decisions. Keep the equipment point budget per unit. Preserve each former
  bundle's combined price. When both guards and patrols are present, scope patrols
  to the reported guards. High-trust Corporate access refreshes the briefing
  report while retaining any prior purchase cost on the invoice.
- Verified. Ran tests and the production build before each commit. Chrome
  verified the fresh-profile risk, independent Ledger purchases across reload,
  patrol scoping and actual conditions, the Corporate accuracy upgrade, and
  packing three flashbangs with different success and failure costs. Vite's
  existing game chunk-size warning remains.

## 2026-11-08 — Factions and economy preview (Codex)

- Done. Fast-forwarded `ui-logic` to `main`, then added faction trust and profile migration,
  eight rotating contracts, paid and included intel, contract settlement and inventory,
  career codenames, and the operations preview flow. The board uses the existing clearance tier.
- Next. Connect the live mission runner to the accepted offer, support modifiers, actual
  consumable usage, and debrief. Live deployment can post the deposit and settle only the
  remaining balance. The synchronous preview records both parts in one save.
- Half-finished / watch out. Sample environments and floor plans are preview references.
  Lullaby uses a preview capture event pending the live capture mechanic. The desk scene,
  weighted reputation, live support effects, and live collection of style metrics are separate work.
- Shared files touched. Added contract, intel, codename, and preview config and extended the
  progression and mission catalogs. CONTRACTS.md now specifies the v3 trust, inventory and
  career data, Contract, IntelPackage, and optional debrief usage and style fields.
- Design decisions. Neutral trust is 40 and Underworld payout risk starts below it. Rival
  wins cost 16 trust, and alternating clean jobs settle at 68/68. High-trust failures keep
  the deposit. Successful runs consume reported usage, failed runs lose what was carried,
  and lost exotics cannot be repurchased. Codenames promote by priority.
- Verified. Ran the tests and production build before each implementation commit. The
  headless Chrome walkthrough verified Ledger's four reported versus nine actual guards,
  purchased intel across reload, stock consumption, both failure payment terms, the Phantom
  codename, and a settlement save retry that credited the deposit once. Vite still reports
  its existing game chunk-size warning.

## 2026-11-08 — Publish the approved design (Codex)

- Done. Restored the regressed local DESIGN.md to HEAD, committed the approved
  brainstorm with the local settings ignore rule, and split the design into nine
  standalone topics. Archived the original source and updated milestones and lanes.
- Next. Wire one live hostage rescue through extraction and debrief, then implement
  the four stealth steps. Claude takes over the full repo around 12 November 2026.
- Shared files touched. CONTRACTS.md adds planned mission narrative and alert rules,
  guard check-ins, stealth events and sound, debrief fields, contracts and intel
  packages, operator equipment and gunsmith slots, and saved faction trust.
  Current payloads, field names, and profile behavior are preserved.
- Verified. All 198 tests passed and the production build succeeded with Vite's
  chunk-size warning. This checkout has no `tests/docs.test.js`. Checked local
  Markdown links and anchors separately. The patch leaves `src/` and `tests/` intact.

### Current behavior and approved design differences

- **Lethality.** The rifle drops a guard in one hit. The pistol takes two, and a guard
  takes two hits to kill the player. The design's one-bullet language is a lethality
  target. Paid armor and medical protection are planned exceptions to the baseline.
- **Stealth and doors.** Guards use a fixed 0.4 s reaction and debug spotting colors.
  Hearing is radius-based, including a 5 m suppressed shot, and quiet F or loud X
  starts a timed door swing. Awareness and barks, compound alert and its consequences,
  takedowns and discoverable bodies, check-ins, acoustic propagation and masking,
  and partial door control are planned.
- **Recon and HUD.** Tags persist through loss of sight until mission end or entity
  death. The scene calls for a stale tag and a perk can extend tag duration. The
  graybox displays exact ammo on its HUD. Discrete mags already work, with spares
  set by weapon config. Rig capacity, optics gating, and live drone and HUD integration
  are planned.
- **Civilians and mission plumbing.** Civilians cower even with `behavior: 'flee'`.
  Scoring penalizes a civilian death and removes the clean bonus, while some approved
  jobs need fleeing civilians or stronger consequences. Live deaths currently emit
  `{ entity }`, while phase and stats consumers use `kind`. The runner must bridge
  that when it connects the currently separate graybox and operations preview.
- **Gear and economy.** The graybox equips a generic rifle. The preview uses a
  two-weapon catalog, difficulty budgets and slot limits, and unique persistent
  gadget IDs. The faction catalog, equipped perk slots, per-unit stock, and equipment
  slots are planned. Current perks can stack stat multipliers. Unlocks use tier,
  currency, and milestone awards. Tiers count distinct clean clears. Current debrief
  scoring uses success, accuracy, time, and civilian deaths, with zero pay on failure.
  Trust, weighted reputation, live contract terms, consumable and exotic losses,
  and style-based codenames are planned.
- **Maps, hub, and presentation.** The graybox is built from boxes and the three
  operations entries are placeholders. The briefing plots insertion and extraction
  on a schematic. The illustrated desk, satellite-style camera, room graphs,
  four authored sample missions, live NVGs, and synthesized playback are planned.

### Open design questions

- Choose the ghost threshold (below Alarm or always Unaware), stale-tag lifetime
  and display, and how the tag-duration perk interacts with staleness.
- Decide whether high-trust deposits survive failure and how the invoice records
  them. Set trust thresholds and scoring weights during implementation.
- Choose the takedown binding and gadget quick-use scheme. Define Lullaby's live
  capture condition within the v1 restraint limits.
- Nightingale uses three buildings where the general compound sketch uses one
  or two. Its authored layout is preserved. Research facilities can have long
  routes while individual straight segments follow the approximate 10 m rule.
- Author the recurring names, power players, conspiracy details, and tier-3 branches
  with the mission catalog.

## 2026-11-08 — Integrate UI and core on main (Codex)

- Done. Merged Claude's M1–M3 core and the review fixes into main alongside
  the operations UI, mission logic, progression, and settings work.
- Next. Playtest the combined build. Run `npm run dev` and open the root
  for the graybox or `/src/ui/index.html` for the operations preview.
- Half-finished / watch out. The graybox and operations preview still have
  separate entry points.
- Shared files touched. Preserved both branches' Mission fields in
  `docs/CONTRACTS.md`. The combined game config includes the graybox
  sandbox while the operations catalog keeps its three objective missions.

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
