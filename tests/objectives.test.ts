import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEventBus, EVENTS } from '../src/game/events.ts';
import { createObjectives } from '../src/mission/objectives.ts';
import type { ObjectiveDef } from '../src/types/index.ts';

const rescue = {
  id: 'extract-hostage',
  type: 'rescue',
  target: 'hostage-1',
  optional: false,
  state: 'pending',
  completeOn: { event: EVENTS.entityReached, entity: 'hostage-1', zone: 'extraction' },
  failOn: { event: EVENTS.entityDied, entity: 'hostage-1' },
} satisfies ObjectiveDef;

const extraction = { entity: 'hostage-1', zone: 'extraction' };

test('pending objectives ignore events until activated, then match the entire condition', () => {
  const tracker = createObjectives([rescue]);
  const state = () => tracker.objectives[0].state;

  tracker.handleEvent(EVENTS.entityReached, extraction);
  tracker.handleEvent(EVENTS.entityDied, { entity: 'hostage-1' });
  assert.equal(state(), 'pending');

  tracker.activate();
  assert.equal(state(), 'active');
  tracker.handleEvent(EVENTS.entityReached, { ...extraction, entity: 'bystander' });
  tracker.handleEvent(EVENTS.entityReached, { ...extraction, zone: 'courtyard' });
  tracker.handleEvent(EVENTS.entityReached, { entity: 'hostage-1' });
  tracker.handleEvent(EVENTS.entityDied, { entity: 'bystander' });
  tracker.handleEvent('unrelated', extraction);
  assert.equal(state(), 'active');

  tracker.handleEvent(EVENTS.entityReached, { ...extraction, tick: 42 });
  assert.equal(state(), 'complete');
  tracker.handleEvent(EVENTS.entityDied, { entity: 'hostage-1' });
  tracker.activate();
  assert.equal(state(), 'complete');
  assert.equal(rescue.state, 'pending');
});

test('hostage death fails an active rescue and later extraction cannot revive it', () => {
  const tracker = createObjectives([rescue]);
  const bus = createEventBus();
  bus.on(EVENTS.entityDied, payload => tracker.handleEvent(EVENTS.entityDied, payload));
  bus.on(EVENTS.entityReached, payload => tracker.handleEvent(EVENTS.entityReached, payload));

  tracker.activate();
  bus.emit(EVENTS.entityDied, { entity: 'hostage-1', kind: 'hostage' });
  assert.equal(tracker.objectives[0].state, 'failed');
  bus.emit(EVENTS.entityReached, extraction);
  tracker.activate();
  assert.equal(tracker.objectives[0].state, 'failed');
});

test('one event can satisfy independent objectives, including an optional objective with no failOn', () => {
  const { failOn, ...survive } = rescue;
  const tracker = createObjectives([rescue, { ...survive, id: 'bonus', optional: true }]);
  tracker.activate();
  tracker.handleEvent(EVENTS.entityReached, extraction);
  assert.deepEqual(tracker.objectives.map(({ state }) => state), ['complete', 'complete']);
});

test('failure wins when one event matches both conditions', () => {
  const tracker = createObjectives([{ ...rescue, completeOn: rescue.failOn, state: 'active' }]);
  tracker.handleEvent(EVENTS.entityDied, { entity: 'hostage-1' });
  assert.equal(tracker.objectives[0].state, 'failed');
});

test('objective snapshots cannot mutate definitions or tracker state', () => {
  const tracker = createObjectives([rescue]);
  const snapshot = tracker.objectives;
  snapshot[0].state = 'failed';
  snapshot[0].completeOn.zone = 'wrong';
  assert.deepEqual(tracker.objectives, [rescue]);
});
