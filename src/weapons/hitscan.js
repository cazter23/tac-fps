// Raycast hitscan: resolves one shot. M1 hits world boxes only; actors join in M2.
import { raycast } from '../world/collision.js';

// Returns { point, normal, distance, kind } or null if nothing within range.
export function castShot(world, origin, dir, range) {
  const hit = raycast(world, origin, dir, range);
  if (!hit) return null;
  return { point: hit.point, normal: hit.normal, distance: hit.t, kind: hit.box.kind };
}
