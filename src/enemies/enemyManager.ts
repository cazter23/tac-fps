// Spawns enemies and updates them every tick: perception → state machine → shooting.
// PURE LOGIC (no Three.js / DOM); created and wired in game/createGame.ts.
//
// `nav` (optional, world/navGrid.ts) lets enemies route around walls; without it they walk straight.
// `doors` (optional, world/door.ts) lets them open shut doors on their way.
// `player` is a small adapter so the manager never depends on the player controller:
//   alive() -> bool            head() / torso() -> {x,y,z} points enemies try to see (head is the
//   leaned eye, so peeking a corner shows it)     hitVolumes() -> { x, z, r, y0, y1 }[]
import { raycast as raycastWorld } from '../world/collision.ts';
import { castCylinderTargets } from '../weapons/hitscan.ts';
import { hearersOf } from '../sound/soundModel.ts';
import type {
  CivilianManager,
  CompoundResponseTuning,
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
} from '../types/index.ts';
import { createEnemy } from './enemy.ts';
import { createGuardLocomotion } from './ai/locomotion.ts';
import { createCompoundDirector } from './ai/compoundDirector.ts';
import { hasLineOfSight, perceiveTarget, yawTo } from './ai/perception.ts';
import { hearSound, stepEnemy } from './ai/stateMachine.ts';
import type { EnemyActions } from './ai/stateMachine.ts';
import { applyAimError, dirBetween } from './ai/aim.ts';

export type EnemyDefs = Record<string, GuardArchetypeDef>;

// Geometric bias to pull a surface impact point slightly toward the shooter so LOS rays don't self-hit the wall.
const IMPACT_PROBE_OFFSET = 0.05;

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

  const actions: EnemyActions = { fire: shoot, ...createGuardLocomotion(world, nav, doors) };

  function shoot(e: EnemyRecord, point: Vec3): void {
    const f = e.def.fire;
    const origin = e.eye();
    const dir = applyAimError(dirBetween(origin, point), f.aimError, rng);
    const wall = raycast(origin, dir, f.range);
    const body = castCylinderTargets(origin, dir, wall?.t ?? f.range, [player])?.hit;
    // Civilians take a shot at or before the player's hit distance.
    const civilianHit = castCylinderTargets(origin, dir, body?.t ?? wall?.t ?? f.range, civilians.list.filter(c => c.alive));
    // Other living guards block rounds ahead of civilians, the player, or walls.
    const allyHit = castCylinderTargets(
      origin,
      dir,
      civilianHit?.hit.t ?? body?.t ?? wall?.t ?? f.range,
      list.filter(other => other.alive && other !== e),
    );

    let end: Vec3;
    if (allyHit) {
      end = allyHit.hit.point;
    } else if (civilianHit) {
      end = civilianHit.hit.point;
    } else if (body) {
      end = body.point;
    } else if (wall) {
      end = wall.point;
      events.emit('shot-hit', { enemyId: e.id, point: wall.point, normal: wall.normal, distance: wall.t, kind: wall.box.kind });
    } else {
      end = { x: origin.x + dir.x * f.range, y: origin.y + dir.y * f.range, z: origin.z + dir.z * f.range };
    }
    const hitPlayer = !!body && !civilianHit && !allyHit;
    events.emit('enemy-shot', { enemyId: e.id, origin, dir, end, hitPlayer });
    if (allyHit) manager.damage(allyHit.target, f.damage, e.id);
    else if (civilianHit) civilians.damage(civilianHit.target, f.damage, end, origin, e.id);
    else if (hitPlayer && body) events.emit('player-hit', { enemyId: e.id, damage: f.damage, point: body.point });
  }

  // Re-orient a holding/searching guard during Alarm without pulling him off his compound order.
  // Turns smoothly at turnRate in search rather than snapping yaw in a single tick.
  function faceAlarmThreat(e: EnemyRecord, threat: Vec3): void {
    if (!e.alive || e.state === 'engage') return;
    if (e.state === 'search' || e.state === 'idle') {
      e.searchYaw = yawTo(e.position, threat);
      e.stateTime = 0;
      if (e.state === 'idle') e.state = 'search';
    }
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

    damage(e: EnemyRecord, amount: number, source?: string): void {
      if (!e.takeDamage(amount)) return;
      interruptCallin(e);
      director.rosterChanged();
      events.emit('entity-died', {
        entity: e.id,
        kind: 'enemy',
        ...(source !== undefined && { source }),
        position: { ...e.position },
      });
      events.emit('enemy-died', { enemy: e });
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
    // last-known position instead (hunters re-route) and re-centers holding guards toward the
    // noise without clearing their orders; allies' noise moves no one.
    if (director.alertLevel === 'alarm') {
      if (hearers.length && sound.source === 'player') {
        director.recordSighting(sound.position);
        for (const { listenerId, position } of hearers) {
          const e = list.find(guard => guard.id === listenerId);
          if (e) faceAlarmThreat(e, position);
        }
      }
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

  // Being shot at: a player round landing within `hearing.impactReactionRadius` of a guard's eye
  // (with line of sight to the impact), or an ally it kills dropping in his view, turns him toward
  // where it came from (suppressed or not). A gunshot he could hear has already started his call-in
  // through 'sound'.
  events.on('shot-resolved', ({ origin, dir, hit }) => {
    if (!hit?.point) return;
    const actorId = 'actorId' in hit ? hit.actorId : null;
    const casualty = actorId !== null ? list.find(e => e.id === actorId && !e.alive) : null;
    const dx = hit.point.x - origin.x;
    const dy = hit.point.y - origin.y;
    const dz = hit.point.z - origin.z;
    const shotDist = Math.hypot(dx, dy, dz);
    let impactProbe: Vec3;
    if ('normal' in hit && hit.normal) {
      // Offset along the outward surface normal so grazing-angle wall hits don't self-intersect.
      impactProbe = {
        x: hit.point.x + hit.normal.x * IMPACT_PROBE_OFFSET,
        y: hit.point.y + hit.normal.y * IMPACT_PROBE_OFFSET,
        z: hit.point.z + hit.normal.z * IMPACT_PROBE_OFFSET,
      };
    } else {
      const dirLen = dir ? Math.hypot(dir.x, dir.y, dir.z) : 0;
      const bx = dirLen > 1e-6 ? dir.x / dirLen : (shotDist > 1e-6 ? dx / shotDist : 0);
      const by = dirLen > 1e-6 ? dir.y / dirLen : (shotDist > 1e-6 ? dy / shotDist : 0);
      const bz = dirLen > 1e-6 ? dir.z / dirLen : (shotDist > 1e-6 ? dz / shotDist : 0);
      const backoff = Math.min(IMPACT_PROBE_OFFSET, shotDist * 0.5);
      impactProbe = {
        x: hit.point.x - bx * backoff,
        y: hit.point.y - by * backoff,
        z: hit.point.z - bz * backoff,
      };
    }
    for (const e of list) {
      if (!e.alive) continue;
      const eye = e.eye();
      const withinRadius = Math.hypot(hit.point.x - eye.x, hit.point.y - eye.y, hit.point.z - eye.z) <= e.def.hearing.impactReactionRadius;
      const near = withinRadius && hasLineOfSight(raycast, eye, impactProbe);
      const witnessed = casualty && perceiveTarget({ raycast, eye, yaw: e.yaw, vision: e.def.vision, points: [hit.point] });
      if (!near && !witnessed) continue;
      if (director.alertLevel === 'alarm') {
        director.recordSighting(origin);
        faceAlarmThreat(e, origin);
      } else {
        hearSound(e, origin);
      }
    }
  });

  return manager;
}
