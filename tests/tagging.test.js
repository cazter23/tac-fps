import assert from 'node:assert/strict';
import test from 'node:test';
import { recon } from '../src/config/recon.js';
import { createEventBus } from '../src/game/events.js';
import { loadMission } from '../src/mission/loadMission.js';
import { createObjectives } from '../src/mission/objectives.js';
import { createTagging } from '../src/recon/tagging.js';

const position = { x: 1, y: 2, z: 3 };

function setup(events = createEventBus()) {
  const registry = createTagging(events);
  const observe = (entity, observedSeconds = recon.spotSeconds, point = position) =>
    registry.observe({ entity, position: point, observedSeconds });
  return { events, registry, observe };
}

test('requires continuous observation and emits once for each acquired level', () => {
  const { events, registry, observe } = setup();
  const emitted = [];
  events.on('tag-placed', tag => {
    assert.deepEqual(registry.tags.get(tag.entity), tag);
    emitted.push(tag);
  });
  const short = recon.spotSeconds / 2;
  assert.equal(observe('guard', short), false);
  assert.equal(observe('guard', short), false);
  assert.equal(observe('guard', Infinity), false);
  assert.equal(registry.tags.size, 0);

  assert.equal(observe('guard'), true);
  assert.equal(observe('guard', (recon.spotSeconds + recon.identifySeconds) / 2), false);
  assert.equal(observe('guard', 0), false);
  assert.equal(registry.tags.get('guard').level, 'spotted');

  const newPosition = { ...position, x: 4 };
  assert.equal(observe('guard', recon.identifySeconds, newPosition), true);
  assert.equal(observe('guard'), false);
  assert.equal(observe('guard', recon.identifySeconds), false);
  assert.deepEqual(emitted, [
    { entity: 'guard', position, level: 'spotted' },
    { entity: 'guard', position: newPosition, level: 'identified' },
  ]);
});

test('enforces capacity, upgrades in place, and reuses slots after deaths', () => {
  const { events, registry, observe } = setup();
  for (let i = 0; i < recon.maxTags; i += 1) assert.equal(observe(`guard-${i}`), true);
  assert.equal(observe('overflow'), false);
  assert.equal(observe('guard-0', recon.identifySeconds), true);
  assert.equal(registry.tags.size, recon.maxTags);

  events.emit('entity-died', { entity: 'guard-0', kind: 'enemy' });
  events.emit('entity-died', { entity: 'never-seen' });
  assert.equal(registry.tags.has('guard-0'), false);
  assert.equal(observe('guard-0'), false);
  assert.equal(observe('never-seen'), false);
  assert.equal(observe('overflow', recon.identifySeconds), true);
  assert.equal(registry.tags.get('overflow').level, 'identified');
});

test('tag snapshots, event payloads, and source positions cannot mutate the registry', () => {
  const { events, registry, observe } = setup();
  const point = { ...position };
  events.on('tag-placed', tag => { tag.position.x = 99; });
  observe('guard', recon.spotSeconds, point);
  point.x = 12;
  const snapshot = registry.tags;
  snapshot.get('guard').position.x = 42;
  snapshot.clear();
  assert.deepEqual(registry.tags.get('guard'), { entity: 'guard', position, level: 'spotted' });
});

test('disposal clears tags and detaches the death listener', () => {
  const bus = createEventBus();
  let unsubscribed = false;
  const { registry, observe } = setup({
    on(name, listener) {
      const off = bus.on(name, listener);
      return () => { off(); unsubscribed = true; };
    },
    emit: bus.emit,
  });
  observe('guard');
  assert.equal(registry.tags.size, 1);
  registry.dispose();
  assert.equal(registry.tags.size, 0);
  assert.equal(unsubscribed, true);
  assert.equal(createTagging(bus).tags.size, 0);
});

test('Black Current requires identifying the commander before neutralizing him', () => {
  for (const identified of [false, true]) {
    const { events, registry, observe } = setup();
    const tracker = createObjectives(loadMission('hvt-01').objectives, events);
    for (const event of ['tag-placed', 'entity-died']) {
      events.on(event, payload => tracker.handleEvent(event, payload));
    }
    tracker.activate();
    observe('lookalike', recon.identifySeconds);
    observe('commander');
    assert.deepEqual(tracker.objectives.map(objective => objective.state), ['active', 'active']);

    if (identified) observe('commander', recon.identifySeconds);
    events.emit('entity-died', { entity: 'commander', kind: 'enemy' });
    assert.deepEqual(tracker.objectives.map(objective => objective.state),
      [identified ? 'complete' : 'failed', 'complete']);
    assert.equal(registry.tags.has('commander'), false);
  }
});
