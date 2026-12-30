import type { SoundType } from '../types/index.ts';

interface CompoundResponse {
  suspiciousRadius: number;
  alarmResponders: number;
  lastKnownSeconds: number;
  searchSpacing: number;
  spreadSamples: number;
  spreadRings: number;
  retargetDistance: number;
  reassignSeconds: number;
}

interface GuardNav {
  investigateSnap: number;
  patrolSnap: number;
  waypointRadius: number;
  goalShift: number;
  levelTolerance: number;
  minProgressFraction: number;
  stuckSeconds: number;
  maxRepaths: number;
  doorPauseSeconds: number;
  doorLookahead: number;
  doorProbeRadius: number;
  doorNearRadius: number;
}

interface GuardDef {
  id: string;
  health: number;
  body: {
    radius: number;
    height: number;
    eye: number;
    stepHeight: number;
  };
  vision: {
    fovDegrees: number;
    range: number;
  };
  reactionSeconds: number;
  forgetSeconds: number;
  loseSightSeconds: number;
  turnRate: number;
  compoundAlert: {
    suspiciousSpeedScale: number;
    alarmSpeedScale: number;
  };
  moveSpeed: number;
  fire: {
    rpm: number;
    damage: number;
    aimError: number;
    range: number;
    facingTolerance: number;
  };
  nav: GuardNav;
  patrol: {
    speed: number;
    waitSeconds: number;
    arriveRadius: number;
    turnFirstRadians: number;
    stuckSeconds: number;
  };
  hearing: {
    impactReactionRadius: number;
    callinSeconds: number;
    alertFacingTolerance: number;
    alertSeconds: number;
    arriveRadius: number;
    investigateTimeoutSeconds: number;
    lookSeconds: number;
    lookSweeps: number;
    lookSweep: number;
  };
}

interface HostageEscortDef {
  paceSampleMinFraction: number;
  catchUpMargin: number;
  catchUpPaceScale: number;
  catchUpWalkCap: number;
  followDistance: number;
  stepHeight: number;
  doorwayClearance: number;
  doorwayFollowDistance: number;
  doorApproachFraction: number;
  repathSeconds: number;
  navSnap: number;
  waypointRadius: number;
}

interface CivilianDef {
  id: string;
  health: number;
  body: {
    radius: number;
    height: number;
    eye: number;
  };
  cowerHeight: number;
  vision: {
    fovDegrees: number;
    range: number;
  };
  scaredBy: SoundType[];
}

interface EnemiesConfig {
  compoundResponse: CompoundResponse;
  guard: GuardDef;
  hostageEscort: HostageEscortDef;
  civilian: CivilianDef;
}

