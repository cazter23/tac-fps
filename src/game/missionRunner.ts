// Owns the event subscriptions and terminal state of one fixed-step attempt.
import type { Vec3 } from '../types/common.ts';
import type { CivilianRecord, EnemyRecord } from '../types/enemies.ts';
import type { EventBus, EventName, PlayerDamageCause } from '../types/events.ts';
import type {
  AlertLevel,
  FailureReason,
  MissionData,
  MissionOutcome,
  MissionPhase,
  ObjectiveDef,
} from '../types/mission.ts';
import type { RunStatsSnapshot } from '../types/progression.ts';
import { createScope } from './events.ts';
import { createObjectives } from '../mission/objectives.ts';
import { createPhases } from '../mission/phases.ts';
import { createRunStats } from '../mission/runStats.ts';
import { createAlertSystem } from '../stealth/alert.ts';

export interface DeathRecap {
  by: 'out-of-bounds' | 'unknown' | 'guard' | 'reinforcement';
  text: string;
  site?: string;
}

export interface MissionRunner {
  readonly mission: MissionData;
  readonly phase: MissionPhase;
  readonly objectives: ObjectiveDef[];
  readonly alertLevel: AlertLevel;
  readonly outcome: MissionOutcome | undefined;
  readonly deathRecap: DeathRecap | null;
  readonly radioLine: string;
  readonly failureReason: FailureReason | null;
  readonly stats: RunStatsSnapshot;
  update(dt: number): void;
  dispose(): void;
}

export interface MissionRunnerGame {
  events: EventBus;
  time: number;
  config: {
    game: {
      extraction: {
        radius: number;
        heightTolerance: number;
      };
    };
    stealth: {
      suspiciousCooldownSeconds: number;
      reinforcementWarningLeadSeconds: number;
      handlerLineSeconds: number;
    };
  };
  player: {
    pos: Vec3;
  };
  civilians: {
    list: CivilianRecord[];
    damage(c: CivilianRecord, amount: number, point?: Vec3): void;
  };
  enemies: {
    list: EnemyRecord[];
    spawn(params: MissionData['enemySpawns'][number], options?: { reinforcement?: boolean }): EnemyRecord;
  };
}

interface RadioState {
  line: string;
  until: number;
}

interface DeathPayload {
  kind: 'player' | 'hostage';
}

interface DamageCause {
  enemyId?: string;
}

