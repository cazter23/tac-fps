// Headless game helper for tests: builds the real game with no browser and steps it.
import { createGame } from '../../src/game/createGame.js';

export function makeHeadlessGame(options) {
  return createGame(options);
}

// Run `ticks` fixed steps.
export function step(g, ticks = 1) {
  for (let i = 0; i < ticks; i++) g.update(g.dt);
  return g;
}
