import assert from 'node:assert/strict';
import test from 'node:test';
import { starterLoadout } from '../src/config/loadout.ts';
import { createSettings } from '../src/settings/settings.ts';
import { resolveBindings } from '../src/settings/bindings.ts';
import { createScriptedInput, makeHeadlessGame, run, step, testMap } from './helpers/headlessGame.ts';

test('switching cancels a reload and preserves both weapons and partial magazines', () => {
  const input = createScriptedInput();
  const loadout = { ...starterLoadout, gadgets: ['flashbang', 'flashbang'] };
  const g = makeHeadlessGame({ input, loadout, map: testMap() });
  const primary = g.weapons.primary;
  const secondary = g.weapons.secondary!;
  const tap = (action: string) => { input.tap(action); step(g); };
  const reloads: string[] = [];
  g.events.on('reload-done', result => reloads.push(result.weaponId));

  assert.equal(g.weapon, primary);
  assert.deepEqual(g.gadgets, { flashbang: 2 });
  assert.deepEqual(g.consumablesUsed, {});
  tap('fire');
  tap('reload');
  run(g, primary.def.reloadSeconds + g.dt);
  assert.ok(primary.mags.includes(primary.def.magazine - 1));
  tap('fire-mode');
  tap('fire');
  const before = { ammo: primary.ammo, mags: [...primary.mags] };
  tap('reload');
  assert.equal(primary.reloading(), true);
  tap('switch-weapon');
  assert.equal(g.weapon, secondary);
  assert.equal(primary.reloading(), false);
  tap('fire');
  tap('switch-weapon');
  run(g, primary.def.reloadSeconds + g.dt);

  assert.equal(g.weapon, primary);
  assert.equal(primary.mode, 'auto');
  assert.equal(primary.ammo, before.ammo);
  assert.deepEqual(primary.mags, before.mags);
  assert.equal(secondary.ammo, secondary.def.magazine - 1);
  assert.deepEqual(reloads, [primary.def.id]);
});

test('the new switch default respects existing V bindings and reserves gadget keys', () => {
  const settings = createSettings({ getItem: () => JSON.stringify({ keybindings: { reload: ['KeyV'] } }), setItem: () => {} });
  const bindings = resolveBindings(settings.getSettings().keybindings);
  assert.deepEqual(bindings.reload, ['KeyV']);
  assert.deepEqual(bindings['switch-weapon'], []);
  assert.deepEqual(resolveBindings({})['switch-weapon'], ['KeyV']);
  assert.ok(Object.values(resolveBindings({})).flat().every(code => !/^Digit[1-4]$/.test(code)));
});
