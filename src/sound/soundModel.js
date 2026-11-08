// PURE LOGIC: given a SoundEvent, which enemies hear it. No audio playback, no Three.js.
// Shape: CONTRACTS.md → "SoundEvent → hearers". Stub — built in M2/M4 (Codex lane).

// soundEvent: { position: {x,y,z}, loudness, type }
// enemies:    [{ id, position: {x,y,z} }]
// returns:    [{ enemyId, position }]
export function hearersOf(soundEvent, enemies) {
  return [];
}
