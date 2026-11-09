# tac-fps — notes for Codex

A single-player, browser-based tactical FPS (Three.js + Vite, plain JS, ES modules).
Read [DEVLOG](docs/DEVLOG.md) first and add an entry at the end of your session.
Use the [design index](docs/DESIGN.md#design-topics), [architecture](docs/ARCHITECTURE.md),
and [data contracts](docs/CONTRACTS.md).

## Your lane
You own the parts that **don't need the 3D engine**, so you can build and test them in
parallel with the 3D core (which Claude Code is building). This is deliberate — your lane
is self-contained on purpose.

- `src/ui/*` — the [operator's desk](docs/design/hub.md), briefing, loadout,
  contract board, debrief, HUD, and settings screens. Build in HTML/CSS/JS against
  the contracts.
- `src/audio/*` — browser-side synthesized playback and audition tools. Claude wires playback into the game entry point.
- `src/sound/soundModel.js` — determine who hears a `SoundEvent`. The current
  model uses distance. Acoustic masking and occlusion follow the [map design](docs/design/maps.md).
- `src/mission/*` — objective, phase, and run-stat logic.
- `src/stealth/*` — compound [alert state machine and mission consequences](docs/design/stealth.md).
- `src/progression/*` — saved profile, unlocks, perks, faction trust and
  [contract gates](docs/design/setting-and-factions.md), plus
  [economy, intel, scoring, and codenames](docs/design/progression-and-economy.md).
- `src/recon/tagging.js` — mission-scoped drone tags, acquisition levels, and death cleanup. Pure logic.
- `src/mapgraph/*` — room-graph validation, derived geometry, and floor-plan views.
- `src/settings/*` — persistence and bindings for the settings UI.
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
[Workflow](docs/WORKFLOW.md). See [Milestones](docs/MILESTONES.md#lanes-and-handoff)
for the handoff to Claude around 12 November 2026.

Recurring procedures live in .claude/skills/: follow integrate-branch to merge into main,
session-handoff to finish a session, fix-bug for any bug or review finding, playtest-prep for
playtests, and design-review for reviews.
