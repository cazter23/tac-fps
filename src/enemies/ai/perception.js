// What an enemy can see: vision cone + line of sight, and the reaction delay between
// spotting the player and opening fire. PURE LOGIC — the raycast is passed in (a function
// `raycast(origin, dir, maxDist) -> { t } | null`), so tests can fake the world.
// Hearing lives in sound/soundModel.js and is wired up by enemyManager.js.

const TAU = Math.PI * 2;

// Signed shortest turn from angle a to angle b, in [-π, π].
export function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  else if (d < -Math.PI) d += TAU;
  return d;
}

// The yaw that faces `to` from `from` (yaw 0 faces −Z; ARCHITECTURE.md → Coordinates).
export const yawTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

// Is `target` inside the vision cone? Horizontal angle within ±fov/2 of `yaw`, and within
// `range` metres. Walls are not considered here (that's hasLineOfSight).
export function inCone(from, yaw, target, { fovDegrees, range }) {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const dz = target.z - from.z;
  if (Math.hypot(dx, dy, dz) > range) return false;
  if (Math.hypot(dx, dz) < 1e-6) return true;      // directly above/below: close enough
  return Math.abs(angleDiff(yaw, yawTo(from, target))) <= (fovDegrees * Math.PI) / 360;
}

// Nothing solid between `from` and `to`? `raycast(origin, dir, maxDist)` returns { t } of the
// nearest blocker or null.
export function hasLineOfSight(raycast, from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-6) return true;
  const hit = raycast(from, { x: dx / dist, y: dy / dist, z: dz / dist }, dist);
  return !(hit && hit.t < dist - 0.02);
}

// Can this eye see any of the target's points (head, torso, …)? Returns { point } for the
// first visible one, else null. Several points mean a player leaning round a corner is
// seen as soon as any part of them is exposed.
export function perceiveTarget({ raycast, eye, yaw, vision, points }) {
  for (const point of points) {
    if (inCone(eye, yaw, point, vision) && hasLineOfSight(raycast, eye, point)) return { point };
  }
  return null;
}

// The reaction delay. Feed it every tick: `update(seen, dt)` returns true once the target
// has been continuously (give or take `forgetSeconds`) in view for `delaySeconds`.
export function createReactionTimer(delaySeconds, forgetSeconds = 0) {
  let elapsed = 0;
  let unseen = 0;
  return {
    update(seen, dt) {
      if (seen) {
        elapsed += dt;
        unseen = 0;
      } else if (elapsed > 0) {
        unseen += dt;
        if (unseen > forgetSeconds) { elapsed = 0; unseen = 0; }
      }
      return elapsed > 0 && elapsed >= delaySeconds - 1e-9;
    },
    progress: () => (delaySeconds > 0 ? Math.min(1, elapsed / delaySeconds) : 1),
    started: () => elapsed > 0,
    reset() { elapsed = 0; unseen = 0; },
  };
}
