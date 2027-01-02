import assert from 'node:assert/strict';
import test from 'node:test';
import { stealth } from '../src/config/stealth.ts';
import { createEventBus } from '../src/game/events.ts';
import { createAlertSystem } from '../src/stealth/alert.ts';
import type { EventBus, EventMap } from '../src/types/index.ts';

const guard = { entity: 'guard-1' };
const otherGuard = { entity: 'guard-2' };
const cooldown = stealth.suspiciousCooldownSeconds;
const origin = { x: 0, y: 0, z: 0 };

function setup() {
  const bus = createEventBus();
  const changes: EventMap['alert-changed'][] = [];
  bus.on('alert-changed', change => changes.push(change));
  // The third slot was an unused rng (rules are deterministic); since task 006 (R4) it is the stealth tuning.
  const alert = createAlertSystem(bus, [], stealth);
  return { bus, alert, changes };
}

const suspiciousCases: Array<{ event: string; emit(bus: EventBus): void }> = [
  { event: 'body-found', emit: bus => bus.emit('body-found', { ...guard, foundBy: otherGuard.entity }) },
  { event: 'checkin-missed', emit: bus => bus.emit('checkin-missed', guard) },
  { event: 'investigation-ended', emit: bus => bus.emit('investigation-ended', { ...guard, foundCause: false }) },
  { event: 'player-sight-lost', emit: bus => bus.emit('player-sight-lost', guard) },
];

for (const { event, emit } of suspiciousCases) {
  test(`${event} raises Suspicious from Unaware`, () => {
    const { bus, alert, changes } = setup();
    assert.equal(alert.level, 'unaware');
    assert.deepEqual(changes, []);
    emit(bus);
    assert.equal(alert.level, 'suspicious');
    assert.deepEqual(changes, [{ level: 'suspicious', previous: 'unaware', cause: event }]);
  });
}

test('a solved investigation and raw sound events leave the tier alone', () => {
  const { bus, alert, changes } = setup();
  bus.emit('investigation-ended', { ...guard, foundCause: true });
  bus.emit('sound', { type: 'suppressed-shot', position: origin, loudness: 5 });
  bus.emit('sound', { type: 'gunshot', position: origin, loudness: 20 });
  alert.update(cooldown);
  assert.equal(alert.level, 'unaware');
  assert.deepEqual(changes, []);
});

test('Suspicious decays at the quiet cooldown, measured from the latest trigger', () => {
  const { bus, alert, changes } = setup();
  bus.emit('checkin-missed', guard);
  alert.update(cooldown - 1);
  bus.emit('checkin-missed', otherGuard);
  alert.update(cooldown - 1);
  assert.equal(alert.level, 'suspicious');
  assert.equal(changes.length, 1);

  alert.update(1);
  assert.equal(alert.level, 'unaware');
  assert.deepEqual(changes[1], { level: 'unaware', previous: 'suspicious', cause: 'quiet-cooldown' });
});

test('only a started, uninterrupted call-in can raise Alarm', () => {
  const { bus, alert, changes } = setup();
  bus.emit('callin-completed', guard);
  bus.emit('callin-started', guard);
  bus.emit('callin-started', otherGuard);
  bus.emit('callin-interrupted', guard);
  bus.emit('callin-completed', guard);
  assert.equal(alert.level, 'unaware');
  assert.deepEqual(changes, []);

  bus.emit('callin-completed', otherGuard);
  assert.equal(alert.level, 'alarm');
  assert.deepEqual(changes, [{ level: 'alarm', previous: 'unaware', cause: 'callin-completed' }]);
});

test('a guard who dies mid-call cannot raise Alarm with a stale completion', () => {
  const { bus, alert, changes } = setup();
  bus.emit('callin-started', guard);
  bus.emit('entity-died', { ...guard, kind: 'enemy' });
  bus.emit('callin-completed', guard);
  bus.emit('callin-started', guard);
  bus.emit('callin-completed', guard);
  assert.equal(alert.level, 'unaware');
  assert.deepEqual(changes, []);
});

for (const previous of ['unaware', 'suspicious'] as const) {
  // Task 006 (owner decision): a heard shot starts a call-in; only the completed call raises Alarm.
  test(`a shot reaction alone is not Alarm; its completed call-in raises terminal Alarm from ${previous}`, () => {
    const { bus, alert, changes } = setup();
    if (previous === 'suspicious') bus.emit('checkin-missed', guard);
    const before = changes.length;

    bus.emit('unsuppressed-shot-reacted', guard);
    assert.equal(changes.length, before);
    bus.emit('callin-started', guard);
    bus.emit('callin-completed', guard);
    assert.deepEqual(changes.at(-1), { level: 'alarm', previous, cause: 'callin-completed' });
    const count = changes.length;
    bus.emit('callin-started', otherGuard);
    bus.emit('callin-completed', otherGuard);
    bus.emit('player-sight-lost', guard);
    alert.update(cooldown * 2);
    assert.equal(alert.level, 'alarm');
    assert.equal(changes.length, count);
  });
}

test('disposal freezes the tier and prevents future changes', () => {
  const { bus, alert, changes } = setup();
  bus.emit('checkin-missed', guard);
  alert.dispose();
  alert.dispose();
  alert.update(cooldown);
  bus.emit('callin-started', guard);
  bus.emit('callin-completed', guard);
  assert.equal(alert.level, 'suspicious');
  assert.equal(changes.length, 1);
});
