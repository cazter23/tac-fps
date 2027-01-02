import assert from 'node:assert/strict';
import test from 'node:test';
import { feel } from '../src/config/feel.ts';
import { mapGraph } from '../src/config/mapGraph.ts';
import { missions } from '../src/config/missions/index.ts';
import { nightingale } from '../src/config/maps/nightingale.ts';
import { recon } from '../src/config/recon.ts';
import { worldBuild } from '../src/config/worldBuild.ts';
import { createEventBus } from '../src/game/events.ts';
import { validateMap } from '../src/mapgraph/validateMap.ts';
import { validateMission } from '../src/mission/validateMission.ts';
import { createTagging } from '../src/recon/tagging.ts';
import { buildGraphWorld } from '../src/world/graphWorld.ts';
import type { ConsequenceKind, Footprint, MissionData, WorldData } from '../src/types/index.ts';
import { stairwellMap } from './helpers/mapGraph.ts';
import { asInvalid } from './helpers/typing.ts';

const position = { x: 0, y: 0, z: 0 };

function baseMission(): MissionData {
  return {
    id: 'test-mission',
    name: 'Test Mission',
    mapId: 'compound',
    difficulty: 1,
    timeOfDay: 'night',
    briefingText: 'Clear the compound.',
    objectives: [{
      id: 'rescue-1',
      type: 'rescue',
      target: 'hostage-1',
      optional: false,
      state: 'pending',
      completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
      failOn: { event: 'entity-died', entity: 'hostage-1' },
    }],
    enemySpawns: [{ id: 'guard-1', position, archetype: 'guard' }],
    civilianSpawns: [{ id: 'hostage-1', role: 'hostage', archetype: 'civilian', position, behavior: 'cower' }],
    itemSpawns: [{ id: 'intel-1', position }],
    reinforcementSpawns: {
      'east-gate': [{ archetype: 'guard', position, yaw: 0, patrolRoute: [position] }],
    },
    insertionPoints: [{ id: 'gate', name: 'Gate', position, exposure: 'high' }],
    extractionPoint: { position },
    intel: { estimatedEnemies: '1', notes: 'Single guard.' },
  };
}

test('createTagging honors injected tuning without mutating global recon config', () => {
  const before = { ...recon };
  const events = createEventBus();
  const custom = { maxTags: 2, spotSeconds: 1.2, identifySeconds: 3.0 };
  const registry = createTagging(events, custom);

  assert.equal(registry.observe({ entity: 'a', position, observedSeconds: 0.9 }), false);
  assert.equal(registry.observe({ entity: 'a', position, observedSeconds: 1.2 }), true);
  assert.equal(registry.tags.get('a')?.level, 'spotted');
  assert.equal(registry.observe({ entity: 'a', position, observedSeconds: 2.5 }), false);
  assert.equal(registry.observe({ entity: 'a', position, observedSeconds: 3.0 }), true);
  assert.equal(registry.tags.get('a')?.level, 'identified');

  assert.equal(registry.observe({ entity: 'b', position, observedSeconds: 1.2 }), true);
  assert.equal(registry.observe({ entity: 'c', position, observedSeconds: 1.2 }), false);
  assert.equal(registry.tags.size, 2);

  assert.deepEqual(recon, before);
  registry.dispose();
});

test('validateMap honors injected feel and mapGraph overrides', () => {
  const map = stairwellMap();
  const base = validateMap(map);
  assert.deepEqual(base.errors, []);
  assert.deepEqual(base.warnings, []);

  const strict = validateMap(map, {
    feel: {
      body: { radius: 0.5, standHeight: feel.body.standHeight },
      move: { stepHeight: feel.move.stepHeight },
      vault: { minHeight: feel.vault.minHeight, maxHeight: feel.vault.maxHeight },
    },
    mapGraph: {
      stairs: { maxPitchDegrees: 20 },
    },
  });
  assert.deepEqual(strict.errors, []);
  assert.equal(strict.warnings.length, 1);
  assert.match(strict.warnings[0], /too steep/);
  assert.match(strict.warnings[0], /0\.5 m/);
  assert.match(strict.warnings[0], /20°/);

  assert.equal(feel.body.radius, 0.3);
  assert.equal(mapGraph.stairs.maxPitchDegrees, 35);
});

