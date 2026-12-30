# tac-fps — agent notes

A single-player, browser-based tactical FPS (Three.js + Vite, ES modules).
Use the [design index](docs/DESIGN.md#design-topics), [architecture](docs/ARCHITECTURE.md),
and [data contracts](docs/CONTRACTS.md). Check `git log` for recent session history.

## Ownership
Claude Code owns the whole repo; Codex is no longer part of this project. Every task is a full
feature slice. `src/config/*`, `docs/CONTRACTS.md`, `AGENTS.md` and `CLAUDE.md` are shared files:
say so in the commit message when you change a contract or config value, and never change a shape in
CONTRACTS.md silently.

## Testing
Before each commit run `npm test` (fast tier, `tests/*.test.js`). Before integrating into main run
`npm run test:full` (includes `tests/slow/`) and `npm run build`, once.
Stop any dev server or preview you started before you stop.

## Rules
- Every tunable number lives in `src/config/`, never hardcoded.
- Keep `src/game/` free of DOM and WebGL so it stays testable. If a data shape isn't in
  CONTRACTS.md, add it there (and flag it).
- Small, frequent commits with clear messages. Work on a task branch in your own worktree; integrate into `main`
  with the integrate-branch skill.
- Build in small steps; test each.

## Workflow
Milestones are in [Milestones](docs/MILESTONES.md).
Recurring procedures live in `.claude/skills/`: `integrate-branch`, `session-handoff`, `fix-bug`,
`playtest-prep`, and `design-review`.
