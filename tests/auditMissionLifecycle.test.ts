import assert from 'node:assert/strict';
import test from 'node:test';
import { createEventBus } from '../src/game/events.ts';
import { createMissionRunner, type MissionRunnerGame } from '../src/game/missionRunner.ts';
import { loadMission } from '../src/mission/loadMission.ts';
import { createPhases } from '../src/mission/phases.ts';
import { createRunStats } from '../src/mission/runStats.ts';
import type { CivilianRecord, EnemyRecord, EventMap, MissionData, Vec3 } from '../src/types/index.ts';

interface MockHostage {
  id: string;
  role: 'hostage';
  state: 'cower' | 'escort';
  alive: boolean;
  health: number;
  position: Vec3;
}

function makeRunnerGame(_mission: MissionData, { hostages = [] }: { hostages?: MockHostage[] } = {}): MissionRunnerGame {
  const events = createEventBus();
  const game: MissionRunnerGame = {
    events,
    time: 0,
    config: {
      game: { extraction: { radius: 4, heightTolerance: 2 } },
      stealth: {
        suspiciousCooldownSeconds: 10,
        reinforcementWarningLeadSeconds: 5,
        handlerLineSeconds: 4,
      },
    },
    player: { pos: { x: 0, y: 0, z: 0 } },
    civilians: {
      list: hostages as unknown as CivilianRecord[],
      damage(c, amount) {
        c.health -= amount;
        if (c.health <= 0) {
          c.alive = false;
          events.emit('entity-died', {
            entity: c.id,
            kind: c.role === 'hostage' ? 'hostage' : 'civilian',
            position: { ...c.position },
          });
        }
      },
    },
    enemies: {
      list: [],
      spawn(spawn, options) {
        const record = { id: spawn.id ?? 'spawned', reinforcement: Boolean(options?.reinforcement) } as unknown as EnemyRecord;
        game.enemies.list.push(record);
        return record;
      },
    },
  };
  return game;
}

test('phases.fail transitions to debrief with the failure reason and is a no-op once in debrief', () => {
  const bus = createEventBus();
  const phases = createPhases(bus, { skipRecon: true });
  const changes: EventMap['phase-changed'][] = [];
  bus.on('phase-changed', change => changes.push(change));

  phases.transition('insertion');
  phases.transition('op');

  assert.equal(phases.fail('objective-failed'), true);
  assert.equal(phases.phase, 'debrief');
  assert.equal(phases.fail('player-dead'), false);
  assert.equal(phases.fail('objective-failed'), false);
  assert.equal(phases.handleDeath({ kind: 'hostage' }), false);

  assert.deepEqual(changes, [
    { from: 'briefing', to: 'insertion' },
    { from: 'insertion', to: 'op' },
    { from: 'op', to: 'debrief', outcome: 'failed', reason: 'objective-failed' },
  ]);
});

test('killing commander before identifying in hvt-01 fails cleanly with objective-failed', () => {
  const mission = loadMission('hvt-01');
  const game = makeRunnerGame(mission);
  const changes: EventMap['phase-changed'][] = [];
  const ended: EventMap['mission-ended'][] = [];
  game.events.on('phase-changed', change => changes.push(change));
  game.events.on('mission-ended', payload => ended.push(payload));

  const runner = createMissionRunner(game, mission);
  assert.equal(runner.phase, 'op');

  game.events.emit('entity-died', { entity: 'commander', kind: 'enemy', source: 'player' });
  runner.update(0.016);
  runner.update(0.016);

  assert.equal(runner.phase, 'debrief');
  assert.equal(runner.outcome, 'failed');
  assert.equal(runner.failureReason, 'objective-failed');
  assert.equal(runner.objectives.find(o => o.id === 'identify-commander')?.state, 'failed');
  assert.deepEqual(ended, [{ outcome: 'failed' }]);
  assert.deepEqual(changes.at(-1), {
    from: 'op', to: 'debrief', outcome: 'failed', reason: 'objective-failed',
  });
});

test('death takes priority over objective failure on the same tick', () => {
  const mission = loadMission('hvt-01');
  const game = makeRunnerGame(mission);
  const runner = createMissionRunner(game, mission);

  game.events.emit('entity-died', { entity: 'commander', kind: 'enemy', source: 'player' });
  game.events.emit('entity-died', { entity: 'player', kind: 'player' });
  runner.update(0.016);

  assert.equal(runner.outcome, 'failed');
  assert.equal(runner.failureReason, 'player-dead');
});

test('mixed rescue + required objective mission waits for both before entering extraction', () => {
  const mission: MissionData = {
    ...loadMission('rescue-01'),
    id: 'mixed-test',
    objectives: [
      {
        id: 'rescue-target',
        type: 'rescue',
        target: 'hostage-1',
        optional: false,
        state: 'pending',
        completeOn: { event: 'entity-reached', entity: 'hostage-1', zone: 'extraction' },
        failOn: { event: 'entity-died', entity: 'hostage-1' },
      },
      {
        id: 'recover-intel',
        type: 'intel',
        target: 'ledger',
        optional: false,
        state: 'pending',
        completeOn: { event: 'intel-extracted', entity: 'ledger', zone: 'compound' },
      },
    ],
  };
  const hostage: MockHostage = {
    id: 'hostage-1',
    role: 'hostage',
    state: 'cower',
    alive: true,
    health: 100,
    position: { x: 0, y: 0, z: 0 },
  };
  const game = makeRunnerGame(mission, { hostages: [hostage] });
  const runner = createMissionRunner(game, mission);

  hostage.state = 'escort';
  runner.update(0.016);
  assert.equal(runner.phase, 'op', 'must not enter extraction while required intel objective is incomplete');

  game.events.emit('intel-extracted', { entity: 'ledger', zone: 'compound' });
  runner.update(0.016);
  assert.equal(runner.phase, 'extraction');

  runner.dispose();
});

test('single-objective rescue mission still enters extraction when hostage is recruited', () => {
  const mission = loadMission('rescue-01');
  const hostage: MockHostage = {
    id: 'hostage-1',
    role: 'hostage',
    state: 'cower',
    alive: true,
    health: 100,
    position: { x: 0, y: 0, z: 0 },
  };
  const game = makeRunnerGame(mission, { hostages: [hostage] });
  const runner = createMissionRunner(game, mission);

  runner.update(0.016);
  assert.equal(runner.phase, 'op');

  hostage.state = 'escort';
  runner.update(0.016);
  assert.equal(runner.phase, 'extraction');

  runner.dispose();
});

test('runStats counts player-killed hostages in civiliansKilled, guard-killed hostages as collateral, and unsourced hostage death in killedEntities', () => {
  const bus = createEventBus();
  const stats = createRunStats(bus, { missionId: 'rescue-01', objectives: [], now: () => 0 });

  bus.emit('entity-died', { entity: 'hostage-player', kind: 'hostage', source: 'player' });
  bus.emit('entity-died', { entity: 'hostage-guard', kind: 'hostage', source: 'guard-1' });
  bus.emit('entity-died', { entity: 'hostage-exec', kind: 'hostage' });

  assert.equal(stats.snapshot.civiliansKilled, 1);
  assert.equal(stats.snapshot.collateralCivilians, 1);
  assert.deepEqual(stats.snapshot.killedEntities, ['hostage-player', 'hostage-exec']);
});
