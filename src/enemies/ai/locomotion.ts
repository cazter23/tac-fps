// Ground movement and door-aware route following for guards and escorted civilians.
import type { DoorRecord, DoorSystem, EnemyRecord, NavGrid, NavWaypoint, Vec3, XZ } from '../../types/index.ts';
import { circleOverlapsBox, groundFollow, pushOut, type CollisionWorld } from '../../world/collision.ts';
import { angleDiff, yawTo } from './perception.ts';

interface GroundBody {
  position: Vec3;
  radius: number;
  height: number;
}

export function nextPathWaypoint<T extends XZ>(
  path: T[],
  position: XZ,
  radius: number,
  sameLevel: (point: T) => boolean = () => true,
): T | undefined {
  while (path.length && Math.hypot(path[0].x - position.x, path[0].z - position.z) <= radius && sameLevel(path[0])) {
    path.shift();
  }
  return path[0];
}

function doorOnLevel(body: GroundBody, door: DoorRecord): boolean {
  return door.box.min.y < body.position.y + body.height && door.box.max.y > body.position.y;
}

function blockingDoor(doors: DoorSystem | null, body: GroundBody, blocks: (door: DoorRecord) => boolean): DoorRecord | null {
  return doors?.list.find(door => doorOnLevel(body, door) && !doors.isPassable(door) && blocks(door)) ?? null;
}

function doorSide(point: XZ, door: DoorRecord, axis: XZ): number {
  return (point.x - door.x) * axis.x + (point.z - door.z) * axis.z;
}

export function nearDoorway(doors: DoorSystem, body: GroundBody, clearance: number): boolean {
  return doors.list.some(door => doorOnLevel(body, door) && circleOverlapsBox(body.position.x, body.position.z, clearance, door.box));
}

export function doorBlocksStep(
  doors: DoorSystem,
  body: GroundBody,
  next: XZ,
  step: number,
  approachFraction: number,
): boolean {
  // Leave room for a leaf opened from the other side, including while it swings toward the escort.
  return !!blockingDoor(doors, body, door => {
    const across = doorSide(body.position, door, door.normal);
    const ahead = doorSide(next, door, door.normal);
    const along = doorSide(next, door, door.along);
    const closing = Math.abs(across) - Math.abs(ahead) > step * approachFraction;
    return Math.abs(along) <= door.width / 2 + body.radius
      && (closing || across * ahead <= 0)
      && Math.hypot(next.x - door.hinge.x, next.z - door.hinge.z) < door.width + door.thickness / 2 + body.radius;
  });
}

export function moveOnGround(
  world: CollisionWorld, body: GroundBody, dx: number, dz: number, stepHeight: number,
): number {
  const { position, radius, height } = body;
  const { x, z } = position;
  position.x += dx;
  position.z += dz;
  pushOut(world, position, radius, position.y + stepHeight, position.y + height);
  groundFollow(world, position, radius, stepHeight);
  return Math.hypot(position.x - x, position.z - z);
}

export interface GuardLocomotion {
  move(e: EnemyRecord, dx: number, dz: number): number;
  path?(e: EnemyRecord, goal: { x: number; y?: number; z: number }, snap: number): (XZ | NavWaypoint)[] | null;
  doorAhead?(e: EnemyRecord, dirX: number, dirZ: number, wp: XZ | NavWaypoint): DoorRecord | null;
  openDoor(e: EnemyRecord, door: DoorRecord): void;
  sameLevel?(e: EnemyRecord, point: { x: number; y?: number; z: number }): boolean;
}

export function createGuardLocomotion(
  world: CollisionWorld, nav: NavGrid | null, doors: DoorSystem | null,
): GuardLocomotion {
  return {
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
      const { doorLookahead, doorProbeRadius, doorNearRadius } = e.def.nav;
      return blockingDoor(doors, e, d => {
        if (wp) {
          const across = doorSide(e.position, d, d.normal);
          const beyond = doorSide(wp, d, d.normal);
          if (across * beyond > 0 && Math.abs(beyond) > e.radius) return false;
        }
        return circleOverlapsBox(e.position.x + dirX * doorLookahead, e.position.z + dirZ * doorLookahead, doorProbeRadius, d.box)
          || circleOverlapsBox(e.position.x, e.position.z, doorNearRadius, d.box);
      });
    },
    // Open it (no-op if it is already opening); it swings away from the guard.
    openDoor: (e: EnemyRecord, door: DoorRecord) => doors?.open(door, { by: e.id, from: e.position }),
    move: (e, dx, dz) => moveOnGround(world, e, dx, dz, e.def.body.stepHeight),
  };
}

