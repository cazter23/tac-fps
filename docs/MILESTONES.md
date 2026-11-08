# Milestones & Lanes

The build order, and which agent owns what. The guiding principle: **the gunplay and
movement are the foundation everything sits on, so they come first and get the most
iteration.** The cool-sounding stuff (drone, progression, loadouts) is only fun if the
core it wraps already feels good.

## Build order

### M0 — Scaffold *(one agent, solo, do this FIRST before any parallel work)*

A fresh Claude Code session (Opus) lays the shared foundation:
- Vite + Three.js project that builds and loads a blank 3D scene in the browser
- `git init`, `.gitignore`, the folder structure from ARCHITECTURE.md
- Empty module stubs + `config/` stubs so imports resolve
- Test harness: `node:test` + one headless smoke test that runs `createGame` with no
  browser and asserts it ticks
- **End state:** `npm run dev` shows a blank scene; `npm test` runs green; first commit made.

Do not start parallel work until M0 is committed. Two agents pointed at an empty repo
produce two incompatible skeletons.

### M1 — The gray box *(Claude lane)*

Flat ground, a few box-buildings with doorways. First-person movement with pointer lock,
walk + slow-walk, lean (Q/E), crouch (C), vault (Space). A raycast gun that leaves hit
marks on walls. No enemies, no art. **The entire goal: does moving through a doorway and
checking a corner *feel* right?** Expect to spend most of M1 tuning mouse sensitivity,
movement speed, and lean. This is the most important milestone in the project.

### M2 — Something shoots back *(Claude lane)*

One enemy archetype: sees you in a vision cone, shoots, kills you fast; you kill it in one
or two hits. Now mutual lethality exists and corners are scary. Then add **hearing** —
wire the enemy to the `sound` event via `soundModel` so gunshots and kicked doors alert it.

### M3 — Room-clearing loop *(Claude lane)*

Doors that open slow or kick (kick is loud). A few enemies with patrol routes and an
investigate behavior. One civilian who cowers. This is the first point where it's a *game*.

### M4 — The wrapper *(runs in parallel; see lanes)*

- **Drone recon phase** *(Claude lane — needs the 3D core)*: top-down camera, fly + tag
  enemies, tags persist through walls.
- **UI screens** *(Codex lane — needs only the contracts)*: briefing, loadout, mission
  board, debrief. Flat HTML/CSS driven by CONTRACTS.md shapes.
- **Pure-logic modules** *(Codex lane — needs only the contracts)*: `soundModel`,
  objective state machine, progression/unlocks. Fully testable with no 3D.

### M5 — Progression & tie-together

Mission runner wires briefing → drone → op → extraction → debrief → progression.
Gear/perk unlocks, difficulty tiers, the ops board populated.

Note the drone is M4, not M1 — even though it's the coolest-sounding part. It's only fun
if what comes after it is tense.

## Lanes — who builds what, in parallel (after M0)

The lanes barely overlap, so the two agents rarely have to reconcile anything.

### Codex lane — *burn the budget here this week*
Pure logic + UI. None of it needs the 3D core to exist, so Codex can go hard and test as
it goes while Claude works the feel:
- `src/ui/*` — all screens (briefing, loadout, mission board, debrief)
- `src/sound/soundModel.js` — sound propagation (who hears a SoundEvent)
- `src/mission/objectives.js` — the objective state machine
- `src/progression/*` — currency, unlocks, perks, saved profile
- Tests for all of the above (this is logic with right answers — test it hard)

### Claude lane — *the long game, where hands-on iteration pays*
The 3D core — the stuff you tune by playing:
- `src/player/*` — movement, lean, crouch, vault, camera
- `src/weapons/*` — shooting feel, raycast hitscan, recoil, noise emission
- `src/enemies/*` — enemy, spawning, perception, AI state machine
- `src/world/*` — map blocks, doors, collision
- `src/drone/*` — recon + tagging
- `src/game/createGame.js`, `src/game/missionRunner.js` — the wiring

### Shared — edit carefully, announce in DEVLOG
- `src/config/*` (both lanes read these)
- `docs/CONTRACTS.md` (the handshake — never change silently)
- `docs/DEVLOG.md`
- `CLAUDE.md`, `AGENTS.md`

## How the two agents don't collide

- **Branches.** Claude works on branch `core`, Codex on branch `ui-logic`. Each merges
  into `main` when a milestone chunk is done. Because the lanes barely share files, merges
  are usually clean. (mall-zombies used per-tool worktrees; two branches is the simpler
  version of the same idea — start here, graduate to worktrees only if you feel the need.)
- **Commit small and often, with clear messages.** Git is the source of truth for "what
  did the other agent do."
- **DEVLOG.md** is the human-readable memory. Every session appends: what I did, what's
  next, what's half-finished. Read it at the start of every fresh chat.
- **If you must touch a shared file** (a config value, a contract), say so in your commit
  message and DEVLOG entry so the other lane sees it.
