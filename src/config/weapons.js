// Weapon defs, keyed by id. Shape: CONTRACTS.md → "Weapon def".
// Starting values are placeholders from the contract; real tuning happens in M1/M2.
export const weapons = {
  'rifle-basic': {
    id: 'rifle-basic',
    name: 'Carbine',
    damage: 100,
    fireRate: 600,         // rpm
    magazine: 30,
    suppressed: false,
    noise: 'gunshot',
    recoil: {},
  },
  'pistol-basic': {
    id: 'pistol-basic',
    name: 'Sidearm',
    damage: 60,
    fireRate: 400,
    magazine: 15,
    suppressed: false,
    noise: 'gunshot',
    recoil: {},
  },
};
