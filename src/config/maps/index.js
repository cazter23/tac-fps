// Map registry: id -> Map data (CONTRACTS.md → "Map"). A Mission names its map by mapId.
import { graybox } from './graybox.js';

export const maps = { graybox };

export function deploymentBlock(mission, buildableMaps = maps) {
  return Object.hasOwn(buildableMaps, mission.mapId) ? null
    : 'Live deployment unavailable. This map cannot be built yet.';
}
