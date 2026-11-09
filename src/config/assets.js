// Outside assets (models now; sounds later) and how each one is fitted in the game.
// Paths are relative to public/ (served at the site root). See docs/ASSETS.md.
// model: null = draw the gray-box stand-in; nothing else changes.
export const assets = {
  weapons: {
    // Fitting: the model's origin should be the grip, barrel along −Z, units in metres.
    // If it isn't, fix it here (or better, in Blender) rather than in code.
    'rifle-basic': {
      model: null,                          // e.g. 'assets/weapons/rifle-basic.glb'
      scale: 1,                             // multiply if the model isn't in metres
      rotation: { x: 0, y: 0, z: 0 },       // radians, applied before scale
      offset: { x: 0, y: 0, z: 0 },         // metres, nudge inside the hand position
      muzzle: { x: 0, y: 0, z: -0.45 },     // flash position if the model has no 'muzzle' node
    },
    'pistol-basic': {
      model: null,
      scale: 1,
      rotation: { x: 0, y: 0, z: 0 },
      offset: { x: 0, y: 0, z: 0 },
      muzzle: { x: 0, y: 0, z: -0.2 },
      standInSize: { x: 0.043, y: 0.073, z: 0.16 },
    },
  },
};
