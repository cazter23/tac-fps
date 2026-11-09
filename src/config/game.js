// Simulation timing. The logic ticks at a fixed rate; rendering is decoupled (see core/loop.js).
export const game = {
  tickRate: 60,            // logic ticks per second (fixed timestep)
  maxFrameSeconds: 0.25,   // a longer real frame (tab switch, breakpoint) is clamped to this, so we never spiral
  startMap: 'graybox',     // map loaded when no mission picks one (M1)
  killPlaneY: -5,         // falling below the map ends the attempt (metres)
  seed: 1,                 // simulation RNG seed (recoil jitter etc.)
  devMission: 'graybox-dev',   // direct-play mission until the operations hub is live
  extraction: { radius: 4, heightTolerance: 1 },
};
