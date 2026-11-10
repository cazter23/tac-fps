# Target experience

## The thirty-second scene

Night compound. Drone tags glow through walls — but one went stale and the briefing undercounted.
Player crosses gravel slow because the noise meter says so, hugs a humming generator because it
masks footsteps, times a patroller's turn they memorized from drone footage. Cracks a door a few
degrees — unbriefed civilian in the kitchen — eases it shut, takes the pantry window instead
(two-entries rule). Closes on the fifth guard from behind; a floorboard creak makes his awareness
sliver flicker and he mutters. Takedown prompt: tap = blade, hold = choke. Player chooses choke
(government reads after-action reports), having steered him down behind the couch out of the
doorway's sightline, because bodies can't be dragged. Wake timer starts silently. Handler: "Radio
check-in cycle in ninety. If he's on the roster, that's your window." The objective is upstairs.
The stairs are open to the landing above.

Every beat above maps to a locked system. This scene is the acceptance test for the whole design:
when the game can produce it, the core is done.

## Six acceptance gaps

1. **Partial door opening.** Hold-F is an *analog* open — the door follows while held, stops on
   release. Crack it, peek through the gap, close it again. This extends the existing slow-open.
   The dedicated kick remains available.
2. **Ambient sound masking.** Loud ambient sources (generators, rain, a TV) locally raise the
   hearing threshold with a reduction in effective loudness in `soundModel`. This gives maps
   an acoustic design layer and lets weather modify a mission. "Storm tonight — their ears are half gone" is an intel line,
   a mood, and a difficulty knob in one.
3. **Guard vocal barks.** The awareness meter needs a voice: a mutter when it flickers, "who's
   there?" while filling, a shout on commit. Short text barks + synthesized grunts. Moves stealth
   feedback off the HUD into the world (matters for no-HUD hardcore players).
4. **Gadget quick-use controls.** Number keys or a G-cycle for flashbangs/charges/etc. Must exist
   before gadgets do.
5. **Crouch is the lowest stance in v1.** Prone adds animation and collision work with little
   benefit indoors.
6. **Discrete magazines.** Reload swaps the mag and returns partial mags to the rig. Exact round
   count is visible only with the tactical glasses (eyes gear slot).

## Current implementation

The tag registry keeps acquired tags through loss of sight for the run and
removes them on death. The stale tag in the scene is an approved design target.
Decide what stale means and how the marker conveys it before changing tag
behavior. The live door uses a timed full swing, and live hearing is distance-only.
Discrete magazines and crouch already work. Rig capacity and gear-gated exact
ammo are planned. The live graybox uses the shared HUD for exact ammo,
objectives, extraction distance, compound alert, and timed handler lines. The
handler announces incoming reinforcements before they enter.

See [TagState](../CONTRACTS.md#tagstate), [stealth](stealth.md),
[gear](gear-and-operator.md), and [maps](maps.md).
