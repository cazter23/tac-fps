import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { EVENTS } from '../src/game/events.ts';
import type { EventMap } from '../src/types/index.ts';
import { createScriptedInput, makeHeadlessGame, step, testMap } from './helpers/headlessGame.ts';

test('source emitters match EVENTS and the live entries in src/types/events.ts', () => {
  const eventTypes = readFileSync(new URL('../src/types/events.ts', import.meta.url), 'utf8');
  const mapBlock = eventTypes.match(/export interface EventMap \{([\s\S]*?)\r?\n\}/);
  assert.ok(mapBlock, 'Could not find EventMap interface in src/types/events.ts');
  const rows = [...mapBlock[1].matchAll(/^\s+(?:'([a-z-]+)'|([a-z-]+)):\s+([^\r\n]+)$/gm)];
  const declared = rows.map(([, quoted, bare]) => quoted ?? bare);
  const live = rows
    .filter(([, , , details]) => !details.includes('// Planned'))
    .map(([, quoted, bare]) => quoted ?? bare);

  const root = fileURLToPath(new URL('../src/', import.meta.url));
  const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
    path => path.endsWith('.ts') && !path.startsWith('types/') && !path.startsWith('types\\'),
  );
  const emitted = new Set<string>();
  for (const path of sources) {
    const source = readFileSync(join(root, path), 'utf8');
    for (const [, argument] of source.matchAll(/\.emit\(\s*([^,\r\n]+),/g)) {
      const literal = argument.match(/^['"]([a-z-]+)['"]$/);
      assert.ok(literal, `Nonliteral event in ${path}: ${argument}`);
      emitted.add(literal[1]);
    }
  }
  assert.deepEqual(Object.values(EVENTS).sort(), declared.sort());
  assert.deepEqual([...emitted].sort(), live.sort());
});

test('live death producers emit the actor kind exactly once per death', () => {
  const g = makeHeadlessGame({ map: testMap() });
  const position = { x: 0, y: 0, z: -3 };
  const enemy = g.enemies.spawn({ position });
  const civilian = g.civilians.spawn({ position });
  const hostage = g.civilians.spawn({ id: 'hostage-1', role: 'hostage', position });
  const deaths: EventMap['entity-died'][] = [];
  g.events.on('entity-died', payload => deaths.push(payload));

  for (const actor of [enemy, civilian, hostage]) {
    const hit = { actorId: actor.id, damage: actor.health, point: position };
    g.events.emit('actor-hit', hit);
    g.events.emit('actor-hit', hit);
  }
  g.events.emit('player-hit', { damage: g.health.max });
  g.events.emit('player-hit', { damage: g.health.max });

  assert.deepEqual(deaths, [
    { entity: enemy.id, kind: 'enemy', position, source: 'player' },
    { entity: civilian.id, kind: 'civilian', position, source: 'player' },
    { entity: hostage.id, kind: 'hostage', position, source: 'player' },
    { entity: 'player', kind: 'player' },
  ]);
});

test('weapon damage settles before actor-hit observers and shot-resolved reactions', () => {
  for (const kind of ['enemy', 'civilian'] as const) {
    const input = createScriptedInput();
    const g = makeHeadlessGame({ input, map: testMap() });
    const manager = kind === 'enemy' ? g.enemies : g.civilians;
    const target = manager.spawn({ position: { x: 0, y: 0, z: -3 } });
    const order: Array<['death', string] | ['hit', string, boolean] | ['resolved', string | undefined, boolean]> = [];
    g.events.on('entity-died', ({ entity }) => order.push(['death', entity]));
    g.events.on('actor-hit', ({ actorId }) => order.push(['hit', actorId, target.alive]));
    g.events.on('shot-resolved', ({ hit }) => order.push(['resolved', hit && 'actorId' in hit ? hit.actorId : undefined, target.alive]));
    input.tap('fire');
    step(g);
    assert.deepEqual(order, [
      ['death', target.id],
      ['hit', target.id, false],
      ['resolved', target.id, false],
    ]);
  }
});
