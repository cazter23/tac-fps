# tac-fps — agent notes

A single-player, browser-based tactical FPS (Three.js + Vite, plain JS, ES modules).
Read [DEVLOG](docs/DEVLOG.md) first and add an entry at the end of your session.
Use the [design index](docs/DESIGN.md#design-topics), [architecture](docs/ARCHITECTURE.md),
and [data contracts](docs/CONTRACTS.md).

## Ownership
Claude Code owns the whole repo; Codex is no longer part of this project. Every task is a full
feature slice. `src/config/*`, `docs/CONTRACTS.md`, `docs/DEVLOG.md`, `AGENTS.md` and
`CLAUDE.md` are shared files: say so in the commit message and DEVLOG entry when you change a
contract or config value, and never change a shape in CONTRACTS.md silently.

## Testing
Before each commit run `npm test` (fast tier). Before integrating into main run
`npm run test:full` and `npm run build`, once. See [docs/tests.md](docs/tests.md).
Stop any dev server or preview you started before you stop.

## Rules
- Every tunable number lives in `src/config/`, never hardcoded.
- Keep `src/game/` free of DOM and WebGL so it stays testable. If a data shape isn't in
  CONTRACTS.md, add it there (and flag it).
- Small, frequent commits with clear messages. Work on a task branch in your own worktree; integrate into `main`
  with the integrate-branch skill.
- Build in small steps; test each; update DEVLOG at the end.

## Workflow
Branches, model choices, fresh-chat habits, and the testing philosophy are all in
[Workflow](docs/WORKFLOW.md) and [Milestones](docs/MILESTONES.md).

Recurring procedures live in .claude/skills/: follow integrate-branch to merge into main,
session-handoff to finish a session, fix-bug for any bug or review finding, playtest-prep for
playtests, and design-review for reviews.