interface WalkOptions {
  speed: number;
  arrive: number;
  snap: number;
  turnFirst?: number;
}

function repathOrBlock(e: EnemyRecord): 'moving' | 'blocked' {
  e.stuckTime = 0;
  e.doorWait = 0;
  e.path = null;                       // re-route from where we are
  e.pathGoal = null;
  e.repaths += 1;
  return e.repaths > e.def.nav.maxRepaths ? 'blocked' : 'moving';
}

// Walk toward `goal` along a route from actions.path (straight there if the manager has no
// navigation). Returns 'arrived' (close enough, or the route ran out at the nearest reachable
// spot), 'moving', or 'blocked' (no way there, or stuck after re-routing a few times).
//   opts: speed (m/s), arrive (metres), snap (how near counts as there), turnFirst (radians off
//   the heading beyond which it turns on the spot before walking)
export function walkTo(
  e: EnemyRecord,
  goal: { x: number; y?: number; z: number },
  opts: WalkOptions,
  actions: GuardLocomotion,
  dt: number,
): 'arrived' | 'moving' | 'blocked' {
  const nav = e.def.nav;
  const level = (point: { x: number; y?: number; z: number }) => actions.sameLevel?.(e, point) ?? true;
  if (Math.hypot(goal.x - e.position.x, goal.z - e.position.z) <= opts.arrive && level(goal)) {
    e.path = null;
    return 'arrived';
  }
  if (!e.path || !e.pathGoal || Math.hypot(e.pathGoal.x - goal.x, (e.pathGoal.y ?? 0) - (goal.y ?? 0), e.pathGoal.z - goal.z) > nav.goalShift) {
    e.path = actions.path ? actions.path(e, goal, opts.snap) : [{ x: goal.x, z: goal.z }];
    e.pathGoal = { x: goal.x, y: goal.y, z: goal.z };
    if (!e.path) return 'blocked';
  }
  const wp = nextPathWaypoint(e.path, e.position, nav.waypointRadius, level);
  if (!wp) return 'arrived';
  const want = yawTo(e.position, wp);
  turnToward(e, want, dt);
  if (Math.abs(angleDiff(e.yaw, want)) > (opts.turnFirst ?? Math.PI)) return 'moving';
  const dx = wp.x - e.position.x;
  const dz = wp.z - e.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist <= 1e-6) {
    e.doorWait = 0;
    e.stuckTime += dt;
    return e.stuckTime > nav.stuckSeconds ? repathOrBlock(e) : 'moving';
  }
  // A shut door in the way: stop, wait a beat, open it, and go on once it has swung clear.
  const door = actions.doorAhead?.(e, dx / dist, dz / dist, wp);
  if (door) {
    e.doorWait += dt;
    e.stuckTime = 0;
    if (e.doorWait >= nav.doorPauseSeconds) actions.openDoor(e, door);   // no-op while it is already opening
    if (e.doorWait >= nav.doorBlockedSeconds) return repathOrBlock(e);
    return 'moving';
  }
  e.doorWait = 0;
  const step = Math.min(opts.speed * dt, dist);
  const moved = actions.move(e, (dx / dist) * step, (dz / dist) * step);
  e.stuckTime = moved < step * nav.minProgressFraction ? e.stuckTime + dt : 0;
  if (e.stuckTime > nav.stuckSeconds) return repathOrBlock(e);
  return 'moving';
}

// Turn toward `want` at the archetype's turn rate (never overshooting).
export function turnToward(e: EnemyRecord, want: number, dt: number): void {
  const diff = angleDiff(e.yaw, want);
  const step = e.def.turnRate * dt;
  e.yaw += Math.abs(diff) <= step ? diff : Math.sign(diff) * step;
}
