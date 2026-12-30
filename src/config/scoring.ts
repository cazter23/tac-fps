interface ScoringConfig {
  successReward: number;
  cleanBonus: number;
  civilianPenaltyFraction: number;
  failedReward: number;
  stealthBonusFractions: {
    ghost: number;
    strictGhost: number;
    nonLethal: number;
  };
}

export const scoring = {
  successReward: 200,
  cleanBonus: 100,
  civilianPenaltyFraction: 0.15,
  failedReward: 0,
  stealthBonusFractions: {
    ghost: 0.25,
    strictGhost: 0.40,
    nonLethal: 0.15,
  },
} satisfies ScoringConfig;
