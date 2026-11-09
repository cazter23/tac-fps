function matches(condition, event, payload) {
  if (!condition) return false;
  const { event: expectedEvent, ...expectedPayload } = condition;
  return event === expectedEvent && Object.entries(expectedPayload).every(
    ([key, value]) => Object.hasOwn(payload, key) && payload[key] === value,
  );
}

export function createObjectives(definitions, events) {
  const objectives = structuredClone(definitions);

  function setState(objective, state) {
    objective.state = state;
    events?.emit('objective-changed', { id: objective.id, state });
  }

  return {
    get objectives() {
      return structuredClone(objectives);
    },
    activate() {
      for (const objective of objectives) {
        if (objective.state === 'pending') setState(objective, 'active');
      }
    },
    handleEvent(event, payload = {}) {
      for (const objective of objectives) {
        if (objective.state !== 'active') continue;

        if (matches(objective.failOn, event, payload)) {
          setState(objective, 'failed');
        } else if (matches(objective.completeOn, event, payload)) {
          setState(objective, 'complete');
        }
      }
    },
  };
}
