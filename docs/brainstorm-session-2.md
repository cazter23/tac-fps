# Brainstorm Session 2 — 2026-11-09

Approved decisions from the director chat. Fold into `docs/design/` (stealth.md and a new
enemies section or file) when the awareness-meter / stealth milestone starts. Then move this
file to `docs/archive/`.

---

## Enemy archetypes

**Principle: archetypes differ in behaviour, not health.** Mutual lethality holds for
everyone. What changes is how fast they notice you, what they do when they do, and how they
act as a group. Reading the enemy is a player skill.

**The target determines the defenders, not the client.** A government job against a militia
compound means militia. Missions may mix archetypes (militia grunts plus a cartel lieutenant).

**Archetypes are data:** one config bundle each. Notice speed (awareness fill rate),
commit/reaction time, accuracy, check-in discipline, call-in speed, whether they shout,
Suspicious behaviour, Alarm behaviour, whether they patrol in pairs, armor.

### Militia — sloppy, dangerous in numbers
- Slow to notice; bored on watch. Some idle at posts (smoking/chatting = sound and light the
  player can use).
- Loose radio discipline: some guards have no check-in at all.
- Engaged: sprays. Poor aim, lots of noise, which pulls nearby guards.
- Alarm: swarms toward the noise, chaotically.
- Typical: compounds, early tiers.

### Cartel muscle — overconfident, aggressive
- Medium noticing, but commits to shooting very fast.
- Doesn't search methodically; rushes toward noise.
- Slow radio, but **shouts**: a shout is a sound event that alerts everyone in earshot, so
  the alarm spreads room to room by voice. Killing the shouter fast matters.
- Typical: warehouses, residential.

### Private security — procedural
- Good noticing; strict, regular check-in schedules (recon pays off most against them).
- **Radio first, shoot second:** on spotting the player, their first instinct is the call-in.
  Interrupting call-ins is the core skill against them.
- Often shouts a challenge ("Stop! Hands!") before firing, which gives a one-beat window.
- Typical: corporate facilities, villas.

### Professional soldiers — disciplined
- Fast noticing, accurate, patrol in **pairs** (a silent takedown has to deal with the partner).
- Suspicious: methodical paired room-clearing searches.
- Alarm: hold angles and flank rather than rush.
- **Armored by default:** torso plates take two rifle hits; the head is always one hit.
- Typical: late-tier military jobs.

### Armor rules
- Default on soldiers. Any individual spawn of any archetype may override it (armor on or off).
- **Armor must be visible:** a distinct silhouette or plate carrier on the model. Intel can
  report "armored." Hidden armor is never allowed; it betrays the lethality pillar.
- Torso plates: two rifle hits. Head: always one. Pistol damage against plates is a tuning
  question for later.

### Intel and archetypes
- Guard intel can report the defending archetype(s).
- Underworld intel can get the archetype wrong (briefed "militia", actually private security).

## Awareness feedback (how the player knows they're being noticed)

- **Screen-edge arcs:** a small arc at the screen edge pointing toward each guard whose
  awareness is rising, filling as it rises.
- **Always on by default**, not gated behind the tactical glasses (eyes slot). Awareness
  feedback is the fairness mechanism; it can't be bought or lost. The glasses still gate ammo
  count, compass and objective markers.
- A **setting** can turn the arcs off for hardcore players, leaving only the barks.
- **Vocal barks** accompany it: mutter when awareness flickers, "who's there?" while filling,
  a shout on commit (archetype flavour: cartel shout, security challenge).

## Difficulty and retrying (approved 2026-11-09)

The game is **hard but fair, and you get good by retrying** (the Hitman model).

- **Deterministic missions:** on a given contract, the same guards, positions, patrols and
  timings on every attempt. A death teaches something ("the yard guard turns at the fence at
  20 s"). Small randomness (aim spread) is fine; positions and timings aren't randomized.
  Randomized patrols can be an option at the highest difficulty.
- **Restarting is instant and normal:** one key back to the insertion point, or back to the
  briefing to change entry or loadout. **Bought intel is kept** between attempts on the same
  contract; spent consumables aren't.
- **The death recap** says what killed you (task 006).
- **Difficulty setting: Recruit, Professional, Elite.** It changes how fast guards notice you,
  their accuracy, how much the first shot misses, their reaction time and how long before
  reinforcements come. **It never changes lethality:** one or two bullets kill on every level.

Director calls inside this, for the owner to confirm or reverse:
- **Dying is retryable; failing the objective isn't.** A player death lets you retry the same
  contract: carried consumables are lost, but there's no trust hit. The contract fails (trust
  hit, removed from the board) when the objective fails (hostage killed, intel wiped, target
  escaped) or the player abandons it.
- **Higher difficulty pays a little more** (Elite adds a fee bonus); Recruit is never paid
  less.

## Civilians can raise suspicion (screaming)

- A civilian who sees the player screams and flees (or cowers, per their behaviour).
- The scream is a **sound event**; guards who hear it react like any other noise and the
  compound can go **Suspicious**.
- Fits "civilians are witnesses and a liability." Makes unarmed staff (Proxy's lab techs, a
  villa's family) a real stealth threat without guns.
- Hurting civilians still carries the existing trust/pay penalties.
