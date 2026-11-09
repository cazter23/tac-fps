// Turns shots and reloads into SoundEvents on the event bus (CONTRACTS.md → SoundEvent).
// PURE LOGIC. Loudness comes from config/audio.js (the effective hearing radius, metres).
// Footsteps live in player/footsteps.js and doors in world/door.js; all announce the same way.
//
//   player shot  : 'shot-resolved'  -> 'gunshot' (or 'suppressed-shot' if the weapon is suppressed)
//   reload       : 'reload-start'-> 'reload'
//   enemy shot   : 'enemy-shot'  -> 'gunshot', with source = the enemy's id so it doesn't alert itself
export function createWeaponNoise({ events, audio, weapons, listener }) {
  const emit = (type, position, source, hitActorId) => {
    events.emit('sound', {
      position: { ...position }, loudness: audio.loudness[type] ?? 0, type, source,
      ...(hitActorId !== undefined && { hitActorId }),
    });
  };

  events.on('shot-resolved', ({ weaponId, origin, hit }) => {
    const def = weapons[weaponId];
    emit(def?.suppressed ? 'suppressed-shot' : (def?.noise ?? 'gunshot'), origin, 'player', hit?.actorId);
  });
  events.on('reload-start', () => emit('reload', listener(), 'player'));
  events.on('enemy-shot', ({ enemyId, origin }) => emit('gunshot', origin, enemyId));
}
