// Player health and death. PURE LOGIC (no Three.js / DOM).
//
// Mutual lethality: the player has `stats.health.max` (config/feel.ts) and an enemy hit does
// `fire.damage` (config/enemies.ts), so a couple of hits kill. Every hit funnels through
// damagePlayer(), and EVERY death goes through onPlayerDown() — the one place that decides
// what "you went down" means. A downed / revive system later replaces that one function
// (e.g. enter a 'downed' state instead of 'dead'); nothing else needs to change.
import type { EventBus, PlayerDamageCause, PlayerHealth } from '../types/index.ts';

export interface PlayerHealthGame {
  state: 'playing' | 'dead';
  health: PlayerHealth;
  events: EventBus;
}

export function createPlayerHealth(max: number): PlayerHealth {
  return { hp: max, max, god: false };
}

// g.state is 'playing' | 'dead'. Dead freezes the player and the weapon (see createGame);
// R restarts (g.restart()). Announces 'player-died' once.
export function onPlayerDown(g: PlayerHealthGame, cause: PlayerDamageCause): void {
  if (g.state === 'dead') return;
  g.health.hp = 0;
  g.state = 'dead';
  g.events.emit('player-died', { cause });
  g.events.emit('entity-died', { entity: 'player', kind: 'player' });
}

export function damagePlayer(g: PlayerHealthGame, amount: number, cause: PlayerDamageCause): void {
  if (g.state !== 'playing' || g.health.god || amount <= 0) return;
  g.health.hp = Math.max(0, g.health.hp - amount);
  g.events.emit('player-damaged', { amount, hp: g.health.hp, max: g.health.max, cause });
  if (g.health.hp <= 0) onPlayerDown(g, cause);
}

// Enemy bullets that struck the player become damage.
export function wirePlayerHealth(g: PlayerHealthGame): void {
  g.events.on('player-hit', (hit) => damagePlayer(g, hit.damage, { enemyId: hit.enemyId }));
}
