interface NavConfig {
  cell: number;
  clearance: number;
  doorPenalty: number;
}

// Navigation grid (world/navGrid.ts). Per-guard path-following numbers (snap radii, stuck time)
// live with the archetype in config/enemies.ts -> guard.nav.
// Units: metres. The grid is inflated by the walker's body radius + `clearance`.
export const nav = {
  cell: 0.25,        // grid resolution. Must be <= a doorway's free width (1.0 door - 2 x radius = 0.4) so a cell always lands in it
  clearance: 0.03,   // extra distance kept off walls beyond the body radius
  doorPenalty: 3,    // a closed door on a route costs this many extra metres (guards open it, but prefer an open way)
} satisfies NavConfig;
