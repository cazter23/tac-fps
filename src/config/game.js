// Simulation timing. The logic ticks at a fixed rate; rendering is decoupled (see core/loop.js).
export const game = {
  tickRate: 60,            // logic ticks per second (fixed timestep)
  maxFrameSeconds: 0.25,   // a longer real frame (tab switch, breakpoint) is clamped to this, so we never spiral
  startMap: 'graybox',     // map loaded when no mission picks one (M1)
  seed: 1,                 // simulation RNG seed (recoil jitter etc.)
  // Dev-only enemy placements for the gray box until missions (M3+) supply spawns.
  // yaw 0 faces −Z (north), π faces +Z (south).
  devSpawns: [
    { archetype: 'guard', position: { x: -4.5, z: 3.5 }, yaw: Math.PI },   // house-a back room, watching the inner door
    { archetype: 'guard', position: { x: 12, z: 13.2 }, yaw: 0 },          // in the shed, facing its doorway
    { archetype: 'guard', position: { x: 3, z: -2 }, yaw: Math.PI },       // out in the yard behind cover
  ],
};
