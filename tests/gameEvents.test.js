import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { EVENTS } from '../src/game/events.ts';
import { makeHeadlessGame, testMap } from './helpers/headlessGame.js';

test('source emitters match the live events in the documented contract', () => {
  const contracts = readFileSync(new URL('../docs/CONTRACTS.md', import.meta.url), 'utf8');
  const section = contracts.split('## Events')[1].split('## Mission')[0];
  const rows = [...section.matchAll(/^\| \x60([a-z-]+)\x60 \| (.*)$/gm)];
  const documented = rows.map(([, name]) => name);
  const live = rows.filter(([, , details]) => !details.includes('| Planned')).map(([, name]) => name);
  const root = fileURLToPath(new URL('../src/', import.meta.url));
  const sources = readdirSync(root, { recursive: true }).filter(
    path => (path.endsWith('.js') || path.endsWith('.ts')) && !path.startsWith('types/') && !path.startsWith('types\\'),
  );
  const emitted = new Set();
  for (const path of sources) {
    const source = readFileSync(join(root, path), 'utf8');
    for (const [, argument] of source.matchAll(/\.emit\(\s*([^,\r\n]+),/g)) {
      const literal = argument.match(/^['"]([a-z-]+)['"]$/);
      assert.ok(literal, `Nonliteral event in ${path}: ${argument}`);
      emitted.add(literal[1]);
    }
  }
  assert.deepEqual(Object.values(EVENTS).sort(), documented.sort());
  assert.deepEqual([...emitted].sort(), live.sort());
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
    { entity: civilian.id, kind: 'civilian', source: 'player' },
    { entity: hostage.id, kind: 'hostage', source: 'player' },
    { entity: 'player', kind: 'player' },
  ]);
});
