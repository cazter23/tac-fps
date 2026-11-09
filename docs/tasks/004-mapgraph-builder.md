# 004 — MapGraph to 3D builder: make Nightingale playable

**Status:** Waiting. Start once the integration milestone (Checkpoint C) is merged to `main`
(it changes `createGame` and `main.js`, which this task also touches). It can run in parallel
with task 003 if both use their own worktrees. They overlap little (this one is world, nav
and movement; 003 is perception), but merge them one at a time.
**Size:** large; the hardest structural task in the project. **Agent:** Claude Code on
**Fable 5.2, effort High**. Plan first.

## Why

Every real mission is authored as a MapGraph (room graph), but the 3D side can only build
the old single-floor graybox format. Nightingale, with its basement holding room and two stair
routes, can't be played until the 3D world, collision, doors and navigation understand
MapGraph and multiple floors. This unlocks phase 2 of the plan and every environment after.

## Read first

- The MapGraph handoff DEVLOG entry ("Record MapGraph integration and builder handoff"): it
  lists what the builder must consume and how the current builder differs (building-local
  partitions, ground-level door slabs, single-height navigation, the need for floor slabs,
  stair cutouts and doors on other floors).
- `docs/CONTRACTS.md` (MapGraph, WallSegmentSet, WalkableOutline, ambient emitters, Map),
  `docs/design/maps.md`.
- `src/mapgraph/` (format, validator, `deriveWalls`, walkable outlines, floor plans),
  `src/config/nightingale.js`.
- The 3D side: `src/world/` (blocks/buildWorld, collision, door, navGrid), `src/player/`
  (controller, vault), `src/enemies/enemyManager.js`, `src/enemies/hostageEscort.js`,
  `src/game/createGame.js`, `src/main.js`, and the existing view/batching code.
- `CLAUDE.md` and `docs/ARCHITECTURE.md` (the headless split: world data and collision are
  logic; meshes are view-only).

## Do

Start in plan mode. Give the owner the plan in under 30 lines and wait for approval. Three
checkpoints; stop at each for review and an owner playtest.

### Checkpoint A — the world stands up

1. A **MapGraph world builder** that produces the same kind of world data the game already
   uses (colliders, raycast targets), so the rest of the game keeps working: floor slabs per
   floor with cutouts where stairs pass through, walls from `deriveWalls` with door and window
   gaps, window sills and lintels, ceilings and roofs, and cover boxes. Keep the legacy graybox
   builder working; `config.maps` can hold either kind, and the builder picks by shape.
2. **Stairs:** walkable geometry and collision between floors, using the stair landings in the
   graph. The player controller must handle going up and down smoothly (check the step and
   vault limits in `config/feel.js`; don't change load-bearing body values without flagging).
3. **Doors at any elevation**, from MapGraph door connections (hinge side, width, height), using
   the existing door logic, including on the basement floor.
4. **The view:** meshes for all of it, using the existing look (gray-box night lighting and
   colours) and static batching, so performance stays reasonable.
5. Register Nightingale's map so `createGame` can load it.
   **CHECKPOINT A:** the owner can walk Nightingale freely (debug spawn), go down both stairs to
   the basement and back, open every door, vault the crates. Tests: headless builds of
   Nightingale and small fixture graphs, stair traversal, door placement on another floor.

### Checkpoint B — everyone can move through it

6. **Multi-floor navigation:** per-floor grids linked by stairs (the `links` from
   `deriveWalkableOutline`), with A* across floors. Guards and the escorted hostage use it, and
   enemy movement handles `y` (walking up and down stairs, not just x/z).
7. **Perception and sound across floors:** line of sight and hearing use 3D positions;
   floors and ceilings block sight. Hearing stays distance-based for now (no occlusion yet),
   but check it in 3D, and note it in the DEVLOG for the later muffling work.
8. Guards can patrol across floors; investigating a sound on another floor routes through the
   stairs.
   **CHECKPOINT B:** a guard on the ground floor hears a gunshot in the basement and comes down
   the stairs; the hostage follows the player up from the basement on either staircase. Tests.

### Checkpoint C — Nightingale is a mission

9. The Nightingale mission (`config/missions`) deploys from the hub on its real map: both
   insertion points, the basement hostage, extraction, alert rules, its guards and patrols.
   Remove it from the hub's "map not buildable" list.
10. The map's ambient emitters (the yard generator) play through the audio system.
11. The briefing's floor plan uses the MapGraph plan (`renderPlanSvg`), with a floor selector
    for the basement. Intel overlays come later; just the plan here.
12. Use the `playtest-prep` skill for a Nightingale checklist, then `session-handoff` and
    `integrate-branch`.

## Out of scope

The drone recon phase, intel markers on the plan, sound occlusion and muffling, new art beyond
the gray-box look, other environments (research facility, warehouse, residential), and changes
to the MapGraph format itself. If the format genuinely can't express something the builder
needs, stop and flag it: it's a shared contract.

## Design checks

- Nightingale plays start to finish: insert at the front gate or the service entrance, reach
  the basement by either staircase, escort the hostage up and out, extract.
- Every room has two ways in, both actually usable in 3D (the validator says so on paper; the
  game must agree).
- Stairs feel like a tense space: you're exposed from above, and a guard upstairs can see you
  coming up.
- A gunshot in the basement brings guards down the stairs; the hostage climbs the stairs
  behind you.
- The graybox mission still works exactly as before.
- `npm test` and `npm run build` pass; existing tests aren't weakened.
