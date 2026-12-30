import { mapGraph } from '../config/mapGraph.ts';
import type { Axis, MapGraphRoom } from '../types/index.ts';

export type CorridorPortal =
  | {
      kind: 'door' | 'opening' | 'window';
      rooms: [string, string];
      axis: Axis;
      at: number;
      from: number;
      to: number;
    }
  | { kind: 'stairs'; rooms: [string, string] };

interface Corridor {
  id: string;
  axis: Axis;
  start: number;
  end: number;
  center: number;
  cuts: number[];
  before: Set<Corridor>;
  after: Set<Corridor>;
}

// Follow straight continuations through the centerline of aligned corridors.
// Open side passages interrupt the run at their center along the corridor.
export function longCorridors(rooms: Map<string, MapGraphRoom>, portals: CorridorPortal[]): string[] {
  const corridors = new Map<string, Corridor>();
  for (const room of rooms.values()) {
    if (!room.tags.includes('corridor')) continue;
    const { minX, minZ, maxX, maxZ } = room.footprint;
    const alongX = maxX - minX >= maxZ - minZ;
    const start = alongX ? minX : minZ;
    const end = alongX ? maxX : maxZ;
    corridors.set(room.id, {
      id: room.id, axis: alongX ? 'x' : 'z', start, end,
      center: alongX ? (minZ + maxZ) / 2 : (minX + maxX) / 2,
      cuts: [], before: new Set(), after: new Set(),
    });
  }

  for (const portal of portals) {
    if (portal.kind !== 'door' && portal.kind !== 'opening') continue;
    for (const [id, otherId] of [portal.rooms, [...portal.rooms].reverse()]) {
      const corridor = corridors.get(id);
      if (!corridor) continue;
      if (portal.axis === corridor.axis) {
        if (portal.kind === 'opening') corridor.cuts.push((portal.from + portal.to) / 2);
        continue;
      }
      const other = corridors.get(otherId);
      if (other?.axis !== corridor.axis || other.center !== corridor.center
          || portal.from > corridor.center || portal.to < corridor.center) continue;
      if (portal.at === corridor.start) corridor.before.add(other);
      if (portal.at === corridor.end) corridor.after.add(other);
    }
  }

  const warnings: string[] = [];
  for (const start of corridors.values()) {
    const [before] = start.before;
    if (start.before.size === 1 && before!.after.size === 1) continue;
    let from = start.start;
    let ids: string[] = [];
    const check = (to: number): void => {
      if (to - from > mapGraph.maxStraightCorridor) {
        warnings.push(`Corridor "${ids.join(' → ')}" runs straight for ${to - from} m (limit ${mapGraph.maxStraightCorridor} m)`);
      }
      from = to;
    };
    let corridor: Corridor | undefined = start;
    while (corridor) {
      ids.push(corridor.id);
      for (const cut of corridor.cuts.sort((a, b) => a - b)) {
        check(cut);
        ids = [corridor.id];
      }
      const [next] = corridor.after as Set<Corridor>;
      if (corridor.after.size !== 1 || next!.before.size !== 1) {
        check(corridor.end);
        break;
      }
      corridor = next;
    }
  }
  return warnings;
}
