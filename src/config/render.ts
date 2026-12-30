type Triple = [number, number, number];

interface RenderConfig {
  hudNoiseFadeSeconds: number;
  clearColor: number;
  fov: number;
  near: number;
  far: number;
  maxPixelRatio: number;
  fog: {
    near: number;
    far: number;
  };
  lights: {
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    moonColor: number;
    moonIntensity: number;
    moonDirection: { x: number; y: number; z: number };
  };
  colors: {
    ground: number;
    grid: number;
    wall: number;
    interior: number;
    floor: number;
    stairs: number;
    railing: number;
    roof: number;
    prop: number;
    door: number;
    hostage: number;
  };
  guardRifle: {
    color: number;
    emissive: number;
    offset: Triple;
    readyYaw: number;
    readyPitch: number;
    muzzleZ: number;
    parts: { size: Triple; offset: Triple }[];
  };
  civilianColors: {
    calm: number;
    cower: number;
    dead: number;
  };
  civilianHandsUp: {
    armRadius: number;
    handRadius: number;
    shoulder: Triple;
    elbow: Triple;
    hand: Triple;
  };
  extractionMarker: {
    color: number;
    width: number;
    height: number;
    segments: number;
  };
  hitMarks: {
    seed: number;
    max: number;
    size: number;
    color: number;
  };
  viewModel: {
    offset: { x: number; y: number; z: number };
    size: { x: number; y: number; z: number };
    color: number;
    kickBack: number;
    kickRecover: number;
    lowerDistance: number;
    reloadTravelSeconds: number;
    switchTravelSeconds: number;
    hands: {
      gloveColor: number;
      sleeveColor: number;
      gloveSize: { x: number; y: number; z: number };
      cuffRadius: number;
      sleeveRadius: number;
      radialSegments: number;
      gloveHeightSegments: number;
    };
  };
  muzzleFlash: {
    color: number;
    intensity: number;
    distance: number;
    seconds: number;
  };
}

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
  // Readability at night (task 006): a guard (dark clothes) visibly carries a rifle across his
  // chest; civilians wear pale clothes and a cowering one holds both hands up. Offsets are
  // metres in the figure's own frame (−Z is forward).
  guardRifle: {
    color: 0x9aa6b4,       // light gunmetal, with a faint glow so it reads against dark bodies
    emissive: 0x263040,
    offset: [0.06, 1.2, -0.38],    // the receiver, in front of the chest
    readyYaw: 0.55,        // low-ready: muzzle across the body to his left...
    readyPitch: -0.45,     // ...and down; engaged guards level it straight ahead
    muzzleZ: -0.69,        // muzzle flash position along the rifle
    parts: [
      { size: [0.15, 0.16, 0.43], offset: [0, 0, 0] },           // receiver
      { size: [0.065, 0.065, 0.48], offset: [0, 0.025, -0.45] }, // barrel
      { size: [0.11, 0.14, 0.21], offset: [0, 0, 0.3] },         // stock
      { size: [0.105, 0.2, 0.13], offset: [0, -0.14, -0.06] },   // magazine
    ],
  },
  civilianColors: { calm: 0xc4bca6, cower: 0xd8d0b8, dead: 0x3a3a34 },   // pale stone vs the guards' slate
  civilianHandsUp: {
    armRadius: 0.075,
    handRadius: 0.095,
    shoulder: [0.19, 1.22, 0],    // the right side; mirrored for the left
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
} satisfies RenderConfig;
