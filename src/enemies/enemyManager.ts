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
  AlertLevel,
  CivilianManager,
  CivilianRecord,
  CompoundOrderKind,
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
import { perceiveTarget } from './ai/perception.ts';
import { hearSound, setCompoundOrder, stepEnemy } from './ai/stateMachine.ts';
import type { EnemyActions } from './ai/stateMachine.ts';
import { applyAimError, dirBetween } from './ai/aim.ts';

export interface EnemyDefs {
  compoundResponse: CompoundResponseTuning;
  [archetype: string]: GuardArchetypeDef | CompoundResponseTuning | unknown;
}

export interface EnemyManagerOptions {
  world: Pick<WorldData, 'boxes'>;
  events: EventBus;
  rng: Rng;
  defs: EnemyDefs;
  player: EnemyPlayerAdapter;
  civilians: Pick<CivilianManager, 'list' | 'damage'>;
  allocateActorId: (archetype: string, id?: string) => string;
  mission?: Pick<MissionData, 'objectives' | 'itemSpawns'> | null;
  nav?: NavGrid | null;
  doors?: DoorSystem | null;
}

interface LastKnownPlayer {
  position: Vec3;
  expires: number;
}

export function createEnemyManager({
  world,
  events,
  rng,
  defs,
  player,
  civilians,
  allocateActorId,
  mission = null,
  nav = null,
  doors = null,
}: EnemyManagerOptions): EnemyManager {
  const list: EnemyRecord[] = [];
  const tuning = defs.compoundResponse;
  let alertLevel: AlertLevel = 'unaware';
  let elapsed = 0;
  let lastKnownPlayer: LastKnownPlayer | undefined;        // { position, expires } shared by the compound at Alarm
  let ordersDirty = true;     // a death, spawn or clear: hand the Alarm roles out again
  let nextAssignment = 0;     // the earliest time Alarm orders are re-evaluated
  let assigned: { hunt?: Vec3; hold?: Vec3 } = {};          // the hunt and hold centres last handed out
  const distance = (a: { x: number; y?: number; z: number }, b: { x: number; y?: number; z: number }): number =>
    Math.hypot(a.x - b.x, (a.y ?? 0) - (b.y ?? 0), a.z - b.z);
  const isEnemy = (id?: string): boolean => id !== undefined && list.some(e => e.id === id);
  // The mission's main objective (not extraction): what Alarm holders guard.
  const objective = mission?.objectives?.find(o => !o.optional && o.target !== 'player' && o.type !== 'extract');

  function recordSighting(position: Vec3): void {
    lastKnownPlayer = { position: { ...position }, expires: elapsed + tuning.lastKnownSeconds };
  }

  function objectivePoint(): Vec3 | undefined {
    const target = objective?.target;
    const actor = [...civilians.list, ...list].find(a => a.id === target);
    if (actor?.alive) return actor.position;
    const fallback = actor && 'post' in actor ? actor.post : actor?.position;
    return mission?.itemSpawns?.find(item => item.id === target)?.position
      ?? fallback
      ?? civilians.list.find(c => c.alive && c.role === 'hostage')?.position;
  }

  // Hand `guards` spots around `center`, `searchSpacing` apart and on its floor, each one free
  // on the nav grid and reachable from where that guard stands. Each guard starts from his own
  // bearing to the centre, so they fan out instead of crossing. Spots in `claimed` are taken.
  function spreadOrders(guards: EnemyRecord[], center: Vec3 | undefined, kind: CompoundOrderKind, claimed: Vec3[]): void {
    const { searchSpacing: spacing, spreadSamples, spreadRings } = tuning;
    const samples = Math.max(spreadSamples, guards.length);
    const radius = Math.max(spacing, guards.length * spacing / (2 * Math.PI));
    for (const e of guards) {
      let goal: Vec3 | null = null;
      if (center) {
        const bearing = Math.atan2(e.position.z - center.z, e.position.x - center.x);
        for (let slot = 0; slot < samples * spreadRings && !goal; slot++) {
          const ring = Math.floor(slot / samples);
          const step = slot % samples;
          const angle = bearing + (step % 2 ? 1 : -1) * Math.ceil(step / 2) * 2 * Math.PI / samples;
          const r = radius + ring * spacing;
          const spot: Vec3 = { x: center.x + r * Math.cos(angle), y: center.y, z: center.z + r * Math.sin(angle) };
          if (claimed.some(point => distance(point, spot) < spacing)) continue;
          if (nav && (!nav.isFree(spot.x, spot.z, spot.y)
            || !nav.findPath(e.position, spot, { snap: e.def.nav.patrolSnap, openDoors: !!doors }))) continue;
          goal = spot;
        }
      }
      goal ??= { ...e.position };   // nowhere free: hold where he is
      claimed.push(goal);
      const prior = e.compoundOrder;
      if (prior?.level === alertLevel && prior.kind === kind && distance(prior.position, goal) < tuning.retargetDistance) continue;
      const scale = e.def.compoundAlert;
      setCompoundOrder(e, {
        level: alertLevel, kind, position: goal,
        speedScale: alertLevel === 'alarm' ? scale.alarmSpeedScale : scale.suspiciousSpeedScale,
      });
    }
  }

  // Suspicious: only guards within `suspiciousRadius` of the cause go and search around it; the
  // rest stay at their posts (alerted). A new cause re-picks who responds.
  function assignSuspicious(cause?: Vec3): void {
    const near = cause ? list.filter(e => e.alive && distance(e.position, cause) <= tuning.suspiciousRadius) : [];
    for (const e of list) if (e.alive && e.compoundOrder && !near.includes(e)) setCompoundOrder(e, null);
    spreadOrders(near, cause, 'search', []);
  }

  // Alarm: the `alarmResponders` regular guards nearest the last-known position hunt there with
  // every reinforcement; the rest hold around the objective. Re-run when the picture changes.
  function assignAlarm(force = false): void {
    if (!force && elapsed < nextAssignment) return;
    const hold = objectivePoint();
    const hunt = lastKnownPlayer?.position ?? hold;
    const moved = (before: Vec3 | undefined, after: Vec3 | undefined): boolean =>
      before && after ? distance(before, after) >= tuning.retargetDistance : !!before !== !!after;
    if (!force && !ordersDirty && !moved(assigned.hunt, hunt) && !moved(assigned.hold, hold)) return;
    ordersDirty = false;
    nextAssignment = elapsed + tuning.reassignSeconds;
    assigned = { hunt: hunt && { ...hunt }, hold: hold && { ...hold } };
    const alive = list.filter(e => e.alive);
    const regulars = alive.filter(e => !e.reinforcement);
    if (hunt) regulars.sort((a, b) => distance(a.position, hunt) - distance(b.position, hunt));
    const claimed: Vec3[] = [];
    spreadOrders([...regulars.slice(0, tuning.alarmResponders), ...alive.filter(e => e.reinforcement)], hunt, 'hunt', claimed);
    spreadOrders(regulars.slice(tuning.alarmResponders), hold, 'hold', claimed);
  }

  // Call-ins: a guard who hears an unsuppressed shot reports it after `hearing.callinSeconds`
  // (callin-completed → the alert system raises Alarm). Dying first cuts it off.
  function startCallin(e: EnemyRecord, position: Vec3): void {
    if (e.callin || alertLevel === 'alarm') return;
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

  events.on('alert-changed', ({ level, position }) => {
    alertLevel = level;
    for (const e of list) {
      e.compoundAlerted = level !== 'unaware';
      if (level === 'alarm') e.callin = null;   // nothing left to report
      if (level === 'unaware' && e.compoundOrder) setCompoundOrder(e, null);   // stand down: back to posts
    }
    if (level === 'suspicious') assignSuspicious(position);
    if (level === 'alarm') {
      if (position && !lastKnownPlayer) recordSighting(position);   // a fresher sighting beats what was heard
      assignAlarm(true);
    }
  });
  events.on('alert-cause-updated', ({ position }) => {
    if (alertLevel === 'suspicious' && position) assignSuspicious(position);
  });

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
      const candidate = Object.hasOwn(defs, archetype) ? defs[archetype] : undefined;
      const def = candidate && typeof candidate === 'object' && 'body' in candidate
        ? (candidate as GuardArchetypeDef) : undefined;
      if (!def) throw new Error(`unknown enemy archetype: ${archetype}`);
      const e = createEnemy({ id: allocateActorId(archetype, id), def, position, yaw, patrolRoute });
      e.reinforcement = reinforcement;
      e.compoundAlerted = alertLevel !== 'unaware';
      list.push(e);
      ordersDirty = true;
      if (alertLevel === 'alarm') assignAlarm(true);
      events.emit('enemy-spawned', { enemy: e });
      return e;
    },

    clear(): void {
      for (const e of list) events.emit('enemy-removed', { enemy: e });
      list.length = 0;
      ordersDirty = true;
    },

    resetAlert(): void {
      alertLevel = 'unaware';
      lastKnownPlayer = undefined;
      elapsed = 0;
      nextAssignment = 0;
      assigned = {};
      ordersDirty = true;
    },

    alive: () => list.filter((e) => e.alive),

    // Living enemies as hitscan actors (they carry position / radius / height / id).
    hitTargets: () => list.filter((e) => e.alive),

    update(_g: unknown, dt: number): void {
      elapsed += dt;
      if (lastKnownPlayer && lastKnownPlayer.expires <= elapsed + 1e-9) lastKnownPlayer = undefined;   // the trail goes cold
      // Prefer the torso when visible and use the leaned head when it is the only target.
      const points = player.alive() ? [player.torso(), player.head()] : [];
      for (const e of list) {
        if (!e.alive) continue;
        const seen = player.alive()
          ? perceiveTarget({ raycast, eye: e.eye(), yaw: e.yaw, vision: e.def.vision, points })
          : null;
        const sightLost = e.playerVisible && !seen;
        e.playerVisible = !!seen;
        if (seen) recordSighting(seen.point);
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
      if (alertLevel === 'alarm') assignAlarm();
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
    if (alertLevel === 'alarm') {
      if (hearers.length && sound.source === 'player') recordSighting(sound.position);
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
      ordersDirty = true;
      events.emit('entity-died', { entity: e.id, kind: 'enemy', position: { ...e.position } });
      events.emit('enemy-died', { enemy: e });
    }
  });

  return manager;
}
