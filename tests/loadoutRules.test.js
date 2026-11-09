import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.js';
import { loadMission } from '../src/mission/loadMission.js';
import { validateLoadout } from '../src/progression/loadoutRules.js';

const loadout = (gadgets = []) => ({ primary: 'rifle-basic', secondary: 'pistol-basic', gadgets });
const fresh = progression.startingProfile;
const equipped = { unlockedGear: [...fresh.unlockedGear, ...Object.keys(progression.gear)] };
const nightfall = loadMission('rescue-01');
const coldSignal = loadMission('intel-01');

test('a starter loadout and an owned loadout exactly at both limits can deploy', () => {
  assert.deepEqual(validateLoadout(loadout(), fresh, nightfall).errors, []);
  assert.deepEqual(validateLoadout(loadout(['flashbang', 'smoke-grenade']), equipped, coldSignal), {
    errors: [], cost: 7, budget: 7, gadgetsUsed: 2, gadgetSlots: 2,
  });
});

test('requires both weapon slots, correct slot types, and ownership of each gear type', () => {
  const swapped = { ...loadout(), primary: 'pistol-basic', secondary: 'rifle-basic' };
  assert.deepEqual(validateLoadout(swapped, fresh, nightfall).errors, [
    'Choose a valid primary weapon.', 'Choose a valid secondary weapon.',
  ]);
  assert.deepEqual(validateLoadout({ ...loadout(), secondary: '' }, fresh, nightfall).errors,
    ['Choose a valid secondary weapon.']);
  assert.deepEqual(validateLoadout(loadout(['flashbang']), { unlockedGear: [] }, nightfall).errors,
    ['Carbine is locked.', 'Sidearm is locked.', 'Flashbang is locked.']);
});

test('reports slot, budget, and mission violations independently', () => {
  assert.deepEqual(validateLoadout(loadout(['flashbang', 'smoke-grenade']), equipped, nightfall).errors, [
    'Too many gadgets (2/1 slots).', 'Equipment budget exceeded (7/6 points).',
  ]);
  assert.deepEqual(validateLoadout(loadout(['flashbang', 'breaching-charge']), equipped, coldSignal).errors,
    ['Equipment budget exceeded (8/7 points).']);
  assert.deepEqual(validateLoadout(loadout(['breaching-charge']), equipped, nightfall).errors, [
    'Breaching charge is prohibited on this operation.', 'Equipment budget exceeded (7/6 points).',
  ]);
});

test('rejects duplicate, unknown and malformed gadget choices and missing limits', () => {
  assert.deepEqual(validateLoadout(loadout(['flashbang', 'flashbang', 'toString']), equipped, coldSignal).errors, [
    'Unknown gadget toString.', 'Carry at most one of each gadget.', 'Too many gadgets (3/2 slots).',
  ]);
  assert.deepEqual(validateLoadout(loadout(null), fresh, nightfall).errors,
    ['Choose gadgets from the equipment list.']);
  assert.deepEqual(validateLoadout(loadout(), fresh, { difficulty: 99 }).errors,
    ['This operation has no loadout limits configured.']);
});