// Enemy archetypes, keyed by id: body, vision cone, reaction time, accuracy, movement,
// hearing response. Units: metres, seconds, radians (degrees only where the name says so).
// Mutual lethality: `fire.damage` against the player's health (config/feel.js → health),
// and weapon damage against `health` here, decide how many hits each side survives.
export const enemies = {
  // How the compound responds to Suspicious and Alarm (enemies/enemyManager.js).
  compoundResponse: {
    suspiciousRadius: 15,   // metres (3D) from the cause: guards this close search there, the rest stay put
    alarmResponders: 2,     // at Alarm, this many guards nearest the last-known position hunt; the rest hold the objective
    lastKnownSeconds: 12,   // the shared last-known position goes cold this long after the last sighting or heard shot
    searchSpacing: 1.8,     // metres between guards sent to the same point
    spreadSamples: 12,      // spots tried per ring around that point
    spreadRings: 2,         // rings tried, `searchSpacing` further out each
    retargetDistance: 0.75, // a new spot this close to the current one keeps the current order
    reassignSeconds: 0.5,   // Alarm roles are re-evaluated at most this often
  },
  guard: {
    id: 'guard',
    health: 100,               // rifle (100) kills in one hit, pistol (60) in two
    body: {
      radius: 0.3,
      height: 1.8,
      eye: 1.6,                // eye / muzzle height above the feet
      stepHeight: 0.3,         // obstacles at or below this height don't block horizontal movement
    },
    vision: {
      fovDegrees: 110,         // total horizontal cone
      range: 35,               // metres
    },
    reactionSeconds: 0.4,      // from first sighting to first shot. PLACEHOLDER for an awareness meter: see DESIGN.md → Detection and stealth
    forgetSeconds: 0.6,        // out of sight this long and the reaction progress resets
    loseSightSeconds: 1.2,     // engaged but blind this long → go investigate where you were
    turnRate: 7,               // rad/s
    compoundAlert: { suspiciousSpeedScale: 1, alarmSpeedScale: 1.25 },
    moveSpeed: 2.2,            // m/s when investigating
    fire: {
      rpm: 300,
      damage: 50,              // player health 100 → two hits
      aimError: 0.03,          // radians: shots land inside a cone this wide (random in the disc)
      range: 60,               // metres
      facingTolerance: 0.2,    // must be turned this close (rad) to the target before firing
    },
    nav: {
      investigateSnap: 1.0,    // a sound counts as reached when the guard stands within this of it (with a clear line)
      patrolSnap: 0.3,         // ...and a patrol waypoint within this
      waypointRadius: 0.2,     // path corner reached
      goalShift: 0.5,          // a moved target (a new sound) further than this forces a re-route
      levelTolerance: 1.5,     // a point counts as on the guard's floor when the ground under it is within this of his feet
                               // (a crate top is; the floor above or below is not)
      minProgressFraction: 0.25, // movement below this fraction of the intended step counts as stuck
      stuckSeconds: 0.6,       // not getting anywhere this long -> re-route
      maxRepaths: 3,           // ...this many times, then give up on the goal
      doorPauseSeconds: 0.4,   // stand at a shut door this long, then open it
      doorLookahead: 0.9,      // a door this far ahead on the path counts as in the way
      doorProbeRadius: 0.35,   // reach around the point ahead when checking for a door
      doorNearRadius: 0.5,     // also check within this radius of the guard
    },
    patrol: {
      speed: 1.4,              // m/s along a route (slower than investigating)
      waitSeconds: 2,          // standing time at a waypoint with no `wait` of its own
      arriveRadius: 0.4,       // close enough to a waypoint
      turnFirstRadians: 0.8,   // turn in place until facing within this of the waypoint, then walk
      stuckSeconds: 1.5,       // blocked this long -> skip to the next waypoint
    },
    hearing: {
      impactReactionRadius: 3, // a player round landing this close to a guard's eye turns him toward the shooter
      callinSeconds: 1.5,     // a guard who hears an unsuppressed shot reports it after this long (Alarm) unless dropped first
      alertFacingTolerance: 0.15, // radians from the sound before investigating
      alertSeconds: 0.4,       // pause facing the sound before moving off to investigate
      arriveRadius: 0.8,       // close enough to the sound's origin
      investigateTimeoutSeconds: 30,   // give up walking after this long (routes around walls can be long)
      lookSeconds: 5,          // sweep the area after arriving
      lookSweeps: 2,           // sweeps during the search period
      lookSweep: 0.9,          // radians each side of the arrival facing
    },
  },

  hostageEscort: {
    paceSampleMinFraction: 0.8, // a player step slower than this share of his stance's speed (clipped on a wall) isn't remembered as his pace
    catchUpMargin: 1.5,
    catchUpPaceScale: 1.75,
    catchUpWalkCap: 1.35,
    followDistance: 1.4,        // standoff on open ground
    stepHeight: 0.3,            // steps this high are walked up and down (stairs); matches the guard and the player
    doorwayClearance: 0.55,     // move closer while clearing a door's swing area
    doorwayFollowDistance: 0.75,
    doorApproachFraction: 0.25, // a shut door only holds the escort back when this share of its step is toward the door
    repathSeconds: 0.25,
    navSnap: 0.35,
    waypointRadius: 0.1,
  },

  // Civilians (enemies/civilian.js): unarmed, cower when it gets loud or they see you close up.
  civilian: {
    id: 'civilian',
    health: 30,                // any bullet kills (pistol 60, rifle 100)
    body: {
      radius: 0.3,
      height: 1.7,
      eye: 1.55,
    },
    cowerHeight: 1.0,          // hit cylinder height when crouched: shots aimed at standing height go over
    vision: {
      fovDegrees: 140,
      range: 7,                // only cowers at the sight of you when you are this close (and in view)
    },
    scaredBy: ['gunshot', 'suppressed-shot', 'door-kick'],   // SoundEvent types that send it to the floor (within their radius)
  },
} satisfies EnemiesConfig;
