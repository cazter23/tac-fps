---
name: integrate-branch
description: Use when finishing work on a task branch in tac-fps and getting it into main — merging main in, verifying, releasing a stale worktree that holds main, fast-forwarding main, and letting go of it. Also use whenever git says main is "already checked out" or another session holds main.
---

# Integrate a task branch into main

Several agents work in this repo at once, each in its own git worktree on its own branch.
`main` can only be checked out in ONE worktree at a time. Most integration trouble comes from
that. Follow these steps exactly and in order.

## Hard rules

- Never switch branches in the main project folder (`C:\Users\User\Projects\tac-fps`). Work
  only in your own worktree.
- Never run `git reset --hard`, `git checkout -- <file>`, `git clean`, or a bare `git stash` on
  anything you didn't create. They destroy other sessions' uncommitted work.
- Never commit another session's files. Commit only what your task changed.
- Never force-push or rewrite `main`'s history. `main` only ever moves by fast-forward.

## Steps

1. **Commit your own work** on your task branch. `git status` must be clean except for
   files you deliberately leave out.
2. **Bring main into your branch:** `git merge main` (from your own worktree, on your branch).
   - Conflicts in `docs/CONTRACTS.md`, `docs/DEVLOG.md`, or the shared notes in `AGENTS.md` /
     `CLAUDE.md` are normal when sessions run in parallel: keep both sides' content.
   - A conflict in source code means two sessions touched the same thing. Resolve it so that
     both behaviours survive. If you can't tell what the other side intended, stop and ask.
3. **Verify the merged result, once:** `npm run test:full` and `npm run build`. Both must pass. Never weaken or
   delete a test to make the merge pass.
4. **Fast-forward main inside the main folder.** The main folder
   (`C:\Users\User\Projects\tac-fps`) normally holds `main`, so update it in place and
   never switch branches in it:
   `git -C C:\Users\User\Projects\tac-fps merge --ff-only <your-branch>`
   - This works when that folder is on `main` and has no uncommitted changes to tracked
     files. Untracked files are fine.
   - If `--ff-only` refuses because main moved after your step 2, repeat from step 2.
   - If it refuses because of uncommitted tracked changes: **STOP and ask the owner.**
     Don't discard anything.
   - If the main folder is not on `main` (check `git worktree list` for the `[main]` line):
     if the holder is a worktree whose folder no longer exists, run `git worktree prune`; if
     it is another clean worktree, detach it with `git -C <that path> switch --detach`,
     do the fast-forward from your own worktree (`git switch main`, `git merge --ff-only
     <your-branch>`, `git switch --detach`), and put the holder back on main afterwards
     (`git -C <that path> switch main`).
5. **Leave the main folder on `main`, never detached.** Whoever detached it must restore it.
   Leaving main checked out in your own worktree is what blocked other sessions on 2026-11-09.
6. **Check:** `git -C C:\Users\User\Projects\tac-fps status` shows branch `main` at your
   branch's commit.
7. Write your DEVLOG entry last (see the `session-handoff` skill), after the merge, so it
   doesn't conflict with other sessions' entries.

## When several sessions finish together

Integrate them one at a time. Each later session repeats step 2 against the new main before
its own fast-forward.
