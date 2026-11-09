// Map registry: id -> Map data (CONTRACTS.md → "Map"). A Mission names its map by mapId.
// Two shapes live here: the legacy Map (graybox) and MapGraph (room graphs). world/blocks.js
// builds either one, picking by shape.
import { graybox } from './graybox.js';
import { nightingale } from '../nightingale.js';

export const maps = { graybox, nightingale };

// Maps that build and can be walked, but whose mission is not ready to deploy from the hub.
const notMissionReady = new Set(['nightingale']);

export function deploymentBlock(mission, buildableMaps = maps) {
  if (mission.deploymentUnavailable) return mission.deploymentUnavailable;
  const ready = Object.hasOwn(buildableMaps, mission.mapId)
    && !(buildableMaps === maps && notMissionReady.has(mission.mapId));
  return ready ? null
    : 'Live deployment unavailable. This map cannot be built yet.';
}
