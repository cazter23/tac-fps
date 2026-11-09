import { recon } from '../config/recon.js';

export function createTagging(events) {
  const tags = new Map();
  const dead = new Set();
  const unsubscribe = events.on('entity-died', ({ entity }) => {
    dead.add(entity);
    tags.delete(entity);
  });

  return {
    get tags() {
      return structuredClone(tags);
    },
    observe({ entity, position, observedSeconds }) {
      if (dead.has(entity) || !Number.isFinite(observedSeconds) || observedSeconds < recon.spotSeconds) {
        return false;
      }

      const previous = tags.get(entity);
      if (previous?.level === 'identified' || (!previous && tags.size >= recon.maxTags)) return false;

      const level = observedSeconds >= recon.identifySeconds ? 'identified' : 'spotted';
      if (previous?.level === level) return false;

      const { x, y, z } = position;
      const tag = { entity, position: { x, y, z }, level };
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
