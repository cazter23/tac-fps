# Milestones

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
- **Nightingale 3D & deployment (M7 foundation).** 3D geometry is built from the validated
  Nightingale `MapGraph` (`world/graphWorld.ts`), and Nightingale is live and deployable as a
  playable compound contract.
- **Weapon noise on `shot-fired`.** `shot-fired` already carries `noise` and `audioCueId`
  (`weapons/weaponState.ts`, `audio/audioLogic.ts`), replacing weapon-ID lookups.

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
3. **M7 — Room graphs and Nightingale.** 3D geometry from the validated Nightingale `MapGraph`
   and live deployment as the first real compound are shipped. Remaining M7 work: verify two
   routes into each room, sight lines, sound propagation, and traversal tuning, plus analog
   door peeks and acoustic masking for the [target scene](design/target-experience.md).
4. **M8 — Gear framework.** Build the operator slots and gunsmith, apply the deployed loadout,
   rig limits, consumables, optics and HUD rules, and gear tradeoffs. Add quick-use controls
   before gadget effects.
   - `shot-fired` already carries `noise` (done), replacing the weapon-ID lookup. Pre-gear prep
     remaining: carry noise modifiers on runtime weapon instances, and footsteps carry pace
     and use the player stats loudness multiplier (review R6).
   - The chest rig sets both gadget slots and magazine capacity. Replace the
     placeholder difficulty-based gadget slot cap in `config/progression.ts`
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

## Ownership

Claude Code owns the whole repo (3D core, DOM UI, headless logic, audio, config and docs).
Codex is no longer part of the project, so there are no lanes: every task is a full feature
slice. Validate game feel in a playtest. Coordinate changes to `src/config/` and [src/types/](../src/types/index.ts) by flagging them in the commit
message. Keep commits small.
