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

export function overlaps(a, b) {
  return a.minX < b.maxX && b.minX < a.maxX && a.minZ < b.maxZ && b.minZ < a.maxZ;
}
