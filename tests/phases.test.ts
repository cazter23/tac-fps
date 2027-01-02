import assert from 'node:assert/strict';
import test from 'node:test';
import { createEventBus } from '../src/game/events.ts';
import { createPhases } from '../src/mission/phases.ts';
import type { EventMap, MissionPhase } from '../src/types/index.ts';
import { asInvalid } from './helpers/typing.ts';

const route: readonly MissionPhase[] = ['briefing', 'recon', 'insertion', 'op', 'extraction', 'debrief'];

test('advances through every phase in order and publishes each accepted transition', () => {
  const bus = createEventBus();
  const phases = createPhases(bus);
  const changes: EventMap['phase-changed'][] = [];
  bus.on('phase-changed', change => {
    assert.equal(phases.phase, change.to);
    changes.push(change);
  });

  assert.equal(phases.phase, 'briefing');
  for (const [index, from] of route.entries()) {
    const next = route[index + 1];
    for (const invalid of [...route, 'unknown', undefined].filter(phase => phase !== next)) {
      assert.equal(phases.transition(asInvalid<MissionPhase>(invalid)), false);
      assert.equal(phases.phase, from);
    }
    if (next) assert.equal(phases.transition(next), true);
  }

  assert.equal(phases.transition(asInvalid<MissionPhase>(undefined)), false);
  assert.equal(phases.handleDeath({ kind: 'player' }), false);
  assert.deepEqual(changes, [
    { from: 'briefing', to: 'recon' },
    { from: 'recon', to: 'insertion' },
    { from: 'insertion', to: 'op' },
    { from: 'op', to: 'extraction' },
    { from: 'extraction', to: 'debrief', outcome: 'success' },
  ]);
});

test('only player and hostage deaths end the run, including before the op and during extraction', () => {
  for (const [index, from] of route.slice(0, -1).entries()) {
    for (const kind of ['player', 'hostage'] as const) {
      const bus = createEventBus();
      const phases = createPhases(bus);
      for (const next of route.slice(1, index + 1)) phases.transition(next);
      bus.on('entity-died', phases.handleDeath);
      const changes: EventMap['phase-changed'][] = [];
      bus.on('phase-changed', change => changes.push(change));

      bus.emit('entity-died', { entity: 'guard-1', kind: 'enemy' });
      bus.emit('entity-died', { entity: 'civilian-1', kind: 'civilian' });
      assert.equal(phases.phase, from);
      assert.deepEqual(changes, []);

      bus.emit('entity-died', { entity: kind, kind });
      assert.equal(phases.phase, 'debrief');
      bus.emit('entity-died', { entity: kind, kind });
      assert.equal(phases.transition('debrief'), false);
      assert.deepEqual(changes, [
        { from, to: 'debrief', outcome: 'failed', reason: `${kind}-dead` },
      ]);
    }
  }
});
