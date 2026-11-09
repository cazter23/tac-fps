# 007 — Scoring cleanup: remove the speed and accuracy bonuses

**Status:** Ready once the integration milestone merges (it touches scoring, which Checkpoint C
wires). Small; can run in parallel with 006 in its own worktree. **Agent:** any (Codex Sol
while it lasts, or Claude Sonnet).
**Source:** philosophy review M2, owner decisions of 2026-11-09 (review Q1 and Q6).

## Why

The performance award adds up to 50 for accuracy and up to 50 for finishing inside 300 s. A
clock that rewards speed contradicts "slow, deliberate CQB", and an accuracy bonus pays a run
that fires shots over one that fires none, so killing every guard unseen pays more than killing
nobody.

## Do

1. Remove the time bonus and the accuracy bonus from the performance award (config, scoring,
   invoice lines, the debrief UI). Keep accuracy and time as **displayed stats** on the debrief:
   shown, not paid.
2. Keep the ghost rule as it is: a ghost run means the compound never reached Alarm, whether or
   not guards were killed (killing unseen is a valid assassin style). The non-lethal bonus
   stays the reward for not killing.
3. Update tests, `docs/design/progression-and-economy.md`, and CONTRACTS.md where they describe
   the award. A test that pins the old bonuses encodes the old rule: change it as an approved
   change and say so in the commit message.
4. Add a test table like the review's M2 table: a pure ghost with no shots, a ghost that kills
   everyone unseen, Suspicious with no kills, a loud run, and a loud run with a civilian killed.
   Assert that the ghost runs pay the same performance award and that loud pays less.

## Design checks

- A no-shot ghost and a kill-everyone-unseen ghost earn the same, apart from the non-lethal
  bonus, which only the non-killing styles can earn.
- Nothing on the invoice depends on how fast you finished.
