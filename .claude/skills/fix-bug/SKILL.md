---
name: fix-bug
description: Use in tac-fps whenever asked to fix a bug, a playtest problem, or an audit or review finding — reproduce it with a failing test first, fix only if it really fails, and stop after two failed attempts.
---

# Fix a bug: reproduce first

Bug reports in this project come from playtests, reviews, and outside audits, and some of
them are wrong. One outside audit invented files and design text that don't exist. So never
"fix" a bug you haven't seen happen.

## Steps

1. **Read the claim carefully.** Find the actual code it refers to. If the file, function, or
   behaviour it describes doesn't exist, stop: report "can't find it" and change nothing.
2. **Reproduce it with a failing test.** Write a `node:test` test (in `tests/`) that shows the
   bug. Prefer the real game running headless through `createGame` (see the existing tests in
   `tests/` for how) over hand-built fake payloads; fakes can hide the bug.
3. **Run it.**
   - It fails → the bug is real. Continue.
   - It passes → the bug isn't real, or not as described. Keep the test if it's useful, change
     no game code, and record "could not reproduce" in the DEVLOG with what you tried.
4. **Fix the cause, not the symptom.** Keep the change small and inside the right module.
   Tunable numbers go in `src/config/`, never hardcoded.
5. **Verify:** the new reproduction test passes (it may run alone: `node --test <file>`), and
   `npm test` (fast tier) passes. Leave `npm run test:full` and `npm run build` to the
   integration step.

## Rules

- **Never weaken, skip, or delete an existing test** to make a fix pass. If an existing test
  is genuinely wrong (it asserts something the design contradicts), stop and explain why in
  the DEVLOG; don't change it on your own.
- **Two strikes:** after two failed attempts at the same fix, stop. Write up what you tried,
  what happened, and your best guess at the cause. A third blind attempt usually digs deeper.
- **Feel bugs** ("the escort feels slow") aren't test-first. Find the config value, tell the
  owner which knob to try, and let them judge by playing.
- Note every bug outcome (fixed / couldn't reproduce / blocked) in your DEVLOG entry.
