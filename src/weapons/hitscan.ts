// Raycast hitscan: resolves one shot against the world boxes and any actors (enemies).
import type { ActorShotHit, Vec3, WorldShotHit } from '../types/common.ts';
import type { ActorHitVolume } from '../types/enemies.ts';
import type { WorldData } from '../types/world.ts';
import { raycast, rayVsCylinder, type CylinderRayHit } from '../world/collision.ts';

type CylinderTarget = { position: Vec3; radius: number; height: number }
  | { hitVolumes(): readonly ActorHitVolume[] };

export type HitscanActor = { id: string } & CylinderTarget;

function volumesOf(target: CylinderTarget): readonly ActorHitVolume[] {
  if ('hitVolumes' in target) return target.hitVolumes();
  const { x, y, z } = target.position;
  return [{ x, z, r: target.radius, y0: y, y1: y + target.height }];
}

// Later volumes and targets win exact ties, including a hit at the supplied limit.
export function castCylinderTargets<T extends CylinderTarget>(
  origin: Vec3,
  dir: Vec3,
  limit: number,
  targets: readonly T[],
): { target: T; hit: CylinderRayHit } | null {
  let best: { target: T; hit: CylinderRayHit } | null = null;
  for (const target of targets) {
    for (const { x, z, r, y0, y1 } of volumesOf(target)) {
      const hit = rayVsCylinder(origin, dir, x, z, r, y0, y1, best?.hit.t ?? limit);
      if (hit) best = { target, hit };
    }
  }
  return best;
}

export interface HitscanActorHit extends ActorShotHit {
  normal: Vec3;
}

export type HitscanResult = HitscanActorHit | WorldShotHit;

// Returns { point, normal, distance, kind } or null if nothing within range. `kind` is the box
// kind for world hits, or 'actor' (plus `actorId`) when a body is hit before any wall.
export function castShot(
  world: Pick<WorldData, 'boxes'>,
  origin: Vec3,
  dir: Vec3,
  range: number,
  actors: readonly HitscanActor[] = [],
): HitscanResult | null {
  const wall = raycast(world, origin, dir, range);
  const best = castCylinderTargets(origin, dir, wall?.t ?? range, actors);
  if (best) {
    const { hit, target } = best;
    return { point: hit.point, normal: hit.normal, distance: hit.t, kind: 'actor', actorId: target.id };
  }
  if (!wall) return null;
  return { point: wall.point, normal: wall.normal, distance: wall.t, kind: wall.box.kind };
}
