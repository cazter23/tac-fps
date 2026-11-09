// Raycast hitscan: resolves one shot against the world boxes and any actors (enemies).
// An actor is anything with { id, position (feet), radius, height } — a vertical cylinder.
import { raycast, rayVsCylinder } from '../world/collision.js';

// Returns { point, normal, distance, kind } or null if nothing within range. `kind` is the box
// kind for world hits, or 'actor' (plus `actorId`) when a body is hit before any wall.
export function castShot(world, origin, dir, range, actors = []) {
  const wall = raycast(world, origin, dir, range);
  let best = null;
  for (const a of actors) {
    const hit = rayVsCylinder(
      origin, dir, a.position.x, a.position.z, a.radius, a.position.y, a.position.y + a.height,
      best ? best.t : (wall ? wall.t : range),
    );
    if (hit) best = { ...hit, actor: a };
  }
  if (best) return { point: best.point, normal: best.normal, distance: best.t, kind: 'actor', actorId: best.actor.id };
  if (!wall) return null;
  return { point: wall.point, normal: wall.normal, distance: wall.t, kind: wall.box.kind };
}
