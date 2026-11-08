// Progression tunables. DebriefResult supplies the actual payout per run.
export const progression = {
  storageKey: 'tac-fps.profile',
  startingProfile: {
    currency: 0,
    unlockedGear: ['rifle-basic', 'pistol-basic'],
    unlockedPerks: [],
    completedOps: [],
    tierUnlocked: 1,
  },
  // Each threshold counts distinct missions cleared cleanly.
  tierCleanClears: { 2: 1, 3: 3 },
  gadgetSlots: { 1: 1, 2: 2, 3: 2 },
  gear: {
    flashbang: { name: 'Flashbang', description: 'Disorient threats before entry.', cost: 150, tier: 1 },
    'breaching-charge': { name: 'Breaching charge', description: 'Open a reinforced entry.', cost: 250, tier: 2 },
  },
  perks: {
    'hold-breath': { name: 'Hold breath', description: 'Adds a breath-hold action while aiming.', cost: 200, tier: 1 },
    'stun-kick': { name: 'Stun kick', description: 'Extends the stun when kicking a door.', cost: 300, tier: 2 },
  },
};
