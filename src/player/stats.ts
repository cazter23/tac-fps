// The ONE player-state object: the stats every player system reads at runtime. It starts as
// a copy of config/feel.ts (excluding world door tuning); perks and gear modify it here (never config).
// Same nesting as feel.ts, so live-tuning from the console looks like:
//   __game.game.player.stats.move.walkSpeed = 3
import type { PlayerStats } from '../types/index.ts';

export type PlayerStatsSource = PlayerStats & { doors?: unknown };

export function createPlayerStats(feel: PlayerStatsSource): PlayerStats {
  const { doors: _doors, ...playerFeel } = feel;
  return structuredClone(playerFeel);
}
