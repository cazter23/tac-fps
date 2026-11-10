# Maps

Maps are mission data. Build places that are legible from recon and uncertain
from the doorway. Shape entrances, patrol sight lines, acoustics, elevation,
and civilian placement together.

## Environment priorities

Four core environments, in priority order. Each plays differently and leans toward different
factions.

1. **Compounds** — walled perimeter, a few buildings, exterior patrols. The Ghost Recon phase
   matters most here (approach choice, patrol timing). Bread-and-butter maps. Desert, jungle,
   mountain variants are art swaps on the same layout type. All factions use these.
2. **Research facilities** — tight, clean, indoor-heavy. Keycards or locked doors, fewer guards,
   potentially cameras later. Very Ready or Not. Corporate jobs primarily.
3. **Warehouses / industrial** — docks, factories, storage yards. Dark, cluttered, lots of cover.
   Bad drone visibility (roofing). Unreliable intel fits naturally. Underworld territory.
4. **Residential** — estates, villas, apartment buildings. Civilians *live here*, which changes
   everything. The target's family is upstairs. Neighbors are behind thin walls. This is where
   the moral ambiguity gets dark and the civilian system becomes the main challenge. Needs
   verticality (real floors, stairs as a gameplay space, sound between floors). All factions.

Military bases and embassies or offices are candidates for expansion past v1.

## Core rules (every map follows these)

- **No long straight corridors.** Every path turns, branches, or opens into a room within ~10m.
  Keeps vision limited, makes the drone phase valuable.
- **Every room has two ways in.** Two entrances give the operator a route choice and guards
  another approach. Back doors, windows, and vents all count. Dead ends are wasted space.
- **Sight lines are currency.** Long sight lines (windows, courtyards) trade information for
  exposure. Short sight lines (doorways) are safe but blind. The player constantly trades
  between these.
- **Verticality creates asymmetry.** Stairs, raised platforms, watchtowers, sunken rooms. Going
  up a staircase into the unknown is peak tension. Even compounds should have some elevation.
- **Sound propagation shapes the map.** Closed doors muffle. Open courtyards carry. Concrete
  echoes. The player should intuit "if I shoot here, who hears it?" from the space. Thick walls
  contain suppressed shots. Thin residential walls don't.
- **Civilian placement is the moral architecture.** A guard near a civilian is a harder problem
  than a guard alone. Civilians at chokepoints, near objectives, and in mandatory rooms create
  hesitation moments. Map design = designing moments of hesitation.

## Per-environment character

- **Compounds:** perimeter wall, 1-2 buildings, exterior cover (vehicles, crates), a yard. Drone
  scans exterior + windows. 3-5 rooms per building, central hallway or open plan. Should feel
  plannable from drone footage.
- **Research facilities:** claustrophobic. Long hallways, lab rooms, offices. Locked doors
  needing tools/keycards. Drone almost useless (all interior). Intel packages matter most.
  Institutional feel — repeating shapes, numbered doors, grid logic.
- **Warehouses:** open chaos. One big space broken by crates, shelving, vehicles. Office rooms
  at edges. Catwalks above for elevation. Drone sees through skylights but interior is dark.
  Flashlight essential, NVGs earn their cost.
- **Residential:** intimate. Small personal rooms, furniture as cover with human context. Narrow
  hallways. Stairs unavoidable. Doors everywhere. Sound between floors. Every room might hold
  a sleeping civilian. The player feels like an intruder, not a soldier.

## Map pipeline (technical)

Author maps as **room graphs**. List rooms with shape, size, door connections, windows,
elevation, civilian spawns, and cover. A builder generates the 3D geometry from the graph.

- AI agents create/iterate maps by editing data
- Gameplay validation before rendering (two-exit rule, sight line ranges, sound propagation)
- Map variants (same graph, different furniture) are trivial

## First compound

Nightingale is the first room-graph compound. It is a mountain hostage rescue
with three buildings, 8–10 guards, and a basement target. The general compound
sketch uses one or two buildings. Preserve Nightingale's authored footprint.
Research facilities can feel like long institutional hallways. Use turns,
branches, or openings to keep individual straight sight lines near the map rule.

## Current implementation

The live map registry contains the graybox, built from walls, buildings,
openings, prop boxes, and hinged doors. The room-graph tools validate two
traversable entries per room, with a named reason required for a single-entry
exception. They derive geometry and floor plans from maps. Missions select
spawn and route anchors. Nightingale has authored room-graph data, a
[standalone floor-plan preview](../../src/mapgraph/nightingale.html), and an
operations offer. The 3D builder turns a room graph into the live world with floor
slabs, stairs, railings, and doors on every floor. Guards and the escorted hostage
navigate between floors by the stairs. Nightingale deploys from the operations room
from either insertion and plays through to extraction and debrief, and also runs in
direct play at `/?mission=nightingale`. Its briefing shows the room-graph floor plan
with a floor selector. Intel overlays on the plan are planned. Its guard layout is a
placeholder: four generated yard patrols and three interior guards. The validator rejects a
door or opening that faces a stair run without a landing. An open door leaf is a real
obstacle, so hinge stairwell doors away from the stairhead and foot. Other
preview missions still reference placeholder maps. Live hearing uses 3D distance, with
no occlusion between floors.
Wall and door muffling, concrete echoes, and local masking are planned. A live
civilian cowers when scared. Residential sound between floors and Proxy's
fleeing lab techs are authored targets for future systems.

See [Map data](../CONTRACTS.md#map-draft--added-in-m1-claude-lane-will-grow-doorszonesspawn-points)
and [sample missions](narrative.md#sample-missions).
