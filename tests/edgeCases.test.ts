import assert from 'node:assert/strict';
import test from 'node:test';
import { createGame } from '../src/game/createGame.ts';
import { createProfile } from '../src/progression/profile.ts';
import type { ContractInvoice, MissionData, StorageAdapter } from '../src/types/index.ts';
import { createNavGrid, type CreateNavGridOptions } from '../src/world/navGrid.ts';
import { makeHeadlessGame, testMap } from './helpers/headlessGame.ts';
import { asInvalid } from './helpers/typing.ts';

test('enemyManager.spawn and civilianManager.spawn reject unknown or prototype archetype keys', () => {
  const g = makeHeadlessGame({ map: testMap() });
  assert.throws(() => g.enemies.spawn({ archetype: 'compoundResponse', position: { x: 0, y: 0, z: -4 } }), /unknown enemy archetype/);
  assert.throws(() => g.enemies.spawn({ archetype: 'toString', position: { x: 0, y: 0, z: -4 } }), /unknown enemy archetype/);
  assert.throws(() => g.civilians.spawn({ archetype: 'toString', position: { x: 0, y: 0, z: -4 } }), /unknown civilian archetype/);
  assert.equal(g.debug.spawnEnemy({ archetype: 'compoundResponse' }), null);
});

test('createGame throws a clear error for an unknown weapon id in loadout', () => {
  assert.throws(
    () => createGame({ map: testMap(), loadout: { primary: 'nonexistent-gun', secondary: 'pistol-basic', gadgets: [] } }),
    /Unknown weapon: nonexistent-gun/,
  );
});

test('navGrid ignores a walled-in stair flight instead of throwing', () => {
  const world: CreateNavGridOptions['world'] = {
    size: 20,
    floors: [{ floor: 0, y: 0 }, { floor: 1, y: 3 }],
    boxes: [
      { min: { x: -10, y: -0.5, z: -10 }, max: { x: 10, y: 0, z: 10 }, kind: 'floor' },
      { min: { x: -0.6, y: 0, z: -2.5 }, max: { x: 0.6, y: 1.5, z: -1.5 }, kind: 'stairs' },
      { min: { x: -10, y: 3, z: -10 }, max: { x: 10, y: 6, z: 10 }, kind: 'wall' },
    ],
    stairs: [{
      id: 'blocked-stair',
      axis: 'z',
      up: -1,
      lower: { x: 0, y: 0, z: 0 },
      upper: { x: 0, y: 3, z: -4 },
      lowerY: 0,
      upperY: 3,
      lowerFloor: 0,
      upperFloor: 1,
      width: 1.2,
      run: 4,
      rise: 3,
      steps: 15,
      riser: 0.2,
      tread: 4 / 15,
      pitchDegrees: 36.9,
      from: -4,
      to: 0,
      centre: 0,
      lowerRoomId: 'a',
      upperRoomId: 'b',
      shaft: { minX: -0.6, maxX: 0.6, minZ: -4, maxZ: 0 },
    }],
  };
  const nav = createNavGrid({ world, radius: 0.3, cell: 0.25 });
  assert.equal(nav.locate({ x: 0, y: 1.5, z: -2 }).flight, undefined);
  assert.doesNotThrow(() => nav.findPath({ x: 0, y: 1.5, z: -2 }, { x: 3, y: 0, z: 3 }));
});

test('missionRunner ignores a reinforcement consequence when no reinforcementSpawns are authored', () => {
  const mission: MissionData = {
    id: 'no-reinf',
    name: 'No Reinforcements',
    mapId: 'graybox',
    difficulty: 1,
    timeOfDay: 'night',
    objectives: [{
      id: 'extract',
      type: 'extract',
      target: 'player',
      optional: false,
      state: 'pending',
      completeOn: { event: 'entity-reached', entity: 'player', zone: 'extraction' },
    }],
    enemySpawns: [],
    civilianSpawns: [],
    itemSpawns: [],
    alertRules: [{ level: 'alarm', effect: 'reinforcements', delaySeconds: 10 }],
    insertionPoints: [{ id: 'a', name: 'A', position: { x: 0, y: 0, z: 5 }, exposure: 'low' }],
    extractionPoint: { position: { x: 0, y: 0, z: -5 } },
    intel: { estimatedEnemies: '0', notes: '' },
  };
  const g = createGame({ map: testMap(), mission });
  g.events.emit('callin-started', { entity: 'g1' });
  g.events.emit('callin-completed', { entity: 'g1' });
  for (let i = 0; i < 700; i++) g.update(g.dt);
  assert.equal(g.enemies.list.length, 0);
});

test('profile settlement receipts ignore malformed non-object storage values', () => {
  const store = new Map<string, string>([['tac-fps.profile', JSON.stringify({ version: 5, settlementReceipts: 'corrupt' })]]);
  const storage: StorageAdapter = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v); } };
  const profile = createProfile(storage);
  assert.equal(profile.settlementReceipt('0'), null);
  const invoice = asInvalid<ContractInvoice>({ deposit: 0, balanceDue: 100, total: 100, intelCost: 0, net: 100, performanceAward: 100, stealthBonus: 0, civilianPenalty: 0 });
  profile.saveSettlement(profile.load(), 'dep-1', invoice);
  const raw = store.get('tac-fps.profile');
  assert.ok(raw !== undefined);
  const saved = JSON.parse(raw) as { settlementReceipts: Record<string, unknown> };
  assert.deepEqual(Object.keys(saved.settlementReceipts), ['dep-1']);
});
