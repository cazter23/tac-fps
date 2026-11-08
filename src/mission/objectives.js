function matches(condition, event, payload) {
  if (!condition) return false;
  const { event: expectedEvent, ...expectedPayload } = condition;
  return event === expectedEvent && Object.entries(expectedPayload).every(
    ([key, value]) => Object.hasOwn(payload, key) && payload[key] === value,
  );
}

export function createObjectives(definitions) {
  const objectives = structuredClone(definitions);

  return {
    get objectives() {
      return structuredClone(objectives);
    },
    activate() {
      for (const objective of objectives) {
        if (objective.state === 'pending') objective.state = 'active';
      }
    },
    handleEvent(event, payload = {}) {
      for (const objective of objectives) {
        if (objective.state !== 'active') continue;

        if (matches(objective.failOn, event, payload)) {
          objective.state = 'failed';
        } else if (matches(objective.completeOn, event, payload)) {
          objective.state = 'complete';
        }
      }
    },
  };
}
