// Headless game helper for tests: builds the real game with no browser and steps it.
import { createGame } from '../../src/game/createGame.js';
import { axisFromActions } from '../../src/core/input.js';

export function makeHeadlessGame(options) {
  return createGame(options);
}

// Run `ticks` fixed steps.
export function step(g, ticks = 1) {
  for (let i = 0; i < ticks; i++) g.update(g.dt);
  return g;
}

// Run for `seconds` of simulated time.
export function run(g, seconds) {
  return step(g, Math.round(seconds / g.dt));
}

// Scripted input with the same interface as core/input.js, by action name:
//   input.hold('move-forward'); input.release('move-forward'); input.tap('vault');
export function createScriptedInput() {
  const held = new Set();
  const pressed = new Set();
  const actionDown = (a) => held.has(a) || pressed.has(a);
  return {
    enabled: true,
    hold(a) { if (!held.has(a)) pressed.add(a); held.add(a); },
    release(a) { held.delete(a); },
    releaseAll() { held.clear(); pressed.clear(); },
    tap(a) { pressed.add(a); },
    actionDown,
    actionPressed: (a) => pressed.has(a),
    moveAxis: () => axisFromActions(actionDown),
    endTick() { pressed.clear(); },
  };
}

// A minimal map for tests: flat ground, spawn at the origin facing −Z, plus whatever you add.
export function testMap({ walls = [], buildings = [], boxes = [], spawn = { x: 0, z: 0, yaw: 0 } } = {}) {
  return { id: 'test', name: 'Test', size: 60, playerSpawn: spawn, walls, buildings, boxes };
}
