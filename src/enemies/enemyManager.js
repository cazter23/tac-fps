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
import { pushOut, circleOverlapsBox } from '../world/collision.js';

export function createEnemyManager({ world, events, rng, defs, player, civilians, allocateActorId, mission, nav = null, doors = null }) {
  const list = [];
  let alertLevel = 'unaware';
  let suspiciousPosition;
  let lastKnownPlayer;
  let elapsed = 0;
  let assignedHunt;
  let assignedObjective;
  let ordersDirty = true;
  let interruptedCallFor;
  const tuning = defs.compoundResponse;
  const objective = mission?.objectives?.find(o => !o.optional && o.target !== 'player' && o.type !== 'extract');
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

  function recordSighting(position) {
    lastKnownPlayer = { position: { ...position }, expires: elapsed + tuning.lastKnownSeconds };
  }

  function objectivePosition() {
    const actors = [...civilians.list, ...list];
    return actors.find(actor => actor.id === objective?.target && actor.alive)?.position
      ?? mission?.itemSpawns?.find(item => item.id === objective?.target)?.position
      ?? actors.find(actor => actor.id === objective?.target)?.post
      ?? civilians.list.find(c => c.role === 'hostage')?.position;
  }

  function assignGroup(guards, center, kind, claimed) {
    const samples = Math.max(tuning.spreadSamples, guards.length);
    for (const [index, e] of guards.entries()) {
      let goal = e.position;
      if (center) {
        const start = Math.floor(index * samples / guards.length);
        const radius = Math.max(tuning.searchSpacing, guards.length * tuning.searchSpacing / (2 * Math.PI));
        for (let slot = 0; slot < samples * tuning.spreadRings; slot++) {
          const angle = (start + slot) * 2 * Math.PI / samples;
          const spread = radius + Math.floor(slot / samples) * tuning.searchSpacing;
          const candidate = {
            x: center.x + spread * Math.cos(angle), y: center.y, z: center.z + spread * Math.sin(angle),
          };
          if (claimed.some(point => distance(point, candidate) < tuning.searchSpacing)) continue;
          if (nav && (!nav.isFree(candidate.x, candidate.z, candidate.y)
            || !nav.findPath(e.position, candidate, { snap: e.def.nav.patrolSnap, openDoors: !!doors }))) continue;
          goal = candidate;
          break;
        }
      }
      claimed.push(goal);
      const prior = e.compoundOrder;
      if (prior?.level === alertLevel && prior.kind === kind
        && distance(prior.position, goal) < tuning.retargetDistance) continue;
      setCompoundOrder(e, {
        level: alertLevel, kind, position: { ...goal },
        speedScale: alertLevel === 'alarm' ? e.def.compoundAlert.alarmSpeedScale : e.def.compoundAlert.suspiciousSpeedScale,
      });
    }
  }

  function assignSuspicious() {
    const responding = list.filter(e => e.alive && suspiciousPosition
      && distance(e.position, suspiciousPosition) <= tuning.suspiciousRadius);
    for (const e of list) {
      if (e.alive && e.compoundOrder && !responding.includes(e)) setCompoundOrder(e, null);
    }
    assignGroup(responding, suspiciousPosition, 'search', []);
  }

  function assignAlarm() {
    const objectivePoint = objectivePosition();
    const hunt = lastKnownPlayer?.position ?? objectivePoint;
    const moved = (before, after) => before && after
      ? distance(before, after) >= tuning.retargetDistance : !!before !== !!after;
    if (!ordersDirty && !moved(assignedHunt, hunt) && !moved(assignedObjective, objectivePoint)) return;
    ordersDirty = false;
    assignedHunt = hunt && { ...hunt };
    assignedObjective = objectivePoint && { ...objectivePoint };
    const alive = list.filter(e => e.alive);
    const regulars = alive.filter(e => !e.reinforcement);
    if (hunt) regulars.sort((a, b) => distance(a.position, hunt) - distance(b.position, hunt));
    const hunters = regulars.slice(0, tuning.alarmResponders).concat(alive.filter(e => e.reinforcement));
    const claimed = [];
    assignGroup(hunters, hunt, 'hunt', claimed);
    assignGroup(regulars.slice(tuning.alarmResponders), objectivePoint, 'hold', claimed);
  }

  function interruptCall(e) {
    if (!e.callin) return;
    e.callin = null;
    events.emit('callin-interrupted', { entity: e.id });
  }

  events.on('alert-changed', ({ level, position }) => {
    alertLevel = level;
    suspiciousPosition = level === 'suspicious' ? position : undefined;
    for (const e of list) {
      e.compoundAlerted = level !== 'unaware';
      if (level === 'alarm') interruptCall(e);
      if (level === 'unaware' && e.compoundOrder) setCompoundOrder(e, null);
    }
    if (level === 'suspicious') assignSuspicious();
    if (level === 'alarm') {
      if (position && !lastKnownPlayer) recordSighting(position);
      ordersDirty = true;
      assignAlarm();
    }
  });
  events.on('alert-cause-updated', ({ position }) => {
    suspiciousPosition = position;
    assignSuspicious();
  });

  const raycast = (origin, dir, maxDist) => raycastWorld(world, origin, dir, maxDist);

  const actions = {
    fire: shoot,
    // A route (waypoints) from where the enemy stands to `goal`, or null if there is none.
    path: (e, goal, snap) => (nav ? nav.findPath(e.position, goal, { snap, openDoors: !!doors }) : [{ x: goal.x, z: goal.z }]),
    // A door not yet open enough to walk through, close ahead along (dirX, dirZ).
    doorAhead(e, dirX, dirZ) {
      if (!doors) return null;
      const { doorLookahead, doorProbeRadius, doorNearRadius } = e.def.nav;
      for (const d of doors.list) {
        if (doors.isPassable(d)) continue;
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
    let civilianHit;
    for (const civilian of civilians.list) {
      if (!civilian.alive) continue;
      const { x, y, z } = civilian.position;
      const limit = civilianHit?.hit.t ?? body?.t ?? wall?.t ?? f.range;
      const hit = rayVsCylinder(origin, dir, x, z, civilian.radius, y, y + civilian.height, limit);
      if (hit) civilianHit = { civilian, hit };
    }

    let end;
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
    else if (hitPlayer) events.emit('player-hit', { enemyId: e.id, damage: f.damage, point: body.point });
  }

  const manager = {
    list,

    spawn({ archetype = 'guard', position, yaw = 0, id, patrolRoute = null }, { reinforcement = false } = {}) {
      const def = defs[archetype];
      if (!def) throw new Error(`unknown enemy archetype: ${archetype}`);
      const e = createEnemy({ id: allocateActorId(archetype, id), def, position, yaw, patrolRoute });
      e.reinforcement = reinforcement;
      e.compoundAlerted = alertLevel !== 'unaware';
      list.push(e);
      if (alertLevel === 'suspicious') assignSuspicious();
      if (alertLevel === 'alarm') {
        ordersDirty = true;
        assignAlarm();
      }
      events.emit('enemy-spawned', { enemy: e });
      return e;
    },

    clear() {
      for (const e of list) events.emit('enemy-removed', { enemy: e });
      list.length = 0;
      ordersDirty = true;
    },

    resetAlert() {
      alertLevel = 'unaware';
      suspiciousPosition = undefined;
      lastKnownPlayer = undefined;
      elapsed = 0;
      assignedHunt = undefined;
      assignedObjective = undefined;
      ordersDirty = true;
      interruptedCallFor = undefined;
    },

    alive: () => list.filter((e) => e.alive),

    // Living enemies as hitscan actors (they carry position / radius / height / id).
    hitTargets: () => list.filter((e) => e.alive),

    update(g, dt) {
      elapsed += dt;
      if (lastKnownPlayer?.expires <= elapsed + 1e-9) lastKnownPlayer = undefined;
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
        const investigationPosition = e.heardAt;
        const followingOrder = e.followingOrder;
        stepEnemy(e, seen, actions, dt);
        if (wasInvestigating && (e.state === 'engage' || (!followingOrder
          && (e.followingOrder || ['idle', 'patrol', 'return'].includes(e.state))))) {
          events.emit('investigation-ended', {
            entity: e.id, foundCause: e.state === 'engage',
            position: { ...(e.state === 'engage' ? e.lastSeen : investigationPosition) },
          });
        }
        if (sightLost) events.emit('player-sight-lost', { entity: e.id, position: { ...e.lastSeen } });
        if (e.callin) {
          e.callin.secondsLeft -= dt;
          if (e.callin.secondsLeft <= 1e-9) {
            const { position } = e.callin;
            e.callin = null;
            events.emit('callin-completed', { entity: e.id, position });
          }
        }
      }
      if (alertLevel === 'alarm') assignAlarm();
    },
  };

  // Anything noisy: ask the sound model who hears it, and turn those enemies toward it.
  // (The emitter never hears its own noise; engaged enemies ignore it — see hearSound.)
  events.on('sound', (sound) => {
    const listeners = list.filter((e) => e.alive && e.id !== sound.source);
    const hearers = hearersOf(sound, listeners);
    if (alertLevel === 'alarm' && sound.source === 'player' && sound.type === 'gunshot' && hearers.length) {
      recordSighting(sound.position);
    }
    for (const { enemyId, position } of hearers) {
      const e = list.find(guard => guard.id === enemyId);
      hearSound(e, position, sound.type === 'gunshot' && e.state !== 'alert');
      const interruptedByThisShot = sound.hitActorId === enemyId && interruptedCallFor === enemyId;
      if (sound.type === 'gunshot' && alertLevel !== 'alarm' && !interruptedByThisShot && !e.callin) {
        e.callin = { secondsLeft: e.def.hearing.callinSeconds, position: { ...position } };
        events.emit('unsuppressed-shot-reacted', { entity: enemyId, position });
        events.emit('callin-started', { entity: enemyId });
      }
    }
  });

  events.on('shot-resolved', ({ origin, hit }) => {
    if (!hit) return;
    const casualty = list.find(e => e.id === hit.actorId && !e.alive);
    for (const e of list) {
      if (!e.alive) continue;
      const eye = e.eye();
      const nearImpact = Math.hypot(hit.point.x - eye.x, hit.point.y - eye.y, hit.point.z - eye.z)
        <= e.def.hearing.impactReactionRadius;
      const witnessed = casualty && perceiveTarget({ raycast, eye, yaw: e.yaw, vision: e.def.vision, points: [hit.point] });
      if (nearImpact || witnessed) hearSound(e, origin, true);
    }
  });

  // A player bullet found an enemy.
  events.on('actor-hit', ({ actorId, damage }) => {
    const e = list.find((x) => x.id === actorId);
    if (!e?.alive) return;
    interruptedCallFor = damage > 0 && e.callin ? e.id : undefined;
    if (interruptedCallFor) interruptCall(e);
    if (e.takeDamage(damage)) {
      ordersDirty = true;
      events.emit('entity-died', { entity: e.id, kind: 'enemy' });
      events.emit('enemy-died', { enemy: e });
    }
  });

  return manager;
}
