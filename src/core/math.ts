import type { Rng, Vec3, XZ } from '../types/common.ts';

// Small shared math helpers. Pure.
export const clamp = (v: number, min: number, max: number): number =>
  (v < min ? min : v > max ? max : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

// Frame-rate-independent exponential approach of `current` toward `target`.
// `rate` is 1/seconds: larger = snappier. Used for smoothing feel values (lean, eye height).
export const damp = (current: number, target: number, rate: number, dt: number): number =>
  lerp(current, target, 1 - Math.exp(-rate * dt));

// Ease in-out on 0..1.
export const smoothstep = (t: number): number => t * t * (3 - 2 * t);

// Seeded PRNG (mulberry32) so the simulation is deterministic in tests. Returns 0..1.
export function createRng(seed = 1): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// View direction for yaw/pitch (see ARCHITECTURE.md → Coordinates & conventions).
export const forwardFromYaw = (yaw: number): XZ => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
export const rightFromYaw = (yaw: number): XZ => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
export function dirFromYawPitch(yaw: number, pitch: number): Vec3 {
  const c = Math.cos(pitch);
  return { x: -Math.sin(yaw) * c, y: Math.sin(pitch), z: -Math.cos(yaw) * c };
}
