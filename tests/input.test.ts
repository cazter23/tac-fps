import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInput } from '../src/core/input.ts';
import type { KeyBindings } from '../src/types/index.ts';

function setup(bindings: KeyBindings) {
  const input = createInput(bindings);
  const target = new EventTarget();
  input.attach(target);
  const dispatch = (type: string, props?: Record<string, unknown>): boolean =>
    target.dispatchEvent(Object.assign(new Event(type), props));
  return { input, dispatch };
}

test('a mouse tap between ticks appears as an action for exactly one tick', () => {
  const { input, dispatch } = setup({ fire: ['Mouse0'] });
  dispatch('mousedown', { button: 0 });
  dispatch('mouseup', { button: 0 });
  assert.ok(input.actionDown('fire'));
  assert.ok(input.actionPressed('fire'));
  input.endTick();
  assert.equal(input.actionDown('fire'), false);
  assert.equal(input.actionPressed('fire'), false);
});

test('alternate key bindings move without adding new press edges on repeat', () => {
  const { input, dispatch } = setup({ 'move-forward': ['KeyW', 'ArrowUp'] });
  dispatch('keydown', { code: 'ArrowUp' });
  assert.deepEqual(input.moveAxis(), { x: 0, z: 1 });
  assert.ok(input.actionPressed('move-forward'));
  input.endTick();
  dispatch('keydown', { code: 'ArrowUp', repeat: true });
  assert.equal(input.actionPressed('move-forward'), false);
  assert.ok(input.actionDown('move-forward'));
  dispatch('keyup', { code: 'ArrowUp' });
  dispatch('keydown', { code: 'ArrowUp', repeat: true });
  assert.deepEqual(input.moveAxis(), { x: 0, z: 0 });
});

test('blur clears held keys, latched presses and look deltas', () => {
  const { input, dispatch } = setup({ 'move-forward': ['KeyW'], fire: ['Mouse0'] });
  dispatch('keydown', { code: 'KeyW' });
  dispatch('mousedown', { button: 0 });
  dispatch('mouseup', { button: 0 });
  dispatch('mousemove', { movementX: 4, movementY: -2 });
  dispatch('blur');
  assert.deepEqual(input.moveAxis(), { x: 0, z: 0 });
  assert.equal(input.actionPressed('fire'), false);
  assert.deepEqual(input.consumeLook(), { x: 0, y: 0 });
});
