import { feel } from '../config/feel.js';

// MapGraph coordinates are in metres. Room and prop footprints use world X/Z bounds.
// See docs/CONTRACTS.md for the authored format and coordinate conventions.
export function isFootprint(value) {
  return value != null
    && [value.minX, value.minZ, value.maxX, value.maxZ].every(Number.isFinite)
    && value.minX < value.maxX && value.minZ < value.maxZ;
}

export function isPosition(value) {
  return value != null && [value.x, value.y, value.z].every(Number.isFinite);
}

export function containsPoint(bounds, { x, z }) {
  return bounds.minX <= x && x <= bounds.maxX && bounds.minZ <= z && z <= bounds.maxZ;
}


export function roomEdges(room) {
  const { minX, minZ, maxX, maxZ } = room.footprint;
  return [
    { axis: 'x', at: minZ, from: minX, to: maxX, side: 1 },
    { axis: 'x', at: maxZ, from: minX, to: maxX, side: -1 },
    { axis: 'z', at: minX, from: minZ, to: maxZ, side: 1 },
    { axis: 'z', at: maxX, from: minZ, to: maxZ, side: -1 },
  ];
}

export function sharedWall(a, b) {
  if (a.floor !== b.floor) return null;
  for (const edge of roomEdges(a)) {
    for (const other of roomEdges(b)) {
      if (edge.axis !== other.axis || edge.at !== other.at || edge.side === other.side) continue;
      const from = Math.max(edge.from, other.from);
      const to = Math.min(edge.to, other.to);
      if (from < to) return { axis: edge.axis, at: edge.at, from, to };
    }
  }
  return null;
}

export function isTraversable(connection) {
  if (connection.width < 2 * feel.body.radius) return false;
  if (connection.kind === 'stairs') return true;
  const sill = connection.sill ?? 0;
  return connection.top >= sill + feel.body.crouchHeight
    && (sill <= feel.move.stepHeight || (sill >= feel.vault.minHeight && sill <= feel.vault.maxHeight));
}

export function wallPortal(connection, wall, y) {
  const { id, rooms, kind, width, top } = connection;
  return {
    id, rooms: [...rooms], kind, width, axis: wall.axis, at: wall.at,
    from: connection.at - width / 2, to: connection.at + width / 2,
    minY: y + (connection.sill ?? 0), maxY: y + top,
    ...(kind === 'door' && { hinge: connection.hinge }),
  };
}

export function overlaps(a, b) {
  return a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
}
