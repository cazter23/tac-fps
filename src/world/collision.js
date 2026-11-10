// Collision and ray queries against the world's axis-aligned boxes. No physics engine.
// The player body is a vertical cylinder: a circle (radius r) in XZ plus a y range.
// Pure logic; positions are plain {x,y,z}.

const EPS = 1e-4;

// Ray vs one box (slab method). Returns { t, normal } for the entry point, or null.
// A ray starting inside the box does not hit it.
export function rayVsBox(o, d, b, maxT = Infinity) {
  let tNear = -Infinity;
  let tFar = Infinity;
  let nAxis = null;
  let nSign = 0;
  for (const axis of ['x', 'y', 'z']) {
    const lo = b.min[axis];
    const hi = b.max[axis];
    if (Math.abs(d[axis]) < 1e-12) {
      if (o[axis] < lo || o[axis] > hi) return null;
      continue;
    }
    let t0 = (lo - o[axis]) / d[axis];
    let t1 = (hi - o[axis]) / d[axis];
    let sign = -1;                       // entering through the min face → normal points −axis
    if (t0 > t1) { [t0, t1] = [t1, t0]; sign = 1; }
    if (t0 > tNear) { tNear = t0; nAxis = axis; nSign = sign; }
    if (t1 < tFar) tFar = t1;
    if (tNear > tFar) return null;
  }
  if (tNear < 0 || tNear > maxT || nAxis === null) return null;
  const normal = { x: 0, y: 0, z: 0 };
  normal[nAxis] = nSign;
  return { t: tNear, tFar, normal };
}

// Nearest box hit along a ray. `dir` must be normalised.
export function raycast(world, origin, dir, maxDist = Infinity) {
  let best = null;
  for (const b of world.boxes) {
    const hit = rayVsBox(origin, dir, b, best ? best.t : maxDist);
    if (hit && (!best || hit.t < best.t)) best = { ...hit, box: b };
  }
  if (!best) return null;
  best.point = { x: origin.x + dir.x * best.t, y: origin.y + dir.y * best.t, z: origin.z + dir.z * best.t };
  return best;
}

// Does a circle in XZ overlap a box's footprint (strictly, so touching doesn't count)?
export function circleOverlapsBox(x, z, r, b) {
  const cx = Math.min(Math.max(x, b.min.x), b.max.x);
  const cz = Math.min(Math.max(z, b.min.z), b.max.z);
  const dx = x - cx;
  const dz = z - cz;
  return dx * dx + dz * dz < (r - EPS) * (r - EPS);
}

// Highest box top under the circle that is at or below maxY (what you'd stand on).
export function supportHeight(world, x, z, r, maxY) {
  let best = -Infinity;
  for (const b of world.boxes) {
    if (b.max.y <= maxY + EPS && b.max.y > best && circleOverlapsBox(x, z, r, b)) best = b.max.y;
  }
  return best;
}

// Keep a walker's feet on the ground as it moves: up a step, down a step, never off a drop.
// Mutates pos.y. Returns false (and leaves y alone) when the ground ahead is more than a step
// down, so guards and the hostage stay on floors and stairs. The player has its own gravity.
export function groundFollow(world, pos, r, stepHeight) {
  const ground = supportHeight(world, pos.x, pos.z, r, pos.y + stepHeight);
  if (ground < pos.y - stepHeight - EPS) return false;
  pos.y = ground;
  return true;
}

// Would a cylinder standing at (x, y, z) with this radius and height be free of boxes?
export function fitsAt(world, x, y, z, r, height) {
  for (const b of world.boxes) {
    if (b.min.y < y + height - EPS && b.max.y > y + EPS && circleOverlapsBox(x, z, r, b)) return false;
  }
  return true;
}

// Push a circle out of every box whose y range overlaps [yMin, yMax]. Mutates pos.x/pos.z.
// A few passes so inside corners settle. Returns true if anything pushed.
export function pushOut(world, pos, r, yMin, yMax, passes = 3) {
  let any = false;
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (const b of world.boxes) {
      if (b.max.y <= yMin + EPS || b.min.y >= yMax - EPS) continue;
      const cx = Math.min(Math.max(pos.x, b.min.x), b.max.x);
      const cz = Math.min(Math.max(pos.z, b.min.z), b.max.z);
      const dx = pos.x - cx;
      const dz = pos.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-12) {
        const d = Math.sqrt(d2);
        pos.x += (dx / d) * (r - d);
        pos.z += (dz / d) * (r - d);
      } else {
        // Centre is inside the footprint: leave by the nearest side.
        const exits = [
          [b.min.x - r - pos.x, 'x'], [b.max.x + r - pos.x, 'x'],
          [b.min.z - r - pos.z, 'z'], [b.max.z + r - pos.z, 'z'],
        ].sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]));
        pos[exits[0][1]] += exits[0][0];
      }
      moved = true;
    }
    any ||= moved;
    if (!moved) break;
  }
  return any;
}

// Ray vs a vertical cylinder (axis through (cx, cz), radius r, spanning y0..y1): how bullets
// meet bodies. `dir` must be normalised. Returns { t, point, normal } or null. A ray that
// starts inside the cylinder does not hit it (same rule as rayVsBox).
export function rayVsCylinder(o, d, cx, cz, r, y0, y1, maxT = Infinity) {
  const ox = o.x - cx;
  const oz = o.z - cz;
  if (ox * ox + oz * oz < r * r && o.y > y0 && o.y < y1) return null;
  let best = null;
  const consider = (t, normal) => {
    if (t >= 0 && t <= maxT && (!best || t < best.t)) best = { t, normal };
  };

  const a = d.x * d.x + d.z * d.z;
  if (a > 1e-12) {
    const b = ox * d.x + oz * d.z;
    const c = ox * ox + oz * oz - r * r;
    const disc = b * b - a * c;
    if (disc >= 0 && c > 0) {
      const t = (-b - Math.sqrt(disc)) / a;
      const y = o.y + d.y * t;
      if (t >= 0 && y >= y0 && y <= y1) {
        consider(t, { x: (ox + d.x * t) / r, y: 0, z: (oz + d.z * t) / r });
      }
    }
  }
  if (Math.abs(d.y) > 1e-12) {
    for (const [yy, ny] of [[y1, 1], [y0, -1]]) {
      if (ny * d.y >= 0) continue;                 // only the cap the ray comes through
      const t = (yy - o.y) / d.y;
      const px = ox + d.x * t;
      const pz = oz + d.z * t;
      if (t >= 0 && px * px + pz * pz <= r * r) consider(t, { x: 0, y: ny, z: 0 });
    }
  }
  if (!best) return null;
  return { ...best, point: { x: o.x + d.x * best.t, y: o.y + d.y * best.t, z: o.z + d.z * best.t } };
}
