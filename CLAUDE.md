# tac-fps

A single-player, browser-based tactical FPS. Ghost Recon recon + Ready or Not CQB:
scout a compound, breach, and clear it under mutual lethality. Stylized low-poly,
night ops. Take contracts at the operator's desk and earn access to gear and tradecraft.

**Tech:** Three.js + Vite, plain JavaScript (ES modules, `"type": "module"`).
No physics engine — raycasts + simple box/capsule collision.

> This file loads every session, so it stays small. Detail lives in `docs/`. When you
> learn something durable, put it in the right doc (below), not here.

## Read these (don't guess — the detail is written down)
| Need | Read |
|---|---|
| Overview, controls, and design topic index | [Design](docs/DESIGN.md) |
| Gameplay and content details | [Stealth](docs/design/stealth.md), [gear](docs/design/gear-and-operator.md), [maps](docs/design/maps.md), and the [full topic index](docs/DESIGN.md#design-topics) |
| How the code is organized | `docs/ARCHITECTURE.md` |
| The data shapes between modules | `docs/CONTRACTS.md` |
| Build order + who builds what | `docs/MILESTONES.md` |
| How we run the agents / tests / git | `docs/WORKFLOW.md` |
| Recurring procedures | `.claude/skills/`: integrate-branch to merge into main, session-handoff to finish a session, fix-bug for any bug or review finding, playtest-prep for playtests, design-review for reviews |
| Models, sounds, licenses ($0 budget) | `docs/ASSETS.md` + `CREDITS.md` |
| Where we left off | `docs/DEVLOG.md` (read first, update last) |

## Your lane (Claude Code)
The **3D core** — the feel work you tune by playing: `src/player/`, `src/weapons/`,
`src/enemies/`, `src/world/`, `src/drone/`, and the browser and game wiring.
Codex owns DOM UI and headless logic, including the desk, alert state, factions,
and economy, plus synthesized playback in `src/audio/`. Claude wires it into the game.
See [lane ownership and handoff](docs/MILESTONES.md#lanes-and-handoff).
Claude takes over the repo around 12 November 2026. Flag shared config and contract
changes in DEVLOG and the commit message.

## Core rules (the full reasoning is in ARCHITECTURE.md)
- **`src/game/` is DOM-free and WebGL-free** so it runs headless in tests. `src/main.js`
  is the core browser entry point (renderer, scene, input, HUD, loop). New gameplay systems are
  created and wired in `game/createGame.js`, never in `main.js`.
- **Fixed 60 Hz logic timestep**, rendering decoupled with an `alpha` for interpolation.
- **Every tunable number lives in `src/config/`.** Never hardcode speeds, damage, noise
  radii, prices in logic.
- **Event bus:** systems announce (`g.events`), features listen. Don't thread callbacks.
- **Input reads actions, not raw keys** (`input.actionDown('lean-left')`); bindings live
  in `config/controls.js`. Raw codes only for debug keys in `main.js`.
- **Missions are data** (map + spawns + objectives); the objective system reads that data.
- Build in small steps. Do the step asked, test it, say how to try it, then stop.

## Commands
```
npm install
npm run dev        # Vite dev server → http://localhost:5173 (window.__game = debug hook)
npm run build      # production build to dist/; run after changes to catch errors
npm run preview    # serve the built dist/
npm test           # headless logic tests: node --test tests/*.test.js
```
Versions are pinned exactly (three 0.169.0, vite 5.4.21) — don't float them.
Test helper: `tests/helpers/headlessGame.js` (`makeHeadlessGame()`, `step(g, n)`).

## Testing
Test the **logic** (sound model, objectives, progression, damage) — stable, right
answers. Do **not** unit-test feel or rendering; that's validated by playing. See
WORKFLOW.md.

## Windows notes
Don't write files via bash heredocs (quoting fails). Preserve each file's existing line
endings (CRLF/LF are mixed). Build before previewing; background panes show stale frames.
