// Spawns enemies and updates them every tick: perception → state machine → shooting.
// PURE LOGIC (no Three.js / DOM); created and wired in game/createGame.js.
//
// `nav` (optional, world/navGrid.js) lets enemies route around walls; without it they walk straight.
// `doors` (optional, world/door.js) lets them open shut doors on their way.
// `player` is a small adapter so the manager never depends on the player controller:
//   alive() -> bool            head() / torso() -> {x,y,z} points enemies try to see (head is the
//   leaned eye, so peeking a corner shows it)     hitVolumes() -> { x, z, r, y0, y1 }[]
import { raycast as raycastWorld, rayVsCylinder } from '../world/collision.js';
import { createEnemy } from './enemy.js';
import { perceiveTarget } from './ai/perception.js';
import { stepEnemy, hearSound, setCompoundOrder } from './ai/stateMachine.js';
import { hearersOf } from '../sound/soundModel.js';
import { applyAimError, dirBetween } from './ai/aim.js';
import { pushOut, circleOverlapsBox, groundFollow } from '../world/collision.js';

export function createEnemyManager({ world, events, rng, defs, player, civilians, allocateActorId, nav = null, doors = null }) {
  const list = [];
  let alertLevel = 'unaware';
  let causePosition;
  let lastKnownPlayer;

  function syncOrder(e) {
    if (!e.alive) return;
    if (alertLevel === 'unaware') {
      if (e.compoundOrder) setCompoundOrder(e, null);
      return;
    }

    if (e.state === 'engage') return;
    const position = alertLevel === 'alarm'
      ? lastKnownPlayer ?? civilians.list.find(c => c.alive && c.role === 'hostage')?.position ?? causePosition
      : causePosition;
    if (!position) return;
    const { compoundAlert } = e.def;
    const prior = e.compoundOrder;
    if (prior?.level === alertLevel && Math.hypot(position.x - prior.position.x, position.z - prior.position.z)
      < compoundAlert.retargetDistance) return;
    setCompoundOrder(e, {
      level: alertLevel, position: { ...position },
      speedScale: alertLevel === 'alarm' ? compoundAlert.alarmSpeedScale : compoundAlert.suspiciousSpeedScale,
    });
  }

  // Call-ins: a guard who hears an unsuppressed shot reports it after `hearing.callinSeconds`
  // (callin-completed → the alert system raises Alarm). Dying first cuts it off.
  function startCallin(e, position) {
    if (e.callin || alertLevel === 'alarm') return;
    e.callin = { secondsLeft: e.def.hearing.callinSeconds, position: { ...position } };
    events.emit('callin-started', { entity: e.id });
  }

  function interruptCallin(e) {
    if (!e.callin) return;
    e.callin = null;
    events.emit('callin-interrupted', { entity: e.id });
  }

  function stepCallin(e, dt) {
    if (!e.callin) return;
    e.callin.secondsLeft -= dt;
    if (e.callin.secondsLeft > 1e-9) return;
    const { position } = e.callin;
    e.callin = null;
    events.emit('callin-completed', { entity: e.id, position });
  }

  events.on('alert-changed', ({ level, position }) => {
    alertLevel = level;
    causePosition = position;
    for (const e of list) {
      if (level === 'alarm') e.callin = null;   // nothing left to report
      syncOrder(e);
    }
  });

  const raycast = (origin, dir, maxDist) => raycastWorld(world, origin, dir, maxDist);

  const actions = {
    fire: shoot,
    // A route (waypoints) from where the enemy stands to `goal`, or null if there is none.
    path: (e, goal, snap) => (nav ? nav.findPath(e.position, goal, { snap, openDoors: !!doors }) : [{ x: goal.x, z: goal.z }]),
    // Is `point` (feet, a sound, a sighting) on the level this enemy stands on? Being right above
    // or below something on another floor is not being there.
    sameLevel: (e, point) => !nav || point.y === undefined
      || Math.abs(nav.groundBelow(point) - e.position.y) <= e.def.nav.levelTolerance,
    // A door not yet open enough to walk through, close ahead along (dirX, dirZ).
    doorAhead(e, dirX, dirZ) {
      if (!doors) return null;
      const { doorLookahead, doorProbeRadius, doorNearRadius } = e.def.nav;
      for (const d of doors.list) {
        if (doors.isPassable(d)) continue;
        if (d.box.min.y >= e.position.y + e.height || d.box.max.y <= e.position.y) continue;   // another floor
        if (circleOverlapsBox(e.position.x + dirX * doorLookahead, e.position.z + dirZ * doorLookahead, doorProbeRadius, d.box)
          || circleOverlapsBox(e.position.x, e.position.z, doorNearRadius, d.box)) return d;
      }
      return null;
    },
    // Open it (no-op if it is already opening); it swings away from the guard.
    openDoor: (e, door) => doors.open(door, { by: e.id, from: e.position }),
    // Walk, then get pushed out of walls. Returns how far it really got.
    move(e, dx, dz) {
      const bx = e.position.x;
      const bz = e.position.z;
      e.position.x += dx;
      e.position.z += dz;
      pushOut(world, e.position, e.radius, e.position.y + e.def.body.stepHeight, e.position.y + e.height);
      groundFollow(world, e.position, e.radius, e.def.body.stepHeight);   // stairs: up and down a step at a time
      return Math.hypot(e.position.x - bx, e.position.z - bz);
    },
  };

  function shoot(e, point) {
    const f = e.def.fire;
    const origin = e.eye();
    const dir = applyAimError(dirBetween(origin, point), f.aimError, rng);
    const wall = raycast(origin, dir, f.range);
    let body = null;
    for (const b of player.hitVolumes()) {
      const hit = rayVsCylinder(origin, dir, b.x, b.z, b.r, b.y0, b.y1, body?.t ?? wall?.t ?? f.range);
      if (hit) body = hit;
    }
    let hostageHit;
    for (const hostage of civilians.list) {
      if (!hostage.alive || hostage.role !== 'hostage') continue;
      const { x, y, z } = hostage.position;
      const limit = hostageHit?.hit.t ?? body?.t ?? wall?.t ?? f.range;
      const hit = rayVsCylinder(origin, dir, x, z, hostage.radius, y, y + hostage.height, limit);
      if (hit) hostageHit = { hostage, hit };
    }

    let end;
    if (hostageHit) {
      end = hostageHit.hit.point;
    } else if (body) {
      end = body.point;
    } else if (wall) {
      end = wall.point;
      events.emit('shot-hit', { enemyId: e.id, point: wall.point, normal: wall.normal, distance: wall.t, kind: wall.box.kind });
    } else {
      end = { x: origin.x + dir.x * f.range, y: origin.y + dir.y * f.range, z: origin.z + dir.z * f.range };
    }
    const hitPlayer = !!body && !hostageHit;
    events.emit('enemy-shot', { enemyId: e.id, origin, dir, end, hitPlayer });
    if (hostageHit) civilians.damage(hostageHit.hostage, f.damage, end, origin);
    else if (hitPlayer) events.emit('player-hit', { enemyId: e.id, damage: f.damage, point: body.point });
  }

  const manager = {
    list,

    spawn({ archetype = 'guard', position, yaw = 0, id, patrolRoute = null }) {
      const def = defs[archetype];
      if (!def) throw new Error(`unknown enemy archetype: ${archetype}`);
      const e = createEnemy({ id: allocateActorId(archetype, id), def, position, yaw, patrolRoute });
      list.push(e);
      syncOrder(e);
      events.emit('enemy-spawned', { enemy: e });
      return e;
    },

    clear() {
      for (const e of list) events.emit('enemy-removed', { enemy: e });
      list.length = 0;
    },

    resetAlert() {
      alertLevel = 'unaware';
      causePosition = undefined;
      lastKnownPlayer = undefined;
    },

    alive: () => list.filter((e) => e.alive),

    // Living enemies as hitscan actors (they carry position / radius / height / id).
    hitTargets: () => list.filter((e) => e.alive),

    update(g, dt) {
      // Prefer the torso when visible and use the leaned head when it is the only target.
      const points = player.alive() ? [player.torso(), player.head()] : [];
      for (const e of list) {
        if (!e.alive) continue;
        const seen = player.alive()
          ? perceiveTarget({ raycast, eye: e.eye(), yaw: e.yaw, vision: e.def.vision, points })
          : null;
        const sightLost = e.playerVisible && !seen;
        e.playerVisible = !!seen;
        if (seen) lastKnownPlayer = { ...seen.point };
        syncOrder(e);
        const wasInvestigating = e.state === 'investigate' || e.state === 'search';
        const investigationPosition = e.heardAt;
        stepEnemy(e, seen, actions, dt);
        if (wasInvestigating && ['idle', 'patrol', 'engage'].includes(e.state)) {
          events.emit('investigation-ended', {
            entity: e.id, foundCause: e.state === 'engage',
            position: { ...(e.state === 'engage' ? e.lastSeen : investigationPosition) },
          });
        }
        if (sightLost) events.emit('player-sight-lost', { entity: e.id, position: { ...e.lastSeen } });
        stepCallin(e, dt);
      }
    },
  };

  // Anything noisy: ask the sound model who hears it, and turn those enemies toward it.
  // (The emitter never hears its own noise; engaged enemies ignore it — see hearSound.)
  events.on('sound', (sound) => {
    const listeners = list.filter((e) => e.alive && e.id !== sound.source);
    for (const { enemyId, position } of hearersOf(sound, listeners)) {
      const e = list.find(guard => guard.id === enemyId);
      if (e.compoundOrder && sound.type !== 'gunshot') continue;
      if (e.compoundOrder?.level === 'alarm') continue;
      if (hearSound(e, position) && sound.type === 'gunshot' && !e.callin && alertLevel !== 'alarm') {
        events.emit('unsuppressed-shot-reacted', { entity: enemyId, position });
        startCallin(e, position);
      }
    }
  });

  // Being shot at: a player round landing within `hearing.impactReactionRadius` of a guard's eye,
  // or an ally it kills dropping in his view, turns him toward where it came from (suppressed or
  // not). A gunshot he could hear has already started his call-in through 'sound'.
  events.on('shot-resolved', ({ origin, hit }) => {
    if (!hit?.point) return;
    const casualty = hit.kind === 'actor' ? list.find(e => e.id === hit.actorId && !e.alive) : null;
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
      events.emit('entity-died', { entity: e.id, kind: 'enemy' });
      events.emit('enemy-died', { enemy: e });
    }
  });

  return manager;
}
