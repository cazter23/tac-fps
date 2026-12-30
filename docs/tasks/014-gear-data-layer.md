# 014 — Gear framework, data and loadout layer (operator slots, gunsmith, faction perks)

**Status:** Ready. Logic and loadout UI only; the in-game 3D effects come in a follow-up task.
Can run in parallel with the 3D tasks. **Size:** large. **Agent:** Codex on Sol (before its
subscription ends around 2026-11-12). If it runs out first, Claude Code on Sonnet continues.

## Why

Phase 3 of the plan is the gear framework. Its data model, validation and loadout screens are
pure logic and UI, which can be built now. The in-game effects (noise from boots and rig, armor
absorbing hits, NVG visuals, attachments changing a shot) need the 3D side and come later, in one
follow-up task that wires all of this in. To avoid the integration debt we had before, every
effect gets a **typed, documented hook** here that the follow-up will consume, and the follow-up is
written down in MILESTONES before this task ends.

## Read first

`docs/design/gear-and-operator.md`, `docs/design/progression-and-economy.md` (the perk rule, faction
perks, failure cost, consumables), `docs/MILESTONES.md` (M8/M9 notes: gadget slots move to the
rig, armor replaces the two-hit margin rather than stacking, perks re-homed into faction
catalogs, the perk rule), `src/types/progression.ts` (Loadout and its planned operator equipment and
attachments section), `src/progression/`, `src/config/progression.js`, `src/config/loadout.js`,
`src/config/weapons.js`, `src/ui/loadout.js` and the desk hub's locker (task 012).

## Do

Plan mode first (under 25 lines, wait for approval). One commit per step.

1. **Operator gear slots** as data: head (NVG gen-2, gen-3, digital-thermal), eyes (tactical
   glasses: show ammo count, compass and objective markers), torso (armor, consumable), rig (sets
   magazine count and gadget slots: light rig 2 mags and 1 gadget, heavy rig 4 mags and 3 gadgets
   and louder footsteps), belt (sidearm and utility), feet (standard, soft-sole quieter, heavy
   louder with harder kicks), backpack (extra supplies, bigger silhouette). Every item is a
   tradeoff, never a straight upgrade, and lives in config with its faction and trust gating.
2. **Move gadget slots from mission difficulty to the rig** (decision log). The difficulty cap goes
   away; update loadoutRules, the loadout screen and tests.
3. **Gunsmith:** five slots per weapon (optic, muzzle, underbarrel, magazine, stock), flat
   independent modifiers (no interactions between attachments), faction catalogs, and
   compatibility per weapon. Validation and loadout UI. Attachments set an effective weapon
   profile (noise type, spread, recoil, magazine), computed in one pure function that the 3D side
   will call.
4. **Faction perks:** re-home the four existing perks and add the designed faction perks as
   catalogs taught by trust, with 2-3 equipped per mission (config). Enforce the perk rule from the
   decision log: a perk may change a number only as a tradeoff or by using a scarce slot, and
   never damage, health, armor or detection immunity. Add a test that scans the perk catalog for
   forbidden stat targets.
5. **Armor and medical kits** as consumables with the decision-log rule written into the data:
   they replace the player's two-hit margin rather than stacking on it (for example, armor means
   the second hit is absorbed, not that you survive four). Document the exact rule in `src/types/progression.ts`
   for the follow-up.
6. **The hooks for the 3D follow-up:** extend the Loadout contract with the planned
   `operatorGear`, `attachments` and `perks`, and add one pure function that turns a validated
   loadout into the runtime player profile the game will use (footstep loudness multiplier,
   magazine count, gadget slots, NVG type, HUD flags from the eyes slot, armor charges, effective
   weapon profiles). Mark each field in `src/types/progression.ts` as **planned: wired by the gear-effects task**.
7. **Docs:** in MILESTONES, add the follow-up task "Gear effects in-game": consume the runtime
   profile in the 3D game (footsteps, armor in the damage path, NVG visuals, HUD gating, attachment
   noise and the weapon-noise refactor noted from the philosophy review). Profile migration: check
   no other session is bumping the profile version.

## Out of scope

Anything in the 3D game: no in-game effect of any gear yet. New weapon models. Gadget use in the
mission (throwing a flashbang): that's the follow-up.

## Design checks

- A stealth loadout (soft boots, light rig, NVG, no backpack) and a loud loadout (heavy armor, full
  rig, stacked charges) are both valid and produce clearly different runtime profiles.
- No perk or item in the catalog is a straight stat upgrade, and the scan test proves no perk
  touches damage, health, armor or detection immunity.
- Gadget slots come from the rig, not the mission.
- Every effect has a documented hook the follow-up task can consume without guessing.
