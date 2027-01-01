import { alertLevels } from '../stealth/alert.ts';
import type {
  AlertLevel, EventBus, MissionOutcome, ObjectiveDef, RunStatsSnapshot,
} from '../types/index.ts';

export interface RunStatsOptions {
  missionId: string;
  objectives: ObjectiveDef[];
  now: () => number;
}

export interface RunStatsSnapshotResult extends RunStatsSnapshot {
  ghost: boolean;
  strictGhost: boolean;
  outcome?: MissionOutcome;
}

export interface RunStats {
  readonly snapshot: RunStatsSnapshotResult;
  dispose(): void;
}

export function createRunStats(
  events: EventBus,
  { missionId, objectives: definitions, now }: RunStatsOptions,
): RunStats {
  const startTime = now();
  const objectives: ObjectiveDef[] = structuredClone(definitions);
  const civilianDeaths = new Set<string>();
  const collateralDeaths = new Set<string>();   // civilians and hostages a guard killed: shown, not charged
  const killedEntities = new Set<string>();
  const enemyDeaths = new Set<string>();
  let nonLethalTakedowns = 0;
  let peakAlert: AlertLevel = 'unaware';
  let shotsFired = 0;
  let hits = 0;
  let timeSeconds: number | undefined;
  let outcome: MissionOutcome | undefined;

  const elapsed = (): number => now() - startTime;

  function dispose(): void {
    if (timeSeconds !== undefined) return;
    timeSeconds = elapsed();
    for (const unsubscribe of subscriptions) unsubscribe();
  }

  const subscriptions: Array<() => void> = [
    events.on('shot-fired', () => { shotsFired += 1; }),
    events.on('actor-hit', () => { hits += 1; }),
    events.on('entity-died', ({ entity, kind, source }) => {
      if ((kind === 'civilian' || kind === 'hostage') && source !== undefined && source !== 'player') {
        collateralDeaths.add(entity);
        return;
      }
      if (kind && kind !== 'player') killedEntities.add(entity);
      if (kind === 'civilian' || (kind === 'hostage' && source === 'player')) civilianDeaths.add(entity);
      if (kind === 'enemy') enemyDeaths.add(entity);
    }),
    events.on('takedown', ({ entity, lethal }) => {
      if (lethal) {
        killedEntities.add(entity);
        enemyDeaths.add(entity);
      } else nonLethalTakedowns += 1;
    }),
    events.on('alert-changed', ({ level }) => {
      if (alertLevels.indexOf(level) > alertLevels.indexOf(peakAlert)) peakAlert = level;
    }),
    events.on('objective-changed', ({ id, state }) => {
      const objective = objectives.find(objective => objective.id === id);
      if (objective) objective.state = state;
    }),
    events.on('mission-ended', result => {
      outcome = result.outcome;
      dispose();
    }),
  ];

  return {
    get snapshot(): RunStatsSnapshotResult {
      return {
        missionId,
        timeSeconds: timeSeconds ?? elapsed(),
        shotsFired,
        hits,
        civiliansKilled: civilianDeaths.size,
        collateralCivilians: collateralDeaths.size,
        kills: enemyDeaths.size,
        killedEntities: [...killedEntities],
        nonLethalTakedowns,
        peakAlert,
        ghost: outcome === 'success' && peakAlert !== 'alarm',
        strictGhost: outcome === 'success' && peakAlert === 'unaware',
        objectives: structuredClone(objectives),
        outcome,
      };
    },
    dispose,
  };
}