test('buildGraphWorld adjusts stair shaft opening and railing clearance for injected bodyRadius', () => {
  const smallWorld = buildGraphWorld(nightingale, worldBuild, { bodyRadius: 0.1 });
  const defaultWorld = buildGraphWorld(nightingale, worldBuild);
  const largeWorld = buildGraphWorld(nightingale, worldBuild, { bodyRadius: 0.7 });

  const smallShaft = smallWorld.stairs.find(s => s.id === 'west-stairs')?.shaft;
  const defaultShaft = defaultWorld.stairs.find(s => s.id === 'west-stairs')?.shaft;
  const largeShaft = largeWorld.stairs.find(s => s.id === 'west-stairs')?.shaft;
  assert.ok(smallShaft && defaultShaft && largeShaft);

  const length = (shaft: Footprint) => shaft.maxZ - shaft.minZ;
  assert.ok(length(smallShaft) < length(defaultShaft), 'smaller bodyRadius needs shorter shaft opening');
  assert.ok(length(largeShaft) > length(defaultShaft), 'larger bodyRadius needs longer shaft opening');

  const railCount = (world: WorldData) => world.staticBoxes.filter(b => b.kind === 'railing' && b.portalId === 'west-stairs').length;
  assert.equal(railCount(defaultWorld), 3);
  assert.ok(railCount(largeWorld) < railCount(defaultWorld), 'larger bodyRadius removes narrow walkway railings');
});

test('validateMission accepts all registered missions', () => {
  for (const [id, mission] of Object.entries(missions)) {
    assert.deepEqual(validateMission(mission), [], `mission ${id} should validate cleanly`);
  }
});

test('validateMission validates briefingText and civilianSpawns archetype when present', () => {
  assert.deepEqual(validateMission(baseMission()), []);

  const badBriefing = baseMission();
  badBriefing.briefingText = '   ';
  assert.ok(validateMission(badBriefing).some(e => e.startsWith('briefingText:')));

  const badCiv = baseMission();
  badCiv.civilianSpawns[0].archetype = '';
  assert.ok(validateMission(badCiv).some(e => e.startsWith('civilianSpawns[0].archetype:')));
});

test('validateMission validates reinforcementSpawns shape, fields, and explicit id uniqueness', () => {
  const nonObject = baseMission();
  nonObject.reinforcementSpawns = asInvalid([]);
  assert.ok(validateMission(nonObject).some(e => e.startsWith('reinforcementSpawns:')));

  const emptySite = baseMission();
  emptySite.reinforcementSpawns = { '   ': [{ archetype: 'guard', position }] };
  assert.ok(validateMission(emptySite).some(e => e.startsWith('reinforcementSpawns:')));

  const emptyGroup = baseMission();
  emptyGroup.reinforcementSpawns = { 'east-gate': [] };
  assert.ok(validateMission(emptyGroup).some(e => e.startsWith('reinforcementSpawns.east-gate:')));

  const badFields = baseMission();
  badFields.reinforcementSpawns = {
    'east-gate': [{ archetype: '', position: { x: 0, y: NaN, z: 0 }, yaw: Infinity, patrolRoute: asInvalid([null]) }],
  };
  const errs = validateMission(badFields);
  assert.ok(errs.some(e => e.startsWith('reinforcementSpawns.east-gate[0].archetype:')));
  assert.ok(errs.some(e => e.startsWith('reinforcementSpawns.east-gate[0].position:')));
  assert.ok(errs.some(e => e.startsWith('reinforcementSpawns.east-gate[0].yaw:')));
  assert.ok(errs.some(e => e.startsWith('reinforcementSpawns.east-gate[0].patrolRoute[0]:')));

  const dupId = baseMission();
  dupId.reinforcementSpawns = {
    'east-gate': [
      { id: 'guard-1', archetype: 'guard', position },
    ],
  };
  assert.ok(validateMission(dupId).some(e => e.startsWith('reinforcementSpawns.east-gate[0].id:')));

  const validExplicitId = baseMission();
  validExplicitId.reinforcementSpawns = {
    'east-gate': [{ id: 'reinf-1', archetype: 'guard', position }],
  };
  assert.deepEqual(validateMission(validExplicitId), []);
});

test('validateMission checks alertRules target referential integrity', () => {
  const valid = baseMission();
  valid.alertRules = [
    { level: 'alarm', effect: 'reinforcements', target: 'east-gate' },
    { level: 'alarm', effect: 'hostage-execution', target: 'hostage-1' },
    { level: 'alarm', effect: 'intel-wiped', target: 'intel-1' },
    { level: 'alarm', effect: 'target-flees', target: 'guard-1' },
    { level: 'alarm', effect: 'reinforcements' },
  ];
  assert.deepEqual(validateMission(valid), []);

  const missingSite = baseMission();
  missingSite.alertRules = [{ level: 'alarm', effect: 'reinforcements', target: 'unknown-site' }];
  const siteErrs = validateMission(missingSite);
  assert.equal(siteErrs.length, 1);
  assert.match(siteErrs[0], /^alertRules\[0\]\.target: expected a declared reinforcement site$/);

  for (const effect of ['hostage-execution', 'intel-wiped', 'target-flees'] as const satisfies readonly ConsequenceKind[]) {
    const missingEntity = baseMission();
    missingEntity.alertRules = [{ level: 'alarm', effect, target: 'missing-entity' }];
    const errs = validateMission(missingEntity);
    assert.equal(errs.length, 1);
    assert.match(errs[0], /^alertRules\[0\]\.target: expected a declared entity id$/);
  }
});
