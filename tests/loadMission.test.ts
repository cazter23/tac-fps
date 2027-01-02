import assert from 'node:assert/strict';
import test from 'node:test';
import { missions } from '../src/config/missions/index.ts';
import { deploymentBlock } from '../src/config/maps/index.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import type { MissionData } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

test('loads every registered mission and covers all three operation types', () => {
  const catalog = Object.keys(missions).map(loadMission);
  assert.deepEqual(new Set(catalog.map(mission => mission.objectives[0].type)),
    new Set(['rescue', 'hvt', 'intel']));
});

test('mission copies are isolated from subsequent loads', () => {
  const mission = loadMission('rescue-01');
  mission.objectives[0].state = 'failed';
  assert.equal(loadMission(mission.id).objectives[0].state, 'pending');
});

test('rejects unknown IDs and reports invalid registered data', () => {
  assert.throws(() => loadMission('toString'), /Unknown mission/);
  missions.invalid = asInvalid<MissionData>({ ...missions['rescue-01'], extractionPoint: null });
  try {
    assert.throws(() => loadMission('invalid'), /Invalid mission "invalid".*extractionPoint/);
  } finally {
    delete missions.invalid;
  }
});

test('the graybox rescue loads with two insertions and both required objectives', () => {
  const mission = loadMission('graybox-dev');
  assert.deepEqual(mission.insertionPoints.map(point => point.id), ['gate', 'east']);
  assert.deepEqual(mission.objectives.filter(objective => !objective.optional)
    .map(objective => objective.completeOn.entity), ['hostage-1', 'player']);
  assert.equal(mission.civilianSpawns.find(spawn => spawn.id === 'hostage-1')?.role, 'hostage');
  assert.equal(deploymentBlock(mission), null);
  // Nightingale deploys since the MapGraph builder (task 004); Proxy's map is still a placeholder.
  assert.equal(deploymentBlock(loadMission('nightingale')), null);
  assert.match(deploymentBlock(loadMission('proxy')) ?? '', /map cannot be built/);
});

test('every rescue objective names a hostage-role spawn', () => {
  for (const id of Object.keys(missions)) {
    const mission = loadMission(id);
    for (const objective of mission.objectives.filter(entry => entry.type === 'rescue')) {
      assert.equal(mission.civilianSpawns.find(spawn => spawn.id === objective.target)?.role, 'hostage', id);
    }
  }
  assert.match(deploymentBlock(loadMission('proxy')) ?? '', /map cannot be built/i);
  const lullaby = loadMission('lullaby');
  assert.match(deploymentBlock(lullaby, { [lullaby.mapId]: {} }) ?? '', /capturing a target is planned/i);
});

