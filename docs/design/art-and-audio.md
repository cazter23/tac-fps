# Art and audio

Use stylized low-poly forms and night operations. Lighting does the work of
setting silhouettes and mood. Keep cues legible during room clearing and reserve
the quietest soundscape for time between jobs.

- **3D gameplay: all code geometry.** Walls, floors, doors = boxes. Cover = composed primitives.
  Enemies/civilians = capsule-and-box figures. Weapons = assembled geometric shapes. Night lighting and post-processing unify the look.
- **Hub: AI-generated background images.** A dark PMC office scene, with HTML/CSS UI layered on
  clickable hotspots. 3-4 image variants for progression stages.
- **Audio: synthesized (Web Audio API).** Gunshots, footsteps, doors, ambient. Prioritize clean, readable cues. Mall-zombies already proved this approach works.
- **Briefing top-down: a camera pointed down at the 3D map** with a satellite-image post-process.
  Free from existing geometry.
- **Narrative text: AI-drafted, human-curated.** Briefings, intel pickups, handler lines, news
  ticker.
- **Optional later: free CC0 low-poly weapon models** (Kenney.nl, Poly Pizza) to replace code
  geometry guns. The asset pipeline already supports this. Treat replacements as optional polish.

## Current implementation

The graybox uses primitive geometry. The Carbine and Sidearm use fitted
first-person GLB models with muzzle flash anchors and geometric stand-ins
while assets load or if loading fails. The fitted weapons have placeholder
gloves and sleeves that lower and raise with reloads and weapon switches.
Rigged first-person arms are planned for the look-and-feel phase.
Gameplay sound has logical events and configured hearing radii. The graybox
plays spatial effects, shed-generator and yard-wind ambience. The operations room
plays a synthesized bed. The [Web Audio audition page](../../src/audio/demo.html)
lets players audition the cues. The HTML HUD demo has a green tint and grain
toggle. Live NVG gear and effects, satellite-style map
capture, and illustrated hub variants are planned.

See [assets and licensing](../ASSETS.md), [SoundEvent](../CONTRACTS.md#soundevent--hearers),
and [the operator's desk](hub.md).