export function createMissionRunner(g: MissionRunnerGame, mission: MissionData): MissionRunner {
  const { events } = g;
  const objectives = createObjectives(mission.objectives, events);
  const phases = createPhases(events, { skipRecon: true }); // TODO: run recon when the drone is playable.
  const stats = createRunStats(events, { missionId: mission.id, objectives: mission.objectives, now: () => g.time });
  const hostages = g.civilians.list.filter(c => c.role === 'hostage');
  const extraction = mission.extractionPoint.position;
  const { radius, heightTolerance } = g.config.game.extraction;
  const arrivals = new Set<string>();
  const reinforcementSites = Object.keys(mission.reinforcementSpawns ?? {});
  let radio: RadioState | undefined;   // { line, until }: the handler line on screen
  const reinforcementSite = new Map<string, string>();   // reinforcement enemy id -> the site it came in by
  const warned = new Map<string, string>();              // site -> the handler line that announced it
  let deathRecap: DeathRecap | null = null;              // { by, text } once the player has died
  let death: DeathPayload | undefined;
  let failureReason: FailureReason | null = null;
  let outcome: MissionOutcome | undefined;

  const objectiveEvents = new Set<EventName>(['entity-died']);
  for (const { completeOn, failOn } of mission.objectives) {
    objectiveEvents.add(completeOn.event);
    if (failOn) objectiveEvents.add(failOn.event);
  }
  const scope = createScope();
  scope.onAny(events, [...objectiveEvents], (name, payload) => {
    const data = (payload ?? {}) as Record<string, unknown>;
    objectives.handleEvent(name, data);
    if (name === 'entity-died' && (data.kind === 'player' || data.kind === 'hostage')) {
      death ??= { kind: data.kind };
    }
  });
  // Handler radio: one-way lines from mission data telling the player what the compound is
  // doing (Suspicious, Alarm, and reinforcements a few seconds before they arrive).
  function say(line: string | undefined): void {
    if (!line) return;
    radio = { line, until: g.time + g.config.stealth.handlerLineSeconds };
    events.emit('handler-radio', { line });
  }
  const lines = mission.handlerRadio ?? {};
  scope.on(events, 'alert-changed', ({ level }) => {
    if (level === 'suspicious' || level === 'alarm') say(lines[level]);
  });
  scope.on(events, 'consequence-warning', ({ kind, target }) => {
    if (kind !== 'reinforcements') return;
    const site = target ?? reinforcementSites[0];
    if (!site) return;
    const line = lines.reinforcements?.[site];
    if (line) warned.set(site, line);
    say(line);
  });
  // What killed the player, for the result screen: no death from a source never mentioned.
  scope.on(events, 'player-died', ({ cause }) => { deathRecap = recap(cause); });

  function recap(cause: PlayerDamageCause): DeathRecap {
    if (cause === 'out-of-bounds') return { by: 'out-of-bounds', text: 'You fell out of the area.' };
    const enemyId = typeof cause === 'object' && cause !== null ? (cause as DamageCause).enemyId : undefined;
    const shooter = enemyId ? g.enemies.list.find(e => e.id === enemyId) : undefined;
    if (!shooter) return { by: 'unknown', text: '' };
    if (!shooter.reinforcement) return { by: 'guard', text: 'Killed by a guard.' };
    const site = reinforcementSite.get(shooter.id);
    const warning = site !== undefined ? warned.get(site) : undefined;
    return {
      by: 'reinforcement', site,
      text: 'Killed by a reinforcement.' + (warning ? ` The handler warned you: "${warning}"` : ''),
    };
  }
  scope.on(events, 'consequence-triggered', ({ kind, target }) => {
    switch (kind) {
      case 'reinforcements': {
        const locations = mission.reinforcementSpawns ?? {};
        const site = target ?? reinforcementSites[0];
        if (!site) break;
        for (const spawn of locations[site] ?? []) {
          reinforcementSite.set(g.enemies.spawn(spawn, { reinforcement: true }).id, site);
        }
        break;
      }
      case 'hostage-execution': {
        const hostage = hostages.find(c => c.id === target && c.alive);
        if (hostage) g.civilians.damage(hostage, hostage.health, { ...hostage.position });
        break;
      }
      default:
        // TODO: Implement intel-wiped, target-flees and extraction-hot when those missions are playable.
        console.info('Mission consequence pending implementation', kind, target);
    }
  });

  objectives.activate();
  const alert = createAlertSystem(events, mission.alertRules, g.config.stealth);
  phases.transition('insertion');
  phases.transition('op');

  function inside(point: Vec3): boolean {
    return Math.hypot(point.x - extraction.x, point.z - extraction.z) <= radius
      && Math.abs(point.y - extraction.y) <= heightTolerance;
  }

  function reach(entity: string): void {
    if (arrivals.has(entity)) return;
    arrivals.add(entity);
    events.emit('entity-reached', { entity, zone: 'extraction' });
  }

  function dispose(): void {
    scope.dispose();
    stats.dispose();
    alert.dispose();
  }

  function finish(result: MissionOutcome): void {
    outcome = result;
    events.emit('mission-ended', { outcome: result });
    dispose();
  }

  function finishIfDead(): boolean {
    if (!death) return false;
    failureReason = `${death.kind}-dead`;
    phases.handleDeath(death);
    finish('failed');
    return true;
  }

  function finishIfObjectiveFailed(): boolean {
    if (!objectives.objectives.some(o => !o.optional && o.state === 'failed')) return false;
    failureReason = 'objective-failed';
    phases.fail('objective-failed');
    finish('failed');
    return true;
  }

  return {
    mission,
    get phase(): MissionPhase { return phases.phase; },
    get objectives(): ObjectiveDef[] { return objectives.objectives; },
    get alertLevel(): AlertLevel { return alert.level; },
    get outcome(): MissionOutcome | undefined { return outcome; },
    // The handler line to show now, or '' (none, or the attempt is over).
    get deathRecap(): DeathRecap | null { return deathRecap; },
    get radioLine(): string { return !outcome && radio && g.time < radio.until ? radio.line : ''; },
    get failureReason(): FailureReason | null { return failureReason; },
    get stats(): RunStatsSnapshot { return stats.snapshot; },

    update(dt: number): void {
      if (outcome || finishIfDead() || finishIfObjectiveFailed()) return;
      alert.update(dt);
      if (finishIfDead() || finishIfObjectiveFailed()) return;

      const required = objectives.objectives.filter(objective => !objective.optional);
      if (
        phases.phase === 'op'
        && hostages.every(c => c.state === 'escort')
        && required.every(o => o.type === 'extract' || o.type === 'rescue' || o.state === 'complete')
      ) {
        phases.transition('extraction');
      }
      if (phases.phase !== 'extraction') return;
      if (inside(g.player.pos) && hostages.every(c => c.alive && inside(c.position))) {
        for (const hostage of hostages) reach(hostage.id);
        reach('player');
      }
      if (finishIfDead() || finishIfObjectiveFailed()) return;
      if (objectives.objectives.filter(o => !o.optional).every(o => o.state === 'complete')) {
        phases.transition('debrief');
        finish('success');
      }
    },

    dispose,
  };
}
