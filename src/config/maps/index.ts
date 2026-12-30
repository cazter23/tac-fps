import type { MapData, MapGraph, MissionData } from '../../types/index.ts';
import { graybox } from './graybox.ts';
import { nightingale } from '../nightingale.ts';

// Map registry: id -> MapData | MapGraph (src/types/world.ts). A Mission names its map by mapId.
// Two shapes live here: the legacy Map (graybox) and MapGraph (room graphs). world/blocks.js
// builds either one, picking by shape.
export const maps = { graybox, nightingale } satisfies Record<string, MapData | MapGraph>;

export function deploymentBlock(
  mission: Pick<MissionData, 'mapId' | 'deploymentUnavailable'>,
  buildableMaps: Record<string, unknown> = maps,
): string | null {
  if (mission.deploymentUnavailable) return mission.deploymentUnavailable;
  return Object.hasOwn(buildableMaps, mission.mapId) ? null
    : 'Live deployment unavailable. This map cannot be built yet.';
}
