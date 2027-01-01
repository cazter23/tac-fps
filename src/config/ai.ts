import type { CompoundResponseTuning, HostageEscortTuning } from '../types/index.ts';

interface AiConfig {
  compoundResponse: CompoundResponseTuning;
  hostageEscort: HostageEscortTuning;
}

// Shared compound-level AI coordination and hostage escort tuning.
// Per-archetype guard and civilian stats live in config/enemies.ts.
export const ai = {
  // How the compound responds to Suspicious and Alarm (enemies/enemyManager.ts).
  compoundResponse: {
    suspiciousRadius: 15,   // metres (3D) from the cause: guards this close search there, the rest stay put
    alarmResponders: 2,     // at Alarm, this many guards nearest the last-known position hunt; the rest hold the objective
    lastKnownSeconds: 12,   // the shared last-known position goes cold this long after the last sighting or heard shot
    searchSpacing: 1.8,     // metres between guards sent to the same point
    spreadSamples: 12,      // spots tried per ring around that point
    spreadRings: 2,         // rings tried, `searchSpacing` further out each
    maxSpreadPathChecks: 6, // max failed nav.findPath() checks per guard in one spreadOrders pass
    retargetDistance: 0.75, // a new spot this close to the current one keeps the current order
    reassignSeconds: 0.5,   // Alarm roles are re-evaluated at most this often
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
    levelTolerance: 1.5,        // a waypoint counts as on the escort's floor when within this vertical distance
  },
} satisfies AiConfig;
