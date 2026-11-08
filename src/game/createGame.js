// Builds the whole simulation and ticks it. DOM-free and WebGL-free: it runs in Node for
// tests. main.js calls g.update(g.dt) once per fixed tick. New gameplay systems are created
// and wired HERE (pushed onto `systems` in the order they should update), never in main.js.
import { config as defaultConfig } from '../config/index.js';
import { createEventBus } from './events.js';

export function createGame({ config = defaultConfig } = {}) {
  const events = createEventBus();
  const systems = [];   // each: { update(g, dt) } — run in order every tick

  const g = {
    config,
    events,
    systems,
    dt: 1 / config.game.tickRate,
    tick: 0,        // fixed ticks run so far
    time: 0,        // simulated seconds
    update(dt = g.dt) {
      for (const system of systems) system.update(g, dt);
      g.tick += 1;
      g.time += dt;
    },
  };

  return g;
}
