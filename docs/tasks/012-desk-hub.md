# 012 — The desk-scene hub, plus outfit reputation

**Status:** Ready once task 007 (scoring cleanup) is on main; it touches the debrief UI. Runs in
parallel with the 3D tasks (004, 006, 011): it only touches the hub UI and progression.
**Size:** medium to large. **Agent:** Codex on Sol (it built the current hub). Use the
`frontend-design` skill for the visual work.

## Why

Phase 4 of the plan. The hub is the first thing the player sees, and today it's plain menus. The
design is an operator's desk you sit at between missions, a room that fills up as the outfit
grows. Owner, 2026-11-09: the gray-box look makes the game feel weird to test; this fixes the
hub half of that.

## Read first

`docs/design/hub.md`, `docs/art/hub-art-prompts.md` (the six objects, three stages, and the
style), `docs/design/progression-and-economy.md` (reputation, codenames),
`docs/design/narrative.md` (news ticker, handler notes, intel archive), `docs/PLAYBOOK.md`
(art direction), `docs/CONTRACTS.md` (ProgressionState, Contract), the current `src/ui/` hub,
board, briefing, loadout and debrief screens, and the hub ambience in `src/audio/`.

## Do

Plan mode first (under 25 lines, wait for approval). One commit per numbered step.

1. **The scene.** A full-window illustrated room: `public/assets/hub/hub-stage1.png`,
   `hub-stage2.png`, `hub-stage3.png`. The owner is generating these with Gemini. If a stage
   image is missing, draw a clean placeholder scene (simple SVG or CSS silhouettes of the six
   objects in the same layout, in the night palette). The game must work with no art at all, and
   a dropped-in PNG must work with no code change.
2. **Hotspots** over the six objects, defined per stage in config as percentage-based shapes, so
   aligning them to real art is a config edit. Hover or focus highlights the object and shows its
   label; keyboard and controller-friendly focus order. Add a dev overlay (query flag) that draws
   the hotspot shapes, for aligning them to the art.
3. **Wire each object to a screen,** reusing the existing screens where they exist:
   - **Laptop:** the contract board.
   - **Locker:** loadout and armory, including restocking.
   - **Wall map:** faction standings shown visually, not as raw numbers (how full each faction's
     section looks), plus a **news ticker** built from settled contracts (a headline template per
     outcome in config, e.g. "Compound raid in the north leaves two dead"), and an **intel
     archive** listing the intel the player has bought so far, as the seed of the planned
     conspiracy board.
   - **Phone:** one or two handler notes chosen by profile state (last result, trust levels, a
     new contract tier), with the lines in config. Short, dry, professional.
   - **Corkboard:** career: codename, reputation, and mission history (each settled contract as a
     card with client, outcome and ghost or loud).
   - **Safe:** finances: balance and the last few invoices.
4. **Outfit reputation:** one number from total contracts weighted by how clean they ran (design:
   progression-and-economy.md). Contract tiers unlock from reputation instead of the current
   count of clean clears; migrate saves safely (check no other session is bumping the profile
   version). The hub stage (1, 2, 3) is picked by reputation thresholds in config.
5. **Feel:** the hub ambience bed plays (it already exists: `setAmbience({ hub: true })`),
   transitions between the room and the screens are quick, and the style matches the
   hub-art-prompts style block (warm lamp against cool night, desaturated slate, gunmetal and
   olive). No text baked into images.
6. `playtest-prep`: the checklist walks a full cycle from the desk (contract, loadout, deploy,
   debrief, back to the desk) and asks whether it feels like running an outfit.

## Out of scope

The faction perk catalogs (gear phase), real narrative content in missions (intel pickups,
handler lines during missions), the full conspiracy board with connections, and generating art.

## Design checks

- Everything you could do from the old hub, you can do from the desk.
- With no art files, the placeholder room still reads as a desk with six objects.
- Dropping the owner's three Gemini PNGs into public/assets/hub/ shows them, with hotspots
  aligned by editing config only.
- The room changes stage as reputation grows (test by editing a save).
- The news ticker and handler notes react to what you've actually done.
