interface GameConfig {
  tickRate: number;
  maxFrameSeconds: number;
  startMap: string;
  killPlaneY: number;
  seed: number;
  devMission: string;
  deploymentKey: string;
  extraction: { radius: number; heightTolerance: number };
}

// Simulation timing. The logic ticks at a fixed rate; rendering is decoupled (see core/loop.js).
export const game = {
  tickRate: 60,            // logic ticks per second (fixed timestep)
  maxFrameSeconds: 0.25,   // a longer real frame (tab switch, breakpoint) is clamped to this, so we never spiral
  startMap: 'graybox',     // map loaded when no mission picks one (M1)
  killPlaneY: -5,         // falling this far below the map's lowest floor ends the attempt (metres)
  seed: 1,                 // simulation RNG seed (recoil jitter etc.)
  devMission: 'graybox-dev',   // fallback for direct play
  deploymentKey: 'tac-fps-deployment',
  extraction: { radius: 4, heightTolerance: 1 },
} satisfies GameConfig;
