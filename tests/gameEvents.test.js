import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { EVENTS } from '../src/game/events.js';
import { makeHeadlessGame, testMap } from './helpers/headlessGame.js';

test('the game event inventory matches the documented contract events', () => {
  const contracts = readFileSync(new URL('../docs/CONTRACTS.md', import.meta.url), 'utf8');
  const section = contracts.split('## Events')[1].split('## Mission')[0];
  const documented = [...section.matchAll(/^\| \x60([a-z-]+)\x60 \|/gm)].map(([, name]) => name);
  assert.deepEqual(Object.values(EVENTS).sort(), documented.sort());
});

test('live death producers emit the actor kind exactly once per death', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const position = { x: 0, y: 0, z: -3 };
  const enemy = g.enemies.spawn({ position });
  const civilian = g.civilians.spawn({ position });
  const hostage = g.civilians.spawn({ id: 'hostage-1', role: 'hostage', position });
  const deaths = [];
  g.events.on('entity-died', payload => deaths.push(payload));

  for (const actor of [enemy, civilian, hostage]) {
    const hit = { actorId: actor.id, damage: actor.health, point: position };
    g.events.emit('actor-hit', hit);
    g.events.emit('actor-hit', hit);
  }
  g.events.emit('player-hit', { damage: g.health.max });
  g.events.emit('player-hit', { damage: g.health.max });

  assert.deepEqual(deaths, [
    { entity: enemy.id, kind: 'enemy' },
    { entity: civilian.id, kind: 'civilian' },
    { entity: hostage.id, kind: 'hostage' },
    { entity: 'player', kind: 'player' },
  ]);
});
