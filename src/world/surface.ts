// What the ground sounds like underfoot. PURE LOGIC (no DOM/WebGL).
// Explicit material tags win; then a room's category (MapGraph); then the world default.
import { worldBuild } from '../config/worldBuild.ts';
import type { Box, SoundSurface, Vec3, WorldData } from '../types/index.ts';

const SURFACES: readonly SoundSurface[] = ['gravel', 'concrete', 'wood'];

export type SurfaceWorld = Partial<Pick<WorldData, 'topology' | 'staticBoxes' | 'boxes'>>;

function surfaceFromTag(tag: string | undefined, allowBare: boolean): SoundSurface | null {
  if (!tag) return null;
  let name = tag;
  if (tag.startsWith('material:')) name = tag.slice('material:'.length);
  else if (!allowBare) return null;
  return (SURFACES as readonly string[]).includes(name) ? name as SoundSurface : null;
}

// The supporting box under a point: its footprint covers x/z and its top is within a step of y.
function supportingBox(world: SurfaceWorld | undefined, pos: Vec3, slack: number): Box | null {
  const boxes = world?.staticBoxes ?? world?.boxes ?? [];
  let best: Box | null = null;
  let bestDelta = Infinity;
  for (const b of boxes) {
    if (pos.x < b.min.x || pos.x > b.max.x || pos.z < b.min.z || pos.z > b.max.z) continue;
    const delta = Math.abs(b.max.y - pos.y);
    if (delta > slack) continue;
    if (delta < bestDelta || (delta === bestDelta && best !== null && b.max.y > best.max.y)) {
      best = b;
      bestDelta = delta;
    }
  }
  return best;
}

export function surfaceAt(
  world: SurfaceWorld | undefined,
  pos: Vec3,
  slack = worldBuild.floorAtSlack,
): SoundSurface {
  const room = world?.topology ? world.topology.roomAt(pos) : null;
  if (room) {
    for (const tag of room.tags) {
      const surface = surfaceFromTag(tag, true);
      if (surface) return surface;
    }
  }
  const support = supportingBox(world, pos, slack);
  const boxSurface = surfaceFromTag(support?.materialTag, true);
  if (boxSurface) return boxSurface;
  if (room) return room.tags.includes('exterior') ? 'gravel' : 'concrete';
  if (support) {
    if (support.materialTag === 'interior') return 'concrete';
    if (support.materialTag === 'exterior') return 'gravel';
    if (world?.topology && support.roomIds?.length) {
      const rooms = support.roomIds
        .map((id) => world.topology?.roomsById.get(id))
        .filter((candidate): candidate is NonNullable<typeof candidate> => candidate !== undefined);
      if (rooms.length) {
        return rooms.every((candidate) => candidate.tags.includes('exterior')) ? 'gravel' : 'concrete';
      }
    }
  }
  // Outside any MapGraph room is exterior terrain; legacy maps default to concrete.
  return world?.topology ? 'gravel' : 'concrete';
}
