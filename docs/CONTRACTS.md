# Data Contracts

These are the **handshakes** between modules. If two systems agree on the shape of the
data that passes between them, two agents can build those systems independently and they
just click together. This is the single most important doc for working in parallel.

**Rule: changing a shape here is a shared-file change.** Announce it in DEVLOG.md and,
if the other agent's lane touches it, flag it. Everything else in a module is that
module's own business.

These shapes are a starting contract, not final. Refine them as real code appears — but
refine them *here*, deliberately, not by quietly diverging in two places.

Entries marked **planned** describe extensions for the expanded design. The existing
runtime and profile schema continue to use the current fields until each extension lands.

---

## Events

The bus delivers payloads synchronously via `emit(name, payload)`. Subscribing with
`on(name, listener)` returns an unsubscribe function. Positions and directions use
plain `{ x, y, z }` objects.

| Event | Payload | Producer / status |
| --- | --- | --- |
| `shot-fired` | `{ weaponId, origin, dir, ammo }` | Player weapon fires a round. `ammo` is rounds left in the magazine. |
| `actor-hit` | `{ weaponId, actorId, damage, point, distance }` | Player bullet hits an actor, once per round that hits. This is the existing event for the requested `hit`. |
| `shot-resolved` | `{ weaponId, origin, dir, hit }` | Player weapon, after the round's `actor-hit` or `shot-hit` (so after its damage). `hit` is the cast result (`kind: 'actor'` with `actorId`, or a world hit) or null. The hearing `sound` for the shot and guard reactions to the impact come from this, so a guard the round killed never hears it. |
| `shot-hit` | `{ weaponId, point, normal, distance, kind }` | Player or enemy round hits world geometry. `kind` is the collision box kind. Used for hit marks. |
| `entity-died` | `{ entity, kind, source? }` | Emit when an entity dies. `kind` is `'enemy'\| 'civilian'\| 'hostage'\| 'player'`. Any death clears a call-in for that ID. For civilians and hostages `source` is `'player'` or the id of the guard whose bullet killed them (collateral); it is absent for mission consequences such as an execution. |
| `door-changed` | `{ id, open, door }` | Door toggled. `door` is the live core door record. Normal opening and closing emit `sound` with type `door-open`. A kick emits `sound` with type `door-kick`. |
| `sound` | `SoundEvent` | See [SoundEvent](#soundevent--hearers). Current core emitters can include `source`. |
| `objective-changed` | `{ id, state }` | Objective tracker publishes the new Objective state after a change. Added in this lane. |
| `entity-reached` | `{ entity, zone }` | Player or hostage and zone IDs. The live runner emits arrivals when the player and the escorted hostage are both inside extraction. |
| `entity-captured` | `{ entity }` | Planned. A live capture completes on the specified target. |
| `intel-extracted` | `{ entity, zone }` | Planned. The player extracts with the specified intel item. |
| `tag-placed` | `TagState` | Recon registry emits after placement or upgrade. See [TagState](#tagstate). |
| `phase-changed` | `{ from, to, outcome?, reason? }` | Phase machine emits after a transition. `outcome` is `'success'\| 'failed'` on entry to debrief. `reason` is `'player-dead'\| 'hostage-dead'` on a death transition. |
| `mission-ended` | `{ outcome }` | Runner emits once, after final gameplay events and objective changes, with `'success'\| 'failed'`. This freezes run stats and stops alert processing. |
| `dry-fire` | `{ weaponId }` | Player pulls the trigger with an empty magazine. |
| `reload-start` | `{ weaponId, seconds }` | Player reload starts with the reload duration in seconds. |
| `reload-done` | `{ weaponId }` | Player reload finishes. |
| `fire-mode` | `{ weaponId, mode }` | Player switches selector to `'semi'\| 'auto'`. |
| `player-vault` | `{ from, to }` | Player vault starts, with start and destination positions. |
| `enemy-shot` | `{ enemyId, origin, dir, end, hitPlayer }` | Enemy fires. `hitPlayer` is a boolean. |
| `player-hit` | `{ enemyId, damage, point }` | Enemy bullet strikes the player. |
| `player-damaged` | `{ amount, hp, max, cause }` | Player health changes after damage. `cause` carries context such as `{ enemyId }`. |
| `player-died` | `{ cause }` | Player dies. Core also emits `entity-died` for that death. |
| `player-respawned` | `{}` | Core restarts the player. |
| `enemy-spawned` | `{ enemy }` | Enemy added. `enemy` is the live core enemy record. |
| `enemy-removed` | `{ enemy }` | Enemy cleared or despawned. |
| `enemy-died` | `{ enemy }` | Enemy dies. Core also emits `entity-died` for that death. |
| `civilian-spawned` | `{ civilian }` | Civilian added. `civilian` is the live core civilian record. |
| `civilian-removed` | `{ civilian }` | Civilian manager clears this civilian from the map. |
| `civilian-scared` | `{ civilian, cause }` | An audible sound scares a calm civilian. `cause` is the sound type. |
| `civilian-died` | `{ civilian, point }` | A civilian or hostage dies. `point` is the impact or execution position. Core also emits `entity-died` for that death. |

### Stealth events

The alert system and run stats consume the 3D inputs below. The live game emits
investigation-ended, player-sight-lost, unsuppressed-shot-reacted and the three call-in events. The other
guard and takedown producers are scheduled for later milestones. Entity references are mission-scoped IDs.

| Event | Payload | Producer and timing |
| --- | --- | --- |
| `guard-bark` | `{ position, intensity }` | Planned producer. Playback accepts `'mutter' \| 'question' \| 'shout'` for intensity. |
| `body-found` | `{ entity, foundBy }` | Planned. Guard `foundBy` discovers the dead or unconscious guard `entity`. |
| `checkin-missed` | `{ entity }` | Planned. The scheduled radio check-in passes without a response from this guard. |
| `investigation-ended` | `{ entity, foundCause, position? }` | Guard `entity` finishes investigating. Set `foundCause` to false when the guard failed to find the cause. |
| `player-sight-lost` | `{ entity, position? }` | This guard loses sight of the player after a glimpse or confirmed contact. Position is the last seen point. |
| `unsuppressed-shot-reacted` | `{ entity, position? }` | This guard reacts to an unsuppressed gunshot. Position is the sound origin. Emitted with the guard's `callin-started`; it no longer raises Alarm by itself. |
| `callin-started` | `{ entity }` | A guard who heard an unsuppressed gunshot below Alarm starts reporting it (`enemies.guard.hearing.callinSeconds`). The later call-in system plugs into the same three events. |
| `callin-interrupted` | `{ entity }` | This guard's active call is stopped before it finishes (today: he is killed). |
| `callin-completed` | `{ entity, position? }` | This guard finishes its active call alive and uninterrupted. The alert system raises Alarm; `position` is what he heard. |
| `takedown` | `{ entity, lethal }` | Planned. A player takedown completes on this guard. `lethal` is a boolean. A lethal takedown also produces `entity-died`. |
| `alert-changed` | `{ level, previous, cause, position? }` | The alert system emits on a tier change. Both tier fields use `AlertLevel`. `cause` is the triggering event name or `quiet-cooldown`. When the cause supplies a world position, the event includes a copy for guard investigation. |
| `alert-cause-updated` | `{ cause, position }` | The alert system emits when a Suspicious trigger with a position arrives while already Suspicious (the level is unchanged). Guards near the new cause respond. |
| `consequence-warning` | `{ kind, target? }` | The alert system emits `stealth.reinforcementWarningLeadSeconds` before a delayed `reinforcements` rule is due (never before it was scheduled). |
| `handler-radio` | `{ line }` | The mission runner shows a handler line from `mission.handlerRadio`: on Suspicious, on Alarm, and on a reinforcement warning for that site. The HUD reads `missionRunner.radioLine` (shown for `stealth.handlerLineSeconds`). |
| `consequence-triggered` | `{ kind, target? }` | The alert system emits when a mission rule is due. `kind` and `target` follow the rule's `effect` and `target`. |

Emit a call interruption or the guard's death before evaluating completion on the
same simulation step. Call completion requires a matching active call.

`createAlertSystem(bus, alertRules = [], tuning = config/stealth.js)` from `stealth/alert.js` owns one
mission's alert level. It returns a read-only `level`, `update(dt)` in simulation
seconds, and `dispose()`. Start the system after attaching consequence listeners,
since initial Unaware rules can fire during construction. The initial level is
`unaware`. Suspicious triggers refresh its quiet cooldown, and Alarm is terminal.
The rules are deterministic. `mission-ended` disposes the system, or the runner can
call `dispose()` to cancel an abandoned run.

## Mission

Produced by: `config/missions/<id>.js` (data). Consumed by: the mission runner (3D core)
and the briefing/loadout UI.

```js
{
  id: 'rescue-01',
  name: 'Nightfall',
  mapId: 'compound-a',
  difficulty: 1,                 // drives tier gating + intel vagueness
  timeOfDay: 'night',
  briefingText?: string,          // authored client briefing
  restrictedGear: ['breaching-charge'], // optional equipment IDs prohibited on this mission
  objectives: [ /* Objective[] — see below */ ],
  enemySpawns:   [ { id, archetype, position, yaw?, patrolRoute? } ],   // patrolRoute: see below
  reinforcementSpawns?: { [locationId]: EnemySpawn[] },
  civilianSpawns:[ { id, archetype?, position, yaw?, role?: 'hostage', behavior: 'cower' | 'flee' } ],   // only 'cower' is built (M3); 'flee' acts as 'cower'
  itemSpawns:    [ { id, position } ], // optional objective items
  alertRules?: AlertRule[],
  handlerRadio?: {               // one-way handler lines, shown at the top of the HUD
    suspicious?: string, alarm?: string,
    reinforcements?: { [locationId]: string },   // said a few seconds before that site's reinforcements arrive
  },
  insertionPoints: [ { id, name: 'Front gate', position, yaw?, exposure: 'high' } ],
  extractionPoint: { position },
  intel: { estimatedEnemies: '6-8', notes: 'Hostage location unknown' }
}
```

`patrolRoute` *(added M3)* is a **looped** list of waypoints `[{ x, y, z, wait?, yaw? }]`. The guard
spawns at `position`, walks to waypoint 0, and so on round the loop. `wait` = seconds standing
there (default `config/enemies.js` → `patrol.waitSeconds`); `yaw` = the way it faces while
waiting (yaw 0 = −Z). Noise interrupts it; afterwards it resumes at the waypoint it was heading
to. No route = stands watch where it spawned.

Civilian spawns with `role: 'hostage'` emit the hostage death kind. An omitted role identifies an ordinary civilian.

Mission positions and patrol points require finite x, y, and z. Insertion yaw is
optional and uses the map's default heading when omitted. The reserved player ID
is available to objectives and their event conditions.

### Alert rules

```js
// AlertLevel: 'unaware' | 'suspicious' | 'alarm'
// AlertRule:
{ level: AlertLevel, effect: ConsequenceKind, target?: string, delaySeconds?: number }
```

| `ConsequenceKind` | `target` |
| --- | --- |
| `hostage-execution` | Required hostage ID |
| `intel-wiped` | Required intel item ID |
| `reinforcements` | Optional arrival location ID |
| `extraction-hot` | Optional extraction location ID |
| `target-flees` | Required fleeing entity ID |

Each rule schedules once on first entry into its exact tier, including the initial
Unaware state. The finite, nonnegative `delaySeconds` counts from tier entry and
defaults to zero. Immediate consequences follow `alert-changed` on transitions.
Pending consequences survive alert changes and fire in deadline order, with authored
rule order breaking ties. Ending or disposing the run cancels remaining consequences.
The runner and objectives consume the consequence events to apply their gameplay effects.

### Planned mission fields

**Planned.** Extend Mission and its existing enemy spawn entries with optional fields.
The current `intel`, spawns, objectives, and insertion and extraction fields still apply.

```js
{
  intelPickups?: [{ id, position, title, text }],
  handlerLines?: [{ when, text }],
  newsItems?: [{ when, headline }],
}
// Enemy spawn addition: checkIn?: { intervalSeconds }
```

The guard's `checkIn.intervalSeconds` is an interval in simulation seconds. Omit
`checkIn` for guards outside the roster.

Pickup entries are positioned readable intel for the hub archive. The existing
`itemSpawns` still defines objective items. `when` gives authored timing or
outcome for one-way handler text and hub headlines. Trigger vocabulary can be
finalized alongside the content that uses it.

See [stealth](design/stealth.md) and [narrative](design/narrative.md).

## Deployment

The operations page saves a tab-scoped deployment in session storage. It contains
`id`, `contract` (including its ID and resolved terms), `missionId`, `insertionId`,
`loadout` (validated by the hub), `briefing`, and `truth`. The game adds `result`
once using frozen terminal stats and the actual `consumablesUsed` counts. Only the
hub settles the result. The profile store writes the invoice receipt keyed by
deployment ID in the same write as the profile award, so retrying or reloading the
debrief does not pay twice. Receipt metadata is internal to local storage.

Deployable missions may define `resultTitles` by outcome or failure reason,
`extractionPoint.name`, and `label` on each objective. The game uses the mission's
`name` and `briefingText` in the play overlay.

## Contract

The board offers a contract for a Mission. The client name is
authored per offer. Trust belongs to its faction category.

```js
{
  id: 'nightingale-offer',
  client: 'Named client',
  faction: 'government' | 'corporate' | 'underworld',
  missionId: 'nightingale',
  minimumTrust?: number,
  pay: { base, deposit? },        // deposit is part of base
  terms: { summary, payment: 'on-delivery' | 'deposit', payoutRisk },
  settlement: { deduction, withholdCleanBonus }, // resolved with seeded RNG, disclosed at debrief
  intelQuality: 'reliable' | 'incomplete' | 'unreliable',
  support: [ { kind, target?, targets?, seconds? } ],
}
```

The board resolves `missionId` for objective, environment, and difficulty details.
Trust affects offer eligibility, terms, intel quality, and available support.
`generateContractBoard(pool, missions, profile, rng)` filters by reputation-based tier
and optional minimum client trust and prioritizes eligible high-trust factions.
A deposit is retained on failure. Underworld offers at trust 50 or below can
resolve a base pay deduction or withhold the clean bonus. At high trust,
Corporate offers are marked reliable. The preview treats support as data, including
`extractionSniper`, `unlockedDoorIds` with `targets`, and
`camerasDisabledSeconds` with `seconds`. Preview missions use authored
`briefingText` and may supply `environment` for the board.
See [progression and economy](design/progression-and-economy.md).

## IntelPackage

Each contract offers four separately priced packages. Nightingale and high-trust
clients include all four. A package carries only the disclosure for its kind.

```js
{
  id,                             // <contractId>-intel-<kind>
  contractId,
  faction,
  kind: 'guards' | 'patrols' | 'floor-plan' | 'objective',
  price,                          // currency, zero when included
  estimatedEnemies?: number,      // guards
  patrolSchedules?: [{ guardId, patrolRoute, checkIn? }], // patrols
  floorPlanId?,                   // floor-plan
  targetLocation?,                // objective
}
```

`quoteIntel(offer, trust)` returns the four package quotes. Resolve each selected
quote with `resolveIntelPackage(mission, quote, trust, rng)`. Underworld guard
count and floor plan use independent seeded rolls. `purchaseIntel` saves the
resolved disclosure at purchase. Each kind can be bought once per contract.

`buildBriefingIntel(mission, packets)` takes the acquired packages and returns
`{ briefing: IntelPackage[], truth }`. When both guards and patrols are present,
patrols are scoped to the reported guards. A stationary guard can have no schedule.
The patrol package can also be used on its own without a reported guard count.
The separate truth uses actual spawns and authored
`mission.intelTruth: { floorPlanId, targetLocation }`. Sample missions can
author false values in `mission.intelMisinformation`. Readable pickups use the
separate Mission narrative fields.

## Map *(draft — added in M1, Claude lane; will grow doors/zones/spawn points)*

Produced by: `config/maps/<id>.js` (data). Consumed by: `world/blocks.js` (builds the box
world) and, later, the briefing UI (top-down view). A Mission names it by `mapId`.
Coordinates per ARCHITECTURE.md (−Z is "north"; metres; ground at y = 0).

```js
{
  id: 'graybox',
  name: 'Gray Box',
  size: 120,                                   // ground is size × size, centred on origin
  playerSpawn: { x, z, yaw },
  walls: [ {                                   // freestanding, axis-aligned
    x1, z1, x2, z2, height, thickness,
    openings: [ Opening ]                      // optional
  } ],
  buildings: [ {
    id, x, z, width, depth, height,            // x/z = footprint centre
    wall: 0.2, roof: true,
    openings: { north: [Opening], south: [...], east: [...], west: [...] },
    interior: [ { x1, z1, x2, z2, openings } ] // building-local, axis-aligned
  } ],
  boxes: [ { x, z, y?, width, depth, height, kind: 'prop' } ],  // x/z = centre, y = base
  ambientEmitters?: AmbientEmitter[], // flat-world playback uses floor 0
  doors: [ { id, x, z, y?, width, height, thickness, axis: 'x' | 'z', hinge?: 'min' | 'max' } ]
                                               // (added M2; hinge + swing added M3) a leaf sitting in a
                                               // doorway; x/z = centre of the CLOSED slab, axis = way the
                                               // width runs, hinge = which end it turns on (default min =
                                               // the −x / −z end). It swings away from whoever opens it.
                                               // y = base elevation (default 0), set by the MapGraph builder.
                                               // Always 'door' boxes in the world: the closed slab, or
                                               // 4 small boxes along the leaf while it is open/moving.
}
// Opening: { at, width, height, sill? }
//   at = offset of the opening's centre from the wall's midpoint, along +x or +z.
//   sill = 0 / absent → doorway; sill > 0 → window (top at `height`).
```

## MapGraph

Authored data for the room-graph builder, validator, navigation and floor-plan views.
The existing graybox uses [Map](#map-draft--added-in-m1-claude-lane-will-grow-doorszonesspawn-points).

```ts
type Footprint = { minX: number, minZ: number, maxX: number, maxZ: number }
type Position = { x: number, y: number, z: number }
type Anchor = { roomId: string, position: Position }
type WallGap = { id: string, rooms: [string, string], at: number, width: number, top: number }
type Connection =
  | WallGap & { kind: 'door', hinge: 'min' | 'max' }
  | WallGap & { kind: 'opening' }
  | WallGap & { kind: 'window', sill: number }
  | { id: string, kind: 'stairs', lower: Anchor, upper: Anchor, width: number }

type MapGraph = {
  id: string, name: string, wallThickness: number,
  floors: { floor: number, y: number }[],
  rooms: { id: string, floor: number, footprint: Footprint, ceilingHeight: number, tags: string[],
    allowSingleEntry?: string }[],
  connections: Connection[],
  cover: { id: string, roomId: string, footprint: Footprint, height: number, standable: boolean }[],
  anchors: (Anchor & { id: string, role?: 'hostage' })[],
  ambientEmitters: AmbientEmitter[],
}
```

Coordinates use world X/Z in metres with −Z north. Floor indices are integers and
their base Y values increase with floor index. Floor 0 is at Y = 0. Rooms use the
same world axes on every floor. Their footprints meet at wall centrelines, and
ceiling height is relative to the floor base. Exactly one of `interior` and
`exterior` classifies the room. Optional tags include `corridor`, `stairwell`, and
`open-boundary` (exterior only). The latter omits walls on edges with no neighbor.
An exterior room has no roof. Its ceiling height specifies its enclosing wall height.

Same-floor neighbors must share a positive-length edge for a wall gap. `at`
is its world X coordinate on an X-running wall or world Z on a Z-running wall.
`top` and `sill` are measured above the floor. A door hinges at the min or max
end along the wall axis, matching the legacy door convention. A full-width,
full-height opening can join outdoor room tiles without a wall. Stair landings
are on distinct floors and define an axis-aligned run from lower to upper.
Cover bases are at their room's floor elevation. Anchors belong to their named
room and use world Y equal to the floor base. Missions choose anchors for actors,
patrols, insertions and extraction. The holding position can supply a hostage
role. Every list is present, with empty lists allowed except for floors and rooms.
Rooms need two traversable entries unless `allowSingleEntry` gives a nonempty
reason. The graph must still be connected.

A door or opening into a room that holds a stair landing must lead onto a landing
or a walkway beside the flight. The run's footprint is the open shaft upstairs and
the side of the steps downstairs, so a gap facing it is an error unless a body's
width (2 × `feel.body.radius`) of floor separates them, or that much of the gap
clears the run. Windows are exempt. A flight is cut into the fewest risers no taller
than `mapGraph.stairs.maxRiser`. A tread narrower than the body radius, or a pitch
over `mapGraph.stairs.maxPitchDegrees`, gives a warning. `stairGeometry(connection)`
in `mapgraph/geometry.js` returns the run axis, extent, step count, riser, tread and pitch.

### Built world

`buildWorld(map, tuning?)` in `world/blocks.js` accepts either a Map or a MapGraph and
picks the builder by shape (`rooms` and `floors` mean MapGraph, built by
`world/graphWorld.js` with `config/worldBuild.js`). Both return the same world:

```ts
type World = {
  map,                      // the source data, unchanged
  boxes: Box[],             // { min, max, kind } plus `standable` and `id` on cover
  size: number,             // square extent centred on the origin (navigation grid)
  floors: { floor: number, y: number }[],   // lowest first; a flat map has one
  doors: DoorDef[],         // Map doors, or one per MapGraph door connection with base `y`
  stairs: Stair[],          // stairGeometry fields + id, lower, upper, room and floor ids, shaft
  spawn: { x, y?, z, yaw }, // start with no mission
  facing(position): number, // default yaw for an insertion that names none
}
```

MapGraph box kinds add `floor`, `stairs` and `railing` to the legacy set. Floors are
slabs per room, thin where a room below is their ceiling. Floor 0 gets flat terrain out
to the world edge. Stairs are solid steps. The floor above is cut open where a standing
body lacks headroom, and the opening has a waist-high railing on every reachable edge
except the head. Interior rooms with nothing above get a roof. The player can vault a
railing into the stairwell (`feel.vault.railMaxDrop`), and never climbs onto cover
authored `standable: false`.

### Navigation across floors

`createNavGrid({ world, doors, radius, cell, doorPenalty })` in `world/navGrid.js` keeps
one grid layer per entry in `world.floors` and links the layers through `world.stairs`.

- A point is `{ x, y?, z }`. `y` can be anywhere from the feet to head height (a sound, a
  sighting). The ground under the point decides its floor, and a missing `y` means 0.
- `findPath(from, to, { snap, openDoors })` returns waypoints `{ x, y, z }`, `[]` when
  already within `snap` on the same floor, or `null`. A flight is always two waypoints,
  one landing then the other. A start or goal part-way up a flight routes by a landing.
- `walkable(a, b)` is true only for two points on one floor with a clear line, or on the
  same flight. `locate(point)` returns `{ layer, y }` or `{ flight, d, y }`, and
  `groundBelow(point)` the height of the ground under a point.
- An open door's leaf blocks the cells it covers outside its own doorway, so routes go
  round a leaf lying across a walkway or another doorway.

Walkers stay on the ground with `groundFollow(world, pos, radius, stepHeight)` in
`world/collision.js`: up a step, down a step, never off a drop. Guards and the escorted
hostage use stairs and doors only. The state machine's `actions.sameLevel(e, point)` says
whether a point is on the enemy's floor (`enemies.guard.nav.levelTolerance`), so standing
above or below a goal is not arriving. Door checks ignore doors on another floor. Hearing
is 3D distance with no occlusion between floors. Sight is a 3D raycast, so floors block it.

### AmbientEmitter

This is the shared emitter schema for map authoring and the audio and masking systems.

```ts
type AmbientEmitter =
  | { id: string, kind: 'generator' | 'tv', position: Position, radius: number, gain?: number }
  | { id: string, kind: 'rain' | 'wind', floor: number, footprint: Footprint, gain?: number }
```

Point sources use world metres and a positive radius. Area sources use the
world X/Z footprint on the named floor. Gain is a finite, nonnegative multiplier
and defaults to 1 when omitted.

### Derived MapGraph data

Call these pure functions with a graph that passes `validateMap(graph)`. It
returns separate `{ errors: string[], warnings: string[] }` lists.

- `deriveWalls(graph) → { segments, portals }`. A wall segment is
  `{ floor, axis, at, from, to, minY, maxY, thickness, roomIds, part }`.
  `from` and `to` are increasing along-axis world coordinates, `at` is the
  perpendicular centreline, and Y bounds are absolute. `part` is
  `'wall' | 'sill' | 'lintel'`. Shared walls are emitted once, to the taller
  neighbor's ceiling. A wall portal has
  `{ id, kind, rooms, floor, axis, at, from, to, minY, maxY, width, thickness, hinge? }`.
  Stair portals have `{ id, kind: 'stairs', lower, upper, width }` with world-space
  landing anchors. The builder creates slabs, stairs, cutouts, and door leaves.
- `deriveWalkableOutline(graph) → { rooms, obstacles, links }`. Rooms return
  `{ id, floor, y, outline }` and cover obstacles return
  `{ id, roomId, floor, outline, height, standable }`. Each outline is four
  `{x,z}` corners, closed implicitly. Links use the traversable subset of the
  portal records. Consumers apply agent-specific clearance and capabilities.
- `derivePlan(graph, floor = 0, mission?)` returns 2D shapes in X/Z. The shape's `type`
  selects a footprint (`exterior`, `room`, `cover`), line with `from` and `to`
  points (`wall`, `door`, `opening`, `window`, `stairs-up`, `stairs-down`),
  or `position` marker (`insertion`, `extraction`) from the supplied mission. Shapes may carry their
  source ID. `renderPlanSvg(shapes, title?)` returns standalone SVG markup
  using +X right and +Z down.
- `missionPlan(mission, maps)` in `mapgraph/missionPlan.js` is what the briefing uses. It
  returns `null` for a mission whose map is not a room graph, else
  `{ floors: [{ floor, label }], svg(floor) }` with the ground floor first.
- `floorAt(world, y)` in `world/blocks.js` gives the floor index for a feet height. The
  browser passes it as the audio listener's `floor`.

## Objective (a state machine)

The objective system (pure logic, `mission/objectives.js`) owns these. Each objective is
one node with a type, a success condition, and an optional fail condition.

```js
{
  id: 'extract-hostage',
  type: 'rescue' | 'hvt' | 'intel' | 'sabotage' | 'extract',
  target: 'hostage-1',           // entity/item id the objective is about
  optional: false,
  state: 'pending' | 'active' | 'complete' | 'failed',
  // conditions are evaluated against game events, not polled:
  completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
  failOn:     { event: 'entity-died',    entity: 'hostage-1' }
}
```

`createObjectives(definitions, events?)` creates a tracker with its own copy of the Objective
array. The mission runner calls `activate()` to start all pending objectives and forwards
bus events as `handleEvent(name, payload)`. Each condition matches the event name and
every other field in the condition against the payload. Only active objectives consume
events, failure wins if both conditions match, and complete and failed states are
terminal. When given the bus, the tracker emits `objective-changed` on activation,
completion, and failure. The runner and UI can read the snapshot via `tracker.objectives`.

## SoundEvent → hearers

For continuous map ambience and masking, see [AmbientEmitter](#ambientemitter).

The heart of the game. Produced by: anything noisy (weapons, player movement, doors).
Consumed by: `sound/soundModel.js` (pure logic), which returns who can hear it. Enemy AI
listens for "I heard something at X" and reacts.

```js
// emitted onto the event bus as a 'sound' event:
{
  position: { x, y, z },
  loudness: 18,                  // effective hearing radius in metres
  type: 'gunshot' | 'suppressed-shot' | 'footstep' | 'door-open' | 'door-kick' | 'reload',
  source: 'player' | <actor id>, // (optional) who made it. An enemy never hears its own noise.
  surface?: 'gravel' | 'concrete' | 'wood', // footstep playback
  pace?: 'walk' | 'crouch-walk' | 'slow-walk', // footsteps: player and escorted hostage
  openingSpeed?: 1.4                     // door-open playback, radians per second
}

// soundModel.hearersOf(soundEvent, enemies) -> [{ enemyId, position }]
// enemies: [{ id, position: { x, y, z } }], eligible listeners supplied by the caller
// Each returned position is the sound origin. A positive radius includes its boundary.
// (distance check now; walls/occlusion can dampen loudness later — same shape)
```

Loudness values live in `config/audio.js` (gunshot loud, suppressed quiet, slow-walk
quieter than walk, door-kick very loud). Tuning these *is* tuning the stealth game.
The `door-open` sound is the quiet latch/swing sound for both opening and closing. For the
direction of the transition, listen to `door-changed` and read its `open` flag.
The optional surface, pace, and opening speed fields affect playback. The audio player
uses the radius to recognize legacy slow-walk events when pace is absent. Player weapons
publish the cue through `shot-fired` and identify the matching hearing event with
`source: 'player'`. Escorted hostages emit footstep events with their own ID as
the source. They take the player's pace (and its loudness scale) and his measured speed, and their configured loudness multiplier applies on top. Loudness by pace: walk > crouch-walk > slow-walk (`crouchWalkFootstepScale`, `slowWalkFootstepScale`).
A lagging escort uses the configured hurry pace and additional loudness multiplier.

**Planned.** Add `'takedown'` to `SoundEvent.type`. Lethal and non-lethal
takedowns emit a quiet sound at the action position with its emitter as `source`.
Its effective radius lives in audio config.

## ShotHit

`shot-hit` describes a bullet striking world geometry. Both emitters send
`{ point, normal, distance, kind }` with plain vectors, distance in metres and the box's
`kind`. A player hit also carries `weaponId` from `config/weapons.js`. An enemy hit
instead carries the shooter's `enemyId`.

## TagState

Produced by `recon/tagging.js`. Consumed by the recon view and by objective conditions
that match the `tag-placed` event.

```js
{
  entity: 'commander',
  position: { x, y, z },              // world position at acquisition or upgrade
  level: 'spotted' | 'identified'
}
```

Create one registry per mission with `createTagging(events)`. Call
`observe({ entity, position, observedSeconds })` while the drone has a visible target.
The caller supplies the duration of the current continuous observation in simulation
seconds and resets that duration on loss of sight or a target change.
`config/recon.js` defines both acquisition thresholds and the maximum number of
simultaneous tags. Crossing the identification threshold upgrades an existing tag
even at capacity. An observation already long enough to identify can place an
identified tag directly.

Each successful placement or upgrade stores the new TagState before emitting
`tag-placed` with a copy of it. `observe` returns whether it changed the registry.
The `tags` getter returns a snapshot `Map<string, TagState>` keyed by entity ID.
Acquired tags persist through loss of sight for the mission. The bus's `entity-died`
event removes the tag, frees its slot, and prevents tagging that ID again in the
same run. At mission teardown call `dispose()` to clear the registry and unsubscribe,
then discard the registry.

Activate HVT objectives before recon and forward `tag-placed` and `entity-died` to
the objective tracker. Black Current requires both identifying and neutralizing
the commander. Its identification objective matches `level: 'identified'` and
fails if the commander dies before identification.

## HudState

Produced by the browser game adapter and consumed by `ui/hud.js`. Each update is a
complete snapshot.

```js
{
  ammo: 17,                         // rounds currently loaded
  magazine: 30,                     // capacity of the loaded magazine
  objectives: [{
    id: 'identify-commander',
    label: 'Identify the commander',
    state: 'pending' | 'active' | 'complete' | 'failed',
  }],
  phase: 'briefing' | 'recon' | 'insertion' | 'op' | 'extraction' | 'debrief',
  alertLevel: 'unaware' | 'suspicious' | 'alarm',
  extraction: 'South gate extraction · 21 m', // optional
  prompt: 'F · Free hostage',                 // optional, empty when hidden
  reloading: false,                           // optional
  weapon: 'Carbine · SEMI · 3 spare',         // optional weapon status
  noiseLevel: 0.35,                  // normalized current player noise, 0 (quiet) to 1 (max)
  compassBearing: 45,                // degrees clockwise from north, in [0, 360)
  tagMarkers: [{
    entity: 'commander',
    level: 'spotted' | 'identified',
    x: 0.6,                         // normalized horizontal screen position, left to right
    y: 0.4,                         // normalized vertical screen position, top to bottom
  }],
}
```

Ammo and magazine capacity are nonnegative integers. Use zero for both when there
is no active weapon. The producer supplies objective labels in display order. The
HUD uses the same states as Objective and the same phase IDs as the phase machine.

The browser game adapter projects tagged entities' current positions relative to the
HUD host area, with `(0, 0)` at the top left and `(1, 1)` at the bottom right.
Include only markers in that area, with one marker per entity ID. The HUD places
markers at the supplied coordinates, including through-wall markers when the
producer includes them.

Mount the HUD with `const hud = mountHud(host)` from `ui/hud.js`. The host must
be a positioned DOM element sized to the game view. Call `hud.update(hudState)`
to refresh the display. Call `hud.setNightVision(enabled)` with a boolean to
toggle the CSS tint and grain across the view. The overlay sits below the HUD
readouts and markers and leaves input to the game.

## Loadout

Produced by: the loadout UI. Consumed by: the mission runner (what the player spawns with).

```js
{
  primary: 'rifle-basic',        // weapon id from config/weapons.js
  secondary: 'pistol-basic',
  gadgets: ['flashbang', 'flashbang'] // one id per carried unit
}
```

`validateLoadout(loadout, state, mission)` returns
`{ errors, cost, budget, gadgetsUsed, gadgetSlots }`. An empty `errors` array
means the loadout is valid. Both weapon slots are required. Weapons use the slot
assignments and equipment costs in `config/loadout.js`. Gadget costs and slot
limits live in `config/progression.js`. All selected gear must be owned, fit the
mission difficulty's equipment budget and slot limit, and satisfy any
`mission.restrictedGear` exclusions. Each entry uses one slot and its per-unit
equipment cost. Consumable IDs may repeat up to the profile's stock for that ID.
Permanent and exotic IDs can appear at most once. The runner counts each array entry when granting carried gear. The game exposes
those counts as game.gadgets, and game.consumablesUsed starts empty each attempt.
The primary and secondary retain independent magazines and selector state.
Switching cancels an active reload before it moves any magazines.

### Operator equipment and attachments (planned)

**Planned.** Add optional equipment, attachments, and equipped perks to Loadout.
Preserve `primary`, `secondary`, and `gadgets` and the current validator's behavior
until the gear framework is wired. When `perks` is supplied, the validator
rejects a loadout that equips both `quick-peek` and `steady-peek`.

```js
{
  operatorGear?: {
    head?, eyes?, torso?, rig?, belt?, feet?, backpack?,
  },
  attachments?: { primary?: GunsmithSlots, secondary?: GunsmithSlots },
  perks?: [perkId],
}
// GunsmithSlots: { optic?, muzzle?, underbarrel?, magazine?, stock? }
```

Operator slots reference gear IDs. The belt slot supplies the utility item alongside
the existing sidearm. Empty slots represent bare equipment where allowed. The rig
determines magazine and gadget capacity. Equipped perks use the approved two or three
mission slots. The gadget array carries one entry per unit as described above.

Each populated gunsmith slot references an attachment definition. Weapon definitions
can add optional `gunsmithSlots`, keyed by slot with the compatible attachment IDs.

```js
{
  id,
  name,
  slot: 'optic' | 'muzzle' | 'underbarrel' | 'magazine' | 'stock',
  modifiers,                      // flat changes to weapon properties
}
```

Apply each attachment's modifiers independently. See
[gear and operator](design/gear-and-operator.md).

## Weapon def (config)

Lives in `config/weapons.js`. Read by weapon state (3D core) and shown by the loadout UI.

```js
{
  id: 'rifle-basic',
  name: 'Carbine',
  damage: 100,                   // mutual lethality: ≈ one or two hits kills
  fireRate: 600,                 // rpm
  fireModes: ['semi', 'auto'],   // selector order; first = default       (added M1)
  magazine: 30,
  spareMags: 4,                  // full spare magazines carried           (added M1)
  reloadSeconds: 2.4,            //                                       (added M1)
  range: 200,                    // metres                                (added M1)
  suppressed: false,
  noise: 'gunshot',              // which SoundEvent.type a shot emits
  recoil: {                      // feel numbers, see config/weapons.js   (filled in M1)
    pitch, ramp, maxScale, yawJitter, yawDrift,
    recover, recoverDelay, recoverRate, stringReset
  }
}
```

## Player stats and perk effects

Player stats use the nested shape of `config/feel.js`, with an optional top-level
`flags` record for perk capabilities and modes. Perks in `config/progression.js`
can define `statMultipliers` with the same section and stat keys as player stats,
and `flags` with boolean or string values. Quick Peek and Steady Peek set
`flags.peekStyle` to `'quick'` and `'steady'`, respectively. The `leanMode`
setting controls hold or toggle input. Gadget entries in the same config have a
`loadoutCost` in equipment points, separate from their currency purchase price.

`applyPerks(stats, perkIds)` returns a deep copy. Each known perk applies once in
first-occurrence order. Multipliers stack on existing finite numeric stats,
and the last distinct perk to set a flag wins. Missing stats and unknown IDs
are skipped. The caller supplies the perk IDs to apply.

## Settings

```js
{
  mouseSensitivity: 0.0022,        // radians per mouse pixel
  invertY: false,
  fov: 75,                         // vertical degrees
  volume: 1,                       // normalized master volume
  effectsVolume: 1,                // normalized effects volume before master
  ambienceVolume: 1,               // normalized ambience volume before master
  leanMode: 'hold' | 'toggle',
  crouchMode: 'hold' | 'toggle',
  keybindings: { reload: ['KeyT'] } // overrides by action, with ordered code lists
}
```

Import `getSettings()` from `settings/settings.js` to read a fresh snapshot.
`updateSettings(patch)` saves a partial update and returns the validated snapshot.
A supplied `keybindings` object replaces the stored overrides. Each action's
list replaces its defaults, and an empty list unbinds the action. Settings
use a separate storage key from the profile and the same storage adapter.
For tests, `createSettings(storage)` returns the same methods with an injected
adapter. Missing or unreadable settings use defaults. Invalid fields use their
defaults and finite slider values clamp to configured bounds. Writes propagate
storage failures.

Call `resolveBindings(settings.keybindings)` from `settings/bindings.js` to get
a fresh action map, including defaults from `config/controls.js`. Codes use
`KeyboardEvent.code` or `Mouse0` through `Mouse4`. Escape is reserved for cancel.
`findBindingConflicts(bindings)` reports `[{ code, actions }]` for codes
assigned to multiple actions. A conflicting update throws before writing.
A stored override map that conflicts with the current defaults falls back to
default bindings while keeping the other preferences. Call `resetBindings()`
on the store to clear only the overrides.

## ProgressionState (the saved profile)

Pure data, persisted (localStorage to start). Produced + consumed by `progression/*`;
read by the mission board + loadout + armory UI.

```js
{
  version: 5,                    // current profile schema
  reputation: 0,
  factionTrust: { government: 40, corporate: 40, underworld: 40 },
  currency: 0,
  consumableStock: { flashbang: 1 }, // units on hand, separate from ownership
  lostExotics: [],                 // ids that cannot be purchased again
  purchasedIntel: {},              // active IntelPackage[] by contract id
  intelArchive: [],                // purchased IntelPackage[] in purchase order
  preferredLoadout: null,          // optional default { primary, secondary, gadgets }
  contractHistory: [               // oldest first, one entry per settled contract
    {
      contractId, missionId, client, faction,
      outcome: 'success' | 'failed',
      style: 'ghost' | 'loud' | 'quiet' | 'unknown',
      civiliansKilled, newTier: null | number,
      invoice: { deposit, balanceDue, total, intelCost, net },
    },
  ],
  career: {
    runs: 0, ghostClears: 0, peakAlert: null, quietRuns: 0, loudRuns: 0,
    kills: 0, nonLethalTakedowns: 0, civiliansKilled: 0, codename: null,
  },
  unlockedGear:  ['rifle-basic', 'pistol-basic'],
  unlockedPerks: [],
  completedOps:  [ { missionId, bestScore, cleanClear: bool } ],
  tierUnlocked: 1                 // derived from reputation
}
```

`createProfile(storage?)` returns `load()`, `save(state)`, `exportJson()`,
`importJson(json)`, and `reset()`. The optional storage adapter supplies
`getItem(key)` and `setItem(key, value)` with the same semantics as localStorage.
Profiles without a version are treated as v1. The v1-to-v2 migration adds the
version field and keeps the existing progress fields. The v2-to-v3 migration
adds neutral faction trust and preserves progress. The v3-to-v4 migration
splits purchased intel bundles into per-kind receipts while preserving their
disclosures and total paid cost. The v4-to-v5 migration seeds reputation from
distinct clears and preserves earned contract tiers. Active intel purchases seed
the archive. Per-contract history starts with the first new settlement because
older saves only track career totals and best clears by mission. Old profiles
without stock receive one unit per owned consumable. Loads migrate in memory.
Missing, unreadable or unsupported profiles fall back to starting defaults,
and a supported partial profile falls back field by field. `save(state)` migrates
and normalizes a supported snapshot before writing it, using the same field
fallbacks as `load()`.

`exportJson()` serializes the loaded snapshot. `importJson(json)` validates a
complete profile, migrates it if needed, and saves and returns the result.
Malformed, incomplete or unsupported imports throw before writing. `reset()`
saves and returns a fresh starting profile under the same key. Settings use a
separate key. Writes propagate storage failures so callers can retry.

Each successful contract contributes reputation, including replays. A civilian-free
ghost success earns 3 points, another civilian-free success earns 2, and a
success with civilian casualties earns 1. Failure earns 0. Progression config
sets the weights and the contract-tier thresholds. Desk config sets the room
thresholds, which default to the same values. Settlement writes history and
the updated reputation in the same profile save as the deployment receipt.
Buying intel adds the receipt to the active contract and the archive. Settlement
clears the active copy and retains the archive. Gear and perk milestones still
use distinct operation clears.

Faction trust values are bounded numbers. `applyMissionToTrust(profile, debrief,
contract)` returns a new profile with the client and any affected factions updated.
Civilian deaths replace the client's success gain with a capped per-casualty loss
and add that loss to the normal failure adjustment on failure. Government takes
an additional capped per-casualty loss on every job, including its own. The
limits, starting trust, and adjustments live in progression config. See
[faction trust](design/setting-and-factions.md#how-trust-works).

## Mission phases

`createPhases(events)` starts at `briefing`. The runner reads `phases.phase` and
calls `phases.transition(to)` to advance through briefing → recon → insertion → op →
extraction → debrief. The runner decides when the requirements for advancing are met. It passes { skipRecon: true } to createPhases until live drone recon is available.
Forward `entity-died` payloads to `phases.handleDeath(payload)`. A player or hostage
death sends any phase before debrief straight to a failed debrief. Both methods
return whether they changed the phase and emit `phase-changed` on accepted moves.
Debrief is terminal. Create a new phase machine for a new run.

## Run stats

`createRunStats(events, { missionId, objectives, now })` subscribes for one mission
run. Create it before activating objectives or emitting gameplay events. Pass a
monotonic simulation clock `now()` in seconds, with elapsed time measured from
construction. `stats.snapshot` returns a copy of the scoring input, including the
latest objective states. It counts player rounds from `shot-fired`, actor hits from
`actor-hit`, and distinct civilian IDs from typed `entity-died` events. It counts
distinct enemy IDs across lethal `takedown` and typed enemy `entity-died` events
and counts every completed non-lethal `takedown`. `killedEntities` lists distinct
IDs from typed non-player deaths and lethal takedowns. A civilian or hostage death whose
`source` is a guard is collateral: it counts in `collateralCivilians` only, not in
`civiliansKilled` or `killedEntities`, so it costs no pay, trust or clean result. `peakAlert` starts at Unaware and
tracks the highest `alert-changed.level`, even after cooldown. End the run with
`mission-ended` after all final gameplay events and objective changes. That event
sets `outcome`, finalizes the ghost flags, freezes the snapshot, and detaches
listeners. Call `stats.dispose()` to detach and freeze an abandoned run.

## DebriefResult (what an op produces)

Produced by: the mission runner at mission end. Consumed by: the debrief UI (to display)
and `progression/*` (to award currency + unlocks).

```js
{
  missionId: 'rescue-01',
  outcome: 'success' | 'failed',
  timeSeconds: 214,
  shotsFired: 41,
  hits: 33,
  accuracy: 0.80,
  civiliansKilled: 0,            // civilians the player killed (these cost pay and trust)
  collateralCivilians: 0,        // civilians and hostages guards killed: shown on the debrief only
  objectiveClean: true,          // objective met with no civ casualties
  currencyEarned: 300,
  consumablesUsed?: { flashbang: 2 }, // nonnegative counts capped by units carried per id
}
```

---

After `mission-ended` has been delivered, the runner calls `scoreRun(stats.snapshot)`
from `progression/scoring.js`. The function also accepts manually supplied stats with
no `outcome` field. Time is a finite, nonnegative number of seconds. Counts are
nonnegative integers and hits cannot exceed shots fired. Objectives are the final
`Objective[]` snapshot. A `failed` outcome forces a failed result. Success otherwise
requires at least one required objective and every required objective complete.
A clean result is a success with zero civilian casualties. The performance award
(`currencyEarned`) pays 200 credits for success and adds 100 for a clean result.
Failure earns zero. Elapsed time and accuracy are debrief statistics only. Zero
shots produce zero accuracy. The award amounts live in `config/scoring.js`.

Apply each ordinary run once with `awardDebrief(state, result)`. Contract runs use
`settleContract(profile, result, contract, loadout)` instead, then save its returned
profile once. Settlement also returns an invoice with the deposit, balance due,
`performanceAward`, a separate `stealthBonus`, deductions, net credits after intel,
trust changes, and spent or lost gear. The separate `civilianPenalty` is a
nonnegative deduction.
On success, settlement rounds the configured fraction of contract base pay
multiplied by the casualty count and caps it at the unpaid balance after the
other adjustments. On failure, the penalty is zero.
The deposit is part of a successful payout and is retained on failure. Success
consumes only reported units and missing usage means zero. Failure consumes all
carried consumables and removes carried exotics from ownership. Consumable
stock can be replenished through `restockConsumable`. Paid intel is saved at
purchase. Settlement totals and removes the receipts for that contract.
Only successes add or update a
`completedOps` entry. Progression uses the highest successful payout as `bestScore`
and retains `cleanClear` once a successful run meets the objective cleanly with no
civilian casualties. Tier thresholds count distinct clean clears.

The gear and perk tables in `config/progression.js` define an entry's tier, currency
price, and optional `operationRequirements: { ops?, cleanClears? }`. A milestone
award requires the entry's tier and all listed counts. Both counts use distinct
mission IDs. Successful debriefs evaluate awards after updating the tier. Profile
loads also evaluate awards against existing history. Awards grant ownership once,
with no currency charge. Explicit purchases still require the entry's price and
tier, and an item already owned by either route is never charged or added again.

### Optional debrief style fields

`scoreRun(stats.snapshot)` includes these fields for a tracked run. Manual
callers and older results can omit any unavailable observations.

```js
{
  kills?: number,                 // distinct enemy kills
  killedEntities?: string[],      // distinct IDs from typed non-player deaths and lethal takedowns
  nonTargetKills?: number,        // kills outside designated elimination objectives
  nonLethalTakedowns?: number,     // completed non-lethal takedowns
  peakAlert?: 'unaware' | 'suspicious' | 'alarm',
  ghost?: boolean,                 // success with peak below Alarm
  strictGhost?: boolean,           // success with peak Unaware
}
```

Career counters use an explicit `ghost` flag when available and otherwise count
successful `unaware` runs as ghost clears. Missing observations stay unclassified.
Codenames are earned by configured thresholds and promote in priority order.

`stealthBonusFraction(result)` in `progression/scoring.js` returns zero on failure.
A successful strict ghost earns 0.40 of contract base pay in place of the ordinary
ghost rate of 0.25. Add 0.15 on success with at least one non-lethal takedown and
zero non-target kills. `scoreRun` derives that count from `killedEntities` and
exempts the entity named by each objective's `entity-died` completion condition.
Without the derived count, the bonus requires zero enemy and civilian kills.
The rates live in `config/scoring.js`. Settlement pays the rounded bonus on
contract base pay, as a separate line from the existing performance award.
See [stealth](design/stealth.md).

### How the data flows through one mission

```
Loadout (UI) ─┐
Mission (data)─┴─▶ missionRunner ──emits events──▶ event bus
                      │                               │
                      │                        ┌──────┴──────┐
                      │                     soundModel    objectives
                      │                     (hearers)    (state machine)
                      ▼                                       │
               DebriefResult ───▶ progression ───▶ ProgressionState
                      │                                       │
                      └──────────────▶ Debrief UI ◀───────────┘
```

Every arrow is one of the shapes above. Build to the shapes and the pieces meet in the
middle.
