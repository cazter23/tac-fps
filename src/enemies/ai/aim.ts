// Aim error: where an enemy's bullet actually goes. PURE LOGIC.
import type { Rng, Vec3 } from '../../types/index.ts';

const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (v: Vec3): number => Math.hypot(v.x, v.y, v.z);
const scale = (v: Vec3, s: number): Vec3 => ({ x: v.x * s, y: v.y * s, z: v.z * s });
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });

export function dirBetween(from: Vec3, to: Vec3): Vec3 {
  const d = sub(to, from);
  return scale(d, 1 / (len(d) || 1));
}

// Deflect a unit `dir` by a random angle uniformly spread over a disc of angular radius
// `maxError` (radians), so no shot strays more than `maxError` from the aim line.
export function applyAimError(dir: Vec3, maxError: number, rng: Rng): Vec3 {
  if (maxError <= 0) return dir;
  const up: Vec3 = Math.abs(dir.y) > 0.99 ? { x: 1, y: 0, z: 0 } : { x: 0, y: 1, z: 0 };
  const right = scale(cross(dir, up), 1 / len(cross(dir, up)));
  const upAxis = cross(right, dir);
  const angle = Math.atan(Math.tan(maxError) * Math.sqrt(rng()));   // sqrt → uniform over the disc
  const around = rng() * Math.PI * 2;
  const off = Math.tan(angle);
  const out: Vec3 = {
    x: dir.x + (right.x * Math.cos(around) + upAxis.x * Math.sin(around)) * off,
    y: dir.y + (right.y * Math.cos(around) + upAxis.y * Math.sin(around)) * off,
    z: dir.z + (right.z * Math.cos(around) + upAxis.z * Math.sin(around)) * off,
  };
  return scale(out, 1 / len(out));
}
