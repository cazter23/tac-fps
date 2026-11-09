import { missions } from '../config/missions/index.js';
import { validateMission } from './validateMission.js';

export function loadMission(id) {
  if (!Object.hasOwn(missions, id)) throw new Error(`Unknown mission "${id}"`);
  const mission = missions[id];
  const errors = validateMission(mission);
  if (errors.length) throw new Error(`Invalid mission "${id}": ${errors.join('; ')}`);
  return structuredClone(mission);
}
