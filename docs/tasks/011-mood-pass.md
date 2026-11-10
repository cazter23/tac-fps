# 011 — Mood pass: make the night look like a game

**Status:** Waiting for the four open branches (007, 009+010, 004, 006) to merge to main.
**Size:** medium. **Agent:** Claude Code on **Fable 5.2, effort High** (open-ended visual
judgement). Plan first.
**Source:** owner, 2026-11-09: "it feels weird to even test or prototype because it's a gray box."
The art pass is split: this mood pass now; rigged characters and arms after task 003; map kits
for other environments with content.

## Why

In this game looks are gameplay: whether you can read a guard at 30 m, tell a civilian from a
guard in the dark, and feel that the night is dangerous. The current lighting was deliberately
made bright for tuning movement. A mood pass makes playtesting both more motivating and more
meaningful, without touching systems that are still changing.

## Read first

`docs/PLAYBOOK.md` (art direction: stylized low-poly at night, mood from lighting, fog,
flashlight cones and NVG, not detail; $0 budget, CC0 sources), `docs/design/art-and-audio.md`,
`docs/ASSETS.md`, `CREDITS.md`, `src/config/render.js`, the map builder's view code
(`src/world/` view files from task 004), the NVG post-process, `docs/art/hub-art-prompts.md`
(the same mood the hub art uses: warm lamps against cool moonlight, a desaturated slate,
gunmetal and olive palette).

## Do

Plan mode first (under 25 lines, wait for approval). Then build it in this order, with a
screenshot pair (before and after, same spot) described in the DEVLOG per step:

1. **Night lighting:** a real night. Low cool moonlight, a dark sky with a faint horizon glow,
   fog tuned to the night (far edge hides the map boundary), and a few **warm local lights**
   (windows, a floodlight in the yard, a lamp in a room) that create pools of light and shadow.
   Keep a debug toggle back to the bright tuning lighting.
2. **Materials on the map builder:** walls, floors and roofs get materials by kind (concrete,
   plaster, wood, corrugated metal, packed dirt) chosen from MapGraph room tags, with simple
   procedural or CC0 textures within the budgets in ASSETS.md. Door frames, window frames and sills
   read as such. One art pass must restyle every MapGraph map, not just Nightingale.
3. **Props:** a first CC0 or code-built set: crates, barrels, a pickup truck, a jeep, the
   generator, sandbags, a table and chairs, a bed. Replace Nightingale's existing cover boxes with
   matching props while keeping their collision footprints (cover must not change). Every asset
   gets its CREDITS.md row before it's committed.
4. **Guard flashlights:** guards carry a visible flashlight cone at night (config; some archetypes
   later may not). Light only, no gameplay change yet; note it in the DEVLOG as the hook for later
   light-based visibility.
5. **NVG polish:** grain, a slight vignette and bloom on light sources, and correct behaviour
   with the new lights (lamps and flashlights flare in NVG).
6. **Performance check:** measure frame time on Nightingale before and after (the DEVLOG notes
   how to measure in the preview). If it drops badly, reduce shadow-casting lights first.
7. `playtest-prep`: the checklist asks the owner to judge readability, not just looks: spot a
   guard at 30 m in the yard, tell a civilian from a guard, cross a lit area and a dark one.

## Out of scope

Rigged characters or animations, armor visuals, first-person arms beyond task 010, the hub art
(the owner makes it with Gemini), environment kits for other map types, and any change to
gameplay values, collision or AI. Lighting must not change detection yet.

## Design checks

- A screenshot of Nightingale at night looks like a game, not a prototype.
- Guards are readable at 30 m in the yard at night (their flashlights help).
- A cowering civilian is clearly not a guard in the night render.
- The yard has light and dark areas a player would want to choose between.
- No gameplay number changed, and every new asset has a CREDITS.md row.
- Frame time on Nightingale stays reasonable (report the numbers).
