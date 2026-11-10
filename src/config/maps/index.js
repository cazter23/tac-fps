// Map registry: id -> Map data (CONTRACTS.md → "Map"). A Mission names its map by mapId.
// Two shapes live here: the legacy Map (graybox) and MapGraph (room graphs). world/blocks.js
// builds either one, picking by shape.
import { graybox } from './graybox.js';
import { nightingale } from '../nightingale.js';

export const maps = { graybox, nightingale };

export function deploymentBlock(mission, buildableMaps = maps) {
  if (mission.deploymentUnavailable) return mission.deploymentUnavailable;
  return Object.hasOwn(buildableMaps, mission.mapId) ? null
    : 'Live deployment unavailable. This map cannot be built yet.';
}
