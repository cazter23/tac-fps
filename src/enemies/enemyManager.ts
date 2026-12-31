// Spawns enemies and updates them every tick: perception → state machine → shooting.
// PURE LOGIC (no Three.js / DOM); created and wired in game/createGame.js.
//
// `nav` (optional, world/navGrid.js) lets enemies route around walls; without it they walk straight.
// `doors` (optional, world/door.js) lets them open shut doors on their way.
// `player` is a small adapter so the manager never depends on the player controller:
//   alive() -> bool            head() / torso() -> {x,y,z} points enemies try to see (head is the
//   leaned eye, so peeking a corner shows it)     hitVolumes() -> { x, z, r, y0, y1 }[]
import { circleOverlapsBox, groundFollow, pushOut, raycast as raycastWorld, rayVsCylinder } from '../world/collision.ts';
import type { CylinderRayHit } from '../world/collision.ts';
import { hearersOf } from '../sound/soundModel.ts';
import type {
  CivilianManager,
  CivilianRecord,
  CompoundResponseTuning,
  DoorRecord,
  DoorSystem,
  EnemyManager,
  EnemyPlayerAdapter,
  EnemyRecord,
  EnemySpawnOptions,
  EnemySpawnParams,
  EventBus,
  GuardArchetypeDef,
  MissionData,
  NavGrid,
  Rng,
  Vec3,
  WorldData,
  XZ,
} from '../types/index.ts';
import { createEnemy } from './enemy.ts';
import { createCompoundDirector } from './ai/compoundDirector.ts';
import { perceiveTarget } from './ai/perception.ts';
import { hearSound, stepEnemy } from './ai/stateMachine.ts';
import type { EnemyActions } from './ai/stateMachine.ts';
import { applyAimError, dirBetween } from './ai/aim.ts';

export type EnemyDefs = Record<string, GuardArchetypeDef>;

export interface EnemyManagerOptions {
  world: Pick<WorldData, 'boxes'>;
  events: EventBus;
  rng: Rng;
  defs: EnemyDefs;
  response: CompoundResponseTuning;
  player: EnemyPlayerAdapter;
  civilians: Pick<CivilianManager, 'list' | 'damage'>;
  allocateActorId: (archetype: string, id?: string) => string;
  mission?: Pick<MissionData, 'objectives' | 'itemSpawns'> | null;
  nav?: NavGrid | null;
  doors?: DoorSystem | null;
}

