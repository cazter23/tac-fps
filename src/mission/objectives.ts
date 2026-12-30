import type { EventBus, ObjectiveCondition, ObjectiveDef, ObjectiveState } from '../types/index.ts';

export interface ObjectivesTracker {
  readonly objectives: ObjectiveDef[];
  activate(): void;
  handleEvent(event: string, payload?: Record<string, unknown>): void;
}

function matches(
  condition: ObjectiveCondition | undefined,
  event: string,
  payload: Record<string, unknown>,
): boolean {
  if (!condition) return false;
  const { event: expectedEvent, ...expectedPayload } = condition;
  return event === expectedEvent && Object.entries(expectedPayload).every(
    ([key, value]) => Object.hasOwn(payload, key) && payload[key] === value,
  );
}

export function createObjectives(definitions: ObjectiveDef[], events?: EventBus): ObjectivesTracker {
  const objectives: ObjectiveDef[] = structuredClone(definitions);

  function setState(objective: ObjectiveDef, state: ObjectiveState): void {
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
    handleEvent(event: string, payload: Record<string, unknown> = {}) {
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
