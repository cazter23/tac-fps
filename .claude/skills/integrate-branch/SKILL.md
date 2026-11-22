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
4. **Find who holds main:** `git worktree list`. Look for the line ending in `[main]`.
   - Nobody: go to step 5.
   - A worktree whose folder **no longer exists on disk**: run `git worktree prune`.
   - A worktree that exists: run `git -C <that path> status`.
     - Clean: `git -C <that path> switch --detach` to free main.
     - Has uncommitted changes: **STOP and ask the owner.** Don't discard anything.
5. **Fast-forward main to your branch.** From your own worktree:
   `git switch main` (now possible), then `git merge --ff-only <your-branch>`.
   - If `--ff-only` refuses, main moved after your step 2. Switch back to your branch and
     repeat from step 2.
6. **Let go of main:** `git switch --detach` (or switch back to your branch), so the next
   session can take main. Leaving main checked out in your worktree is what blocked other
   sessions on 2026-11-09.
7. Write your DEVLOG entry last (see the `session-handoff` skill), after the merge, so it
   doesn't conflict with other sessions' entries.

## When several sessions finish together

Integrate them one at a time. Each later session repeats step 2 against the new main before
its own fast-forward.
