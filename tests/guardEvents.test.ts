import assert from 'node:assert/strict';
import test from 'node:test';
import type { EventMap } from '../src/types/index.ts';
import { makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.ts';

test('guards report one sight loss for a glimpse and one for confirmed contact', () => {
  const g = makeHeadlessGame({ map: testMap() });
  g.health.god = true;
  const guard = g.enemies.spawn({ position: { x: 0, y: 0, z: -8 }, yaw: Math.PI });
  const lost: EventMap['player-sight-lost'][] = [];
  g.events.on('player-sight-lost', payload => lost.push(payload));
  step(g);
  const seen = { ...guard.lastSeen! };
  g.player.pos.z = 20;
  g.player.pos.x = 28;
  run(g, 0.5);
  assert.deepEqual(lost, [{ entity: guard.id, position: seen }]);

  g.player.pos.x = 0;
  g.player.pos.z = 0;
  run(g, 0.5);
  assert.equal(guard.state, 'engage');
  g.player.pos.x = 28;
  g.player.pos.z = 20;
  run(g, 0.5);
  assert.equal(lost.length, 2);
  assert.deepEqual(lost[1], lost[0]);
});

test('investigation emits its result once after giving up or finding the player', () => {
  for (const foundCause of [false, true]) {
    const g = makeHeadlessGame({ map: testMap() });
    g.health.god = true;
    g.player.pos.z = 22;
    g.player.pos.x = 28;
    const position = { x: 0, y: 0, z: -8 };
    const guard = g.enemies.spawn({ position, yaw: Math.PI });
    const results: EventMap['investigation-ended'][] = [];
    g.events.on('investigation-ended', payload => results.push(payload));
    g.events.emit('sound', { type: 'footstep', position, loudness: 1 });
    run(g, 1.5);
    assert.equal(guard.state, 'search');
    if (foundCause) {
      g.player.pos.x = 0;
      g.player.pos.z = 0;
    }
    run(g, 6);
    assert.equal(results.length, 1);
    assert.equal(results[0].entity, guard.id);
    assert.equal(results[0].foundCause, foundCause);
  }
});
