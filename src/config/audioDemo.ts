import type { AmbientEmitter, Vec3 } from '../types/index.ts';

interface RangeTuning {
  min: number;
  max: number;
  step: number;
}

interface AudioDemoConfig {
  floor: number;
  earHeight: number;
  bounds: RangeTuning;
  heading: RangeTuning;
  openingSpeedStep: number;
  markerRadius: number;
  facingLength: number;
  cuePosition: Vec3;
  emitters: AmbientEmitter[];
}

// Audition layout in world metres. The emitters are MapGraph AmbientEmitter records.
export const audioDemo = {
  floor: 0,
  earHeight: 1.65,
  bounds: { min: -12, max: 12, step: 0.25 },
  heading: { min: -180, max: 180, step: 5 },
  openingSpeedStep: 0.01,
  markerRadius: 0.42,
  facingLength: 1.4,
  cuePosition: { x: 3, y: 1.3, z: -3 },
  emitters: [
    { id: 'demo-generator', kind: 'generator', position: { x: -6, y: 1, z: -4 }, radius: 10 },
    { id: 'demo-tv', kind: 'tv', position: { x: 7, y: 1.5, z: 4 }, radius: 9 },
    { id: 'demo-rain', kind: 'rain', floor: 0, footprint: { minX: -11, minZ: -11, maxX: 2, maxZ: -1 } },
    { id: 'demo-wind', kind: 'wind', floor: 0, footprint: { minX: -10, minZ: 2, maxX: 1, maxZ: 11 } },
  ],
} satisfies AudioDemoConfig;
