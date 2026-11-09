// One enemy actor: position, facing, health and AI state. PURE LOGIC (no Three.js / DOM).
// Behaviour is in ai/stateMachine.js, perception in ai/perception.js, and enemyManager.js
// spawns and ticks them. `radius` / `height` make an enemy a valid hitscan actor.
import { createReactionTimer } from './ai/perception.js';

export function createEnemy({ id, def, position, yaw = 0 }) {
  const e = {
    id,
    def,
    position: { x: position.x, y: position.y ?? 0, z: position.z },   // the feet
    yaw,
    radius: def.body.radius,
    height: def.body.height,
    health: def.health,
    alive: true,
    state: 'idle',            // idle | alert | investigate | search | engage | dead
    reaction: createReactionTimer(def.reactionSeconds, def.forgetSeconds),
    fireCooldown: 0,
    lastSeen: null,           // where the player was last in view
    lostTime: 0,              // seconds since the player was last in view
    heardAt: null,            // where the last sound came from
    stateTime: 0,             // seconds in the current state
    stuckTime: 0,
    searchYaw: 0,

    eye() {
      return { x: e.position.x, y: e.position.y + def.body.eye, z: e.position.z };
    },

    // Returns true if this hit killed it.
    takeDamage(amount) {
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
