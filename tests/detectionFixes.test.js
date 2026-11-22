// Task 006: detection and alert fixes, through the real game (createGame) on a live mission.
import assert from 'node:assert/strict';
import test from 'node:test';
import { config } from '../src/config/index.js';
import { yawTo } from '../src/enemies/ai/perception.js';
import { loadMission } from '../src/mission/loadMission.js';
import { createScriptedInput, makeHeadlessGame, run, step } from './helpers/headlessGame.js';

// The open yard of Graybox Rescue, well away from walls and the other guards.
const YARD = { x: 0, y: 0, z: 8 };

// A live Graybox Rescue attempt with no guards, the player standing in the yard (in god mode,
// so a guard who turns and shoots doesn't end the attempt).
export function yardGame({ cfg = config } = {}) {
  const input = createScriptedInput();
  const g = makeHeadlessGame({ config: cfg, mission: loadMission('graybox-dev'), input });
  g.debug.toggleGod();
  g.enemies.clear();
  g.player.respawn({ ...YARD, yaw: 0 });
  return { g, input };
}

// A guard `metres` straight ahead of the player along −Z, facing `facing` (radians).
export function guardAhead(g, id, metres, { facing = 0, dx = 0 } = {}) {
  return g.enemies.spawn({ id, position: { x: YARD.x + dx, y: 0, z: YARD.z - metres }, yaw: facing });
}

// Face `target` and pull the trigger once.
export function shootAt(g, input, target) {
  g.player.yaw = yawTo(g.player.pos, target.position);
  g.player.pitch = 0;
  input.tap('fire');
  step(g);
}

test('H1: a lone guard shot dead from 10 m behind does not raise Alarm', () => {
  const { g, input } = yardGame();
  const guard = guardAhead(g, 'lone', 10);   // facing −Z: his back is to the player
  shootAt(g, input, guard);
  assert.equal(guard.alive, false, 'the rifle kills in one hit');
  run(g, 5);
  assert.notEqual(g.missionRunner.alertLevel, 'alarm');
});

test('a guard who hears the shot calls it in: Alarm after the call-in time, unless he is dropped first', () => {
  const { callinSeconds } = config.enemies.guard.hearing;
  for (const dropHim of [false, true]) {
    const { g, input } = yardGame();
    const target = guardAhead(g, 'target', 10);
    const witness = guardAhead(g, 'witness', 10, { dx: 6 });
    const calls = [];
    for (const name of ['callin-started', 'callin-interrupted', 'callin-completed']) {
      g.events.on(name, ({ entity }) => calls.push([name, entity]));
    }
    shootAt(g, input, target);
    assert.deepEqual(calls, [['callin-started', 'witness']]);
    run(g, callinSeconds - 0.3);
    assert.notEqual(g.missionRunner.alertLevel, 'alarm', 'still calling it in');
    if (dropHim) {
      shootAt(g, input, witness);
      assert.equal(witness.alive, false);
    }
    run(g, 0.5);
    if (dropHim) {
      assert.deepEqual(calls.at(-1), ['callin-interrupted', 'witness']);
      run(g, 5);
      assert.notEqual(g.missionRunner.alertLevel, 'alarm');
    } else {
      assert.deepEqual(calls.at(-1), ['callin-completed', 'witness']);
      assert.equal(g.missionRunner.alertLevel, 'alarm');
    }
  }
});
