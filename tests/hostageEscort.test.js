import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.js';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.js';

function setup({ walls = [] } = {}) {
  const cfg = structuredClone(config);
  cfg.enemies.guard.fire.aimError = 0;
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, input, map: testMap({ walls }) });
  const hostage = g.civilians.spawn({ id: 'hostage-1', role: 'hostage', position: { x: 0, y: 0, z: -1 } });
  return { g, input, hostage };
}

test('recruitment requires reach and line of sight', () => {
  const { g, input, hostage } = setup({
    walls: [{ x1: -5, z1: -0.6, x2: 5, z2: -0.6, height: 3, thickness: 0.1 }],
  });
  assert.equal(hostage.state, 'cower');
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'cower', 'cannot recruit through the wall');
  g.player.pos.z = 4;
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'cower', 'cannot recruit from out of reach');
});

test('a guard bullet can kill an escorted hostage standing in front of the player', () => {
  const { g, input, hostage } = setup();
  input.tap('interact');
  step(g);
  assert.equal(hostage.state, 'escort');
  const deaths = [];
  g.events.on('entity-died', payload => deaths.push(payload));
  g.enemies.spawn({ position: { x: 0, y: 0, z: -8 }, yaw: Math.PI });
  run(g, 0.45);
  assert.deepEqual(deaths, [{ entity: hostage.id, kind: 'hostage' }]);
  assert.equal(g.health.hp, g.health.max, 'hostage intercepted the shot');
});
