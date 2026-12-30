// The ONE player-state object: the stats every player system reads at runtime. It starts as
// a copy of config/feel.js; perks and gear will modify it here (never config). Same nesting
// as feel.js, so live-tuning from the console looks like:
//   __game.game.player.stats.move.walkSpeed = 3
import type { PlayerStats } from '../types/index.ts';

export function createPlayerStats(feel: PlayerStats): PlayerStats {
  return structuredClone(feel);
}
