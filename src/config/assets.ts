import type { Vec3 } from '../types/index.ts';

// Outside assets (models now; sounds later) and how each one is fitted in the game.
// Paths are relative to public/ (served at the site root). See docs/ASSETS.md.
// model: null = draw the gray-box stand-in; nothing else changes.
interface HandPlacement {
  position: Vec3;
  sleeveEnd: Vec3;
}

interface WeaponHands {
  grip: HandPlacement;
  support: HandPlacement;
}

interface WeaponAsset {
  model: string | null;
  scale: number;
  rotation: Vec3;
  offset: Vec3;
  muzzle: Vec3;
  hands: WeaponHands;
  standInSize?: Vec3;
}

interface AssetsConfig {
  weapons: Record<string, WeaponAsset>;
}

export const assets = {
  weapons: {
    // Fitting: the model's origin should be the grip, barrel along −Z, units in metres.
    // If it isn't, fix it here (or better, in Blender) rather than in code.
    'rifle-basic': {
      model: 'assets/weapons/rifle-basic.glb',
      scale: 1,                             // multiply if the model isn't in metres
      rotation: { x: 0, y: 0.11, z: 0 },       // radians, applied before scale
      offset: { x: -0.025, y: -0.05, z: -0.02 }, // metres, relative to the camera's weapon group
      muzzle: { x: -0.0878, y: 0.043, z: -0.5889 }, // fallback if the model has no muzzle node
      hands: { // model-local metres, relative to the firing grip
        grip: { position: { x: 0.021, y: 0, z: 0.009 }, sleeveEnd: { x: 0.112, y: -0.30, z: 0.22 } },
        support: { position: { x: -0.019, y: 0.048, z: -0.31 }, sleeveEnd: { x: -0.24, y: -0.35, z: 0.15 } },
      },
    },
    'pistol-basic': {
      model: 'assets/weapons/pistol-basic.glb',
      scale: 1,
      rotation: { x: 0, y: 0.09, z: 0 },
      offset: { x: -0.025, y: -0.023, z: 0.025 },
      muzzle: { x: -0.0383, y: 0.052, z: -0.1219 },
      hands: { // model-local metres, relative to the firing grip
        grip: { position: { x: 0.020, y: 0.001, z: 0.017 }, sleeveEnd: { x: 0.13, y: -0.28, z: 0.22 } },
        support: { position: { x: -0.024, y: -0.019, z: -0.018 }, sleeveEnd: { x: -0.13, y: -0.29, z: 0.21 } },
      },
      standInSize: { x: 0.043, y: 0.073, z: 0.16 },
    },
  },
} satisfies AssetsConfig;
