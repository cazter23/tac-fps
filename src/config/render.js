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
    floor: 0x4b4e55,       // indoor floor slabs (MapGraph maps)
    stairs: 0x70747c,
    railing: 0x5f636b,
    roof: 0x5e626a,
    prop: 0x7a6a55,
    door: 0x6b4f35,
    hostage: 0xe3a45e,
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
    offset: { x: 0.15, y: -0.14, z: -0.38 },  // camera-space position of the gun
    size: { x: 0.045, y: 0.065, z: 0.32 },
    color: 0x3a3d43,
    kickBack: 0.035,       // metres the gun jumps back per shot
    kickRecover: 18,       // 1/s
    lowerDistance: 1.5,    // metres, clears the frame at maximum FOV
    reloadTravelSeconds: 0.32, // time to lower or raise, within the reload duration
    switchTravelSeconds: 0.24, // time per direction of the visual weapon swap
    hands: {
      gloveColor: 0x292d32,
      sleeveColor: 0x41483e,
      gloveSize: { x: 0.069, y: 0.085, z: 0.057 },
      cuffRadius: 0.032,
      sleeveRadius: 0.045,
      radialSegments: 7,
      gloveHeightSegments: 5,
    },
  },
  muzzleFlash: {
    color: 0xffc070,
    intensity: 20,
    distance: 9,
    seconds: 0.05,
  },
};
