# 008 — Difficulty settings and retry-as-learning

**Status:** Waiting for task 003 (awareness meter): difficulty mostly scales the meter.
**Size:** medium. **Agent:** Claude Code; Sonnet can build it from the plan (plan on Fable or
Opus first).
**Source:** owner playtest 2026-11-09 ("the game is REALLY hard"), approved design in
`docs/brainstorm-session-2.md` → "Difficulty and retrying" (or `docs/design/` once task 003
has folded that file in).

## Why

The design is "hard but fair, and you get good by retrying." The owner, and the friends who
will play it, need a game that teaches through retries and has a gentler setting, without
breaking mutual lethality.

## Do

Plan mode first (under 20 lines, wait for approval). One commit per numbered step.

1. **Deterministic attempts.** On a given contract, every attempt has the same guards,
   positions, patrol routes and timings. Seed per contract (stored with the contract), not per
   attempt, for anything that sets positions or timing. Aim spread and similar moment-to-moment
   randomness may vary. Add a test: two attempts of the same contract give identical guard
   positions at the same tick, given the same player inputs.
2. **Difficulty setting:** `difficulty: 'recruit' | 'professional' | 'elite'` in Settings
   (default `professional`, changeable between missions, saved, with a default for older
   saves). A `config/difficulty.js` table of multipliers for awareness fill rate, reaction time
   after commit, guard aim error, first-shot warm-up, call-in time and reinforcement delay.
   **It must not touch damage, health or armor:** add a test that lethality (hits to kill
   either way) is identical on every level. Elite may randomize patrol start offsets (seeded per
   contract). Elite pays a fee bonus (config); Recruit never pays less. Show the difficulty on the
   debrief.
3. **Instant restart, and retrying a contract.** After death (and from the pause menu), the
   player can restart at the same insertion point immediately, or go back to the briefing to
   change insertion and loadout. **Intel bought for the contract is kept** across attempts.
   Consumables carried on a failed attempt are lost, per the failure rules.
4. **Death vs failure** (a director call; owner may reverse): a **player death** lets you
   retry the same contract, losing carried consumables but with **no trust hit**. The
   **contract fails** (trust hit, removed from the board) only when its objective fails (hostage
   killed, intel wiped, target escaped) or the player abandons it from the hub. Update
   `settleContract` and the contract board accordingly, with tests, and keep save migration
   safe (only one session may bump the profile version; check none is in flight).
5. Docs: fold the difficulty section into `docs/design/` (progression-and-economy.md and
   stealth.md), update CONTRACTS.md (Settings, contract retry state), then use `playtest-prep`
   with a checklist that compares the same mission on Recruit and Elite.

## Design checks

- On Recruit, a guard who glimpses you gives you clearly more time to react than on Elite. On
  every level, one or two bullets still kill you.
- Dying three times on the same contract shows the same guards in the same places each time, so
  each death teaches something.
- Retrying keeps the intel you paid for.
- Dying doesn't cost trust; getting the hostage killed does.
