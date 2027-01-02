# Architecture

How the code is organized and why. The goal is that two coding agents can work in
parallel without stepping on each other, and that the parts worth testing *can* be
tested. Read DESIGN.md first for what we're building; `src/types/` for the exact data
shapes that cross module boundaries.

## Tech

- **Three.js + Vite**, TypeScript (strict, erasable syntax), ES modules (`"type": "module"`). Pin one
  Three.js version in `package.json` and don't float it (mall-zombies used ^0.169;
  reuse that unless there's a reason not to).
- **No physics engine.** Raycasts for bullets and line-of-sight; simple capsule/box
  collision against axis-aligned boxes for movement. A full physics engine is a
  debugging tar pit we don't need.

## The one rule everything else hangs on

**Game logic is DOM-free and WebGL-free. It runs headless.**

`src/game/createGame.ts` wires and ticks the simulation. Logic lives in the systems it
assembles, including the player controller, weapons, AI, collision, sound and objectives.
Those systems run in Node without Three.js or the DOM. `src/main.ts` is the thin browser entry point that boots `src/browser/missionSession.ts`,
which wires the renderer, input, HUD, pause menu and loop. View, audio and UI modules handle
their own browser-facing work.

This split is what makes the project testable **and** what lets two agents work in
parallel — the pure-logic modules have no 3D dependency, so one agent can build and test
them while another builds the 3D feel. (This is the pattern mall-zombies arrived at the
hard way; here it's the starting point.)

## Core conventions (carried forward from mall-zombies, which earned them)

- **Fixed timestep.** Logic ticks at a fixed 60 Hz; rendering is decoupled and gets an
  `alpha` value to interpolate. The loop: read look input → fixed ticks of `g.update(dt)`
  → `render(alpha)`.
- **Every tunable number lives in `src/config/`.** Never hardcode a speed, a damage, a
  noise radius, a price in logic. Systems read config at build time, and read live
  player state (see next point) at runtime.
- **Event bus.** Systems *announce* what happened (`g.events`); features *listen*.
  Don't thread callbacks through the game builder for every new reaction. A gunshot
  announces; the sound model, the HUD, and the score listener all react independently.
- **Input reads actions, never raw keys.** `input.actionDown('lean-left')`,
  `input.moveAxis()`. Key bindings live in `config/controls.ts`. Raw key codes appear
  only for debug keys in `src/browser/missionSession.ts`.
- **Missions are data.** A mission is a config object (map + spawns + objectives), not
  code. The objective system is a state machine that reads that data. Adding a mission =
  writing data, not writing systems. (See `src/types/mission.ts` for the mission shape.)
- **One place for player state.** All player stats/flags in one object so perks and gear
  modify them in one place; systems read that object, not config, at runtime.

## Folder map

```
index.html, package.json, tsconfig.json, vite.config.ts, .gitignore, .claude/launch.json (dev preview)
src/
  main.ts        thin browser entry point: resolves mission/deployment and mounts missionSession
  browser/       BROWSER SIDE ONLY: sceneRuntime.ts (renderer/scene/views/disposal),
                 missionSession.ts (loop, input, audio, debug keys, window.__game),
                 hudBridge.ts (live HUD/result/debug readout), pauseMenu.ts (pointer lock,
                 overlay, pause settings), missionShell.css. No gameplay logic.
  types/         canonical shared TypeScript interfaces and event map (index.ts re-exports all)
  game/          simulation wiring and update order, DOM-free and headless-testable:
                   createGame.ts    — builds + ticks every system, in order (g.systems)
                   playerActions.ts — actor IDs, weapon switching, interact priority, debug hooks
                   events.ts        — typed event bus (`EVENTS`, `createScope()`)
                   missionRunner.ts — wires objectives, alert, run stats, extraction and terminal outcome
  config/        EVERY tunable number. index.ts aggregates the simulation and 3D game-entry
                   configs (`config`); feature-page and preview configs (contracts.ts, hub.ts,
                   intel.ts, codename.ts, loadout.ts, scoring.ts, settings.ts, audioBank.ts,
                   audioDemo.ts, uiPreview.ts) are imported directly by their feature modules
                   so Vite keeps entry chunks lean:
                   game.ts (tick rate, start map, seed), render.ts (fov, lights, colours,
                   view model, hit marks), feel.ts (look/move/body/lean/vault/doors), controls.ts,
                   weapons.ts, ai.ts (compoundResponse, hostageEscort), enemies.ts (guard and
                   civilian archetypes), audio.ts (loudness), progression.ts, missions/,
                   maps/ (Map data, e.g. graybox.ts, and MapGraphs such as nightingale.ts),
                   mapGraph.ts, recon.ts, nav.ts, stealth.ts,
                   worldBuild.ts (MapGraph → boxes tuning), assets.ts (which model/sound
                   file each thing uses + how it's fitted; see docs/ASSETS.md)
  assets/        models.ts — BROWSER SIDE: loads .glb/.gltf from public/ (views only)
  core/          loop.ts (fixed-step accumulator), input.ts (action mapping), math.ts
  player/        controller.ts (movement/lean/crouch/vault/stances + camera pose), stats.ts, health.ts, footsteps.ts
  weapons/       weaponState.ts (ammo/cadence/reload, fires), hitscan.ts, recoil.ts, noise.ts,
                 hitMarksView.ts + viewModel.ts + viewModelHands.ts (browser side)
  enemies/       enemy.ts, enemyManager.ts, civilian.ts, civilianManager.ts (+ *View.ts),
                 ai/perception.ts, ai/stateMachine.ts, ai/compoundDirector.ts, ai/locomotion.ts,
                 hostageEscort.ts (recruitment, following across floors and stairs, escort footsteps)
  world/         blocks.ts (Map data → boxes; picks the builder by shape), graphWorld.ts +
                 graphStages.ts (MapGraph → staticBoxes + topology + doors), collision.ts
                 (spatial-indexed rays, cylinder vs boxes), surface.ts (footstep surface lookup),
                 door.ts (updates dynamicBoxes), navGrid.ts + navHeap.ts + navStairs.ts,
                 worldView.ts + doorView.ts (browser side)
  recon/         tagging.ts (mission-scoped spotted and identified tags)
  mapgraph/      validateMap.ts, geometry.ts, derive.ts, corridors.ts, floor-plan renderer and preview
  sound/         soundModel.ts — PURE LOGIC: hearersOf(soundEvent, listeners) (no audio)
  audio/         audioPlayer.ts, synthesized effects, positional and operations-room ambience
  mission/       loadMission.ts, validateMission.ts, deployment.ts, objectives.ts, phases.ts, runStats.ts
  stealth/       alert.ts — compound alert state and timed mission consequences
  progression/   profile.ts, contracts.ts, economy.ts, scoring.ts, inventory, intel, factions and perks
  settings/      saved settings and input bindings
  ui/            operations page, briefing, loadout + loadoutControls, mission board, debrief, settings and live HUD
public/assets/   outside files served as-is: weapons/*.glb, audio/* (credits: CREDITS.md)
tests/           *.test.ts (node:test) + helpers/headlessGame.ts
tools/           dev scripts (build helpers, etc.)
docs/            this folder
```

The operations page at `/src/ui/index.html` launches the game page using the
tab's saved deployment record. The game writes the scored result and returns
to the hub, which saves the profile award and shows the invoice. Direct play
at `/` uses the configured dev mission when the tab has no deployment.

**Import rule for every module except `main.ts`:** no top-level DOM access. `main.ts` is the
only file that touches `window`/`document` on import; `browser/`, `assets/`, `audio/`, `ui/`,
and view modules (`*View.ts`, `viewModel*.ts`) touch the DOM/Three.js only inside their
exported functions (no top-level DOM access). That keeps every module importable in Node.

### Logic vs view inside the 3D-core folders

Each 3D-core folder holds both sides, kept in separate files:
- **Logic** (`controller.ts`, `weaponState.ts`, `blocks.ts`, `collision.ts`, …) — no
  Three.js, plain `{x,y,z}` objects. Created and wired in `game/createGame.ts`. Tested
  headless.
- **Views** (`*View.ts`, `viewModel.ts`) — import Three.js, draw game state, listen to
  `g.events`. Created in `src/browser/sceneRuntime.ts`. They **never** change the game; if a view needs
  something to happen, the logic side announces it and the view reacts.

### The game object (`createGame()` → `g`)

`createGame({ config, input, mapId, map, mission })`. `g` holds `world` (boxes), `player`,
`weapon`, `recoil`, `events`, `input`, `rng` (seeded), `tick`, `time`, and:
- `g.look(dxPx, dyPx)` — mouse look, called per frame (not per tick) for low latency.
- `g.viewPose(alpha)` — camera `{x,y,z,yaw,pitch,roll}`: interpolated player pose + recoil.
- `g.aim()` — `{origin, dir}` for a shot: the current eye along the current view.
- `g.update(dt)` runs the systems in the order of `systems.push` in `createGame.ts`,
  then calls `input.endTick()`.

### Input interface

Anything with this shape can drive the game (`core/input.ts` in the browser;
`createScriptedInput()` in `tests/helpers/headlessGame.ts` in tests):
`actionDown(a)` (held, or tapped since last tick), `actionPressed(a)` (went down since
last tick — toggles and semi-auto use this so a quick click between ticks isn't lost),
`moveAxis()`, `endTick()`.

### The loop (src/browser/missionSession.ts)

Each animation frame: `input.consumeLook()` → `stepper.advance(frameSeconds, tick)` runs
zero or more `game.update(dt)` at the fixed `dt = 1 / config.game.tickRate` (real frame time
clamped to `config.game.maxFrameSeconds`) → `render(alpha)`. `game.update` runs every entry
in `g.systems` in order, then advances `g.tick` / `g.time`. When pointer lock is
released, frames still render and the accumulator receives zero elapsed time until play
resumes.

## Why the boundaries fall where they do (the parallel-work seam)

Three groups of code, by how coupled they are to the 3D/browser side:

- **Pure logic — no Three.js, no DOM.** `sound/soundModel.ts`, `mission/objectives.ts`,
  `progression/*`, most of `game/`. Fully testable in Node. *Can be built before the 3D
  core exists.*
- **3D core.** `player/*`, `weapons/*`, `enemies/*` and `world/*` contain
  headless simulation modules and browser views. Test the simulation rules in Node
  and playtest the feel and rendering in the browser.
- **UI — needs the DOM, not Three.js.** `ui/*`. Flat screens driven entirely by the
  data shapes in `src/types/`.

The pure-logic group and the UI group barely touch the 3D core group, keeping modules
isolated and testable.

## Coordinates & conventions

Fixed in M0. Don't drift from these.

- **Units:** metres, seconds, radians in logic (degrees only in config where noted, e.g. FOV).
- **Axes:** right-handed (Three.js default). +Y up, +X right, −Z forward at yaw 0.
- **Yaw:** rotation about +Y. 0 faces −Z; positive yaw turns left (counter-clockwise seen
  from above), matching Three.js `rotation.y`. Forward vector = `(−sin yaw, 0, −cos yaw)`.
- **Pitch:** positive looks up. Camera rotation order is `'YXZ'` (yaw, then pitch).
- **Positions in logic** are plain `{ x, y, z }` objects (`Vec3` in `src/types/common.ts`); Three.js
  vectors stay on the 3D side. Ground is y = 0.
- **The player's `pos` is the feet**, centre of a vertical cylinder (radius / height in
  `config/feel.ts` → body). Eye = feet + `eye` (smoothed between stance heights).
- **Collision world = axis-aligned boxes**, including the ground (a box whose top is
  y = 0). Walls, sills, lintels, roofs and crates are all just boxes with a `kind`.
  MapGraph maps add floor slabs at each floor's elevation, stairs as solid steps and
  railings; floor 0 stays at y = 0 and basements are below it.
