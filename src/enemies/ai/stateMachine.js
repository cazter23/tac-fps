// Enemy behaviour, one tick at a time. PURE LOGIC.
//
//   idle/patrol ──heard──▶ alert (turn to face it) ──▶ investigate (walk there) ──▶ search (look around)
//        ▲                                                                              │
//        └─────────── back to the route (patrol) or standing watch (idle) ◀─────────────┘
//   any non-engaged state ── sees the player for `reactionSeconds` ──▶ engage (face, shoot)
//                                                       ──blind a while──▶ investigate
//
// Seeing the player beats everything else: the enemy stops and turns to face them while the
// reaction delay fills, then opens fire. A guard with a route (`e.route`, looped waypoints)
// patrols it; interruptions resume at the waypoint it was heading to.
import { angleDiff, yawTo } from './perception.js';

// stepEnemy(e, seen, actions, dt)
//   seen    : { point } if the player is visible this tick, else null
//   actions : { fire(e), move(e, dx, dz) -> metres actually moved }  (the manager supplies these)
export function stepEnemy(e, seen, actions, dt) {
  if (!e.alive) return;
  const def = e.def;
  e.fireCooldown = Math.max(0, e.fireCooldown - dt);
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
      const want = yawTo(e.position, target);
      turnToward(e, want, dt);
      if (seen) {
        const facing = Math.abs(angleDiff(e.yaw, want)) <= def.fire.facingTolerance;
        if (facing && e.fireCooldown <= 1e-6) {
          actions.fire(e);
          e.fireCooldown += 60 / def.fire.rpm;
        }
      } else if (e.lostTime > def.loseSightSeconds) {
        e.reaction.reset();
        e.heardAt = { ...e.lastSeen };
        setState(e, 'investigate');
      }
      break;
    }
    case 'alert': {
      const want = yawTo(e.position, e.heardAt);
      turnToward(e, want, dt);
      if (e.stateTime >= def.hearing.alertSeconds && Math.abs(angleDiff(e.yaw, want)) < 0.15) {
        setState(e, 'investigate');
      }
      break;
    }
    case 'investigate': {
      const dx = e.heardAt.x - e.position.x;
      const dz = e.heardAt.z - e.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= def.hearing.arriveRadius || e.stateTime > def.hearing.investigateTimeoutSeconds) {
        beginSearch(e);
        break;
      }
      turnToward(e, yawTo(e.position, e.heardAt), dt);
      const step = Math.min(def.moveSpeed * dt, dist);
      const moved = actions.move(e, (dx / dist) * step, (dz / dist) * step);
      e.stuckTime = moved < step * 0.25 ? e.stuckTime + dt : 0;
      if (e.stuckTime > 1) beginSearch(e);
      break;
    }
    case 'search': {
      const h = def.hearing;
      e.yaw = e.searchYaw + Math.sin((e.stateTime / h.lookSeconds) * Math.PI * 4) * h.lookSweep;
      if (e.stateTime >= h.lookSeconds) setState(e, e.route ? 'patrol' : 'idle');
      break;
    }
    case 'patrol':
      stepPatrol(e, actions, dt);
      break;
    default:
      break;   // idle: stands and watches
  }
}

// A sound reached this enemy. Engaged enemies ignore it; one already walking over just
// updates where to; anyone else stops to face it first.
export function hearSound(e, position) {
  if (!e.alive || e.state === 'engage') return;
  e.heardAt = { x: position.x, y: position.y, z: position.z };
  if (e.state === 'investigate') return;
  setState(e, 'alert');
}

// Walk the route: face the waypoint, walk to it, stand there for its `wait` (facing its `yaw`
// if it has one), then head for the next. A waypoint it can't reach is skipped.
function stepPatrol(e, actions, dt) {
  const p = e.def.patrol;
  const point = e.route[e.routeIndex];
  if (e.patrolWait !== null) {
    if (point.yaw !== undefined) turnToward(e, point.yaw, dt);
    e.patrolWait -= dt;
    if (e.patrolWait <= 0) nextWaypoint(e);
    return;
  }
  const dx = point.x - e.position.x;
  const dz = point.z - e.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= p.arriveRadius) {
    e.patrolWait = point.wait ?? p.waitSeconds;
    if (e.patrolWait <= 0) nextWaypoint(e);
    return;
  }
  const want = yawTo(e.position, point);
  turnToward(e, want, dt);
  if (Math.abs(angleDiff(e.yaw, want)) > p.turnFirstRadians) return;   // turn in place first
  const step = Math.min(p.speed * dt, dist);
  const moved = actions.move(e, (dx / dist) * step, (dz / dist) * step);
  e.stuckTime = moved < step * 0.25 ? e.stuckTime + dt : 0;
  if (e.stuckTime > p.stuckSeconds) nextWaypoint(e);
}

function nextWaypoint(e) {
  e.routeIndex = (e.routeIndex + 1) % e.route.length;
  e.patrolWait = null;
  e.stuckTime = 0;
}

function beginSearch(e) {
  e.searchYaw = e.yaw;
  setState(e, 'search');
}

function setState(e, state) {
  e.state = state;
  e.stateTime = 0;
  e.stuckTime = 0;
}

// Turn toward `want` at the archetype's turn rate (never overshooting).
export function turnToward(e, want, dt) {
  const diff = angleDiff(e.yaw, want);
  const step = e.def.turnRate * dt;
  e.yaw += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
}
