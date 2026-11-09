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

Codex's delivered modules and previews are integrated on the same branch as the graybox.

- **Mission logic.** Validation and loading, three placeholder missions, objective and phase
  state machines, run stats, and configurable debrief scoring. Event-driven success and
  failure paths are covered headless.
- **Progression.** Persistent versioned profile, migration, JSON export and import, reset,
  currency and debrief awards, purchase and milestone unlocks, clean-clear tiers, perk
  application, and loadout rules.
- **Operations UI.** Mission board, briefing, loadout, and debrief with persistent simulated
  results, requirements and deployment checks, and profile settings.
- **Recon and presentation.** Mission-scoped tag registry with spotted and identified levels,
  death cleanup, the HVT identification objective, a snapshot-driven HUD demo, and a
  night-vision overlay.
- **Settings.** Saved sensitivity, invert Y, FOV, volume, lean and crouch modes, and editable
  bindings with conflict checks and reset.

The graybox, operations preview, HUD demo, and settings screen have separate entry points.
The mission runner and drone are stubs. Live deployment, HUD projection, settings hookup,
gadget effects, and perk consumers remain integration work.

## Next, in order

1. **M4 — Live mission runner.** Run one placeholder hostage-rescue mission from briefing
   and loadout through insertion, rescue, extraction, debrief, and profile save. Advance
   through a placeholder recon phase. Wire the existing tracker, phases, and stats to the
   game bus. Supply the death kind needed by phases and stats, emit arrival for the hostage
   and player where required, and send one terminal event after final objective updates.
   Accept a successful rescue and extraction, player and hostage failures, and a clean retry.
2. **M5 — Stealth, four playable steps.** Follow [stealth](design/stealth.md).
   1. Replace the fixed guard reaction with awareness, readiness and exposure, a first-shot
      warm-up, HUD cue, and barks.
   2. Add the three-tier alert dial and interruptible call-in. Drive hostage and reinforcement
      consequences with mission rules, and show alert state in the HUD.
   3. Add lethal and non-lethal takedowns, wake timers, bodies, and discovery.
   4. Add radio check-ins, debrief metrics, and ghost scoring.
3. **M6 — Live drone phase.** Fly and observe before insertion. Use the tag registry for
   acquisition and identification, project markers into the HUD, and expose patrols and
   check-ins where visible. Validate the HVT identify-before-neutralize path.
4. **M7 — Room graphs and Nightingale.** Build and validate room-graph data, generate geometry,
   and author Nightingale as the first real compound. Validate two routes into each room,
   sight lines, sound propagation, and traversal. Add analog door peeks and acoustic
   masking for the [target scene](design/target-experience.md).
5. **M8 — Gear framework.** Build the operator slots and gunsmith, apply the deployed loadout,
   rig limits, consumables, optics and HUD rules, and gear tradeoffs. Add quick-use controls
   before gadget effects. Wire saved controls and settings into the browser game.
   - The chest rig sets both gadget slots and magazine capacity. Replace the
     placeholder difficulty-based gadget slot cap in `config/progression.js`
     when rigs land.
   - Tune armor and medical kits together against the live baseline of two
     guard hits to kill the player. Paid protection should mostly replace the
     existing survivability margin so a heavy loadout preserves mutual lethality.
6. **M9 — Factions and economy.** Wire trust, reputation, faction gear and perks, live
   contracts and support, purchasable intel, failure costs, and codenames. Connect the desk
   UI and debrief invoice to saved outcomes. This delivers the faction system (content tier 1).
   - Move `hold-breath`, `stun-kick`, `quick-peek`, and `steady-peek` from the
     general perk list into faction teaching catalogs unlocked by trust. Let
     players equip two or three perks per mission.
7. **M10 — Content.** Ship enough tier-2 standalone faction jobs to feel complete, using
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
