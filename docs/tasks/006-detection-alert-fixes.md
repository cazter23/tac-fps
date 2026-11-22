# 006 — Detection and alert fixes (before the awareness meter)

**Status:** Done (2026-11-22), rebuilt on main after task 004 on branch `detection-alert-fixes`;
the earlier `detection-fixes` branch was used as reference only and is not merged.
Originally: waiting for the integration milestone (Checkpoint C plus task 005) to merge.
Run it **directly before task 003**, not in parallel: both rewrite `src/enemies/enemyManager.js`
and `src/enemies/ai/stateMachine.js`. Task 004 (map builder) can run alongside in its own
worktree.
**Size:** medium. **Agent:** Claude Code, Fable 5.2 on High to plan, Sonnet to build.
**Source:** `docs/reviews/philosophy-review-2026-11.md` (branch `review`), findings H1, H2, H3,
M3, M4, L4 and L9, with the owner decisions of 2026-11-09 below.

## Why

The review proved, with headless runs, that four things undercut the design: no close kill can
be quiet (a dying guard raises the Alarm), the alert response freezes the map (every guard goes
to one point, goes deaf, and stays), killing from beyond 35 m is safe and unanswered, and
crouching makes no noise difference. Fix these before the awareness meter is built on top.

## Read first

The review (H1, H2, H3, M3, M4, L4, L9, R1, R4, R5), `docs/design/stealth.md`,
`docs/brainstorm-session-2.md` (archetypes), `src/enemies/enemyManager.js`,
`src/enemies/ai/stateMachine.js`, `src/stealth/alert.js`, `src/weapons/weaponState.js`,
`src/weapons/noise.js`, `src/player/footsteps.js`, `src/config/audio.js`,
`src/config/enemies.js`, `tests/liveMission.test.js`.

## Owner decisions this task implements

- **A heard gunshot starts a call-in, not an instant Alarm** (review Q4). A guard who hears an
  unsuppressed shot goes alert and begins a call-in lasting a config time (default about 1.5 s).
  Killing him or breaking it off before it completes prevents the Alarm. Until the full call-in
  system exists (a later stealth task), implement it as that config delay using the existing
  `callin-started` / `callin-interrupted` / `callin-completed` events, so the later system
  plugs into the same flow. This also fixes H1: a guard killed by the shot can't call it in.
- **Being shot at gets a reaction** (review Q2). A bullet impact within a config distance of a
  guard, or seeing an ally die in his view, spikes his alertness and turns him toward the shot's
  origin direction (he investigates; a gunshot he heard also starts his call-in). Today only
  the hit-mark view listens to impacts.
- **Gunshots carry further than sight** (review Q2). Raise the gunshot hearing radius well
  beyond guard vision (start around 60 m; it's a tuning value). Suppressed shots stay short.
  This removes the safe long-range sweep and makes suppressors valuable.
- **Alert response by distance, and guards keep listening** (review Q3):
  - Suspicious: only guards within a config distance of the cause investigate or search there.
    The others stay at their posts but count as alert (task 003 uses that for faster
    noticing). Every guard keeps hearing at all times.
  - After the response ends, every guard returns to his post or route, including guards with
    no route (remember the post).
  - Alarm: the nearest N guards (config) converge on the last known position; the rest hold
    positions near the objective (the hostage, the target, the intel); reinforcements hunt.
  - Guards arriving at the same point spread out around it instead of stacking.
  - The shared last-known position ages out after a config time.
- **Crouch-walking is quieter than walking** (review Q5): footstep loudness takes stance into
  account (crouch walk between slow-walk and walk; config). Footsteps carry `pace` in the event.
  The escorted hostage follows the player's actual pace, not just the slow-walk key.
- **Guard bullets can hit any civilian** (review Q11), not just hostages. Deaths a guard causes
  are recorded as collateral: they show on the debrief, but only civilians the player kills
  cost trust and pay. Add a `collateralCivilians` field to run stats and DebriefResult.
- **Tell the player what the compound is doing** (owner playtest, 2026-11-09: killed all four
  guards, then died "out of nowhere" to the Alarm reinforcements). Add the first piece of handler
  radio chatter: a one-way text line at the top of the screen, short, timed, no response, with
  the lines in mission data. Minimum set: when the compound goes Suspicious ("They're looking
  for something. Stay low."), when it goes to Alarm ("You're made. Expect company."), and when
  reinforcements spawn, naming the direction ("Vehicles at the east breach. Two more coming
  in."). Fire the reinforcement line a few seconds before they enter, not at the moment they
  spawn.
- **Readability: who's who.** Guards must read as armed (a visible weapon on the model).
  Civilians read as unarmed: hands raised when cowering. The hostage stays visually distinct.
  The player should be able to tell a guard from a civilian at a glance in the night render
  before deciding to shoot.
- **R4:** add `stealth` to the config index; `createAlertSystem` takes tuning as a parameter
  (the current file stays the default); the runner passes `g.config.stealth`.

## Do

Plan mode first (under 25 lines, wait for approval). Use the `fix-bug` skill for H1: the
failing test comes first (a lone guard with his back turned, shot from 10 m inside a mission,
must not raise Alarm). One commit per decision above, each with tests through `createGame`. The
existing test that asserts every guard investigates (`tests/liveMission.test.js`) encodes the
old rule; update it to the new rule as an approved change, and say so in the commit message.
Finish with `playtest-prep`, `session-handoff` and `integrate-branch`.

## Design checks

- Shoot an isolated guard from close behind: no Alarm. Shoot near a second guard and let him
  live: within about 1.5 s the alert goes to Alarm unless you drop him first.
- Shoot a guard from 40 m: his neighbours react, turn toward you, and the gunshot is heard
  across the yard.
- One footstep heard: only nearby guards investigate; the far ones stay; everyone goes back to
  their posts afterwards; nobody goes deaf.
- On Alarm, guards don't stack on one point; some hold near the hostage; reinforcements come
  looking.
- Crouch-walking past a guard's back is quieter than walking.
- A guard's stray bullet can kill a civilian; the debrief shows it as collateral and it doesn't
  cost you trust.
- After an Alarm, the handler warns you before reinforcements arrive and says where from. No
  death should come from a source the game never mentioned.
- In the night render, a cowering civilian is obviously not a guard.
