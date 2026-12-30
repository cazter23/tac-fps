import { recon } from '../config/recon.ts';
import type { EventBus, TagLevel, TagState, Vec3 } from '../types/index.ts';

export interface TagObservation {
  entity: string;
  position: Vec3;
  observedSeconds: number;
}

export interface TagRegistry {
  readonly tags: Map<string, TagState>;
  observe(observation: TagObservation): boolean;
  dispose(): void;
}

export function createTagging(events: EventBus): TagRegistry {
  const tags = new Map<string, TagState>();
  const dead = new Set<string>();
  const unsubscribe = events.on('entity-died', ({ entity }) => {
    dead.add(entity);
    tags.delete(entity);
  });

  return {
    get tags() {
      return structuredClone(tags);
    },
    observe({ entity, position, observedSeconds }: TagObservation) {
      if (dead.has(entity) || !Number.isFinite(observedSeconds) || observedSeconds < recon.spotSeconds) {
        return false;
      }

      const previous = tags.get(entity);
      if (previous?.level === 'identified' || (!previous && tags.size >= recon.maxTags)) return false;

      const level: TagLevel = observedSeconds >= recon.identifySeconds ? 'identified' : 'spotted';
      if (previous?.level === level) return false;

      const { x, y, z } = position;
      const tag: TagState = { entity, position: { x, y, z }, level };
      tags.set(entity, tag);
      events.emit('tag-placed', structuredClone(tag));
      return true;
    },
    dispose() {
      unsubscribe();
      tags.clear();
      dead.clear();
    },
  };
}
