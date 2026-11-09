// Outside assets (models now; sounds later) and how each one is fitted in the game.
// Paths are relative to public/ (served at the site root). See docs/ASSETS.md.
// model: null = draw the gray-box stand-in; nothing else changes.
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
    },
    'pistol-basic': {
      model: 'assets/weapons/pistol-basic.glb',
      scale: 1,
      rotation: { x: 0, y: 0.09, z: 0 },
      offset: { x: -0.025, y: -0.023, z: 0.025 },
      muzzle: { x: -0.0383, y: 0.052, z: -0.1219 },
      standInSize: { x: 0.043, y: 0.073, z: 0.16 },
    },
  },
};
