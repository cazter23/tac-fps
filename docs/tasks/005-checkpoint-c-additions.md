# 005 — Additions to integration Checkpoint C (from the philosophy review)

**Status:** Ready. Send to the running integration session (branch `integration`, Codex)
before or while it does Checkpoint C: "Read docs/tasks/005-checkpoint-c-additions.md and fold
it into Checkpoint C."
**Source:** `docs/reviews/philosophy-review-2026-11.md` on branch `review` (director-verified;
the R-numbers below refer to it). Owner decisions approved 2026-11-09.

## Shape decision (review Q12)

Checkpoint C uses **two pages**: the hub page and the game page, handing off through saved
data (a deployment record: contract id, mission id, insertion, validated loadout). Don't turn
the game into something mounted inside the hub page.

## Add to Checkpoint C (one commit each, tests with each)

1. **R2: the game page takes its mission from data.** `src/main.js` reads mission, insertion
   and loadout from the deployment record, not `config.game.devMission` (keep the dev mission
   as the fallback for direct play). Move the hard-coded title, hint, result titles, objective
   labels and the extraction name into mission data. On `mission-ended`, call `scoreRun` on the
   frozen stats and save the result for the hub to settle.
2. **R3: one HUD.** Build a `HudState` adapter on the browser side, mount `src/ui/hud.js` in
   the game, and delete the inline ammo, mission and prompt HUD from `main.js`. Keep health,
   the hurt flash and the debug readout. Add the alert level to `HudState`. **Keep the guard
   state colours** for now; they're the only warning until task 003 adds arcs and barks
   (review Q13).
3. **R7: make mission data honest.**
   - Add `role: 'hostage'` to the rescue template and the Nightingale graph, carried through
     `missionAnchor`.
   - **Spawns belong to the mission, not the map** (review Q9). Maps hold geometry and named
     anchor points; missions choose anchors for guards, civilians, hostages, insertion and
     extraction. Move Nightingale's spawn data out of the map graph into its mission, and move
     the three alert-rule sets from `src/config/stealth.js` into their missions.
   - Validator: every `completeOn` and `failOn` event must be a known event; an
     `entity-reached` objective must name the player or a hostage-role spawn. Lullaby's
     `entity-captured`: add it to the contract as planned and mark Lullaby not deployable.
   - **"Two ways in" becomes a validation error** (review Q8), with an explicit opt-out per
     room (`allowSingleEntry: '<reason>'`, e.g. a closet). Nightingale must still pass.
4. **R8: four tests that tie the layers together.** (a) A sighted mission test with default
   config: idle at the gate, the player dies, and the alert level is asserted. (b) A live run
   through `scoreRun` and `settleContract`, asserting the invoice. (c) Replace the event-inventory
   test with one that scans `src/` for emitted event names and compares them to the contract.
   (d) Every mission with a rescue objective has a hostage-role spawn.
5. **R9 + docs:** delete `src/drone/` stubs, `src/mission/missionLoader.js` and the unused
   `_rng` parameter. Refresh the "Current implementation" sections, MILESTONES and the
   ARCHITECTURE folder map so they describe the integrated state. In MILESTONES, add under the
   gear phase: "Before gear: carry noise on the weapon instance and player stats, not by weapon-id
   lookups (review R6); `shot-fired` carries its noise type, and footsteps carry pace and a
   stats loudness multiplier." Add under the perk work: "Perk rule: a perk may change a number
   only if it's a tradeoff or uses one of the scarce perk slots, and never touches damage, health,
   armor or detection immunity."

## Design checks

- Pick Graybox Rescue on the hub, deploy, play, extract: a real invoice from the real run.
- Nightingale's mission data validates with its hostage as a hostage, and is still marked not
  deployable until task 004 builds its map.
- The game shows the contract HUD (`ui/hud.js`) with ammo, objectives and the alert level.
- No existing test was weakened; the four new tests pass.
