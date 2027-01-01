// Enemy behaviour, one tick at a time. PURE LOGIC.
//
//   idle/patrol ──heard──▶ alert (turn to face it) ──▶ investigate (walk there) ──▶ search (look around)
//        ▲                                                                              │
//        └──── back to the route (patrol), or walk back to the post (return → idle) ◀───┘
//
// Compound orders (compoundDirector: search near a Suspicious cause, hunt or hold at Alarm) reuse
// investigate → search with `e.followingOrder` set; such a guard stays on his order until it is
// withdrawn. He never goes deaf: a sound he hears is his own investigation, and he takes the
// order up again when it is done. `e.post` (where he spawned, and his facing) is where he returns.
//   any non-engaged state ── sees the player for `reactionSeconds` ──▶ engage (face, shoot)
//                                                       ──blind a while──▶ investigate
//
// Seeing the player beats everything else: the enemy stops and turns to face them while the
// reaction delay fills, then opens fire. A guard with a route (`e.route`, looped waypoints)
// patrols it; interruptions resume at the waypoint it was heading to.
import type { CompoundOrder, EnemyRecord, EnemyState, Vec3 } from '../../types/index.ts';
import { angleDiff, yawTo } from './perception.ts';
import { turnToward, walkTo, type GuardLocomotion } from './locomotion.ts';

export { turnToward } from './locomotion.ts';

export interface EnemyActions extends GuardLocomotion {
  fire(e: EnemyRecord, point: Vec3): void;
}

// stepEnemy(e, seen, actions, dt)
//   seen    : { point } if the player is visible this tick, else null
//   actions : { fire(e, point), move(e, dx, dz) -> metres actually moved, path(e, goal, snap) -> waypoints | null,
//               doorAhead(e, dirX, dirZ, wp) -> a shut door on the way to wp | null, openDoor(e, door),
//               sameLevel(e, point) -> is the point on the floor the enemy stands on }  (the manager supplies these)
export function stepEnemy(e: EnemyRecord, seen: { point: Vec3 } | null, actions: EnemyActions, dt: number): void {
  if (!e.alive) return;
  const def = e.def;
  e.fireCooldown = e.fireCooldown > 0 ? e.fireCooldown - dt : 0;
  e.stateTime += dt;

  const reacted = e.reaction.update(!!seen, dt);
  if (seen) {
    e.lastSeen = { ...seen.point };
    e.lostTime = 0;
  } else {
    e.lostTime += dt;
  }

  if (e.state !== 'engage') {
    if (reacted) {
      setState(e, 'engage');
      e.fireCooldown = Math.max(0, e.fireCooldown);
    } else if (seen) {
      turnToward(e, yawTo(e.position, seen.point), dt);   // spotted: freeze and face them
      return;
    }
  }

  switch (e.state) {
    case 'engage': {
      const target = seen ? seen.point : e.lastSeen;
      if (!target) break;
      const want = yawTo(e.position, target);
      turnToward(e, want, dt);
      if (seen) {
        const facing = Math.abs(angleDiff(e.yaw, want)) <= def.fire.facingTolerance;
        if (facing && e.fireCooldown <= 1e-6) {
          actions.fire(e, seen.point);
          e.fireCooldown += 60 / def.fire.rpm;
        }
      } else if (e.lostTime > def.loseSightSeconds) {
        e.reaction.reset();
        e.followingOrder = false;   // his own lead now; the order resumes after
        e.heardAt = { ...target };
        setState(e, 'investigate');
      }
      break;
    }
    case 'alert': {
      if (!e.heardAt) break;
      const want = yawTo(e.position, e.heardAt);
      turnToward(e, want, dt);
      if (e.stateTime >= def.hearing.alertSeconds && Math.abs(angleDiff(e.yaw, want)) < def.hearing.alertFacingTolerance) {
        setState(e, 'investigate');
      }
      break;
    }
    case 'investigate': {
      if (e.stateTime > def.hearing.investigateTimeoutSeconds) {
        beginSearch(e);
        break;
      }
      if (!e.heardAt) {
        beginSearch(e);
        break;
      }
      const order = e.followingOrder ? e.compoundOrder : null;
      const result = walkTo(e, e.heardAt, {
        speed: def.moveSpeed * (order?.speedScale ?? 1),
        arrive: order ? def.nav.waypointRadius * 2 : def.hearing.arriveRadius,   // an order's spot is exact (spread out)
        snap: order ? def.nav.patrolSnap : def.nav.investigateSnap,
      }, actions, dt);
      if (result !== 'moving') beginSearch(e);   // got there, or there is no way there
      break;
    }
    case 'search': {
      const h = def.hearing;
      const want = e.searchYaw + Math.sin((e.stateTime / h.lookSeconds) * 2 * Math.PI * h.lookSweeps) * h.lookSweep;
      turnToward(e, want, dt);
      if (e.stateTime >= h.lookSeconds && !e.followingOrder) resumeDuty(e);   // on an order: keep watching there
      break;
    }
    case 'return': {
      const result = walkTo(e, e.post, { speed: def.patrol.speed, arrive: def.nav.waypointRadius * 2, snap: def.nav.patrolSnap }, actions, dt);
      if (result === 'moving') break;
      turnToward(e, e.post.yaw, dt);
      if (Math.abs(angleDiff(e.yaw, e.post.yaw)) < 1e-6) setState(e, 'idle');
      break;
    }
    case 'patrol':
      stepPatrol(e, actions, dt);
      break;
    default:
      break;   // idle: stands and watches
  }
}

