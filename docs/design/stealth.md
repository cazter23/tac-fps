# Detection and stealth

Stealth is a **layer on top of the tactical core**. The player can ghost a compound
or start quiet and fight their way out if the plan falls apart. Stealth events raise
the compound alert level, which mission consequences read. Mutual lethality makes
being spotted dangerous. Build the per-guard awareness meter first so the player
gets a readable warning before a guard commits and shoots.

## The alert dial (compound-wide, three tiers)

- **Unaware.** Guards follow routines. Baseline.
- **Suspicious.** Triggered by a found body/unconscious guard, a missed radio check-in, a noise
  investigated without finding the cause, or a guard who glimpsed you and lost you. Guards near the
  cause search around it, spread out; the rest stay at their posts but count as alerted. Every guard
  keeps hearing. **Decays back to Unaware** after a quiet cooldown, and everyone returns to his
  route or post.
- **Alarm.** Triggered by a guard who sees you and **calls it in** (a 1-2s radio action —
  killing/stopping him first prevents it). An unsuppressed gunshot a guard hears starts the same
  call-in (1.5 s today). The nearest guards hunt the last known position (it goes cold after a
  while), the rest hold around the objective, reinforcements arrive on a timer and hunt, mission
  consequences fire. Does not decay.

**Mission data (`alertRules`) defines the consequences.** Alarm can start a hostage execution timer,
wipe intel, or make extraction hot. The objective system reacts to `alert-changed`.

**Ghost bonus.** Finishing without ever reaching Alarm pays extra. The stricter
variant requires staying Unaware for the whole run.

## Lethal and non-lethal takedowns

A takedown is a quiet, close-range attack on an **unaware** guard with an empty meter.
Approach from behind or outside the guard's vision cone. Tap for the blade or hold
for the choke.

- **Lethal.** The guard dies. Other guards can still find the body.
- **Non-lethal.** The guard can be found while unconscious. When the wake timer expires,
  the groggy guard raises Suspicious. A clean non-lethal run pays a debrief bonus.
- Both take about 1 s. The player is committed and vulnerable. Each makes a quiet
  `takedown` sound.
- **Civilians are never takedown targets.** Hurting one still fails/tanks the op.
- **Not in v1:** tying up guards, dragging bodies. Bodies lie where they fall, so *where* you take
  a guard down is the skill (dark corners, rooms with the door shut).

## Bodies & check-ins

- A guard who sees a dead/unconscious guard → Suspicious, searches from that spot.
- Guards check in on an interval (config, per guard; some have none). A down/dead guard who misses
  a check-in → Suspicious around his post. Gives the drone phase a job: learn who checks in, when.

## Per-guard awareness meter

The meter replaces the fixed `reactionSeconds`. It fills while the player is visible.
The design gives the following starting points for tuning.

- **Readiness changes the fuse.** Unaware guards commit slowly (roughly 1–2 s).
  Alerted guards commit fast, and engaged guards react instantly.
- **Fill rate depends on exposure.** Slower at range, crouched/slow-walking, at the cone edge, or
  head-only (a lean peek). It fills faster close up, upright, and in the open.
- **Surprise.** Killing an unaware guard inside his fuse prevents the reaction. Noise pushes
  guards in range to the short fuse. A `suppressed-shot` has an effective radius around 5 m.
- **First-shot warm-up.** The first shot after committing is less accurate than the rest.
- **Feedback.** Screen-edge arcs point toward each guard whose awareness is rising, filling as it
  rises — always on by default (not gated by tactical glasses), with a setting to disable for
  hardcore play. Accompanied by vocal barks (mutter on flicker, "who's there?" filling, shout on
  commit).

## Enemy archetypes & armor

Archetypes differ in **behaviour, not health** (mutual lethality holds for everyone). The target
determines the defenders, not the client; missions may mix archetypes. Each archetype is a config
bundle (notice speed, commit time, accuracy, check-in discipline, call-in speed, shouts, Suspicious
and Alarm behaviour, paired patrols, armor).

- **Militia** (compounds, early tiers): slow to notice, loose radio discipline, sprays noisily when
  engaged, swarms chaotically on Alarm.
- **Cartel muscle** (warehouses, residential): medium notice, commits fast, rushes noise, slow radio
  but **shouts** (a sound event that spreads alarm room to room).
- **Private security** (corporate, villas): good notice, strict check-ins, **radio first, shoot
  second**, often shouts a challenge ("Stop! Hands!") before firing.
- **Professional soldiers** (late-tier military): fast notice, accurate, patrol in **pairs**,
  methodical searches, flank/hold angles on Alarm, **armored by default**.

**Armor rules:** Default on soldiers; any spawn may override. Armor must be **visible** (plate
carrier / distinct silhouette) and reportable by intel — never hidden. Torso plates take two rifle
hits; head is always one hit.

