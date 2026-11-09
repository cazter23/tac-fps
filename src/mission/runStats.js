export function createRunStats(events, { missionId, objectives: definitions, now }) {
  const startTime = now();
  const objectives = structuredClone(definitions);
  const civilianDeaths = new Set();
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
    events.on('entity-died', ({ entity, kind }) => {
      if (kind === 'civilian') civilianDeaths.add(entity);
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
        objectives: structuredClone(objectives),
        outcome,
      };
    },
    dispose,
  };
}
