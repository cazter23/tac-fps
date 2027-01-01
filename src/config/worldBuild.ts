import type { WorldBuildTuning } from '../types/world.ts';

// How a MapGraph becomes boxes (world/graphWorld.ts) and how legacy MapData is built (world/blocks.ts). Units: metres.
// Stair riser and pitch limits are authoring rules and live in config/mapGraph.ts.
export const worldBuild = {
  groundThickness: 1,      // floor slab with nothing underneath (also the terrain around the map)
  groundMargin: 12,        // flat terrain kept beyond the outermost room, on every side
  minSlabThickness: 0.1,   // a floor over a room is at least this thick, even if the ceiling below is too tall
  roofThickness: 0.2,
  doorThickness: 0.08,     // door leaf (the wall it sits in comes from the graph's wallThickness)
  spatialCellSize: 4,      // XZ uniform grid cell size (metres) for static collision/raycast indexing
  floorAtSlack: 0.3,       // step-height slack when classifying an entity's floor index
  stairs: {
    headroom: 1.9,         // the floor above is cut open from the first step with less than this over it
                           // (a standing body is 1.8), plus a body's width further down the flight
  },
  railing: {
    height: 0.9,           // waist-high: stops a walk-off, vaultable (feel.vault), a standing eye sees a body on the stairs over it
    thickness: 0.1,
  },
} satisfies WorldBuildTuning;
