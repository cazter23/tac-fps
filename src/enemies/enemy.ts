// One enemy actor: position, facing, health and AI state. PURE LOGIC (no Three.js / DOM).
// Behaviour is in ai/stateMachine.js, perception in ai/perception.js, and enemyManager.js
// spawns and ticks them. `radius` / `height` make an enemy a valid hitscan actor.
import type { EnemyRecord, GuardArchetypeDef, PatrolWaypoint } from '../types/index.ts';
import { createReactionTimer } from './ai/perception.ts';

export interface CreateEnemyOptions {
  id: string;
  def: GuardArchetypeDef;
  position: { x: number; y?: number; z: number };
  yaw?: number;
  patrolRoute?: PatrolWaypoint[] | null;
}

export function createEnemy({ id, def, position, yaw = 0, patrolRoute = null }: CreateEnemyOptions): EnemyRecord {
  const e: EnemyRecord = {
    id,
    def,
    position: { x: position.x, y: position.y ?? 0, z: position.z },   // the feet
    yaw,
    post: { x: position.x, y: position.y ?? 0, z: position.z, yaw },   // where he stands guard; he returns here
    compoundOrder: null,      // enemyManager's order { level, kind, position, speedScale } or null
    followingOrder: false,    // walking to / watching at that order (vs his own investigation)
    compoundAlerted: false,   // the compound is Suspicious or worse (task 003 notices faster)
    reinforcement: false,     // spawned by an Alarm consequence
    radius: def.body.radius,
    height: def.body.height,
    health: def.health,
    alive: true,
    state: patrolRoute?.length ? 'patrol' : 'idle',   // idle | patrol | alert | investigate | search | return | engage | dead
    reaction: createReactionTimer(def.reactionSeconds, def.forgetSeconds),
    fireCooldown: 0,
    lastSeen: null,           // where the player was last in view
    lostTime: 0,              // seconds since the player was last in view
    heardAt: null,            // where the last sound came from
    callin: null,             // { secondsLeft, position } while reporting a heard shot (enemyManager)
    stateTime: 0,             // seconds in the current state
    stuckTime: 0,
    searchYaw: 0,
    route: patrolRoute?.length ? patrolRoute.map((p) => ({ ...p })) : null,   // looped waypoints {x, z, wait?, yaw?}
    routeIndex: 0,            // the waypoint it is heading to / standing at
    path: null,               // waypoints still to walk [{x, z}] from nav.findPath, or null
    pathGoal: null,           // the target the path was made for
    repaths: 0,
    doorWait: 0,              // seconds standing at a shut door before opening it
    patrolWait: null,         // seconds left standing at the waypoint, or null while walking

    eye() {
      return { x: e.position.x, y: e.position.y + def.body.eye, z: e.position.z };
    },

    // Returns true if this hit killed it.
    takeDamage(amount: number): boolean {
      if (!e.alive) return false;
      e.health -= amount;
      if (e.health > 0) return false;
      e.health = 0;
      e.alive = false;
      e.state = 'dead';
      return true;
    },
  };
  return e;
}
