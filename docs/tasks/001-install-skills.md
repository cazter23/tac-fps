# 001 — Install the repo skills

**Status:** Ready. **Size:** small (a cheap model is fine). **Depends on:** nothing.

## Do

1. Work in your own worktree on a new branch called `skills`.
2. Move the five folders in `docs/skills-staging/` (`integrate-branch`, `session-handoff`,
   `playtest-prep`, `fix-bug`, `design-review`) into `.claude/skills/`, keeping the same
   folder names, then delete `docs/skills-staging/`.
3. Read each SKILL.md once and check its commands and paths against this repo. Fix anything
   factually wrong (a wrong path, a script name). Don't change the rules they contain.
4. In `AGENTS.md`, under the workflow section, add: "Recurring procedures live in
   .claude/skills/: follow integrate-branch to merge into main, session-handoff to finish a
   session, fix-bug for any bug or review finding, playtest-prep for playtests, and
   design-review for reviews." Add the same pointer to `CLAUDE.md`'s docs table.
5. Commit these untracked director files as they are, without editing them:
   `docs/DIRECTION.md`, `docs/PLAYBOOK.md`, `docs/brainstorm-session-2.md`, and everything
   in `docs/tasks/`.
   If `tests/docs.test.js` requires new docs files to be indexed, add the index entries;
   don't change the files themselves.
6. Integrate with the `integrate-branch` skill you just installed.

## Design checks

- `.claude/skills/<name>/SKILL.md` exists for all five, each with `name` and `description`
  frontmatter.
- `docs/skills-staging/` is gone.
- `npm test` and `npm run build` pass.
