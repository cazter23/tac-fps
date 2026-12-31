# tac-fps

A single-player, browser-based tactical FPS. Ghost Recon recon + Ready or Not CQB:
scout a compound, breach, and clear it under mutual lethality. Stylized low-poly,
night ops. Take contracts at the operator's desk and earn access to gear and tradecraft.

**Tech:** Three.js + Vite, TypeScript (strict, erasable syntax, ES modules, `"type": "module"`).
No physics engine — raycasts + simple box/capsule collision.

> This file loads every session, so it stays small. Detail lives in `docs/`. When you
> learn something durable, put it in the right doc (below), not here.

## Read these (don't guess — the detail is written down)
| Need | Read |
|---|---|
| Overview, controls, and design topic index | [Design](docs/DESIGN.md) |
| Gameplay and content details | [Stealth](docs/design/stealth.md), [gear](docs/design/gear-and-operator.md), [maps](docs/design/maps.md), and the [full topic index](docs/DESIGN.md#design-topics) |
| How the code is organized | `docs/ARCHITECTURE.md` |
| The data shapes between modules | `src/types/` |
| Build order | `docs/MILESTONES.md` |
| Recurring procedures | `.claude/skills/`: integrate-branch, session-handoff, fix-bug, playtest-prep, design-review |
| Models, sounds, licenses ($0 budget) | `docs/ASSETS.md` + `CREDITS.md` |

## Your role (Claude Code)
Claude Code owns the whole repo: 3D core, DOM UI, headless logic, audio, config and docs.
Codex is no longer part of this project. Every task is a full feature slice (logic, UI, 3D,
wiring and tests together), not a lane. Flag shared config and contract changes in the commit message.

## Core rules (the full reasoning is in ARCHITECTURE.md)
- **`src/game/` is DOM-free and WebGL-free** so it runs headless in tests. `src/main.ts`
  boots `src/browser/missionSession.ts` (renderer, scene, input, HUD, pause menu, loop). New gameplay systems are
  created and wired in `game/createGame.ts`, never in `main.ts` or `src/browser/`.
- **Fixed 60 Hz logic timestep**, rendering decoupled with an `alpha` for interpolation.
- **Every tunable number lives in `src/config/`.** Never hardcode speeds, damage, noise
  radii, prices in logic.
- **Event bus:** systems announce (`g.events`), features listen. Don't thread callbacks.
- **Input reads actions, not raw keys** (`input.actionDown('lean-left')`); bindings live
  in `config/controls.ts`. Raw codes only for debug keys in `src/browser/missionSession.ts`.
- **Missions are data** (map + spawns + objectives); the objective system reads that data.
- Build in small steps. Do the step asked, test it, say how to try it, then stop.

## Commands
```
npm install
npm run dev        # Vite dev server → http://localhost:5173 (window.__game = debug hook)
npm run typecheck  # TypeScript check (tsc --noEmit): run before each commit
npm run build      # production build to dist/; run after changes to catch errors
npm run preview    # serve the built dist/
npm test           # FAST tier (~5 s, max 2 cores): run before each commit
npm run test:full  # fast tier + heavy sims in tests/slow/: run once before integrating
```
Versions are pinned exactly (three 0.169.0, typescript 7.1.2, vite 5.4.21) — don't float them.
Test tiers: fast = `tests/*.test.js`, heavy whole-mission and multi-floor sims (>0.5 s each) =
`tests/slow/` (helpers in `tests/helpers/`). Before each commit run `npm run typecheck` and `npm test`.
Before integrating into main run `npm run typecheck`, `npm run test:full`, and `npm run build`, once. A bug fix's
reproduction test may run alone with `node --test <file>`. Stop any dev server, preview or
headless browser you started before handing off; never leave `npm run dev` running.
Test helper: `tests/helpers/headlessGame.js` (`makeHeadlessGame()`, `step(g, n)`).

## Testing
Test the **logic** (sound model, objectives, progression, damage) — stable, right
answers. Do **not** unit-test feel or rendering; that's validated by playing.

## Windows notes
Don't write files via bash heredocs (quoting fails). Preserve each file's existing line
endings (CRLF/LF are mixed). Build before previewing; background panes show stale frames.
