import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progression } from '../src/config/progression.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { validateLoadout } from '../src/progression/loadoutRules.ts';
import type { Loadout, MissionData, ProgressionState } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

const loadout = (gadgets: string[] = []): Loadout => ({ primary: 'rifle-basic', secondary: 'pistol-basic', gadgets });
const fresh = progression.startingProfile;
const equipped: ProgressionState = {
  ...fresh,
  unlockedGear: [...fresh.unlockedGear, ...Object.keys(progression.gear)],
  consumableStock: { flashbang: 3, 'smoke-grenade': 1, 'breaching-charge': 1 },
};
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
  assert.deepEqual(validateLoadout(loadout(['flashbang']), { ...fresh, unlockedGear: [] }, nightfall).errors,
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

test('rejects duplicate permanent gear, unknown and malformed gadget choices and missing limits', () => {
  assert.deepEqual(validateLoadout(loadout(['toString', 'rangefinder', 'rangefinder']), equipped, coldSignal).errors, [
    'Unknown gadget toString.', 'Carry at most one Rangefinder.', 'Too many gadgets (3/2 slots).',
  ]);
  assert.deepEqual(validateLoadout(loadout(asInvalid<string[]>(null)), fresh, nightfall).errors,
    ['Choose gadgets from the equipment list.']);
  assert.deepEqual(validateLoadout(loadout(), fresh, asInvalid<MissionData>({ difficulty: 99 })).errors,
    ['This operation has no loadout limits configured.']);
});

test('three units of one consumable fit tier three and each counts towards budget and slots', () => {
  const three = loadout(['flashbang', 'flashbang', 'flashbang']);
  const tierThree = loadMission('hvt-01');
  assert.deepEqual(validateLoadout(three, equipped, tierThree), {
    errors: [], cost: 7, budget: 8, gadgetsUsed: 3, gadgetSlots: 3,
  });
  const lowStock = { ...equipped, consumableStock: { flashbang: 2 } };
  assert.deepEqual(validateLoadout(three, lowStock, coldSignal).errors, [
    'Not enough Flashbang stock (3/2).', 'Too many gadgets (3/2 slots).',
  ]);
  assert.deepEqual(validateLoadout(loadout(['breaching-charge', 'breaching-charge']),
    { ...equipped, consumableStock: { 'breaching-charge': 2 } }, tierThree).errors, [
    'Equipment budget exceeded (10/8 points).',
  ]);
});

test('rejects a repeated exotic even if slots and budget permit it', () => {
  assert.deepEqual(validateLoadout(loadout(['arc-prototype', 'arc-prototype']), equipped, loadMission('hvt-01')).errors,
    ['Carry at most one Arc prototype.']);
});

test('a loadout can equip either peek perk by itself', () => {
  const state = { ...equipped, unlockedPerks: ['quick-peek', 'steady-peek'] };
  for (const perk of state.unlockedPerks) {
    assert.deepEqual(validateLoadout({ ...loadout(), perks: [perk] }, state, coldSignal).errors, []);
  }
  assert.deepEqual(validateLoadout({ ...loadout(), perks: state.unlockedPerks }, state, coldSignal).errors,
    ['Quick Peek and Steady Peek cannot be equipped together.']);
});