// The compound gives (or, with null, withdraws) an order: { level, kind, position, speedScale }.
// A guard on his own investigation finishes it first (resumeDuty picks the order up), except
// that an Alarm order overrides it. An engaged guard keeps fighting and takes it up afterwards.
export function setCompoundOrder(e: EnemyRecord, order: CompoundOrder | null): void {
  const wasFollowing = e.followingOrder;
  const raisesAlarm = order?.level === 'alarm' && e.compoundOrder?.level !== 'alarm';
  e.compoundOrder = order;
  if (!order) e.followingOrder = false;
  if (e.state === 'engage' || e.state === 'dead') return;
  const ownInvestigation = !wasFollowing && ['alert', 'investigate', 'search'].includes(e.state);
  if (wasFollowing || raisesAlarm || !ownInvestigation) resumeDuty(e);
}

// Back to what he was doing before his own investigation: his order if he has one, else his
// route, else his post.
function resumeDuty(e: EnemyRecord): void {
  e.followingOrder = !!e.compoundOrder;
  if (e.followingOrder && e.compoundOrder) {
    e.heardAt = { ...e.compoundOrder.position };
    setState(e, 'investigate');
  } else {
    setState(e, e.route ? 'patrol' : 'return');
  }
}

// A sound reached this enemy. Engaged enemies ignore it. One already turning toward a sound
// just updates where it came from (without restarting the turn, so steady gunfire can't pin
// him in place); one already walking over on his own updates where to; anyone else, including
// a guard on a compound order, stops to face it first.
export function hearSound(e: EnemyRecord, position: Vec3): boolean {
  if (!e.alive || e.state === 'engage') return false;
  e.heardAt = { x: position.x, y: position.y, z: position.z };
  if (e.state === 'alert') return true;
  const wasFollowing = e.followingOrder;
  e.followingOrder = false;
  if (wasFollowing || e.state !== 'investigate') setState(e, 'alert');
  return true;
}

// Walk the route: face the waypoint, walk to it, stand there for its `wait` (facing its `yaw`
// if it has one), then head for the next. A waypoint it can't reach is skipped.
function stepPatrol(e: EnemyRecord, actions: EnemyActions, dt: number): void {
  if (!e.route) return;
  const p = e.def.patrol;
  const point = e.route[e.routeIndex];
  if (e.patrolWait !== null) {
    if (point.yaw !== undefined) turnToward(e, point.yaw, dt);
    e.patrolWait -= dt;
    if (e.patrolWait <= 0) nextWaypoint(e);
    return;
  }
  const result = walkTo(e, point, { speed: p.speed, arrive: p.arriveRadius, snap: e.def.nav.patrolSnap, turnFirst: p.turnFirstRadians }, actions, dt);
  if (result === 'arrived') {
    e.patrolWait = point.wait ?? p.waitSeconds;
    if (e.patrolWait <= 0) nextWaypoint(e);
  } else if (result === 'blocked') {
    nextWaypoint(e);
  }
}

function nextWaypoint(e: EnemyRecord): void {
  if (!e.route) return;
  e.routeIndex = (e.routeIndex + 1) % e.route.length;
  e.patrolWait = null;
  e.stuckTime = 0;
  e.path = null;
  e.pathGoal = null;
  e.repaths = 0;
}

function beginSearch(e: EnemyRecord): void {
  e.searchYaw = e.yaw;
  setState(e, 'search');
}

function setState(e: EnemyRecord, state: EnemyState): void {
  e.state = state;
  e.stateTime = 0;
  e.stuckTime = 0;
  e.doorWait = 0;
  e.path = null;
  e.pathGoal = null;
  e.repaths = 0;
}
