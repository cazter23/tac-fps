// One import for all config. Systems take what they need from this at build time.
import { game } from './game.js';
import { render } from './render.js';
import { feel } from './feel.js';
import { controls } from './controls.js';
import { weapons, defaultWeaponId } from './weapons.js';
import { enemies } from './enemies.js';
import { audio } from './audio.js';
import { progression } from './progression.js';
import { missions } from './missions/index.js';
import { maps } from './maps/index.js';
import { assets } from './assets.js';
import { nav } from './nav.js';
import { worldBuild } from './worldBuild.js';
import { stealth } from './stealth.js';

export const config = {
  game, render, feel, controls, weapons, defaultWeaponId, enemies, audio, progression, missions, maps, assets, nav, worldBuild, stealth,
};
