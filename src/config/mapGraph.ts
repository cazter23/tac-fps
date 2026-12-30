interface MapGraphConfig {
  maxStraightCorridor: number;
  stairs: {
    maxRiser: number;
    maxPitchDegrees: number;
  };
}

// Map authoring guidelines. Distances are in metres.
export const mapGraph = {
  maxStraightCorridor: 10,
  // Stairs are built as steps (world/graphWorld.js). A flight is cut into the fewest risers no
  // taller than `maxRiser`, which must stay under every walker's step height (feel.move.stepHeight,
  // enemies.*.body.stepHeight). A tread narrower than the body radius stalls a walker on each riser,
  // and anything steeper than `maxPitchDegrees` reads as a ladder: both fail validation.
  stairs: { maxRiser: 0.2, maxPitchDegrees: 35 },
} satisfies MapGraphConfig;
