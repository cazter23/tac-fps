# tac-fps — notes for Codex

A single-player, browser-based tactical FPS (Three.js + Vite, plain JS, ES modules).
Full picture: `docs/DESIGN.md`. How the code is organized: `docs/ARCHITECTURE.md`.
**The data shapes you build against: `docs/CONTRACTS.md` — read this one carefully.**
Where we left off: `docs/DEVLOG.md` (read first, append at the end of your session).

## Your lane
You own the parts that **don't need the 3D engine**, so you can build and test them in
parallel with the 3D core (which Claude Code is building). This is deliberate — your lane
is self-contained on purpose.

- `src/ui/*` — the flat screens: briefing, loadout, mission board, debrief. HTML/CSS/JS,
  driven entirely by the shapes in CONTRACTS.md (Mission, Loadout, ProgressionState,
  DebriefResult). No Three.js.
- `src/sound/soundModel.js` — pure logic: given a `SoundEvent`, return which enemies hear
  it. No audio playback, no Three.js. Distance-based now; same shape when occlusion is
  added later.
- `src/mission/objectives.js` — the objective state machine (pending → active → complete
  / failed), driven by events. Pure logic.
- `src/progression/*` — currency, unlocks, perks, the saved profile. Pure data + logic.
- `src/recon/tagging.js` — mission-scoped drone tags, acquisition levels, and death cleanup. Pure logic.
- **Tests** for all of the above. This is logic with right answers — test it hard. Use
  `node:test`; it runs headless with no browser.

## Not your lane — don't edit these
The 3D core is Claude's: `src/player/`, `src/weapons/`, `src/enemies/`, `src/world/`,
`src/drone/`, `src/game/`, `src/main.js`. If you think something there needs to change,
note it in DEVLOG.md instead of editing it.

## Shared files — edit carefully, announce it
`src/config/*`, `docs/CONTRACTS.md`, `docs/DEVLOG.md`, `AGENTS.md`, `CLAUDE.md`. If you
change a contract or a config value, say so in your commit message and DEVLOG entry so the
other lane sees it. **Never change a shape in CONTRACTS.md silently** — it's the handshake
the whole project depends on.

## Rules that apply to your code
- **Keep it DOM/logic only — no Three.js imports in your lane.** That's what keeps it
  testable and parallel-safe.
- Every tunable number lives in `src/config/`, never hardcoded.
- Build against the contracts, not against Claude's internals. If the data shape you need
  isn't in CONTRACTS.md, add it there (and flag it) rather than reaching into another module.
- Small, frequent commits with clear messages. Work on branch `ui-logic`; merge to `main`
  when a chunk is done.
- Build in small steps; test each; update DEVLOG at the end.

## Workflow
Branches, model choices, fresh-chat habits, and the testing philosophy are all in
`docs/WORKFLOW.md`. The short version: you're being run hard this week on this lane because
it's self-contained; commit often so the other lane can see what you've done.
