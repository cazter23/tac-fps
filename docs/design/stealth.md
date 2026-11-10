# Detection and stealth

Stealth is a **layer on top of the tactical core**. The player can ghost a compound
or start quiet and fight their way out if the plan falls apart. Stealth events raise
the compound alert level, which mission consequences read. Mutual lethality makes
being spotted dangerous. Build the per-guard awareness meter first so the player
gets a readable warning before a guard commits and shoots.

## The alert dial (compound-wide, three tiers)

- **Unaware.** Guards follow routines. Baseline.
- **Suspicious.** Triggered by a found body/unconscious guard, a missed radio check-in, a noise
  investigated without finding the cause, or a guard who glimpsed you and lost you. Guards search,
  patrols tighten. **Decays back to Unaware** after a quiet cooldown.
- **Alarm.** Triggered by a guard who sees you and **calls it in** (a 1-2s radio action —
  killing/stopping him first prevents it), or by a surviving guard reporting an unsuppressed shot. Guards
  converge, reinforcements arrive on a timer, mission consequences fire. Does not decay.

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
- **Feedback.** The player must learn they're being noticed — HUD cue + guard vocal barks (mutter
  on flicker, "who's there?" filling, shout on commit).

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

**Who builds what:** awareness meter, guard reactions, takedowns, bodies = 3D core (Claude). The
alert state machine, `alertRules` handling, scoring/contract changes, HUD indicator = pure
logic + UI (Codex).

## Current implementation

Guards use a fixed 0.4 s sight reaction before engaging. Replace that rate at
`createReactionTimer` in [enemies/ai/perception.js](../../src/enemies/ai/perception.js),
which already fills while the player is visible. [enemyView.js](../../src/enemies/enemyView.js)
already shows the spotting state through its debug coloring. The awareness milestone
adds the player-facing cue and barks. For graybox playtests, raise
`reactionSeconds` in [config/enemies.js](../../src/config/enemies.js) or use F4 god mode.

Live hearing checks distance. Unsuppressed fire carries 60 m and suppressed fire
carries 5 m. Crouch-walking is quieter than a normal walk, and slow-walking is
quieter still. Nearby bullet impacts and visible ally deaths turn guards toward
the muzzle. A surviving guard who hears an unsuppressed shot can report it after
1.5 seconds. A hit interrupts the call. Ambient masking and muffling are planned.

The [compound alert system](../../src/stealth/alert.js) assigns nearby guards
to spread out and investigate on Suspicious. Other guards stay on their posts or
routes at heightened readiness. Guards continue hearing during assignments and
return to their duties after the response. On Alarm the nearest two hunt the
last known position while others hold near the objective. Reinforcements join the
hunt. A last known position expires after 12 seconds. Graybox's handler warns
the player three seconds before east-breach reinforcements arrive. Peak alert
appears in the debrief, and the result screen identifies the source of player
deaths. Full radio behavior, body discovery, check-ins, takedowns and awareness
barks are planned.

Armed guards carry a visible rifle. Cowering civilians raise their hands and the
hostage retains an orange outfit. Guard-caused civilian deaths appear in the
debrief as collateral. Player-caused civilian deaths cost pay and faction trust.

Contract settlement pays 25% of base for a successful `ghost` run with peak
alert below Alarm. A successful `strictGhost` run that stays Unaware earns 40%
in its place. A separate 15% non-lethal bonus requires at least one completed
non-lethal takedown and zero kills outside designated elimination targets.
A ghost run with zero takedowns earns only its ghost bonus among the stealth awards.

See [Events and stealth data](../CONTRACTS.md#events),
[DebriefResult](../CONTRACTS.md#debriefresult-what-an-op-produces), and
[the target scene](target-experience.md).
