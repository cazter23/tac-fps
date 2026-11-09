# Data Contracts

These are the **handshakes** between modules. If two systems agree on the shape of the
data that passes between them, two agents can build those systems independently and they
just click together. This is the single most important doc for working in parallel.

**Rule: changing a shape here is a shared-file change.** Announce it in DEVLOG.md and,
if the other agent's lane touches it, flag it. Everything else in a module is that
module's own business.

These shapes are a starting contract, not final. Refine them as real code appears — but
refine them *here*, deliberately, not by quietly diverging in two places.

---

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
  objectives: [ /* Objective[] — see below */ ],
  enemySpawns:   [ { id, archetype, position, yaw?, patrolRoute? } ],   // patrolRoute: see below
  civilianSpawns:[ { id, archetype?, position, yaw?, behavior: 'cower' | 'flee' } ],   // only 'cower' is built (M3); 'flee' acts as 'cower'
  insertionPoints: [ { id, name: 'Front gate', position, exposure: 'high' } ],
  extractionPoint: { position },
  intel: { estimatedEnemies: '6-8', notes: 'Hostage location unknown' }
}
```

`patrolRoute` *(added M3)* is a **looped** list of waypoints `[{ x, z, wait?, yaw? }]`. The guard
spawns at `position`, walks to waypoint 0, and so on round the loop. `wait` = seconds standing
there (default `config/enemies.js` → `patrol.waitSeconds`); `yaw` = the way it faces while
waiting (yaw 0 = −Z). Noise interrupts it; afterwards it resumes at the waypoint it was heading
to. No route = stands watch where it spawned.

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
  doors: [ { id, x, z, width, height, thickness, axis: 'x' | 'z', hinge?: 'min' | 'max' } ]
                                               // (added M2; hinge + swing added M3) a leaf sitting in a
                                               // doorway; x/z = centre of the CLOSED slab, axis = way the
                                               // width runs, hinge = which end it turns on (default min =
                                               // the −x / −z end). It swings away from whoever opens it.
                                               // Always 'door' boxes in the world: the closed slab, or
                                               // 4 small boxes along the leaf while it is open/moving.
}
// Opening: { at, width, height, sill? }
//   at = offset of the opening's centre from the wall's midpoint, along +x or +z.
//   sill = 0 / absent → doorway; sill > 0 → window (top at `height`).
```

## Objective (a state machine)

The objective system (pure logic, `mission/objectives.js`) owns these. Each objective is
one node with a type, a success condition, and an optional fail condition.

```js
{
  id: 'extract-hostage',
  type: 'rescue' | 'hvt' | 'intel' | 'sabotage',
  target: 'hostage-1',           // entity/item id the objective is about
  optional: false,
  state: 'pending' | 'active' | 'complete' | 'failed',
  // conditions are evaluated against game events, not polled:
  completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
  failOn:     { event: 'entity-died',    entity: 'hostage-1' }
}
```

`createObjectives(definitions)` creates a tracker with its own copy of the Objective
array. The mission runner calls `activate()` to start all pending objectives and forwards
bus events as `handleEvent(name, payload)`. Each condition matches the event name and
every other field in the condition against the payload. Only active objectives consume
events, failure wins if both conditions match, and complete and failed states are
terminal. The runner and UI can read the current Objective snapshot via `tracker.objectives`.

## SoundEvent → hearers

The heart of the game. Produced by: anything noisy (weapons, player movement, doors).
Consumed by: `sound/soundModel.js` (pure logic), which returns who can hear it. Enemy AI
listens for "I heard something at X" and reacts.

```js
// emitted onto the event bus as a 'sound' event:
{
  position: { x, y, z },
  loudness: 18,                  // effective hearing radius in metres
  type: 'gunshot' | 'suppressed-shot' | 'footstep' | 'door-open' | 'door-kick' | 'reload',
  source: 'player' | <enemy id>  // (added M2, optional) who made it. The enemy manager never lets
                                 // an enemy hear its own noise. soundModel ignores it.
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

## ShotHit

`shot-hit` describes a bullet striking world geometry. Both emitters send
`{ point, normal, distance, kind }` with plain vectors, distance in metres and the box's
`kind`. A player hit also carries `weaponId` from `config/weapons.js`. An enemy hit
instead carries the shooter's `enemyId`.

## Loadout

Produced by: the loadout UI. Consumed by: the mission runner (what the player spawns with).

```js
{
  primary: 'rifle-basic',        // weapon id from config/weapons.js
  secondary: 'pistol-basic',
  gadgets: ['flashbang']         // ids from config; limited by difficulty/unlocks
}
```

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

## ProgressionState (the saved profile)

Pure data, persisted (localStorage to start). Produced + consumed by `progression/*`;
read by the mission board + loadout + armory UI.

```js
{
  currency: 0,
  unlockedGear:  ['rifle-basic', 'pistol-basic'],
  unlockedPerks: [],
  completedOps:  [ { missionId, bestScore, cleanClear: bool } ],
  tierUnlocked: 1
}
```

`createProfile(storage?)` returns `load()` and `save(state)`. The optional storage
adapter supplies `getItem(key)` and `setItem(key, value)` with the same semantics as
localStorage. Reads fall back to starting defaults for missing or unreadable data.
Writes propagate storage failures so a caller can retry saving the computed state.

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
  civiliansKilled: 0,
  objectiveClean: true,          // objective met with no civ casualties
  currencyEarned: 350
}
```

---

Apply each completed run once with `awardDebrief(state, result)` before saving the next
state. Every outcome credits `currencyEarned`. Only successes add or update a
`completedOps` entry. Progression uses the highest successful payout as `bestScore`
and retains `cleanClear` once a successful run meets the objective cleanly with no
civilian casualties. Tier thresholds count distinct clean clears. The prices and tier
requirements for gear and perk purchases live in `config/progression.js`.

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
