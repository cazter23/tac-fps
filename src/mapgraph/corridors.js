import { mapGraph } from '../config/mapGraph.js';

// Follow straight continuations through the centerline of aligned corridors.
// Open side passages interrupt the run at their center along the corridor.
export function longCorridors(rooms, portals) {
  const corridors = new Map();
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

  const warnings = [];
  for (const start of corridors.values()) {
    const [before] = start.before;
    if (start.before.size === 1 && before.after.size === 1) continue;
    let from = start.start;
    let ids = [];
    const check = to => {
      if (to - from > mapGraph.maxStraightCorridor) {
        warnings.push(`Corridor "${ids.join(' → ')}" runs straight for ${to - from} m (limit ${mapGraph.maxStraightCorridor} m)`);
      }
      from = to;
    };
    let corridor = start;
    while (corridor) {
      ids.push(corridor.id);
      for (const cut of corridor.cuts.sort((a, b) => a - b)) {
        check(cut);
        ids = [corridor.id];
      }
      const [next] = corridor.after;
      if (corridor.after.size !== 1 || next.before.size !== 1) {
        check(corridor.end);
        break;
      }
      corridor = next;
    }
  }
  return warnings;
}
