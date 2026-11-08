// Weapon defs, keyed by id. Shape: CONTRACTS.md → "Weapon def".
// Numbers are M1 first-pass feel values; tune by playing.
export const weapons = {
  'rifle-basic': {
    id: 'rifle-basic',
    name: 'Carbine',
    damage: 100,
    fireRate: 600,           // rpm
    fireMode: 'auto',        // 'auto' (hold) | 'semi' (one shot per click)
    magazine: 30,
    reloadSeconds: 2.4,
    range: 200,              // metres
    suppressed: false,
    noise: 'gunshot',
    recoil: {
      pitch: 0.014,          // radians of view kick up per shot
      yawJitter: 0.005,      // random sideways kick, ± radians
      recoverRate: 7,        // 1/s, how fast the kick settles back
    },
  },
  'pistol-basic': {
    id: 'pistol-basic',
    name: 'Sidearm',
    damage: 60,
    fireRate: 400,
    fireMode: 'semi',
    magazine: 15,
    reloadSeconds: 1.8,
    range: 100,
    suppressed: false,
    noise: 'gunshot',
    recoil: {
      pitch: 0.02,
      yawJitter: 0.006,
      recoverRate: 8,
    },
  },
};

// What the player carries in M1 (until the loadout UI supplies a Loadout).
export const defaultWeaponId = 'rifle-basic';
