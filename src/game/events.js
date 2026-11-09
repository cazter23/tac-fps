// The event bus. Systems announce what happened; features listen. Every event the game
// emits is listed in EVENTS with its payload shape, so this file is the index of them all.
export const EVENTS = {
  sound: 'sound',                    // SoundEvent: { position, loudness, type, source? } (CONTRACTS.md)
  entityDied: 'entity-died',         // { entity }
  entityReached: 'entity-reached',   // { entity, zone }
  shotFired: 'shot-fired',           // { weaponId, origin, dir, ammo }  (ammo left after the shot)
  shotHit: 'shot-hit',               // { weaponId or enemyId, point, normal, distance, kind } (CONTRACTS.md)
  dryFire: 'dry-fire',               // { weaponId }  trigger pulled on an empty magazine
  reloadStart: 'reload-start',       // { weaponId, seconds }
  reloadDone: 'reload-done',         // { weaponId }
  fireMode: 'fire-mode',             // { weaponId, mode }  selector switched ('semi' | 'auto')
  playerVault: 'player-vault',       // { from, to }  positions {x,y,z}
  actorHit: 'actor-hit',             // { weaponId, actorId, damage, point, distance }  a player bullet hit an enemy
  enemyShot: 'enemy-shot',           // { enemyId, origin, dir, end, hitPlayer }
  playerHit: 'player-hit',           // { enemyId, damage, point }  an enemy bullet struck the player
  enemySpawned: 'enemy-spawned',     // { enemy }
  enemyRemoved: 'enemy-removed',     // { enemy }  cleared / despawned
  doorChanged: 'door-changed',       // { id, open, door }  a door opened or closed
  playerDamaged: 'player-damaged',   // { amount, hp, max, cause }
  playerDied: 'player-died',         // { cause }  (entity-died also fires, entity 'player')
  playerRespawned: 'player-respawned', // {}
  enemyDied: 'enemy-died',           // { enemy }  (entity-died also fires, with the id)
  civilianSpawned: 'civilian-spawned', // { civilian }
  civilianRemoved: 'civilian-removed', // { civilian }  cleared (restart)
  civilianScared: 'civilian-scared',   // { civilian, cause }  cause = the SoundEvent type that sent it down
  civilianDied: 'civilian-died',       // { civilian, point }  a player bullet killed one (entity-died fires too)
};

export function createEventBus() {
  const listeners = new Map();   // name -> Set<fn>
  return {
    on(name, fn) {
      if (!listeners.has(name)) listeners.set(name, new Set());
      listeners.get(name).add(fn);
      return () => listeners.get(name)?.delete(fn);   // unsubscribe
    },
    off(name, fn) {
      listeners.get(name)?.delete(fn);
    },
    emit(name, payload) {
      const set = listeners.get(name);
      if (!set) return;
      for (const fn of [...set]) fn(payload);
    },
  };
}
