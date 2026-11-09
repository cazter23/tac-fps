# 002 — Integration Checkpoint A fixes

**Status:** Ready. Send to the running integration session (branch `integration`) before it
starts Checkpoint B. **Depends on:** Checkpoint A (done).

## Why

The director's review of Checkpoint A found the design's alert dial has no effect on guard
behaviour, and the escorted hostage can't close a gap. Details in the DEVLOG and
`docs/DIRECTION.md` (decision log).

## Do (each with tests, one commit each, then continue to Checkpoint B as planned)

1. **Guards respond to the compound alert level.** Today nothing in `src/enemies` reads it.
   - **Suspicious:** guards that aren't engaged investigate or search around the cause's
     position (carry the position in `alert-changed` or provide a lookup). Patrols resume after
     the level decays to Unaware.
   - **Alarm:** every non-engaged guard and every reinforcement moves toward the player's last
     known position (or the hostage's, if the player hasn't been seen) and searches there.
     Reinforcements don't just walk a fixed route.
   - Tuning goes in config. Update the `alert-changed` payload in CONTRACTS.md if you add a field.
2. **Hostage catch-up.** When the hostage is further behind than `followDistance` plus a config
   margin, it hurries at a config multiple of the player's pace, capped at walk speed times a
   config cap. Its footsteps while hurrying are louder by a config scale.
3. **Hostage at shut doors** (unverified; use the `fix-bug` skill): when the hostage's route
   runs through a shut door, it should wait at the door rather than push against it. Write the
   failing test first; fix only if it fails.

## Design checks

- Fire an unsuppressed shot near a guard: Alarm, and within the reinforcement delay, guards
  are visibly moving toward where you were, not standing on their routes.
- Let the hostage fall 10 m behind while you keep walking: the gap closes, and you can hear
  the hostage hurrying.
- Suspicious decays back to Unaware and patrols resume.
