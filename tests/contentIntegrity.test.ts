import assert from 'node:assert/strict';
import test from 'node:test';
import { audioBank } from '../src/config/audioBank.ts';
import { contractPool, grayboxOffer } from '../src/config/contracts.ts';
import { config } from '../src/config/index.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { validateMap } from '../src/mapgraph/validateMap.ts';
import { isMapGraph } from '../src/world/graphWorld.ts';

test('every registered weapon has a valid audio cue, asset fit, and matching id', () => {
  for (const [id, def] of Object.entries(config.weapons)) {
    assert.equal(def.id, id, `weapon key ${id} must match def.id`);
    assert.ok(Object.hasOwn(audioBank, def.audioCueId), `weapon ${id} references unknown audioCueId ${def.audioCueId}`);
    assert.ok(Object.hasOwn(config.assets.weapons, id), `weapon ${id} is missing an assets.weapons entry`);
  }
  assert.ok(Object.hasOwn(config.weapons, config.defaultWeaponId));
});

test('every registered MapGraph validates cleanly with no errors or warnings', () => {
  for (const [id, map] of Object.entries(config.maps)) {
    if (!isMapGraph(map)) continue;
    assert.equal(map.id, id, `map key ${id} must match map.id`);
    assert.deepEqual(validateMap(map), { errors: [], warnings: [] }, `MapGraph ${id} failed validation`);
  }
});

test('every contract offer resolves a valid mission and every live mission spawn uses known archetypes', () => {
  const offers = [grayboxOffer, ...contractPool];
  const ids = new Set<string>();
  for (const offer of offers) {
    assert.ok(!ids.has(offer.id), `duplicate contract offer id ${offer.id}`);
    ids.add(offer.id);
    const mission = loadMission(offer.missionId);
    assert.equal(mission.id, offer.missionId);
    for (const spawn of mission.enemySpawns ?? []) {
      assert.ok(Object.hasOwn(config.enemies, spawn.archetype),
        `mission ${mission.id} spawn uses unknown enemy archetype ${spawn.archetype}`);
    }
    for (const spawn of mission.civilianSpawns ?? []) {
      const archetype = spawn.archetype ?? 'civilian';
      assert.ok(Object.hasOwn(config.civilians, archetype),
        `mission ${mission.id} spawn uses unknown civilian archetype ${archetype}`);
    }
    for (const group of Object.values(mission.reinforcementSpawns ?? {})) {
      for (const spawn of group) {
        assert.ok(Object.hasOwn(config.enemies, spawn.archetype),
          `mission ${mission.id} reinforcement uses unknown enemy archetype ${spawn.archetype}`);
      }
    }
  }
});
