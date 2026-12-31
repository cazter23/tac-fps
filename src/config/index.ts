// One import for all config. Systems take what they need from this at build time.
import { game } from './game.ts';
import { render } from './render.ts';
import { feel } from './feel.ts';
import { controls } from './controls.ts';
import { ai } from './ai.ts';
import { weapons, defaultWeaponId } from './weapons.ts';
import { enemies, civilians } from './enemies.ts';
import { audio } from './audio.ts';
import { progression } from './progression.ts';
import { missions } from './missions/index.ts';
import { maps } from './maps/index.ts';
import { assets } from './assets.ts';
import { nav } from './nav.ts';
import { worldBuild } from './worldBuild.ts';
import { stealth } from './stealth.ts';

export const config = {
  game, render, feel, controls, weapons, defaultWeaponId, ai, enemies, civilians, audio, progression, missions, maps, assets, nav, worldBuild, stealth,
};
