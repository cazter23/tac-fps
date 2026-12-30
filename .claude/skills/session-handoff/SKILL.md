---
name: session-handoff
description: Use at the end of any tac-fps work session or task, before stopping — to verify, commit, refresh stale design-doc status, and tell the owner how to try the result.
---

# End a session cleanly

The next session (another agent, or a fresh chat) knows only what's in the repo. This
handoff is how it learns what you did. Do every step.

## 1. Verify

- Before each commit: `npm test` (fast tier) must pass. Before integrating into main:
  `npm run test:full` and `npm run build`, once (see `integrate-branch`).
- Never weaken or delete a test to get there. If something is genuinely blocked, report it
  clearly in your final summary.

## 1b. Clean up

- Stop any dev server, preview server or headless browser this session started
  before handing off. Never leave `npm run dev` running.

## 2. Commit

- Commit only your task's files, in small commits with clear messages.
- If you changed a **shared file** (`src/config/*`, `docs/CONTRACTS.md`, `AGENTS.md`,
  `CLAUDE.md`), say so in the commit message, e.g. `(shared config and contracts)`.

## 3. Refresh stale docs

- Most `docs/design/*.md` files have a "Current implementation" section (not `narrative.md` or
  `setting-and-factions.md`). If your work changed
  what's built, update the factual status there. Don't change design intent; that's for the
  owner and director.
- If you implemented a shape marked **planned** in `docs/CONTRACTS.md`, remove the label and
  make the doc match the code.

## 4. Tell the owner

End with a short summary: what's done, how to try it (URL, keys, route), any design decisions you
had to make, and anything half-finished or needing their decision.
