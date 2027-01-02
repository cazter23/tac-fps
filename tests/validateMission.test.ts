import assert from 'node:assert/strict';
import test from 'node:test';
import { validateMission } from '../src/mission/validateMission.ts';
import type { MissionData } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

const position = { x: 0, y: 0, z: 0 };
const fixture: MissionData = {
  id: 'rescue', name: 'Rescue', mapId: 'compound', difficulty: 1, timeOfDay: 'night',
  objectives: [{
    id: 'extract', type: 'rescue', target: 'hostage', optional: false, state: 'pending',
    completeOn: { event: 'entity-reached', entity: 'hostage', zone: 'extraction' },
    failOn: { event: 'entity-died', entity: 'hostage' },
  }],
  enemySpawns: [{ id: 'guard', position, archetype: 'guard', patrolRoute: [position] }],
  civilianSpawns: [{ id: 'hostage', role: 'hostage', position, behavior: 'cower' }],
  insertionPoints: [{ id: 'gate', name: 'Gate', position, exposure: 'high' }],
  extractionPoint: { position },
  intel: { estimatedEnemies: '1', notes: 'Find the hostage.' },
};

test('accepts a contract-shaped mission', () => assert.deepEqual(validateMission(fixture), []));
test('rejects a non-object mission', () => assert.match(validateMission(null)[0], /^mission:/));

test('arrival conditions require a player or hostage and both conditions require known events', () => {
  const mission = structuredClone(fixture);
  mission.objectives[0].completeOn.entity = 'guard';
  mission.objectives[0].failOn!.event = asInvalid('bogus-event');
  assert.match(validateMission(mission).join('\n'), /completeOn.entity: expected the player or a hostage spawn/);
  assert.match(validateMission(mission).join('\n'), /failOn.event: expected a known event name/);
});

const invalidCases: Array<[string, (m: MissionData) => void]> = [
  ['id', m => Reflect.deleteProperty(m, 'id')],
  ['name', m => { m.name = ' '; }],
  ['mapId', m => Reflect.deleteProperty(m, 'mapId')],
  ['timeOfDay', m => Reflect.deleteProperty(m, 'timeOfDay')],
  ['difficulty', m => { m.difficulty = 1.5; }],
  ['enemySpawns', m => { m.enemySpawns = asInvalid(null); }],
  ['enemySpawns[0]', m => { m.enemySpawns[0] = asInvalid(null); }],
  ['enemySpawns[0].id', m => Reflect.deleteProperty(m.enemySpawns[0], 'id')],
  ['enemySpawns[0].position', m => { m.enemySpawns[0].position = { x: NaN, y: 0, z: 0 }; }],
  ['enemySpawns[0].archetype', m => Reflect.deleteProperty(m.enemySpawns[0], 'archetype')],
  ['enemySpawns[0].patrolRoute', m => { m.enemySpawns[0].patrolRoute = asInvalid({}); }],
  ['enemySpawns[0].patrolRoute[0]', m => { m.enemySpawns[0].patrolRoute = asInvalid([null]); }],
  ['enemySpawns[0].patrolRoute[0]', m => { m.enemySpawns[0].patrolRoute = asInvalid([{ x: 0, z: 0 }]); }],
  ['enemySpawns[0].id', m => { m.enemySpawns[0].id = 'player'; }],
  ['civilianSpawns[0].role', m => { m.civilianSpawns[0].role = asInvalid('guard'); }],
  ['insertionPoints[0].yaw', m => { m.insertionPoints[0].yaw = asInvalid('west'); }],
  ['civilianSpawns[0].id', m => { m.civilianSpawns[0].id = 'guard'; }],
  ['civilianSpawns[0].behavior', m => { m.civilianSpawns[0].behavior = asInvalid('patrol'); }],
  ['itemSpawns[0].id', m => { m.itemSpawns = [{ id: 'hostage', position }]; }],
  ['insertionPoints', m => { m.insertionPoints = []; }],
  ['insertionPoints[0].name', m => Reflect.deleteProperty(m.insertionPoints[0], 'name')],
  ['insertionPoints[0].exposure', m => Reflect.deleteProperty(m.insertionPoints[0], 'exposure')],
  ['extractionPoint', m => Reflect.deleteProperty(m, 'extractionPoint')],
  ['extractionPoint.position', m => { m.extractionPoint.position = asInvalid({ x: 0, z: 0 }); }],
  ['intel', m => Reflect.deleteProperty(m, 'intel')],
  ['intel.estimatedEnemies', m => { m.intel.estimatedEnemies = asInvalid(1); }],
  ['intel.notes', m => Reflect.deleteProperty(m.intel, 'notes')],
  ['objectives', m => { m.objectives = []; }],
  ['objectives', m => { m.objectives[0].optional = true; }],
  ['objectives[1].id', m => { m.objectives.push(m.objectives[0]); }],
  ['objectives[0].target', m => { m.objectives[0].target = 'missing'; }],
  ['objectives[0].type', m => { m.objectives[0].type = asInvalid('escort'); }],
  ['objectives[0].optional', m => Reflect.deleteProperty(m.objectives[0], 'optional')],
  ['objectives[0].state', m => { m.objectives[0].state = asInvalid('ready'); }],
  ['objectives[0].completeOn', m => Reflect.deleteProperty(m.objectives[0], 'completeOn')],
  ['objectives[0].completeOn.event', m => Reflect.deleteProperty(m.objectives[0].completeOn, 'event')],
  ['objectives[0].failOn.entity', m => { m.objectives[0].failOn!.entity = 'missing'; }],
];

for (const [path, breakMission] of invalidCases) {
  test(`reports invalid ${path}`, () => {
    const mission = structuredClone(fixture);
    breakMission(mission);
    assert.ok(validateMission(mission).some(error => error.startsWith(`${path}:`)));
  });
}
