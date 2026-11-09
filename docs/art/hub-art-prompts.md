# Hub art: Gemini image prompts

The operations-room hub is a flat screen showing the operator's desk. Clickable hotspots sit over
six objects: a **laptop** (contract board), a **gear locker** (loadout and armory), a **wall map**
(factions, news, intel archive), a **phone** (handler notes), a **corkboard** (career), and a
**safe** (money). The room fills up as the player's outfit grows, across three stages.

**Generate these before the Gemini subscription ends (~2026-11-13).**

## How to keep the three images consistent

The hotspots must sit on the same objects in every stage, so the layout can't change.

1. Generate **stage 1** first, repeating until the composition is right (every object clearly
   visible and separate).
2. For stages 2 and 3, **give Gemini the stage 1 image and ask it to edit**, using the edit
   prompts below. Don't generate them from scratch, or the room will rearrange.
3. Save as PNG, the largest 16:9 size available, named `hub-stage1.png`, `hub-stage2.png` and
   `hub-stage3.png`, into the project folder `public/assets/hub/` (create it if needed). Keep the
   prompts you used: an agent records the source in `CREDITS.md` when the art is wired in.

## Style block (include it in every prompt)

> Stylized, slightly painterly digital illustration with simplified low-poly-friendly shapes and
> clean silhouettes, matching a low-poly 3D night-ops tactical game. Moody night lighting: a
> single warm desk lamp as the key light, cool blue moonlight and city glow through rain on a
> window, deep shadows. Muted, desaturated palette of dark slate, gunmetal and olive, with warm
> lamp highlights. Grounded and professional, no fantasy or sci-fi elements. No text, letters,
> numbers, logos or brand names anywhere. No people. 16:9, wide shot.

## Stage 1: bare (a new outfit)

> A small, sparse private military contractor's operations room at night, seen from a slightly
> elevated three-quarter view facing a desk against the back wall. Clearly separated and fully
> visible: on the desk, an old laptop with its screen glowing (blank glow, no readable content),
> a basic desk phone, and a desk lamp; to the left, a tall metal gear locker standing open with
> only one rifle and one pistol inside and mostly empty hooks; on the wall above the desk, a
> large regional map with only two or three pins; to the right of the map, a corkboard that's
> almost empty with one or two small cards; on the floor to the right of the desk, a small
> squat steel safe. Bare concrete walls, one rain-streaked window, cheap furniture. The room
> feels new and underequipped. [style block]

## Stage 2: established (edit the stage 1 image)

> Edit this image. Keep the exact same camera angle, room layout and the position and size of
> the laptop, phone, lamp, gear locker, wall map, corkboard and safe. Change only their
> contents and the clutter: the locker now holds several rifles, a shotgun, plate carriers and
> pouches; the map has many pins and red string connecting some of them, with a few pinned
> photos; the corkboard holds a handful of mission cards and photos; the desk has a second
> monitor, folders and a coffee mug; a duffel bag and a crate of gear on the floor. Lived-in,
> competent, busier. Same lighting and style.

## Stage 3: veteran (edit the stage 2 image)

> Edit this image. Keep the exact same camera angle, room layout and the position and size of
> the laptop, phone, lamp, gear locker, wall map, corkboard and safe. Make the outfit look
> veteran and well-funded: the locker is full of varied specialized weapons and night-vision
> goggles; the map is dense with pins, string and photos like a conspiracy board; the corkboard
> is crowded with mission cards; the desk has three monitors and stacked case files; hard cases
> and better furniture around the room; a second phone on the desk. Still dark, moody and grounded.
> Same lighting and style.

## Optional: mood references for the missions (reference only, not used in game)

Useful for the look-and-feel phase. Same style block, no edits needed:
- "A walled militia compound in mountain scrubland at night: a gated perimeter wall, a
  two-storey concrete main building, a barracks, a shed, parked pickup trucks and crates in a
  dusty yard, one floodlight and a humming generator, seen from a drone high above at an angle."
- "Night-vision view (green monochrome with grain) of the same compound's yard from the gate."

Save these to `docs/art/reference/` if you make them.
