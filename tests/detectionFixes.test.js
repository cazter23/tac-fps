import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.js';
import { loadMission } from '../src/mission/loadMission.js';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.js';

function scenario(enemySpawns, { cfg = structuredClone(config), configure = () => {}, map = testMap() } = {}) {
  const mission = loadMission('graybox-dev');
  mission.insertionPoints = [{ id: 'test', position: { x: 0, y: 0, z: 0 }, yaw: 0 }];
  mission.extractionPoint = { position: { x: 20, y: 0, z: 20 } };
  mission.alertRules = [];
  mission.civilianSpawns = [];
  mission.enemySpawns = enemySpawns;
  configure(mission);
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, mission, map, input });
  g.health.god = true;
  return g;
}

const guard = (id, x, z, yaw = 0) => ({ id, position: { x, y: 0, z }, yaw });
function fire(g) {
  g.input.tap('fire');
  step(g);
}

test('an isolated guard killed from behind at 10 m cannot report the shot', () => {
  const g = scenario([guard('sentry', 0, -10)]);
  const calls = [];
  g.events.on('callin-started', call => calls.push(call));
  fire(g);
  assert.equal(g.enemies.list[0].alive, false);
  run(g, 2);
  assert.equal(g.missionRunner.alertLevel, 'unaware');
  assert.deepEqual(calls, []);
});

for (const { label, health, alive } of [
  { label: 'killing', health: 100, alive: false },
  { label: 'wounding', health: 150, alive: true },
]) {
  test(`${label} a guard mid-call interrupts it without starting another call from the same shot`, () => {
    const cfg = structuredClone(config);
    cfg.enemies.guard.health = health;
    cfg.enemies.guard.vision.range = 0;
    cfg.enemies.guard.hearing.alertSeconds = 10; // keep the caller still while aiming
    const g = scenario([guard('caller', 0, -10)], { cfg });
    const calls = [];
    for (const name of ['callin-started', 'callin-interrupted', 'callin-completed']) {
      g.events.on(name, () => calls.push(name));
    }
    g.player.yaw = Math.PI / 2;
    fire(g);
    run(g, 0.5);
    g.player.yaw = 0;
    g.player.pitch = 0;
    fire(g);
    run(g, 2);
    assert.equal(g.enemies.list[0].alive, alive);
    assert.equal(g.missionRunner.alertLevel, 'unaware');
    assert.deepEqual(calls, ['callin-started', 'callin-interrupted']);
  });
}
