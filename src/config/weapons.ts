import type { WeaponDef } from '../types/index.ts';

// Weapon defs, keyed by id. Shape: src/types/progression.ts → WeaponDef.
// Numbers are first-pass feel values; tune by playing.
//
// Recoil model (weapons/recoil.ts): every shot kicks the view up (and a little sideways).
// Consecutive shots in one string kick harder (ramp, up to maxScale). Only `recover` of
// the kick settles back, and only after `recoverDelay` — the rest moves your aim for real,
// so you pull the mouse down yourself. Short bursts stay on target; long ones climb off it.
export const weapons = {
  'rifle-basic': {
    id: 'rifle-basic',
    name: 'Carbine',
    damage: 100,
    fireRate: 600,           // rpm
    fireModes: ['semi', 'auto'],   // first = default; the fire-mode key cycles
    magazine: 30,
    spareMags: 4,            // full magazines carried besides the one loaded
    reloadSeconds: 2.4,
    range: 200,              // metres
    suppressed: false,
    noise: 'gunshot',
    audioCueId: 'rifle-shot',
    recoil: {
      pitch: 0.010,          // radians up for the first shot of a string
      ramp: 0.35,            // each further shot in the string kicks this much harder (×)
      maxScale: 3,           // cap on the ramp
      yawJitter: 0.004,      // random sideways kick, ± radians
      yawDrift: 0.003,       // steady sideways pull per shot, one direction per string
      recover: 0.4,          // fraction of the kick that settles back on its own
      recoverDelay: 0.12,    // seconds after the last shot before settling starts
      recoverRate: 8,        // 1/s
      stringReset: 0.3,      // seconds without firing before the next shot starts a new string
    },
  },
  'pistol-basic': {
    id: 'pistol-basic',
    name: 'Sidearm',
    damage: 60,
    fireRate: 400,
    fireModes: ['semi'],
    magazine: 15,
    spareMags: 3,
    reloadSeconds: 1.8,
    range: 100,
    suppressed: false,
    noise: 'gunshot',
    audioCueId: 'pistol-shot',
    recoil: {
      pitch: 0.02,
      ramp: 0.2,
      maxScale: 1.6,
      yawJitter: 0.006,
      yawDrift: 0.002,
      recover: 0.6,
      recoverDelay: 0.1,
      recoverRate: 9,
      stringReset: 0.35,
    },
  },
} satisfies Record<string, WeaponDef>;

// What the player carries in M1 (until the loadout UI supplies a Loadout).
export const defaultWeaponId = 'rifle-basic' satisfies keyof typeof weapons;
