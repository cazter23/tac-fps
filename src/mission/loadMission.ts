import { missions } from '../config/missions/index.ts';
import { validateMission } from './validateMission.ts';
import type { MissionData } from '../types/index.ts';

export function loadMission(id: string): MissionData {
  if (!Object.hasOwn(missions, id)) throw new Error(`Unknown mission "${id}"`);
  const mission = missions[id]!;
  const errors = validateMission(mission);
  if (errors.length) throw new Error(`Invalid mission "${id}": ${errors.join('; ')}`);
  return structuredClone(mission);
}
