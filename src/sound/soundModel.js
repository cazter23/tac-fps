// Pure logic. The radius in the event already includes any emitter-side modifiers.
export function hearersOf(soundEvent, enemies) {
  const { position, loudness } = soundEvent;
  if (loudness <= 0) return [];

  const hearers = [];
  for (const enemy of enemies) {
    const distance = Math.hypot(
      enemy.position.x - position.x,
      enemy.position.y - position.y,
      enemy.position.z - position.z,
    );
    if (distance <= loudness) {
      hearers.push({ enemyId: enemy.id, position: { ...position } });
    }
  }
  return hearers;
}
