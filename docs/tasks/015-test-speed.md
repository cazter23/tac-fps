# 015 — Make testing light enough to run several sessions at once

**Status:** Ready. **Run this before any other new task.** Small. **Agent:** Claude Code on
Sonnet (or Codex on Sol), with no other building session running at the same time.

## Why

The owner's PC chokes when two or three agent sessions run at once. Causes, from the repo:
`npm test` is `node --test tests/*.test.js`, which runs every one of ~59 test files in its own
process with concurrency equal to the CPU core count, so a single run pins every core. Many tests
now play whole missions headlessly (thousands of ticks with multi-floor pathfinding). And the
briefs and skills say to run the full suite and a production build before every commit. Parallel
sessions multiply all of it, on top of leftover dev servers and browser previews.

## Do

1. **Cap concurrency:** the test scripts pass `--test-concurrency=2` (check the installed Node
   version supports it; if not, use the closest equivalent and report it).
2. **Two tiers.** Split tests by cost, without deleting or weakening any test:
   - `npm test`: the fast tier. Unit and logic tests. Target: under 15 seconds on this machine.
   - `npm run test:full`: everything, including the heavy simulations (whole-mission runs,
     multi-floor nav and AI, world builds of full maps, anything over about a second).
   Do it with a simple, visible convention (for example, heavy tests live in `tests/slow/`, or
   are named `*.slow.test.js`), document it in CLAUDE.md and `docs/tests.md`, and make sure the
   docs test still passes. Measure and report the time of each tier before and after.
3. **Update the rules everywhere they appear:** `CLAUDE.md`, `AGENTS.md`, and the skills in
   `.claude/skills/` (`session-handoff`, `integrate-branch`, `fix-bug`):
   - Before each commit: `npm test` (fast tier) only.
   - Before integrating into main: `npm run test:full` and `npm run build`, once.
   - A bug fix's new reproduction test may run on its own (`node --test <file>`).
4. **Clean up after yourself:** add to `session-handoff`: stop any dev server, preview server or
   headless browser the session started before handing off. Never leave `npm run dev` running.
5. **Housekeeping:** list the stale worktrees (`git worktree list`, plus the folders under
   `.claude/worktrees/`) and tell the owner which ones belong to finished, merged branches. Don't
   delete anything; the owner decides. Don't touch any worktree that has uncommitted changes.

## Design checks

- `npm test` finishes in seconds and uses at most two cores.
- No test was deleted or weakened; the full tier still runs everything.
- Every brief rule about testing in the skills and CLAUDE.md matches the new two-tier rule.