export function createEnemyManager({
  world,
  events,
  rng,
  defs,
  response,
  player,
  civilians,
  allocateActorId,
  mission = null,
  nav = null,
  doors = null,
}: EnemyManagerOptions): EnemyManager {
  const list: EnemyRecord[] = [];
  const director = createCompoundDirector({ list, events, tuning: response, civilians, mission, nav, doors });
  const isEnemy = (id?: string): boolean => id !== undefined && list.some(e => e.id === id);

  // Call-ins: a guard who hears an unsuppressed shot reports it after `hearing.callinSeconds`
  // (callin-completed → the alert system raises Alarm). Dying first cuts it off.
  function startCallin(e: EnemyRecord, position: Vec3): void {
    if (e.callin || director.alertLevel === 'alarm') return;
    e.callin = { secondsLeft: e.def.hearing.callinSeconds, position: { ...position } };
    events.emit('callin-started', { entity: e.id });
  }

  function interruptCallin(e: EnemyRecord): void {
    if (!e.callin) return;
    e.callin = null;
    events.emit('callin-interrupted', { entity: e.id });
  }

  function stepCallin(e: EnemyRecord, dt: number): void {
    if (!e.callin) return;
    e.callin.secondsLeft -= dt;
    if (e.callin.secondsLeft > 1e-9) return;
    const { position } = e.callin;
    e.callin = null;
    events.emit('callin-completed', { entity: e.id, position });
  }

  const raycast = (origin: Vec3, dir: Vec3, maxDist: number) => raycastWorld(world, origin, dir, maxDist);

  const actions: EnemyActions = {
    fire: shoot,
    // A route (waypoints) from where the enemy stands to `goal`, or null if there is none.
    path: (e: EnemyRecord, goal: { x: number; y?: number; z: number }, snap: number) =>
      (nav ? nav.findPath(e.position, goal, { snap, openDoors: !!doors }) : [{ x: goal.x, z: goal.z }]),
    // Is `point` (feet, a sound, a sighting) on the level this enemy stands on? Being right above
    // or below something on another floor is not being there.
    sameLevel: (e: EnemyRecord, point: { x: number; y?: number; z: number }) => !nav || point.y === undefined
      || Math.abs(nav.groundBelow(point) - e.position.y) <= e.def.nav.levelTolerance,
    // A door not yet open enough to walk through, close ahead along (dirX, dirZ), that the way to
    // waypoint `wp` actually goes through. A shut door beside the route (a side door at a narrow
    // stairhead) is not in the way: waiting on it, standing in its swing, would wait forever.
    doorAhead(e: EnemyRecord, dirX: number, dirZ: number, wp?: XZ): DoorRecord | null {
      if (!doors) return null;
      const { doorLookahead, doorProbeRadius, doorNearRadius } = e.def.nav;
      for (const d of doors.list) {
        if (doors.isPassable(d)) continue;
        if (d.box.min.y >= e.position.y + e.height || d.box.max.y <= e.position.y) continue;   // another floor
        if (wp) {
          const across = (e.position.x - d.x) * d.normal.x + (e.position.z - d.z) * d.normal.z;
          const beyond = (wp.x - d.x) * d.normal.x + (wp.z - d.z) * d.normal.z;
          if (across * beyond > 0 && Math.abs(beyond) > e.radius) continue;   // the waypoint is on this side
        }
        if (circleOverlapsBox(e.position.x + dirX * doorLookahead, e.position.z + dirZ * doorLookahead, doorProbeRadius, d.box)
          || circleOverlapsBox(e.position.x, e.position.z, doorNearRadius, d.box)) return d;
      }
      return null;
    },
    // Open it (no-op if it is already opening); it swings away from the guard.
    openDoor: (e: EnemyRecord, door: DoorRecord) => doors?.open(door, { by: e.id, from: e.position }),
    // Walk, then get pushed out of walls. Returns how far it really got.
    move(e: EnemyRecord, dx: number, dz: number): number {
      const bx = e.position.x;
      const bz = e.position.z;
      e.position.x += dx;
      e.position.z += dz;
      pushOut(world, e.position, e.radius, e.position.y + e.def.body.stepHeight, e.position.y + e.height);
      groundFollow(world, e.position, e.radius, e.def.body.stepHeight);   // stairs: up and down a step at a time
      return Math.hypot(e.position.x - bx, e.position.z - bz);
    },
  };

  function shoot(e: EnemyRecord, point: Vec3): void {
    const f = e.def.fire;
    const origin = e.eye();
    const dir = applyAimError(dirBetween(origin, point), f.aimError, rng);
    const wall = raycast(origin, dir, f.range);
    let body: CylinderRayHit | null = null;
    for (const b of player.hitVolumes()) {
      const hit = rayVsCylinder(origin, dir, b.x, b.z, b.r, b.y0, b.y1, body?.t ?? wall?.t ?? f.range);
      if (hit) body = hit;
    }
    // Any civilian in the line of fire can be hit, not just a hostage (collateral, task 006).
    let civilianHit: { civilian: CivilianRecord; hit: CylinderRayHit } | undefined;
    for (const civilian of civilians.list) {
      if (!civilian.alive) continue;
      const { x, y, z } = civilian.position;
      const limit = civilianHit?.hit.t ?? body?.t ?? wall?.t ?? f.range;
      const hit = rayVsCylinder(origin, dir, x, z, civilian.radius, y, y + civilian.height, limit);
      if (hit) civilianHit = { civilian, hit };
    }

    let end: Vec3;
    if (civilianHit) {
      end = civilianHit.hit.point;
    } else if (body) {
      end = body.point;
    } else if (wall) {
      end = wall.point;
      events.emit('shot-hit', { enemyId: e.id, point: wall.point, normal: wall.normal, distance: wall.t, kind: wall.box.kind });
    } else {
      end = { x: origin.x + dir.x * f.range, y: origin.y + dir.y * f.range, z: origin.z + dir.z * f.range };
    }
    const hitPlayer = !!body && !civilianHit;
    events.emit('enemy-shot', { enemyId: e.id, origin, dir, end, hitPlayer });
    if (civilianHit) civilians.damage(civilianHit.civilian, f.damage, end, origin, e.id);
    else if (hitPlayer && body) events.emit('player-hit', { enemyId: e.id, damage: f.damage, point: body.point });
  }

  const manager: EnemyManager = {
    list,

    // `reinforcement`: brought in by an Alarm consequence (they hunt; the recap names them).
    spawn({ archetype = 'guard', position, yaw = 0, id, patrolRoute = null }: EnemySpawnParams, { reinforcement = false }: EnemySpawnOptions = {}): EnemyRecord {
      const def = Object.hasOwn(defs, archetype) ? defs[archetype] : undefined;
      if (!def) throw new Error(`unknown enemy archetype: ${archetype}`);
      const e = createEnemy({ id: allocateActorId(archetype, id), def, position, yaw, patrolRoute });
      e.reinforcement = reinforcement;
      list.push(e);
      director.guardSpawned(e);
      events.emit('enemy-spawned', { enemy: e });
      return e;
    },

    clear(): void {
      for (const e of list) events.emit('enemy-removed', { enemy: e });
      list.length = 0;
      director.rosterChanged();
    },

    resetAlert: director.resetAlert,

    alive: () => list.filter((e) => e.alive),

    // Living enemies as hitscan actors (they carry position / radius / height / id).
    hitTargets: () => list.filter((e) => e.alive),

    update(_g: unknown, dt: number): void {
      director.beginTick(dt);
      // Prefer the torso when visible and use the leaned head when it is the only target.
      const points = player.alive() ? [player.torso(), player.head()] : [];
      for (const e of list) {
        if (!e.alive) continue;
        const seen = player.alive()
          ? perceiveTarget({ raycast, eye: e.eye(), yaw: e.yaw, vision: e.def.vision, points })
          : null;
        const sightLost = e.playerVisible && !seen;
        e.playerVisible = !!seen;
        if (seen) director.recordSighting(seen.point);
        const wasInvestigating = e.state === 'investigate' || e.state === 'search';
        const wasFollowing = e.followingOrder;
        const investigationPosition = e.heardAt;
        stepEnemy(e, seen, actions, dt);
        // His own investigation is over (found the player, or gave up and went back to his
        // duty). Walking an order's spot is not an investigation of his own.
        if (wasInvestigating && (e.state === 'engage'
          || (!wasFollowing && (e.followingOrder || ['idle', 'patrol', 'return'].includes(e.state))))) {
          const endPos = e.state === 'engage' ? e.lastSeen : investigationPosition;
          events.emit('investigation-ended', {
            entity: e.id, foundCause: e.state === 'engage',
            position: endPos ? { ...endPos } : undefined,
          });
        }
        if (sightLost && e.lastSeen) events.emit('player-sight-lost', { entity: e.id, position: { ...e.lastSeen } });
        stepCallin(e, dt);
      }
      director.endTick();
    },
  };

  // Anything noisy: ask the sound model who hears it, and turn those enemies toward it.
  // (The emitter never hears its own noise; engaged enemies ignore it — see hearSound.) Every
  // guard keeps hearing at Unaware and Suspicious, on an order or not.
  events.on('sound', (sound) => {
    const listeners = list.filter((e) => e.alive && e.id !== sound.source);
    const hearers = hearersOf(sound, listeners);
    const byAlly = isEnemy(sound.source);
    // At Alarm nobody is pulled off his role: the player's noise refreshes the compound's
    // last-known position instead (hunters re-route), and allies' noise moves no one.
    if (director.alertLevel === 'alarm') {
      if (hearers.length && sound.source === 'player') director.recordSighting(sound.position);
      return;
    }
    for (const { listenerId, position } of hearers) {
      const e = list.find(guard => guard.id === listenerId);
      if (!e) continue;
      if (byAlly && sound.type !== 'gunshot') continue;   // an ally's door or footsteps: nothing to see
      if (hearSound(e, position) && sound.type === 'gunshot' && !e.callin) {
        events.emit('unsuppressed-shot-reacted', { entity: listenerId, position });
        startCallin(e, position);
      }
    }
  });

  // Being shot at: a player round landing within `hearing.impactReactionRadius` of a guard's eye,
  // or an ally it kills dropping in his view, turns him toward where it came from (suppressed or
  // not). A gunshot he could hear has already started his call-in through 'sound'.
  events.on('shot-resolved', ({ origin, hit }) => {
    if (!hit?.point) return;
    const actorId = 'actorId' in hit ? hit.actorId : null;
    const casualty = actorId !== null ? list.find(e => e.id === actorId && !e.alive) : null;
    for (const e of list) {
      if (!e.alive) continue;
      const eye = e.eye();
      const near = Math.hypot(hit.point.x - eye.x, hit.point.y - eye.y, hit.point.z - eye.z) <= e.def.hearing.impactReactionRadius;
      const witnessed = casualty && perceiveTarget({ raycast, eye, yaw: e.yaw, vision: e.def.vision, points: [hit.point] });
      if (near || witnessed) hearSound(e, origin);
    }
  });

  // A player bullet found an enemy.
  events.on('actor-hit', ({ actorId, damage }) => {
    const e = list.find((x) => x.id === actorId);
    if (e && e.takeDamage(damage)) {
      interruptCallin(e);
      director.rosterChanged();
      events.emit('entity-died', { entity: e.id, kind: 'enemy', position: { ...e.position } });
      events.emit('enemy-died', { enemy: e });
    }
  });

  return manager;
}
