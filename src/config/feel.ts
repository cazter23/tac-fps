interface FeelStats {
  health: {
    max: number;
  };
  interact: {
    reach: number;
    nearReach: number;
    facingDegrees: number;
  };
  doors: {
    openSeconds: number;
    kickSeconds: number;
    maxAngleDegrees: number;
    passableAngleDegrees: number;
    segments: number;
  };
  look: {
    sensitivity: number;
    pitchLimit: number;
  };
  move: {
    walkSpeed: number;
    slowWalkSpeed: number;
    crouchSpeedScale: number;
    accel: number;
    decel: number;
    gravity: number;
    stepHeight: number;
    stepSmoothRate: number;
  };
  body: {
    radius: number;
    headRadius: number;
    standHeight: number;
    crouchHeight: number;
    standEye: number;
    crouchEye: number;
    eyeRate: number;
    crouchToggle: boolean;
  };
  lean: {
    offset: number;
    roll: number;
    drop: number;
    rate: number;
    wallMargin: number;
  };
  vault: {
    minHeight: number;
    maxHeight: number;
    reach: number;
    overMaxDepth: number;
    maxDrop: number;
    railMaxDrop: number;
    duration: number;
    arc: number;
  };
}

// Player feel. M1 is mostly tuning these by playing. At runtime systems read the copy in
// the player stats object (player/stats.js), so you can tweak live from the console:
//   __game.game.player.stats.move.walkSpeed = 3
// Units: metres, seconds, radians.
export const feel = {
  health: {
    max: 100,                 // an enemy hit does config/enemies.js → fire.damage (50): two hits
  },
  interact: {
    reach: 1.8,               // metres to a door you can open / kick
    nearReach: 0.3,           // ignore facing within this distance, still require a clear path
    facingDegrees: 70,        // …and it must be within this angle of where you look
  },
  doors: {
    openSeconds: 1.2,         // F: slow, quiet swing (and the same to close)
    kickSeconds: 0.25,        // kick: slams open fast (loud, see config/audio.js)
    maxAngleDegrees: 100,     // fully open (past 90 so the leaf hugs the wall)
    passableAngleDegrees: 80, // open this far and a body fits through
    segments: 4,              // boxes a moving leaf is cut into for collision and sight
  },
  look: {
    sensitivity: 0.0022,      // radians per mouse pixel
    pitchLimit: 1.5,          // ~86°, up and down
  },
  move: {
    walkSpeed: 2.6,           // default pace (no sprint in this game)
    slowWalkSpeed: 1.3,       // Shift held: quiet pace
    crouchSpeedScale: 0.6,    // multiplies whichever pace you're at
    accel: 14,                // m/s² toward the wanted velocity
    decel: 18,                // m/s² when stopping
    gravity: 20,
    stepHeight: 0.3,          // curbs/steps this high are walked up, not collided with (and followed down)
    stepSmoothRate: 14,       // how fast the eye catches up after the feet snap onto a step, and how closely it
                              // follows the slope of a flight of stairs (1/s, exponential)
  },
  body: {
    radius: 0.3,
    headRadius: 0.12,         // hittable volume around the leaned eye
    standHeight: 1.8,
    crouchHeight: 1.15,
    standEye: 1.65,
    crouchEye: 1.0,
    eyeRate: 12,              // how fast the eye moves between stances (1/s, exponential)
    crouchToggle: true,       // C toggles; false = hold
  },
  lean: {
    offset: 0.38,             // sideways eye shift at full lean
    roll: 0.2,                // camera roll at full lean (~11°)
    drop: 0.05,               // eye drops this much at full lean
    rate: 10,                 // 1/s, exponential
    wallMargin: 0.12,         // keep the eye this far off walls when leaning into them
  },
  vault: {
    minHeight: 0.35,          // obstacle top above your feet
    maxHeight: 1.2,
    reach: 0.55,              // how far ahead of your body an obstacle can start
    overMaxDepth: 0.8,        // thinner than this: vault OVER it; thicker: climb ONTO it
    maxDrop: 1.6,             // won't vault over into a drop deeper than this
    railMaxDrop: 4.5,         // ...except over a stair railing: a deliberate drop into the stairwell (one storey + the rail)
    duration: 0.55,           // seconds
    arc: 0.25,                // extra clearance over the top at the peak
  },
} satisfies FeelStats;
