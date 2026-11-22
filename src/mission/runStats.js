import { alertLevels } from '../stealth/alert.js';

export function createRunStats(events, { missionId, objectives: definitions, now }) {
  const startTime = now();
  const objectives = structuredClone(definitions);
  const civilianDeaths = new Set();
  const collateralDeaths = new Set();   // civilians and hostages a guard killed: shown, not charged
  const killedEntities = new Set();
  const enemyDeaths = new Set();
  let nonLethalTakedowns = 0;
  let peakAlert = 'unaware';
  let shotsFired = 0;
  let hits = 0;
  let timeSeconds;
  let outcome;

  const elapsed = () => now() - startTime;

  function dispose() {
    if (timeSeconds !== undefined) return;
    timeSeconds = elapsed();
    for (const unsubscribe of subscriptions) unsubscribe();
  }

  const subscriptions = [
    events.on('shot-fired', () => { shotsFired += 1; }),
    events.on('actor-hit', () => { hits += 1; }),
    events.on('entity-died', ({ entity, kind, source }) => {
      if ((kind === 'civilian' || kind === 'hostage') && source !== undefined && source !== 'player') {
        collateralDeaths.add(entity);
        return;
      }
      if (kind && kind !== 'player') killedEntities.add(entity);
      if (kind === 'civilian') civilianDeaths.add(entity);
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
    get snapshot() {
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
