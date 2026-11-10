// Browser-side render settings. Read by main.js and the *View.js files only.
export const render = {
  hudNoiseFadeSeconds: 0.5,
  clearColor: 0x070a12,    // night sky (also the fog colour)
  fov: 75,                 // vertical, degrees
  near: 0.05,              // metres
  far: 400,
  maxPixelRatio: 2,
  fog: { near: 25, far: 110 },
  // Gray-box night: dark, but bright enough to tune movement by.
  lights: {
    hemiSky: 0x8090b0,
    hemiGround: 0x2a2a30,
    hemiIntensity: 1.1,
    moonColor: 0xa8b8e0,
    moonIntensity: 1.2,
    moonDirection: { x: -0.4, y: 1, z: 0.3 },
  },
  colors: {
    ground: 0x34373d,
    grid: 0x4a4f58,
    wall: 0x8a8e96,
    interior: 0x9c9890,
    roof: 0x5e626a,
    prop: 0x7a6a55,
    door: 0x6b4f35,
    hostage: 0xe3a45e,
  },
  guardRifle: {
    color: 0x8492a2,
    emissive: 0x111721,
    offset: [0.23, 1.27, -0.33],
    readyYaw: -0.95,
    muzzleZ: -0.69,
    parts: [
      { size: [0.15, 0.16, 0.43], offset: [0, 0, 0] },          // receiver
      { size: [0.065, 0.065, 0.48], offset: [0, 0.025, -0.45] }, // barrel
      { size: [0.11, 0.14, 0.21], offset: [0, 0, 0.30] },        // stock
      { size: [0.105, 0.20, 0.13], offset: [0, -0.14, -0.06] },  // magazine
    ],
  },
  civilianSurrender: {
    armRadius: 0.075,
    handRadius: 0.095,
    shoulder: [0.19, 1.22, 0],
    elbow: [0.47, 1.05, -0.06],
    hand: [0.54, 1.64, -0.11],
  },
  extractionMarker: {
    color: 0x57d6ad,
    width: 0.12,
    height: 0.025,
    segments: 48,
  },
  hitMarks: {
    seed: 1,
    max: 256,              // oldest marks are recycled
    size: 0.07,            // metres
    color: 0x101010,
  },
  viewModel: {
    offset: { x: 0.15, y: -0.14, z: -0.42 },  // camera-space position of the gun
    size: { x: 0.045, y: 0.065, z: 0.32 },
    color: 0x3a3d43,
    kickBack: 0.035,       // metres the gun jumps back per shot
    kickRecover: 18,       // 1/s
    reloadDip: 0.12,       // metres the gun drops while reloading
    dipRate: 12,           // 1/s
  },
  muzzleFlash: {
    color: 0xffc070,
    intensity: 20,
    distance: 9,
    seconds: 0.05,
  },
};