**Intel and archetypes:** Guard intel reports defending archetype(s); Underworld intel can get it
wrong.

## Civilian screams

A civilian who sees the player screams (a `sound` event, once per civilian) and flees or cowers.
Hostages being escorted do not scream. Guards who hear a scream investigate and the compound goes
**Suspicious**.

## Difficulty and retrying

Hard but fair, learning by retrying (Hitman model).

- **Deterministic missions:** On a given contract, guard positions, patrols, and timings stay the
  same across attempts (small aim spread randomness is fine; randomized patrols optional on Elite).
- **Instant restart:** One key back to insertion, or back to briefing to change entry/loadout.
  Bought intel persists across retries of the same contract; spent consumables do not.
- **Difficulty (`recruit` | `professional` | `elite`):** Scales notice speed, accuracy, first-shot
  warm-up, reaction time, and reinforcement delay — **never lethality**. Higher difficulty pays a
  small fee bonus; Recruit is never paid less.
- **Death vs objective failure:** Player death is retryable (no trust hit; carried consumables
  lost). Objective failure or abandonment fails the contract.

## Contracts and scoring

- `DebriefResult` gains `kills`, `nonLethalTakedowns`, `peakAlert` (`unaware|suspicious|alarm`),
  `ghost` (bool). Weights in config. Changes the scoring Codex built.
- `Mission` gains `alertRules` and the guard spawn gains an optional `checkIn` interval.
- Add `alert-changed` with `{ level, cause }`, plus `takedown`, `body-found`, `checkin-missed`,
  `callin-started`, and `callin-interrupted`. Add the `takedown` SoundEvent type.

## Stealth build order (each step playable before the next)

1. **Awareness meter.** Replace fixed `reactionSeconds` and add a HUD cue and barks.
2. **Alert dial.** Add three tiers, call-ins, `alertRules`, `alert-changed`, and a HUD indicator.
   Wire hostage and reinforcement consequences.
3. **Takedowns & bodies** — the lethal/non-lethal choice, wake timer, body discovery.
4. **Check-ins & ghost scoring** — radio check-ins, new debrief fields and bonus.

**Deferred past v1.** Light and shadow visibility, body dragging, tying up guards, and thrown distractions.

## Current implementation

Guards use a fixed 0.4 s sight reaction before engaging. Replace that rate at
`createReactionTimer` in [enemies/ai/perception.js](../../src/enemies/ai/perception.js),
which already fills while the player is visible. [enemyView.js](../../src/enemies/enemyView.js)
already shows the spotting state through its debug coloring. The awareness milestone
adds the player-facing cue and barks. For graybox playtests, raise
`reactionSeconds` in [config/enemies.js](../../src/config/enemies.js) or use F4 god mode.

Live hearing checks 3D distance, so a shot in a basement reaches the floor above
unmuffled. Floors and ceilings block sight. It distinguishes quiet door swings, kicks, and
suppressed fire, with a 5 m suppressed-shot radius in config. Footsteps are quietest
slow-walking, then crouch-walking, then walking. Ambient masking and wall and door
muffling are planned. Frightened civilians cower with their hands up. Civilian deaths
the player causes forfeit the clean bonus and cost contract pay and faction trust at
settlement; civilians killed by guard fire are collateral, shown on the debrief only.

The handler speaks in one-way text lines at the top of the HUD (mission data
`handlerRadio`): when the compound goes Suspicious or Alarm, and a few seconds before
reinforcements arrive, naming where from. The death screen says what killed you.

The [compound alert system](../../src/stealth/alert.js) handles all three tiers,
the Suspicious cooldown, and mission rule scheduling. The live runner reports peak
alert to the debrief and current alert to the HUD. Guards near the cause search on
Suspicious; on Alarm the nearest hunt and the rest hold the objective (numbers in
`compoundResponse`, [config/enemies.js](../../src/config/enemies.js)). Unsuppressed shots carry
60 m, beyond sight, and a heard shot is called in after 1.5 s unless the guard is dropped first.
A round landing within 3 m of a guard, or an ally dropping in his view, turns him toward the
shooter. Graybox and Nightingale schedule reinforcements on Alarm. Bodies, check-ins,
sight call-ins, takedowns and awareness barks are planned.

Contract settlement pays 25% of base for a successful `ghost` run with peak
alert below Alarm. A successful `strictGhost` run that stays Unaware earns 40%
in its place. A separate 15% non-lethal bonus requires at least one completed
non-lethal takedown and zero kills outside designated elimination targets.
A ghost run with zero takedowns earns only its ghost bonus among the stealth awards.

See [Events and stealth data](../CONTRACTS.md#events),
[DebriefResult](../CONTRACTS.md#debriefresult-what-an-op-produces), and
[the target scene](target-experience.md).
