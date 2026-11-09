# Milestones and lanes

Movement and gunplay are the foundation. Playtest the feel, test the rules headless, and
leave each milestone playable before starting the next.

## Done

| Milestone | Delivered |
| --- | --- |
| **M0 — Scaffold** | Vite, Three.js, config and module layout, and a headless test harness. |
| **M1 — Graybox** | Fixed-step game and pointer lock, movement and collision, lean, crouch, vault, raycast fire, hit marks, fire selector, discrete magazines, and recoil. |
| **M2 — Mutual lethality** | Guards with vision, reaction, and fire, player health and death, plus sound events and distance-based hearing. |
| **M3 — Room clearing** | Patrols, navigation, investigation and search, hinged quiet-open and kick doors, and cowering civilians. Graybox restart resets actors and doors. |
| **M4 — Live mission runner** | Choose Graybox Rescue in the operations room, select insertion and loadout, escort the hostage to extraction, and return to a saved invoice. The game shows the shared HUD and plays positional audio. The owner playtest is the next check. |

Codex's delivered modules and previews are integrated on the same branch as the graybox.

- **Mission logic.** Validation and loading, three placeholder missions, objective and phase
  state machines, run stats, and configurable debrief scoring. Event-driven success and
  failure paths are covered headless.
- **Progression.** Persistent versioned profile, migration, JSON export and import, reset,
  currency and debrief awards, purchase and milestone unlocks, clean-clear tiers, perk
  application, and loadout rules.
- **Operations UI.** Mission board, briefing, loadout, and real contract settlement. The
  simulated preview runs in development with a separate profile.
- **Recon and presentation.** Mission-scoped tag registry with spotted and identified levels,
  death cleanup, the HVT identification objective, a snapshot-driven HUD demo, and a
  night-vision overlay.
- **Settings.** Saved sensitivity, invert Y, FOV, volume, lean and crouch modes, and editable
  bindings with conflict checks and reset.

The operations room and game use separate pages. The live runner skips drone recon,
which will arrive with tag projection. Gadget use and perk consumers remain planned.

## Next, in order

1. **M5 — Stealth, four playable steps.** Follow [stealth](design/stealth.md).
   1. Replace the fixed guard reaction with awareness, readiness and exposure, a first-shot
      warm-up, HUD cue, and barks.
   2. Add interruptible call-ins to the existing three-tier alert dial, HUD, and hostage
      and reinforcement consequences.
   3. Add lethal and non-lethal takedowns, wake timers, bodies, and discovery.
   4. Add radio check-ins, debrief metrics, and ghost scoring.
2. **M6 — Live drone phase.** Fly and observe before insertion. Use the tag registry for
   acquisition and identification, project markers into the HUD, and expose patrols and
   check-ins where visible. Validate the HVT identify-before-neutralize path.
3. **M7 — Room graphs and Nightingale.** Build 3D geometry from the validated Nightingale graph
   and make it deployable as the first real compound. Verify two routes into each room,
   sight lines, sound propagation, and traversal. Add analog door peeks and acoustic
   masking for the [target scene](design/target-experience.md).
4. **M8 — Gear framework.** Build the operator slots and gunsmith, apply the deployed loadout,
   rig limits, consumables, optics and HUD rules, and gear tradeoffs. Add quick-use controls
   before gadget effects.
   - Before gear, carry noise on the weapon instance and player stats (review R6).
     Add the noise type to `shot-fired` and use it in place of the weapon-ID lookup.
     Footsteps carry pace and use the player stats loudness multiplier.
   - The chest rig sets both gadget slots and magazine capacity. Replace the
     placeholder difficulty-based gadget slot cap in `config/progression.js`
     when rigs land.
   - Tune armor and medical kits together against the live baseline of two
     guard hits to kill the player. Paid protection should mostly replace the
     existing survivability margin so a heavy loadout preserves mutual lethality.
5. **M9 — Factions and economy.** Add weighted reputation, faction gear and perks,
   support effects, and the illustrated desk. Build on the live contract settlement,
   intel purchases, failure costs, trust and codenames.
   - Move `hold-breath`, `stun-kick`, `quick-peek`, and `steady-peek` from the
     general perk list into faction teaching catalogs unlocked by trust. Let
     players equip two or three perks per mission.
   - A perk may change a number only as a tradeoff or by occupying a scarce perk slot.
     Perks never change damage, health, armor or detection immunity.
6. **M10 — Content.** Ship enough tier-2 standalone faction jobs to feel complete, using
   Nightingale and the approved sample missions as the starting set. Add narrative pickups,
   handler lines, news, and the intel archive with that content. Tier-3 arcs come after
   the standalone catalog can carry the game. Play through the target scene as a core
   acceptance check.

## Lanes and handoff

- **Codex — DOM UI and headless logic.** Own the operator's desk and screens, HUD,
  sound model, objectives and phase/scoring helpers, tag registry, settings, progression,
  factions, economy, intel, codenames, and the compound alert state machine and rule handling.
  Test this work with `node:test`.
- **Claude — 3D core and integration.** Own movement, weapons, guard perception and reactions,
  takedowns and bodies, world and map generation, drone flight and observation, browser
  integration, and game and mission-runner wiring. Validate game feel in a playtest.
- **Shared.** Coordinate changes to `src/config/`, [Contracts](CONTRACTS.md),
  [DEVLOG](DEVLOG.md), and the agent notes. Flag config and contract changes in the
  commit message and the dev log.

Codex's subscription ends around **12 November 2026**. Claude then owns the full repo.
Until the handoff, the ordinary lanes use `ui-logic` and `core` and integrate chunks into
`main`. Keep commits small and update the dev log at the end of a session.
