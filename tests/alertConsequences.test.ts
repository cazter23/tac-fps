import assert from 'node:assert/strict';
import test from 'node:test';
import { stealth } from '../src/config/stealth.ts';
import { createEventBus } from '../src/game/events.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { validateMission } from '../src/mission/validateMission.ts';
import { createAlertSystem } from '../src/stealth/alert.ts';
import type { AlertRule, EventMap } from '../src/types/index.ts';

type AlertOrConsequence = EventMap['alert-changed'] | EventMap['consequence-triggered'];

function setup(rules: AlertRule[]) {
  const bus = createEventBus();
  const events: AlertOrConsequence[] = [];
  bus.on('alert-changed', payload => events.push(payload));
  bus.on('consequence-triggered', payload => events.push(payload));
  const alert = createAlertSystem(bus, rules);
  return { bus, alert, events };
}

test('fires all five consequence kinds in deadline order and keeps authored order on ties', () => {
  const { bus, alert, events } = setup([
    { level: 'alarm', effect: 'reinforcements', delaySeconds: 30 },
    { level: 'alarm', effect: 'hostage-execution', target: 'hostage', delaySeconds: 5 },
    { level: 'alarm', effect: 'intel-wiped', target: 'laptop' },
    { level: 'alarm', effect: 'target-flees', target: 'commander', delaySeconds: 5 },
    { level: 'alarm', effect: 'extraction-hot', delaySeconds: 0 },
  ]);

  alert.update(40);
  assert.deepEqual(events, []);
  bus.emit('callin-started', { entity: 'guard' });
  bus.emit('callin-completed', { entity: 'guard' });
  assert.deepEqual(events, [
    { level: 'alarm', previous: 'unaware', cause: 'callin-completed' },
    { kind: 'intel-wiped', target: 'laptop' },
    { kind: 'extraction-hot' },
  ]);
  alert.update(4);
  assert.equal(events.length, 3);
  alert.update(26);
  assert.deepEqual(events.slice(3), [
    { kind: 'hostage-execution', target: 'hostage' },
    { kind: 'target-flees', target: 'commander' },
    { kind: 'reinforcements' },
  ]);
  bus.emit('callin-started', { entity: 'another-guard' });
  bus.emit('callin-completed', { entity: 'another-guard' });
  alert.update(30);
  assert.equal(events.length, 6);
});

test('initial and Suspicious rules fire once and survive later transitions', () => {
  const cooldown = stealth.suspiciousCooldownSeconds;
  const { bus, alert, events } = setup([
    { level: 'unaware', effect: 'reinforcements', delaySeconds: 1 },
    { level: 'unaware', effect: 'extraction-hot' },
    { level: 'suspicious', effect: 'target-flees', target: 'commander', delaySeconds: cooldown + 1 },
  ]);
  assert.deepEqual(events, [{ kind: 'extraction-hot' }]);

  bus.emit('checkin-missed', { entity: 'guard' });
  alert.update(cooldown + 2);
  assert.deepEqual(events.slice(1), [
    { level: 'suspicious', previous: 'unaware', cause: 'checkin-missed' },
    { kind: 'reinforcements' },
    { level: 'unaware', previous: 'suspicious', cause: 'quiet-cooldown' },
    { kind: 'target-flees', target: 'commander' },
  ]);

  bus.emit('checkin-missed', { entity: 'guard' });
  alert.update(cooldown + 2);
  assert.equal(events.filter(event => 'kind' in event).length, 3);
});

for (const end of ['mission-ended', 'dispose'] as const) {
  test(`${end} cancels pending consequences and future alert changes`, () => {
    const { bus, alert, events } = setup([
      { level: 'suspicious', effect: 'reinforcements', delaySeconds: 5 },
      { level: 'alarm', effect: 'extraction-hot' },
    ]);
    bus.emit('checkin-missed', { entity: 'guard' });
    if (end === 'dispose') alert.dispose();
    else bus.emit('mission-ended', { outcome: 'success' });
    alert.update(30);
    bus.emit('callin-started', { entity: 'guard' });
    bus.emit('callin-completed', { entity: 'guard' });
    assert.equal(alert.level, 'suspicious');
    assert.equal(events.length, 1);
  });
}

test('preview mission rules survive loading and fire for their own mission', () => {
  const cases: Array<[string, EventMap['consequence-triggered'], number]> = [
    ['nightingale', { kind: 'reinforcements' }, 30],
    ['lullaby', { kind: 'target-flees', target: 'commander' }, 0],
    ['ledger', { kind: 'intel-wiped', target: 'radio-ledger' }, 0],
  ];
  for (const [id, expected, delay] of cases) {
    const { alertRules } = loadMission(id);
    assert.equal(alertRules?.length, 1);
    const { bus, alert, events } = setup(alertRules!);
    bus.emit('checkin-missed', { entity: 'guard' });
    alert.update(30);
    assert.equal(events.some(event => 'kind' in event), false);
    bus.emit('callin-started', { entity: 'guard' });
    bus.emit('callin-completed', { entity: 'guard' });
    if (delay) {
      alert.update(delay - 1);
      assert.equal(events.some(event => 'kind' in event), false);
      alert.update(1);
    }
    assert.deepEqual(events.filter(event => 'kind' in event), [expected]);
  }
  assert.equal(loadMission('proxy').alertRules, undefined);
});

test('mission validation rejects invalid rule levels, effects, delays, and targets', () => {
  const mission = loadMission('nightingale');
  const valid = mission.alertRules![0];
  const invalidRules: Array<[Record<string, unknown>, string]> = [
    [{ ...valid, level: 'unknown' }, 'level'],
    [{ ...valid, effect: 'toString' }, 'effect'],
    [{ ...valid, delaySeconds: -1 }, 'delaySeconds'],
    [{ ...valid, delaySeconds: Infinity }, 'delaySeconds'],
    [{ ...valid, target: ' ' }, 'target'],
    [{ ...valid, effect: 'target-flees' }, 'target'],
  ];
  for (const [rule, field] of invalidRules) {
    const errors = validateMission({ ...mission, alertRules: [rule] });
    assert.equal(errors.length, 1);
    assert.ok(errors[0].startsWith(`alertRules[0].${field}:`));
  }
  assert.deepEqual(validateMission({ ...mission, alertRules: [] }), []);
});
